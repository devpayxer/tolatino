-- Seguridad · S-114 (segunda parte) · Qué espera y qué no en los pagos de un repartidor.
-- · Una disputa del cliente con su banco no espera nada: el repartidor cobra completo y To'Latino absorbe. driver_retenido y driver_pago_freno ya no la miran.
-- · El baneo de la cuenta por fraude o seguridad (sanctions.ban_class, 1344) abre la revisión de sus pagos, como una sanción grave de repartidor. Los de antes no.
-- · driver_pay_hold_keeps: pasados los 7 días el equipo paga o sigue con su motivo escrito, cada día.
-- · driver_payouts.fee_waived_at: el cargo de un «Cobrar ahora» que el equipo hizo esperar vuelve a su saldo solo, una vez (asiento cashout_fee_back). Si ese pago después falla, solo vuelve su monto.
-- compatible: columnas y tablas nuevas; la app anterior no las lee. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) Lo retenido: solo lo de un pago fallido cuya transferencia no ha vuelto (0278 sin la disputa).
create or replace function driver_retenido(u uuid) returns bigint language sql stable as $$
  select coalesce((select sum(p.amount_cents) from driver_payouts p
                    where p.user_id = u and p.status = 'failed' and p.transfer_id is not null and p.reversal_id is null
                      and not exists (select 1 from driver_payout_reversals v where v.payout_id = p.id and v.manual_at is not null)), 0)
$$;
create or replace function driver_pago_freno(u uuid) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_lectura(u, 'driver_pago_freno');
  return case
    when exists (select 1 from driver_stripe_accounts a where a.user_id = u and a.payouts_paused) then 'pausa'
    when exists (select 1 from driver_pay_holds h where h.user_id = u and h.released_at is null) then 'revision' end;
end $$;
revoke execute on function driver_pago_freno(uuid) from public;
grant execute on function driver_pago_freno(uuid) to tolatino_app;

-- (2) La revisión también nace del baneo de la cuenta.
alter table driver_pay_holds add column if not exists account_sanction_id bigint unique references sanctions (id);
alter table driver_pay_holds alter column sanction_id drop not null;
alter table driver_pay_holds drop constraint if exists driver_pay_holds_origen;
alter table driver_pay_holds add constraint driver_pay_holds_origen check (num_nonnulls(sanction_id, account_sanction_id) = 1);
create or replace function driver_pay_holds_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'driver_pay_holds: nada se borra (estados)'; end if;
  if old.released_at is not null then raise exception 'driver_pay_holds: una revisión cerrada no cambia'; end if;
  if (new.user_id, new.city_id, new.sanction_id, new.account_sanction_id, new.created_at, new.review_by) is distinct from (old.user_id, old.city_id, old.sanction_id, old.account_sanction_id, old.created_at, old.review_by) then
    raise exception 'driver_pay_holds: una revisión solo se cierra';
  end if;
  return new;
end $$;
-- Con la cuenta de pagos tomada, como la de una sanción de repartidor. Quien no cobra por To'Latino no tiene nada que revisar.
create or replace function sanctions_revision_pagos() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := uuid_o_nulo(new.target_id); ciudad text;
begin
  if u is null then return null; end if;
  select a.city_id into ciudad from driver_stripe_accounts a where a.user_id = u for update;
  if not found and not exists (select 1 from driver_balances b where b.user_id = u and b.balance_cents > 0)
     and not exists (select 1 from driver_payouts p where p.user_id = u and p.status = 'created') then return null; end if;
  insert into driver_pay_holds (user_id, city_id, account_sanction_id)
  values (u, coalesce(ciudad, (select x.city_id from driver_profiles x where x.user_id = u), new.city_id), new.id) on conflict (account_sanction_id) do nothing;
  return null;
end $$;
revoke execute on function sanctions_revision_pagos() from public;
drop trigger if exists sanctions_revision_pagos on sanctions;
create trigger sanctions_revision_pagos after insert on sanctions for each row
  when (new.kind = 'ban' and new.target_kind = 'user' and new.ban_class in ('fraude', 'seguridad')) execute function sanctions_revision_pagos();

-- (3) Pasados los 7 días: seguir, con su motivo. Solo inserción.
create table if not exists driver_pay_hold_keeps (
  id      bigint generated always as identity primary key,
  hold_id bigint not null references driver_pay_holds (id),
  by_user uuid not null references users (id),
  note    text not null check (char_length(btrim(note)) between 3 and 200),
  at      timestamptz not null default now()
);
create index if not exists driver_pay_hold_keeps_de on driver_pay_hold_keeps (hold_id, at desc);
create or replace function driver_pay_hold_keeps_antes() returns trigger language plpgsql as $$
begin
  if tg_op <> 'INSERT' then raise exception 'driver_pay_hold_keeps: solo inserción'; end if;
  if not exists (select 1 from driver_pay_holds h where h.id = new.hold_id and h.released_at is null and h.review_by <= now()) then
    raise exception 'driver_pay_hold_keeps: solo una revisión abierta que ya pasó su fecha';
  end if;
  new.at := now();
  return new;
