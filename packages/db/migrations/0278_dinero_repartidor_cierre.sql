-- 0278 · Encargo 9w-12a · El dinero del repartidor independiente: el cierre (LAUNCH → 9w-12; plan docs/diseno/plan/repartidor-envios-mandao.md §2.5 y §3).
-- Idempotente; solo expande; nada se borra (estados).
-- (1) La llave foránea del tramo: leg_charges.leg_id y driver_ledger.leg_id → delivery_legs (not valid + validate). leg_charge_refunds no guarda tramo
--     (cuelga de su cobro, que ya tiene la suya). leg_charges_dueno (0271) y leg_charges_cancelar_tramo (0277) dejan de saltarse un cobro «de algo que
--     todavía no es un tramo»: sin tramo no hay cobro. Una base con cobros de tramos que no existen (las pruebas de antes los guardaban con ids sintéticos)
--     queda con la llave puesta para todo lo nuevo y SIN validar lo viejo (nada se borra): dinero_tramos_huerfanos() los cuenta y lo dice el aviso.
-- (2) El pago del lunes con el monto de la base: driver_payouts_antes pone lo disponible DESPUÉS de tomar el saldo (antes lo calculaba el servidor y un
--     «Cobrar ahora» en medio lo hacía chocar con «no sobregira»). Sin nada disponible, la fila no se escribe.
-- (3) Un pago que Stripe rechaza: created → failed ya lo dejaba la tabla; ahora la llave de la transferencia y del payout puede volver a valer con OTRA
--     llave (key_n, key_from; como 9t7) cuando Stripe dijo un «no» que se puede reintentar (sin saldo: una vez por hora) o cuando la consulta por su dato
--     buscable (gateway_ref = 'driver_payouts:<id>', el tl_intencion que va en la metadata desde 0269) dijo que nunca llegó (pasada la ventana de 23 h).
-- (4) payout.failed después de paid: Stripe lo manda días después (el banco lo devolvió tarde). payouts (0141) y driver_payouts pasan de pagado a
--     fallido; el pago del repartidor vuelve a su saldo (asiento payout_failed) y su transferencia se revierte, como siempre.
-- (5) La consulta a la pasarela (0203) y «Resolver a mano» (0141/0199) llegan al dinero del repartidor: gateway_checks suma leg_charge_refunds,
--     driver_payout_reversals, driver_payouts y leg_charges (la retención de un tramo que se quedó pendiente sin respuesta); leg_charge_refunds y
--     driver_payout_reversals ganan quién y la nota de «a mano», con las reglas de la base (driver_dinero_a_mano): solo lo que sigue en camino, con quién y
--     nota, después de que Stripe la intentó (o 23 h sin que nadie la mande) y nunca en los 10 minutos siguientes a un envío. La reversión resuelta a mano
--     deja de retener lo del pago fallido (driver_retenido).
-- (6) Las alertas del asiento del repartidor: money_alert_notes acepta 'reabierta_sola' (sin persona: la abre otra vez el servidor cuando el mismo sujeto
--     vuelve a fallar después de cerrarse sola) y leg_charges.ledger_tried_at (el último intento de la red de asentarlo: los que fallaron hace poco no tapan
--     a los demás).
-- compatible: las columnas nuevas tienen valor por defecto o son nulas (la app anterior no las manda); driver_payouts_antes sigue aceptando el semanal con
-- su monto (lo reemplaza por lo disponible de la base, que es lo que la app anterior calculaba); los estados nuevos (pagado → fallido) solo los escribe el
-- webhook; las llaves foráneas solo se exigen a filas nuevas, que la app anterior siempre ata a un tramo de delivery_legs (9w-4 en adelante).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ (1) La llave foránea del tramo ════════════════════
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'leg_charges_tramo_fk') then
    alter table leg_charges add constraint leg_charges_tramo_fk foreign key (leg_id) references delivery_legs (id) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'driver_ledger_tramo_fk') then
    alter table driver_ledger add constraint driver_ledger_tramo_fk foreign key (leg_id) references delivery_legs (id) not valid;
  end if;
end $$;

-- Lo que la llave no puede validar (cobros y asientos de un tramo que no existe): se cuentan, nunca se borran.
create or replace function dinero_tramos_huerfanos() returns table (tabla text, filas bigint) language sql stable as $$
  select 'leg_charges', count(*) from leg_charges c where not exists (select 1 from delivery_legs l where l.id = c.leg_id)
  union all
  select 'driver_ledger', count(*) from driver_ledger g where g.leg_id is not null and not exists (select 1 from delivery_legs l where l.id = g.leg_id)
$$;

