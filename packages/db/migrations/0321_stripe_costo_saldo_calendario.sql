-- 0321 · Stripe de punta a punta en modo prueba (encargo E1, 10 dic; LAUNCH 875, 966 y 1957).
-- · payments.stripe_fee_cents / stripe_fee_at: lo que Stripe de verdad se quedó de cada cobro (balance_transaction.fee, solo «stripe_fee»). Lo escribe
--   SOLO el servidor, una vez: la conciliación diaria (viene en la misma lista, expandida) o, al cancelar un evento, una pregunta suelta
--   (lib/costo-tarjeta.ts). Derivado de Stripe y nunca editable: una vez guardado no cambia (trigger payments_costo_fijo).
-- · event_cancellations.card_cost_est_cents: de card_cost_cents (lo que To'Latino absorbe de la tarjeta al devolver todo), la parte que todavía es
--   ESTIMADA (2.9 % + 30 ¢) porque Stripe no dijo el costo real de ese cobro. Progreso como los demás: la base lo pone en 0 al crear la cancelación.
-- · connected_balance_checks (solo inserción): cada lectura del saldo de una cuenta conectada con dinero que volvió hace poco (lib/saldo-conectadas.ts).
-- · money_alerts suma 'connected_negative': una cuenta conectada quedó con saldo negativo en Stripe (uno por episodio; se cierra sola).
-- · El calendario de pagos (martes) y debit_negative_balances en las cuentas que ya existían (LAUNCH 1957): las reales de negocios quedan marcadas
--   payouts_sync_at y el barrido de las pausas (pagos-banco › sincronizarPausas) se lo pide a Stripe con su estado de pausa; las de las sillas
--   (member_payout_accounts) reciben la misma marca, nueva aquí.
-- compatible: columnas nuevas con valor por omisión o nulas (la app anterior no las lee ni las escribe), tabla nueva, un check que solo se ensancha y un
-- trigger que solo impide cambiar un valor que la app anterior nunca escribe. La función de event_cancellations se reescribe igual más la columna nueva.
-- Volver atrás: la app anterior ignora todo esto; las cuentas marcadas reciben su calendario igual (cuentaPagos de la app anterior fija el martes).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── El costo real de la tarjeta ──
-- La columna sin CHECK (no recorre payments bajo el candado del alter); el check aparte, not valid + validate (validate solo pide share update exclusive).
alter table payments add column if not exists stripe_fee_cents integer;
alter table payments drop constraint if exists payments_costo_no_negativo;
alter table payments add constraint payments_costo_no_negativo check (stripe_fee_cents >= 0) not valid;
alter table payments validate constraint payments_costo_no_negativo;
alter table payments add column if not exists stripe_fee_at timestamptz;
-- Solo mira esa columna (before update OF stripe_fee_cents): la fusión de cuentas (user_id) y todo lo demás de payments no lo dispara.
create or replace function payments_costo_fijo() returns trigger language plpgsql as $$
begin
  if old.stripe_fee_cents is not null and new.stripe_fee_cents is distinct from old.stripe_fee_cents then
    raise exception 'el costo de la tarjeta de un cobro (stripe_fee_cents) lo dice Stripe una vez: no cambia';
  end if;
  return new;
end $$;
drop trigger if exists payments_costo_fijo on payments;
create trigger payments_costo_fijo before update of stripe_fee_cents on payments for each row execute function payments_costo_fijo();

alter table event_cancellations add column if not exists card_cost_est_cents integer not null default 0;
alter table event_cancellations drop constraint if exists event_cancellations_costo_est_no_negativo;
alter table event_cancellations add constraint event_cancellations_costo_est_no_negativo check (card_cost_est_cents >= 0) not valid;
alter table event_cancellations validate constraint event_cancellations_costo_est_no_negativo;
create or replace function event_cancellations_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'una cancelación no se borra'; end if;
  if tg_op = 'INSERT' then new.status := 'running'; new.orders_n := 0; new.refunded_cents := 0; new.card_cost_cents := 0; new.card_cost_est_cents := 0; new.done_at := null; new.created_at := now(); return new; end if;
  if (new.event_id, new.event_date_id, new.business_id, new.city_id, new.scope, new.change_id, new.reason_key, new.note, new.by_user, new.by_kind, new.created_at)
     is distinct from (old.event_id, old.event_date_id, old.business_id, old.city_id, old.scope, old.change_id, old.reason_key, old.note, old.by_user, old.by_kind, old.created_at) then
    raise exception 'de una cancelación solo cambia su progreso';
  end if;
  if old.status = 'done' and new.status <> 'done' then raise exception 'una cancelación terminada no vuelve'; end if;
  if new.status = 'done' and old.status <> 'done' then new.done_at := now(); end if;
  return new;
end $$;

-- ── El saldo de las cuentas conectadas ──
create table if not exists connected_balance_checks (
  id                bigint generated always as identity primary key,
  stripe_account_id text not null check (stripe_account_id ~ '^acct_[A-Za-z0-9_-]{1,200}$'),
  business_id       text references businesses (id),
  city_id           text references cities (id),
  available_cents   bigint,                                  -- null: la pasarela no contestó
  pending_cents     bigint,
  answered          boolean not null,
  checked_at        timestamptz not null default now(),
  check (answered = (available_cents is not null and pending_cents is not null))
);
create index if not exists connected_balance_checks_cuenta_idx on connected_balance_checks (stripe_account_id, checked_at desc);
create index if not exists connected_balance_checks_ciudad_idx on connected_balance_checks (city_id, checked_at desc);
drop trigger if exists connected_balance_checks_no_cambia on connected_balance_checks;
create trigger connected_balance_checks_no_cambia before update or delete on connected_balance_checks for each row execute function dinero_solo_insercion();
-- Para el barrido: las reversiones y las disputas recientes por fecha (las devoluciones ya tienen el suyo).
create index if not exists event_settlement_reversals_creado_idx on event_settlement_reversals (created_at);
create index if not exists disputes_creado_idx on disputes (created_at);

alter table money_alerts drop constraint if exists money_alerts_kind_check;
alter table money_alerts add constraint money_alerts_kind_check
  check (kind in ('refund_stuck', 'transfer_reversal_stuck', 'dispute_due', 'recon_diff', 'recon_no_corrio', 'payout_failed', 'refund_failed', 'charge_unapplied',
                  'transfer_stuck', 'charge_stuck', 'offsession_stuck', 'offsession_unapplied', 'gateway_review', 'hold_stuck', 'extra_refund_stuck', 'notice_stuck',
                  'account_missing', 'webhook_stuck', 'connect_cost', 'voz_cost', 'connected_negative')) not valid;
alter table money_alerts validate constraint money_alerts_kind_check;

-- ── El calendario (martes) y debit_negative_balances en las cuentas que ya existían ──
alter table member_payout_accounts add column if not exists payouts_sync_at timestamptz;
create index if not exists member_payout_accounts_sync_idx on member_payout_accounts (payouts_sync_at) where payouts_sync_at is not null;
update stripe_accounts set payouts_sync_at = now() where not simulated and payouts_sync_at is null;
update member_payout_accounts set payouts_sync_at = now() where not simulated and payouts_sync_at is null;

commit;