end $$;
drop trigger if exists driver_pay_hold_keeps_antes on driver_pay_hold_keeps;
create trigger driver_pay_hold_keeps_antes before insert or update or delete on driver_pay_hold_keeps for each row execute function driver_pay_hold_keeps_antes();

-- (4) El cargo que vuelve.
alter table driver_payouts add column if not exists fee_waived_at timestamptz;
alter table driver_payouts drop constraint if exists driver_payouts_cargo_vuelve;
alter table driver_payouts add constraint driver_payouts_cargo_vuelve check (fee_waived_at is null or (kind = 'instant' and fee_cents > 0));
alter table driver_ledger drop constraint if exists driver_ledger_kind_check;
alter table driver_ledger add constraint driver_ledger_kind_check check (kind in ('delivery_pay', 'tip', 'return_pay', 'cancel_pay', 'adjustment', 'clawback', 'payout', 'cashout_fee', 'payout_failed', 'cashout_fee_back')) not valid;
alter table driver_ledger validate constraint driver_ledger_kind_check;
alter table driver_ledger drop constraint if exists driver_ledger_signo;
alter table driver_ledger add constraint driver_ledger_signo check (
       (kind in ('delivery_pay', 'tip', 'return_pay', 'cancel_pay', 'payout_failed', 'cashout_fee_back') and amount_cents > 0)
    or (kind in ('payout', 'cashout_fee', 'clawback') and amount_cents < 0)
    or kind = 'adjustment') not valid;
alter table driver_ledger validate constraint driver_ledger_signo;
alter table driver_ledger drop constraint if exists driver_ledger_de_pago;
alter table driver_ledger add constraint driver_ledger_de_pago check ((kind in ('payout', 'cashout_fee', 'payout_failed', 'cashout_fee_back')) = (payout_id is not null)) not valid;
alter table driver_ledger validate constraint driver_ledger_de_pago;

-- 0269, con el cargo que vuelve: un pago que falla después devuelve solo lo que falta.
create or replace function driver_ledger_antes() returns trigger language plpgsql as $$
declare c leg_charges; p driver_payouts; ciudad text;
begin
  if new.kind in ('delivery_pay', 'tip', 'return_pay', 'cancel_pay') then
    -- Lo que entra sale de un cobro CAPTURADO (con repartidor): monto, persona, ciudad y tramo los pone la base; una vez por cobro.
    select * into c from leg_charges x where x.id = new.charge_id;
    if c.id is null or c.status not in ('captured', 'partially_refunded', 'refunded') or c.driver_user is null then
      raise exception 'driver_ledger: el cobro % no está capturado con repartidor', new.charge_id;
    end if;
    if new.kind <> (case c.kind when 'leg' then 'delivery_pay' when 'tip' then 'tip' when 'return' then 'return_pay' else 'cancel_pay' end) then
      raise exception 'driver_ledger: el asiento % no es del tipo de su cobro (%)', new.kind, c.kind;
    end if;
    new.user_id := c.driver_user; new.city_id := c.city_id; new.leg_id := c.leg_id; new.amount_cents := c.driver_cents;
    new.idempotency_key := 'cargo:' || c.id; new.payout_id := null; new.created_by := null;
  elsif new.kind in ('payout', 'cashout_fee', 'payout_failed', 'cashout_fee_back') then
    -- Lo de un pago lo escribe solo la base, desde driver_payouts.
    if coalesce(current_setting('tl.pago_repartidor', true), '') <> '1' then raise exception 'driver_ledger: los asientos de un pago los escribe la base al pagar'; end if;
    select * into p from driver_payouts x where x.id = new.payout_id;
    if p.id is null then raise exception 'driver_ledger: el pago % no existe', new.payout_id; end if;
    new.user_id := p.user_id; new.city_id := p.city_id; new.leg_id := null; new.charge_id := null; new.created_by := null;
    if new.kind = 'payout' then new.amount_cents := -p.amount_cents; new.idempotency_key := 'pago:' || p.id;
    elsif new.kind = 'cashout_fee' then new.amount_cents := -p.fee_cents; new.idempotency_key := 'cargo-pago:' || p.id;
    elsif new.kind = 'cashout_fee_back' then
      if p.fee_waived_at is null then raise exception 'driver_ledger: el cargo del pago % no se devolvió', p.id; end if;
      new.amount_cents := p.fee_cents; new.idempotency_key := 'cargo-vuelve:' || p.id;
    else
      if p.status not in ('failed', 'reversed') then raise exception 'driver_ledger: el pago % no falló', p.id; end if;
      new.amount_cents := p.amount_cents + case when p.fee_waived_at is null then p.fee_cents else 0 end; new.idempotency_key := 'pago-fallido:' || p.id;
    end if;
  else
    -- Ajuste o reclamo: una persona del equipo, con nota (la lib exige el permiso y deja la auditoría).
    select x.city_id into ciudad from driver_profiles x where x.user_id = new.user_id;
    if ciudad is null then raise exception 'driver_ledger: % no es repartidor', new.user_id; end if;
    new.city_id := ciudad; new.charge_id := null; new.payout_id := null;
  end if;
  new.created_at := now();
  return new;