do $$
declare nc bigint; nl bigint;
begin
  -- Primero se cuentan (sin una consulta abierta sobre la tabla), después se valida lo que se puede.
  select filas into nc from dinero_tramos_huerfanos() where tabla = 'leg_charges';
  select filas into nl from dinero_tramos_huerfanos() where tabla = 'driver_ledger';
  if nc = 0 then alter table leg_charges validate constraint leg_charges_tramo_fk;
  else raise notice '0278: leg_charges tiene % cobros de un tramo que no existe (pruebas viejas): la llave queda para lo nuevo, sin validar lo viejo', nc; end if;
  if nl = 0 then alter table driver_ledger validate constraint driver_ledger_tramo_fk;
  else raise notice '0278: driver_ledger tiene % asientos de un tramo que no existe (pruebas viejas): la llave queda para lo nuevo, sin validar lo viejo', nl; end if;
end $$;

-- Sin tramo no hay cobro: el cobro es de quien LLEVA el tramo (0271), sin el atajo de un tramo que no existe.
create or replace function leg_charges_dueno() returns trigger language plpgsql as $$
declare l delivery_legs; quien uuid;
begin
  if new.kind not in ('leg', 'return', 'cancel') then return new; end if;
  if not ((new.driver_user is not null and new.driver_user is distinct from old.driver_user) or (new.status = 'captured' and old.status <> 'captured')) then return new; end if;
  select * into l from delivery_legs where id = new.leg_id;
  if l.id is null then raise exception 'leg_charges: el tramo % no existe', new.leg_id; end if;
  select d.user_id into quien from delivery_drivers d where d.id = l.driver_id;
  if quien is null or new.driver_user is distinct from quien then raise exception 'leg_charges: el cobro es de quien lleva el tramo %', new.leg_id; end if;
  return new;
end $$;

-- La cancelación se cobra con el repartidor en camino (0277), también sin el atajo.
create or replace function leg_charges_cancelar_tramo() returns trigger language plpgsql as $$
declare st text;
begin
  if new.kind <> 'cancel' then return new; end if;
  select l.status into st from delivery_legs l where l.id = new.leg_id for update;
  if st is null or st not in ('accepted', 'at_pickup') then raise exception 'leg_charges: la cancelación se cobra con el repartidor en camino (%)', coalesce(st, 'sin tramo'); end if;
  return new;
end $$;

-- ════════════════════ (3) Las columnas de la llave del pago ════════════════════
alter table driver_payouts add column if not exists key_n smallint not null default 0 check (key_n between 0 and 100);
alter table driver_payouts add column if not exists key_from timestamptz;
alter table driver_payouts add column if not exists gateway_ref text check (gateway_ref ~ '^driver_payouts:[0-9]{1,18}$');
alter table leg_charges add column if not exists ledger_tried_at timestamptz;

-- ════════════════════ (2), (3) y (4) driver_payouts_antes ════════════════════
create or replace function driver_payouts_antes() returns trigger language plpgsql as $$
declare a driver_stripe_accounts; r delivery_rates; tz text; hoy integer; disp bigint;
begin
  if tg_op = 'DELETE' then raise exception 'driver_payouts: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    -- El mismo pago pedido otra vez (la misma llave, o el semanal de esa persona y semana): no es otro; la fila no se escribe.
    if exists (select 1 from driver_payouts x where x.idempotency_key = new.idempotency_key
                  or (new.kind = 'weekly' and x.kind = 'weekly' and x.user_id = new.user_id and x.week = new.week)) then return null; end if;
    if new.status <> 'created' or new.transfer_id is not null or new.payout_id is not null or new.reversal_id is not null or new.attempts <> 0 or new.sent_at is not null
       or new.key_n <> 0 or new.key_from is not null or new.gateway_ref is not null then
      raise exception 'driver_payouts: un pago nace creado, sin transferencia ni payout';
    end if;
    if not repartidor_dinero_on(new.user_id) then raise exception 'driver_payouts: el dinero de los repartidores está apagado (repartidor.dinero)'; end if;
    if new.kind = 'instant' and not flag_para('repartidor.cobrar_ahora', new.user_id) then raise exception 'driver_payouts: «Cobrar ahora» está apagado'; end if;
    select * into a from driver_stripe_accounts x where x.user_id = new.user_id;
    if a.user_id is null or a.status <> 'enabled' or not a.payouts_enabled then raise exception 'driver_payouts: % sin cuenta de pagos lista', new.user_id; end if;
    if a.payouts_paused then raise exception 'driver_payouts: los pagos de % están en pausa', new.user_id; end if;
    if new.kind = 'instant' and not a.instant_enabled then raise exception 'driver_payouts: la cuenta de % no admite pago al momento', new.user_id; end if;
    new.stripe_account_id := a.stripe_account_id; new.simulated := a.simulated; new.city_id := a.city_id;
    if new.kind = 'weekly' then new.idempotency_key := 'weekly:' || new.user_id::text || ':' || new.week; end if;
    -- El saldo de la persona, tomado: dos pagos a la vez se esperan (y el segundo ve el saldo que dejó el primero).
    perform 1 from driver_balances b where b.user_id = new.user_id for update;
    -- El MISMO pago que otro ya hizo mientras se esperaba (dos barridos del lunes, el doble toque con la misma llave): no es otro pago, ni un «no
    -- sobregira»; la fila no se escribe (como «on conflict do nothing») y quien pidió lee la que quedó.
    if exists (select 1 from driver_payouts x where x.idempotency_key = new.idempotency_key) then return null; end if;
    if new.kind = 'instant' then
      r := reparto_tarifa_vigente(a.city_id);
      if r.id is null then raise exception 'driver_payouts: sin tarifa en %', a.city_id; end if;
      if new.amount_cents < r.cashout_min_cents then raise exception 'driver_payouts: el mínimo para cobrar ahora es % centavos', r.cashout_min_cents; end if;
      new.fee_cents := driver_cobro_cargo(r, new.amount_cents);   -- la MISMA fórmula (y la MISMA lectura de la tarifa) que lee la pantalla (driver_cobro_ahora)
      select c.timezone into tz from cities c where c.id = a.city_id;
      select count(*) into hoy from driver_payouts x where x.user_id = new.user_id and x.kind = 'instant' and x.status not in ('failed', 'reversed')
         and (x.created_at at time zone coalesce(tz, 'America/New_York'))::date = (now() at time zone coalesce(tz, 'America/New_York'))::date;
      if hoy >= r.cashout_per_day then raise exception 'driver_payouts: ya cobró % veces hoy', hoy; end if;
    else
      new.fee_cents := 0;
      new.idempotency_key := 'weekly:' || new.user_id::text || ':' || new.week;
      -- 0278 (9w-12) · El monto del lunes lo pone la base, con el saldo ya tomado: lo disponible AHORA (un «Cobrar ahora» que entró mientras el servidor
      -- calculaba ya está descontado). Sin nada disponible, el semanal no se escribe (como «on conflict do nothing»).
      new.amount_cents := least(driver_disponible(new.user_id), 1000000)::integer;
      if new.amount_cents <= 0 then return null; end if;
    end if;
    disp := driver_disponible(new.user_id);
    if new.amount_cents::bigint + new.fee_cents > disp then
      raise exception 'driver_payouts: no sobregira (pide % + % y hay % disponible)', new.amount_cents, new.fee_cents, disp;
    end if;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  if (new.user_id, new.city_id, new.kind, new.week, new.amount_cents, new.fee_cents, new.stripe_account_id, new.idempotency_key, new.requested_by, new.simulated, new.created_at)
     is distinct from (old.user_id, old.city_id, old.kind, old.week, old.amount_cents, old.fee_cents, old.stripe_account_id, old.idempotency_key, old.requested_by, old.simulated, old.created_at) then
    raise exception 'driver_payouts: de un pago solo cambian su transferencia, su payout, su vuelta y su estado';
  end if;
  if (old.transfer_id is not null and new.transfer_id is distinct from old.transfer_id) or (old.payout_id is not null and new.payout_id is distinct from old.payout_id)
     or (old.reversal_id is not null and new.reversal_id is distinct from old.reversal_id) then
    raise exception 'driver_payouts: transferencia, payout y vuelta se escriben una vez';
  end if;
  if new.attempts < old.attempts then raise exception 'driver_payouts: los intentos solo crecen'; end if;
  if old.sent_at is not null and new.sent_at is distinct from old.sent_at then raise exception 'driver_payouts: la primera vez que se mandó se escribe una vez'; end if;
  -- 0278 · Su dato buscable (el tl_intencion de la metadata): una vez, el de esta fila.
  if old.gateway_ref is not null and new.gateway_ref is distinct from old.gateway_ref then raise exception 'driver_payouts: gateway_ref se anota una vez'; end if;
  if new.gateway_ref is not null and new.gateway_ref <> ('driver_payouts:' || new.id) then raise exception 'driver_payouts: gateway_ref es el de esta fila'; end if;
  -- 0278 · La llave vuelve a valer (otra llave: key_n + 1) solo en camino de salir ('created'), ya mandado, una vez por ventana: una hora después de un
  -- «no» de Stripe que se puede reintentar (sin saldo), o 23 h después (la consulta dijo que nunca llegó: lo decide el servidor con su veredicto).
  if (new.key_from, new.key_n) is distinct from (old.key_from, old.key_n) and (old.status <> 'created' or old.sent_at is null or new.key_from is null or new.key_n <> old.key_n + 1
      or not (new.key_from >= coalesce(old.key_from, old.sent_at) + interval '23 hours'
              or (coalesce(old.failure_code, '') in ('balance_insufficient', 'insufficient_funds') and new.key_from >= coalesce(old.key_from, old.sent_at) + interval '1 hour'))) then
    raise exception 'driver_payouts: la llave vuelve a valer una vez por ventana, en camino de salir y ya mandado';
  end if;
  if new.transfer_id is not null and old.transfer_id is null then new.transferred_at := now(); end if;
  if new.status <> old.status and not (
       (old.status = 'created' and new.status in ('in_transit', 'failed'))
    or (old.status = 'in_transit' and new.status in ('paid', 'failed'))
    -- 0278 · payout.failed después de paid (el banco lo devolvió días después).
    or (old.status = 'paid' and new.status = 'failed')
    or (old.status = 'failed' and new.status = 'reversed')) then
    raise exception 'driver_payouts: de % no se pasa a %', old.status, new.status;
  end if;
  if new.status = 'in_transit' and old.status <> 'in_transit' and (new.transfer_id is null or new.payout_id is null) then
    raise exception 'driver_payouts: en camino sin transferencia o sin payout';
  end if;
  if new.status = 'paid' and old.status <> 'paid' then new.paid_at := now(); end if;
  if new.status = 'failed' and old.status <> 'failed' then new.failed_at := now(); end if;
  if new.status = 'reversed' and old.status <> 'reversed' then
    -- Volvió a la plataforma: o nunca se transfirió, o la transferencia se revirtió.
    if new.transfer_id is not null and new.reversal_id is null then raise exception 'driver_payouts: vuelta sin reversión de la transferencia'; end if;
    new.reversed_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;