end $$;
create or replace function driver_payouts_cargo_vuelve() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_when = 'AFTER' then
    perform set_config('tl.pago_repartidor', '1', true);
    insert into driver_ledger (user_id, city_id, kind, amount_cents, payout_id, idempotency_key) values (new.user_id, new.city_id, 'cashout_fee_back', new.fee_cents, new.id, 'cargo-vuelve:' || new.id);
    perform set_config('tl.pago_repartidor', '', true);
    return null;
  end if;
  if tg_op = 'INSERT' then new.fee_waived_at := null; return new; end if;
  if new.fee_waived_at is distinct from old.fee_waived_at then
    if old.fee_waived_at is not null or old.status <> 'created' or new.status <> 'created' then raise exception 'driver_payouts: el cargo vuelve una vez, antes de que el pago salga'; end if;
    -- Solo el que hicimos esperar nosotros: sus pagos en pausa o en revisión ahora mismo.
    if not exists (select 1 from driver_stripe_accounts a where a.user_id = new.user_id and a.payouts_paused)
       and not exists (select 1 from driver_pay_holds h where h.user_id = new.user_id and h.released_at is null) then raise exception 'driver_payouts: el cargo solo vuelve si sus pagos están en pausa o en revisión'; end if;
    new.fee_waived_at := now();
  end if;
  return new;
end $$;
revoke execute on function driver_payouts_cargo_vuelve() from public;
drop trigger if exists driver_payouts_cargo_vuelve_antes on driver_payouts;
create trigger driver_payouts_cargo_vuelve_antes before insert or update on driver_payouts for each row execute function driver_payouts_cargo_vuelve();
drop trigger if exists driver_payouts_cargo_vuelve on driver_payouts;
create trigger driver_payouts_cargo_vuelve after update on driver_payouts for each row
  when (old.fee_waived_at is null and new.fee_waived_at is not null) execute function driver_payouts_cargo_vuelve();
-- 0318, con el cargo que volvió: ya está en su saldo, no salió con el pago.
create or replace function driver_sin_cubrir(u uuid, sim boolean, pago bigint) returns bigint language sql stable as $$
  select coalesce((select sum(l.amount_cents) from driver_ledger l join leg_charges c on c.id = l.charge_id
                    where l.user_id = u and l.kind in ('delivery_pay', 'tip', 'return_pay', 'cancel_pay') and c.status <> 'refunded' and c.simulated = sim), 0)
       - coalesce((select sum(x.amount_cents + case when x.fee_waived_at is null then x.fee_cents else 0 end) from driver_payouts x
                    where x.user_id = u and x.id <> pago and x.status not in ('failed', 'reversed') and not (x.status = 'created' and x.sent_at is null)
                      and (left(x.stripe_account_id, 9) = 'acct_sim_') = sim), 0)
$$;
-- (5) El aviso dice la fecha para decidir, sin prometer que ese día termina (si el equipo no la cambió).
update notif_templates set body = '{"es":"Tus pagos esperan mientras el equipo los revisa. La fecha para decidir es el {fecha}; si nos atrasamos, lo ves en Cobros. Lo que trabajaste se te paga siempre: nada se pierde. ¿Dudas? Escríbenos desde Ayuda.","en":"Your payouts are on hold while the team reviews them. The date to decide is {fecha_en}; if we run late, you see it in Payouts. What you worked is always paid: nothing is lost. Questions? Write to us from Help."}'
 where key = 'drv_pago_revision' and body::text like '%como máximo hasta el {fecha}%';
select tolatino_privilegios();
commit;