-- Lo que tenía su dato buscable desde 0269 (la metadata tl_intencion = 'driver_payouts:<id>' va desde el primer envío): se anota para la consulta.
update driver_payouts set gateway_ref = 'driver_payouts:' || id where sent_at is not null and gateway_ref is null;

-- ════════════════════ (4) payout.failed después de paid ════════════════════
create or replace function payouts_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'un pago al banco no se borra (estados)'; end if;
  if (new.stripe_payout_id, new.stripe_account_id, new.amount_cents, new.created_at, new.simulated) is distinct from (old.stripe_payout_id, old.stripe_account_id, old.amount_cents, old.created_at, old.simulated) then
    raise exception 'de un pago al banco solo cambian su estado, la llegada y el fallo';
  end if;
  -- 0278 · Fallido o cancelado no vuelve; pagado solo pasa a fallido (Stripe manda payout.failed días después de paid si el banco lo devuelve tarde).
  if old.status in ('failed', 'canceled') and new.status <> old.status then raise exception 'un pago al banco terminado no vuelve'; end if;
  if old.status = 'paid' and new.status not in ('paid', 'failed') then raise exception 'un pago al banco terminado no vuelve'; end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function driver_payout_desde_stripe(p_payout text) returns void language plpgsql as $$
declare s payouts;
begin
  select * into s from payouts x where x.stripe_payout_id = p_payout;
  if s.id is null then return; end if;
  update driver_payouts d set status = case when s.status = 'paid' then 'paid' else 'failed' end,
         failure_code = case when s.status = 'paid' then d.failure_code else coalesce(s.failure_code, s.status) end
   where d.payout_id = p_payout
     and ((d.status = 'in_transit' and s.status in ('paid', 'failed', 'canceled'))
          -- 0278 · El banco lo devolvió después de «llegó»: vuelve al saldo y la transferencia se revierte, como cualquier pago fallido.
          or (d.status = 'paid' and s.status in ('failed', 'canceled')));
end $$;

-- ════════════════════ (5) La consulta a la pasarela y «Resolver a mano» ════════════════════
alter table gateway_checks drop constraint if exists gateway_checks_subject_kind_check;
alter table gateway_checks add constraint gateway_checks_subject_kind_check
  check (subject_kind in ('subscription_charges', 'offsession_charges', 'event_settlements', 'hold_renewals', 'gateway_refunds', 'refunds', 'event_settlement_reversals',
                          'sponsorship_refunds', 'leg_charge_refunds', 'driver_payout_reversals', 'driver_payouts', 'leg_charges')) not valid;
alter table gateway_checks validate constraint gateway_checks_subject_kind_check;

alter table leg_charge_refunds add column if not exists manual_by uuid references users (id);
alter table leg_charge_refunds add column if not exists manual_note text check (char_length(btrim(manual_note)) between 4 and 500);
alter table driver_payout_reversals add column if not exists manual_by uuid references users (id);
alter table driver_payout_reversals add column if not exists manual_note text check (char_length(btrim(manual_note)) between 4 and 500);

-- «A mano» del dinero del repartidor (como dinero_a_mano y dinero_envio_reciente): una vez, con quién y la nota, solo lo que sigue en camino, después de que
-- Stripe la intentó (o 23 h sin que nadie la mande) y nunca en los 10 minutos siguientes a un envío (Stripe puede no mostrarla todavía).
create or replace function driver_dinero_a_mano() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.manual_at is not null or new.manual_by is not null or new.manual_note is not null then raise exception 'dinero_a_mano: nace sin resolver a mano'; end if;
    return new;
  end if;
  if old.manual_at is not null and (new.manual_at, new.manual_by, new.manual_note) is distinct from (old.manual_at, old.manual_by, old.manual_note) then
    raise exception 'dinero_a_mano: ya se resolvió a mano (no se cambia)';
  end if;
  if old.manual_at is null and (new.manual_by, new.manual_note) is distinct from (old.manual_by, old.manual_note) and new.manual_at is null then
    raise exception 'dinero_a_mano: quién y la nota van con «a mano»';
  end if;
  if new.manual_at is not null and old.manual_at is null then
    if old.status <> 'pending' then raise exception 'dinero_a_mano: solo lo que sigue pendiente se resuelve a mano'; end if;
    if new.manual_by is null or new.manual_note is null then raise exception 'dinero_a_mano: falta quién y la nota'; end if;
    if old.attempts < 1 and coalesce(old.sent_at, old.created_at) > now() - interval '23 hours' then
      raise exception 'dinero_a_mano: primero Stripe tiene que haberla intentado (o pasar 23 h sin que nadie la mande)';
    end if;
    if old.last_sent_at > now() - interval '10 minutes' then
      raise exception 'dinero_a_mano_reciente: se mandó a Stripe hace menos de 10 minutos; espera y vuelve a intentarlo (Stripe puede no mostrarla todavía)';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists leg_charge_refunds_a_mano on leg_charge_refunds;
create trigger leg_charge_refunds_a_mano before insert or update on leg_charge_refunds for each row execute function driver_dinero_a_mano();
drop trigger if exists driver_payout_reversals_a_mano on driver_payout_reversals;
create trigger driver_payout_reversals_a_mano before insert or update on driver_payout_reversals for each row execute function driver_dinero_a_mano();

-- La reversión resuelta a mano (el dinero volvió por fuera de Stripe, con su nota): lo del pago fallido deja de retenerse.
create or replace function driver_retenido(u uuid) returns bigint language sql stable as $$
  select coalesce((select sum(l.amount_cents) from driver_ledger l
                    where l.user_id = u and l.charge_id is not null
                      and exists (select 1 from disputes d where d.leg_charge_id = l.charge_id and d.status in ('needs_response', 'under_review'))), 0)
       + coalesce((select sum(p.amount_cents) from driver_payouts p
                    where p.user_id = u and p.status = 'failed' and p.transfer_id is not null and p.reversal_id is null
                      and not exists (select 1 from driver_payout_reversals v where v.payout_id = p.id and v.manual_at is not null)), 0)
$$;

-- ════════════════════ (6) Las alertas del asiento ════════════════════
alter table money_alert_notes drop constraint if exists money_alert_notes_action_check;
alter table money_alert_notes add constraint money_alert_notes_action_check check (action in ('me_hago_cargo', 'resuelta', 'resuelta_a_mano', 'reabierta', 'resuelta_sola', 'reabierta_sola')) not valid;
alter table money_alert_notes validate constraint money_alert_notes_action_check;
alter table money_alert_notes drop constraint if exists money_alert_notes_quien;
alter table money_alert_notes add constraint money_alert_notes_quien check ((staff_id is null) = (action in ('resuelta_sola', 'reabierta_sola'))) not valid;
alter table money_alert_notes validate constraint money_alert_notes_quien;

-- Los índices de lo que el barrido busca: los pagos «creados» por su ventana, y los asientos por su último intento.
create index if not exists driver_payouts_por_consultar on driver_payouts ((coalesce(key_from, sent_at))) where status = 'created' and sent_at is not null;
create index if not exists leg_charges_sin_respuesta on leg_charges (updated_at, id) where status = 'pending' and pi is null and failure_code is not null;

commit;
