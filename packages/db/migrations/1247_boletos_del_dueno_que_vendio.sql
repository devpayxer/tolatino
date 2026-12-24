-- 1247 · S-72 (24 dic) · Cada boleto es de quien era el dueño al VENDERSE. Una fecha con ventas de dos dueños tiene dos liquidaciones: cada una a la cuenta de quien vendió, con sus
-- devoluciones, sus disputas y su deuda. Va encima de la 1144 (que lo decidía por cuándo terminó la fecha) y usa la regla única de la 1147 (negocio_dueno_al).
-- El tramo: el último cambio de dueño del negocio cuando se vendió (business_owner_changes.id), o 0. Ese historial es solo inserción, así que el tramo de una venta no cambia nunca.
-- compatible: columnas nuevas con valor por defecto; las evt_liq_… que ya existían conservan su firma y dan la fecha entera, y las de un tramo tienen nombre propio (evt_tramo_…). Lo
-- único que el código anterior pierde es crear liquidaciones (su on conflict pide el índice de una por fecha): esa tarea falla, no mueve dinero y se repite. Se puede correr dos veces.
begin;
set local lock_timeout = '5s'; set local statement_timeout = '2min';
set local check_function_bodies = off; -- la forma de antes llama a la nueva, que se escribe después

create or replace function evt_tramo(p_negocio text, p_at timestamptz) returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select o.id from business_owner_changes o where o.business_id = p_negocio and o.at <= p_at order by o.at desc, o.id desc limit 1), 0)
$$;
-- De quién es un tramo: lo dice negocio_dueno_al (1147) en el momento en que empezó.
create or replace function evt_tramo_dueno(p_negocio text, p_tramo bigint) returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select negocio_dueno_al(p_negocio, coalesce((select o.at from business_owner_changes o where o.id = p_tramo and o.business_id = p_negocio), '-infinity'::timestamptz))
$$;

-- La 1144 y esta suben juntas: no puede haber una fecha ya pagada con ventas hechas después de un cambio de dueño. Si la hubiera, se para aquí (solo la primera vez) y se mira antes: seguir la partiría mal.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'event_settlements' and column_name = 'tramo')
     and exists (select 1 from event_settlements s join operations o on o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = s.event_date_id join payments p on p.operation_id = o.id and p.transfer_group is not null
                  where s.status in ('paying', 'paid', 'reversed') and exists (select 1 from business_owner_changes h where h.business_id = o.business_id and h.at <= o.sent_at)) then
    raise exception '1247: hay una fecha ya pagada con ventas hechas después de un cambio de dueño: mírala antes de seguir (partirla podría pagarla otra vez)';
  end if;
end $$;
alter table event_settlements add column if not exists tramo bigint not null default 0;
alter table event_settlements add column if not exists cleared_nuevo boolean not null default false;
comment on column event_settlements.tramo is 'De qué dueño son las ventas de esta liquidación: el último cambio de dueño (business_owner_changes.id) cuando se vendieron, o 0. No cambia.';
comment on column event_settlements.cleared_nuevo is 'Finanzas soltó esta liquidación de un organizador nuevo: los siguientes eventos de ESE dueño no se retienen por nuevo.';
create unique index if not exists event_settlements_fecha_tramo on event_settlements (event_date_id, tramo);
alter table event_settlements drop constraint if exists event_settlements_event_date_id_key;
alter table event_settlements drop constraint if exists event_settlements_idem_key_check;
alter table event_settlements add constraint event_settlements_idem_key_check check (idem_key ~ '^evt-liq-[0-9]{1,18}(-[0-9]{1,18})?$') not valid;

-- (1) El libro de una fecha, entera o de un tramo. Cada orden cae en un tramo y solo en uno: la suma de los tramos es la fecha.
create or replace function evt_liq_calc(fid bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,
                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int) language sql stable security definer set search_path = public, pg_temp as $$
  select * from evt_tramo_calc(fid, null::bigint)
$$;
create or replace function evt_tramo_calc(fid bigint, p_tramo bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,
                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int) language sql stable security definer set search_path = public, pg_temp as $$
  with p as (
    select p.id, p.amount_cents as amt, p.fee_cents as fc, p.status, o.id as op
      from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group is not null
     where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = fid and (p_tramo is null or evt_tramo(o.business_id, o.sent_at) = p_tramo)
  ), x as (
    select p.amt, p.fc,
           coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and (r.status in ('pending', 'done') or (r.status = 'failed' and r.outside_at is not null))), 0) as dev,
           coalesce((select sum(l.fee_waived_cents) from ticket_refund_lines l join refunds r on r.id = l.refund_id
                      where l.operation_id = p.op and r.status in ('pending', 'done')), 0)
           + coalesce((select sum(l.fee_waived_cents) from ticket_refund_lines l join refunds r on r.id = l.refund_id
                      where l.operation_id = p.op and r.status = 'failed'
                        and (r.outside_at is not null
                             or exists (select 1 from refunds y where y.lines_of = r.id and (y.status in ('pending', 'done') or (y.status = 'failed' and y.outside_at is not null))))), 0) as waived,
           coalesce((select sum(d.amount_cents) from disputes d where d.payment_id = p.id and d.status in ('lost', 'accepted')), 0) as lost
      from p where p.status in ('captured', 'partially_refunded', 'refunded')
  ), y as (
    select amt, dev, least(lost, greatest(0, amt - dev)) as lost2,
           case when lost > 0 then 0 else least(greatest(0, fc - waived), greatest(0, amt - dev)) end as fee2
      from x
  )
  select coalesce(sum(amt), 0)::int, coalesce(sum(fee2), 0)::int, coalesce(sum(dev), 0)::int, coalesce(sum(lost2), 0)::int,
         coalesce(sum(greatest(0, amt - dev - lost2 - fee2)), 0)::int,
         (select count(*)::int from disputes d join p on p.id = d.payment_id where d.status in ('needs_response', 'under_review')),
         (select count(*)::int from refunds r join p on p.id = r.payment_id where r.status = 'pending'),
         (select count(*)::int from p where p.status = 'held'),
         (select count(*)::int from tickets t join operations o on o.id = t.operation_id join event_dates d on d.id = t.event_date_id join events e on e.id = d.event_id
           where t.event_date_id = fid and t.kind = 'paid' and t.status in ('valid', 'used') and (d.status = 'cancelled' or e.status = 'cancelled') and (p_tramo is null or evt_tramo(o.business_id, o.sent_at) = p_tramo))
    from y
$$;
create or replace function evt_liq_otro_lado(fid bigint, cuenta text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select evt_tramo_otro_lado(fid, cuenta, null::bigint)
$$;
create or replace function evt_tramo_otro_lado(fid bigint, cuenta text, p_tramo bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select cuenta is not null and exists (
    select 1 from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group is not null
     where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = fid and p.status in ('captured', 'partially_refunded', 'refunded') and (p_tramo is null or evt_tramo(o.business_id, o.sent_at) = p_tramo)
       and (left(p.stripe_payment_intent, 7) = 'pi_sim_') <> (left(cuenta, 9) = 'acct_sim_'))
$$;
create or replace function evt_liq_fallidas(fid bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select evt_tramo_fallidas(fid, null::bigint)
$$;
create or replace function evt_tramo_fallidas(fid bigint, p_tramo bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int
    from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group is not null join refunds r on r.payment_id = p.id
   where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = fid and r.status = 'failed' and evt_liq_fallida_abierta(r.id) and (p_tramo is null or evt_tramo(o.business_id, o.sent_at) = p_tramo)
$$;

-- (2) La cuenta de quien vendió: la viva si es suya; si no, la que tuvo en este negocio. Sin cuenta, espera: nunca va a la de otro dueño.
create or replace function evt_tramo_cuenta(fid bigint, p_tramo bigint) returns table (stripe_account_id text, payouts_enabled boolean, payouts_paused boolean) language sql stable security definer set search_path = public, pg_temp as $$
  with d as (select e.business_id as biz, evt_tramo_dueno(e.business_id, p_tramo) as uid from event_dates x join events e on e.id = x.event_id where x.id = fid),
       k as (select a.stripe_account_id, a.payouts_enabled, a.payouts_paused, 0 as n, a.created_at as t from d join stripe_accounts a on a.business_id = d.biz
              where cuenta_que_queda(a.owner_user_id) = d.uid or not exists (select 1 from business_owner_changes o where o.business_id = d.biz)
             union all
             select p.stripe_account_id, p.payouts_enabled, p.payouts_paused, 1, p.until_at from d join stripe_accounts_past p on p.business_id = d.biz and cuenta_que_queda(p.owner_user_id) = d.uid where p.restored_at is null)
  select k.stripe_account_id, k.payouts_enabled, k.payouts_paused from k order by k.n, k.t desc limit 1
$$;
-- ¿Lo vendido en este tramo es del dueño de hoy? El panel solo enseña eso; el equipo, todo.
create or replace function evt_tramo_de_hoy(p_negocio text, p_tramo bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_tramo is null or not exists (select 1 from business_owner_changes o where o.business_id = p_negocio)
      or coalesce(evt_tramo_dueno(p_negocio, p_tramo) = (select cuenta_que_queda(b.owner_user_id) from businesses b where b.id = p_negocio), false)
$$;

-- De quién es el dinero de UNA orden de boletos y si es del dueño de hoy (sin fila si no es de boletos): para los avisos y para que nadie del equipo decida lo que vendió.
create or replace function evt_venta_dueno(p_op bigint) returns table (hoy boolean, uid uuid) language sql stable security definer set search_path = public, pg_temp as $$
  select evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at)), evt_tramo_dueno(o.business_id, evt_tramo(o.business_id, o.sent_at)) from operations o where o.id = p_op and o.kind = 'tickets'
$$;

-- (3) Lo que debe un organizador es de SU cuenta, calculado con SUS ventas: el nuevo no paga lo del anterior, ni al revés.
create or replace function evt_liq_deuda_de(biz text, acct text, sin bigint default null) returns integer language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(0,
    coalesce((select sum(s.base_cents - (evt_tramo_calc(s.event_date_id, s.tramo)).base) - sum(s.carry_cents) from event_settlements s where s.business_id = biz and s.destination = acct and s.status in ('paying', 'paid', 'reversed') and s.id is distinct from sin), 0)
    - coalesce((select sum(r.amount_cents) from event_settlement_reversals r join event_settlements s on s.id = r.settlement_id where r.business_id = biz and s.destination = acct), 0))::int
$$;

-- (4) El organizador nuevo se mira por dueño: ni la confianza ni los pagos de uno valen para el otro. El tope sigue siendo el bruto de todo el evento (partirlo entre dos no lo baja).
create or replace function evt_liq_retener_nuevo(eid bigint, biz text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select evt_tramo_retener_nuevo(eid, biz, evt_tramo(biz, now()))
$$;
create or replace function evt_tramo_retener_nuevo(eid bigint, biz text, p_tramo bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  with k as (select evt_tramo_dueno(biz, p_tramo) as uid)
  select not exists (select 1 from event_organizers o, k where o.business_id = biz and o.payout_cleared_at is not null and negocio_dueno_al(biz, o.payout_cleared_at) is not distinct from k.uid)
     and not exists (select 1 from event_settlements s, k where s.business_id = biz and s.cleared_nuevo and evt_tramo_dueno(biz, s.tramo) is not distinct from k.uid)
     and not exists (select 1 from event_settlements s, k where s.business_id = biz and s.event_id <> eid and s.status in ('paying', 'paid', 'reversed') and s.net_cents > 0 and evt_tramo_dueno(biz, s.tramo) is not distinct from k.uid)
     and coalesce((select sum(p.amount_cents) from payments p where p.transfer_group = 'evt-' || eid and p.status in ('captured', 'partially_refunded', 'refunded')), 0) > cfg_int('evt_retener_nuevo_cents')
$$;

create or replace function event_settlements_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare d event_dates; e events; tz text; k record; a record; deuda int;
begin
  if tg_op = 'DELETE' then raise exception 'una liquidación no se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    select * into d from event_dates where id = new.event_date_id;
    if not found then raise exception 'esa fecha no existe'; end if;
    select * into e from events where id = d.event_id;
    select timezone into tz from cities where id = d.city_id;
    new.event_id := d.event_id; new.business_id := e.business_id; new.city_id := d.city_id;
    new.pay_on := evt_pago_dia(evt_noche_de(d.ends_at, tz));
    -- 1247 · El tramo es de este negocio (0: hasta su primer cambio de dueño) y va en la llave de la transferencia: dos dueños de una fecha nunca comparten llave.
    new.tramo := coalesce(new.tramo, 0);
    if new.tramo <> 0 and not exists (select 1 from business_owner_changes o where o.id = new.tramo and o.business_id = new.business_id) then raise exception 'evt_liq_tramo: ese cambio de dueño no es de este negocio'; end if;
    new.idem_key := 'evt-liq-' || new.event_date_id || case when new.tramo = 0 then '' else '-' || new.tramo end; new.cleared_nuevo := false;
    new.status := 'pending'; new.hold_kind := null; new.hold_note := null; new.held_at := null; new.held_by := null;
    new.released_at := null; new.released_by := null; new.release_note := null;
    new.gross_cents := 0; new.fee_cents := 0; new.refunded_cents := 0; new.disputed_cents := 0; new.base_cents := 0; new.carry_cents := 0; new.net_cents := 0;
    new.destination := null; new.transfer_id := null; new.attempts := 0; new.last_error := null; new.paying_at := null; new.paid_at := null;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  if (new.event_date_id, new.tramo, new.event_id, new.business_id, new.city_id, new.idem_key, new.created_at) is distinct from (old.event_date_id, old.tramo, old.event_id, old.business_id, old.city_id, old.idem_key, old.created_at) then
    raise exception 'de una liquidación no cambia de qué fecha es';
  end if;
  new.updated_at := now();
  -- 0318 · En camino SIN haberse mandado nunca (sent_at y transferencia nulos) y con cobros del otro lado que la cuenta que recibe: vuelve a retenida por
  -- «modo» (lib/evt-liquidacion › pagarUna, en su transacción con su auditoría). Lo calculado se suelta: se calcula otra vez al volver a pagarse.
  if old.status = 'paying' and new.status = 'held' and new.hold_kind = 'modo' then
    if old.sent_at is not null or old.transfer_id is not null then raise exception 'evt_liq_estado: una liquidación ya mandada no vuelve a retenida'; end if;
    if not evt_tramo_otro_lado(old.event_date_id, old.destination, old.tramo) then raise exception 'evt_liq_estado: solo vuelve a retenida si sus cobros son del otro lado que la cuenta'; end if;
    new.gross_cents := 0; new.fee_cents := 0; new.refunded_cents := 0; new.disputed_cents := 0; new.base_cents := 0; new.carry_cents := 0; new.net_cents := 0;
    new.destination := null; new.paying_at := null; new.paid_at := null; new.transfer_id := null; new.pay_on := old.pay_on;
    new.held_at := now(); new.held_by := null;
    return new;
  end if;
  -- Ya en camino o pagada: lo calculado no cambia (los reintentos van con la misma llave y el mismo monto).
  if old.status in ('paying', 'paid', 'reversed') then
    if (new.gross_cents, new.fee_cents, new.refunded_cents, new.disputed_cents, new.base_cents, new.carry_cents, new.net_cents, new.destination, new.pay_on, new.paying_at)
       is distinct from (old.gross_cents, old.fee_cents, old.refunded_cents, old.disputed_cents, old.base_cents, old.carry_cents, old.net_cents, old.destination, old.pay_on, old.paying_at) then
      raise exception 'evt_liq_fija: lo que se transfiere ya quedó fijo';
    end if;
    if old.transfer_id is not null and new.transfer_id is distinct from old.transfer_id then raise exception 'evt_liq_fija: la transferencia ya quedó'; end if;
    if new.status is distinct from old.status and not ((old.status = 'paying' and new.status = 'paid') or (old.status = 'paid' and new.status = 'reversed')) then
      raise exception 'evt_liq_estado: % no pasa a %', old.status, new.status;
    end if;
    return new;
  end if;
  -- Pendiente o retenida: solo cambia el estado (y su motivo); los montos se escriben al pagar.
  if new.status is distinct from old.status and not ((old.status = 'pending' and new.status in ('held', 'paying')) or (old.status = 'held' and new.status = 'pending')) then
    raise exception 'evt_liq_estado: % no pasa a %', old.status, new.status;
  end if;
  if new.status <> 'paying' then
    new.gross_cents := old.gross_cents; new.fee_cents := old.fee_cents; new.refunded_cents := old.refunded_cents; new.disputed_cents := old.disputed_cents;
    new.base_cents := old.base_cents; new.carry_cents := old.carry_cents; new.net_cents := old.net_cents; new.destination := old.destination; new.pay_on := old.pay_on;
    new.paying_at := null; new.paid_at := null; new.transfer_id := null;
    return new;
  end if;
  -- → 'paying': todo lo que la regla pide, en la base.
  select * into d from event_dates where id = new.event_date_id;
  select * into e from events where id = d.event_id;
  select timezone into tz from cities where id = d.city_id;
  new.pay_on := old.pay_on;
  if d.ends_at > now() then raise exception 'evt_liq_antes: la fecha todavía no termina'; end if;
  if (now() at time zone tz)::date < old.pay_on then raise exception 'evt_liq_antes: se paga el % (el día de pago después de la fecha)', old.pay_on; end if;
  select * into k from evt_tramo_calc(new.event_date_id, new.tramo);
  if k.abiertas > 0 then raise exception 'evt_liq_disputa: hay una disputa abierta en esta fecha'; end if;
  if k.pendientes > 0 then raise exception 'evt_liq_devolucion: hay devoluciones pendientes en esta fecha'; end if;
  if k.retenidos > 0 then raise exception 'evt_liq_cobro: hay cobros a medias en esta fecha'; end if;
  if k.vivos_cx > 0 then raise exception 'evt_liq_cancelada: la fecha se canceló y todavía hay boletos sin devolver'; end if;
  if evt_tramo_retener_nuevo(new.event_id, new.business_id, new.tramo) then raise exception 'evt_liq_nuevo: primer evento de un organizador nuevo sobre el tope: lo revisa Confianza'; end if;
  -- 1247 · La cuenta de quien era el dueño cuando se vendieron estos boletos.
  select * into a from evt_tramo_cuenta(new.event_date_id, new.tramo);
  if not found or a.stripe_account_id is null or not a.payouts_enabled or a.payouts_paused then raise exception 'evt_liq_cuenta: la cuenta de cobro no recibe pagos'; end if;
  if evt_tramo_otro_lado(new.event_date_id, a.stripe_account_id, new.tramo) then raise exception 'evt_liq_modo: los cobros de esta fecha son del otro lado que la cuenta de cobro'; end if;
  -- El candado de las liquidaciones del negocio: dos a la vez no descuentan la misma deuda.
  perform pg_advisory_xact_lock(hashtext('evt-liq:' || new.business_id));
  deuda := evt_liq_deuda_de(new.business_id, a.stripe_account_id, new.id);
  new.gross_cents := k.gross; new.fee_cents := k.fee; new.refunded_cents := k.refunded; new.disputed_cents := k.disputed; new.base_cents := k.base;
  new.carry_cents := least(k.base, deuda); new.net_cents := k.base - least(k.base, deuda);
  new.destination := a.stripe_account_id; new.paying_at := now(); new.hold_kind := null; new.hold_note := null; new.transfer_id := null; new.paid_at := null;
  return new;
end $$;

create or replace function event_settlements_fallidas() returns trigger language plpgsql as $$
begin
  if new.status = 'paying' and old.status is distinct from 'paying' and evt_tramo_fallidas(new.event_date_id, new.tramo) > 0 then
    raise exception 'evt_liq_fallida: una devolución de boletos de esta fecha falló y nadie la resolvió (devolver otra vez o devuelta por fuera)';
  end if;
  return new;
end $$;

-- (5) Lo del dueño anterior se lo decimos a esa persona, no a quien lleva el negocio hoy.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('evt_pago_antes', 'biz', null, false, 'nunca', true, '{"es":"Te pagamos los boletos que vendiste","en":"We paid you for the tickets you sold"}',
   '{"es":"{evento} ({cuando}): {monto} van a tu banco. Son los boletos que se vendieron cuando {negocio} era tuyo.","en":"{evento} ({cuando}): {monto} is on its way to your bank. These tickets were sold while {negocio} was yours."}'),
  ('evt_pago_retenido_antes', 'biz', null, false, 'nunca', true, '{"es":"Retuvimos el pago de boletos que vendiste","en":"We held the payout for tickets you sold"}',
   '{"es":"{evento} ({cuando}), de cuando {negocio} era tuyo: el pago queda retenido. {motivo} No se pierde nada: sale cuando se resuelva.","en":"{evento} ({cuando}), from when {negocio} was yours: the payout is held. {motivo} Nothing is lost: it goes out once resolved."}')
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('evt_cancelado_antes', 'biz', null, false, 'nunca', true, '{"es":"Se canceló un evento con boletos que vendiste","en":"An event with tickets you sold was cancelled"}',
   '{"es":"{negocio} canceló {evento}. A quienes compraron cuando el negocio era tuyo les devolvemos {monto}: sale de lo que vendiste en ese evento. Si algo no cuadra, escríbele a Soporte.","en":"{negocio} cancelled {evento}. We refund {monto} to those who bought while the business was yours: it comes out of what you sold for that event. If something looks wrong, write to Support."}'),
  ('evt_movido_antes', 'biz', null, false, 'nunca', true, '{"es":"Cambió la fecha de un evento con boletos que vendiste","en":"An event with tickets you sold changed its date"}',
   '{"es":"{negocio} movió {evento} de {antes} a {cuando}. Tu pago sale después de la nueva fecha. Si alguien que compró cuando el negocio era tuyo pide su dinero, sale de ese pago.","en":"{negocio} moved {evento} from {antes} to {cuando}. Your payout goes out after the new date. If someone who bought while the business was yours asks for a refund, it comes out of that payout."}'),
  ('biz_dispute_antes', 'biz', null, false, 'nunca', true, '{"es":"Disputaron un boleto que vendiste","en":"A ticket you sold was disputed"}',
   '{"es":"Un comprador disputó con su banco la orden #{num} ({monto}), de cuando {negocio} era tuyo. To’Latino responde con la evidencia; te avisamos el resultado.","en":"A buyer disputed order #{num} ({monto}) with their bank, from when {negocio} was yours. To’Latino responds with the evidence; we will tell you the result."}'),
  ('biz_dispute_end_antes', 'biz', null, false, 'nunca', true, '{"es":"Resultado de la disputa","en":"Dispute result"}',
   '{"es":"Orden #{num}, de cuando {negocio} era tuyo: {resultado}.","en":"Order #{num}, from when {negocio} was yours: {resultado}."}')
on conflict (key) do nothing;

revoke execute on function event_settlements_antes(), event_settlements_fallidas() from public;
revoke execute on function evt_tramo(text, timestamptz), evt_tramo_dueno(text, bigint), evt_liq_calc(bigint), evt_tramo_calc(bigint, bigint), evt_liq_otro_lado(bigint, text), evt_tramo_otro_lado(bigint, text, bigint), evt_liq_fallidas(bigint), evt_tramo_fallidas(bigint, bigint),
  evt_tramo_cuenta(bigint, bigint), evt_venta_dueno(bigint), evt_tramo_de_hoy(text, bigint), evt_liq_deuda_de(text, text, bigint), evt_liq_retener_nuevo(bigint, text), evt_tramo_retener_nuevo(bigint, text, bigint) from public;
grant execute on function evt_tramo(text, timestamptz), evt_tramo_dueno(text, bigint), evt_liq_calc(bigint), evt_tramo_calc(bigint, bigint), evt_liq_otro_lado(bigint, text), evt_tramo_otro_lado(bigint, text, bigint), evt_liq_fallidas(bigint), evt_tramo_fallidas(bigint, bigint),
  evt_tramo_cuenta(bigint, bigint), evt_venta_dueno(bigint), evt_tramo_de_hoy(text, bigint), evt_liq_deuda_de(text, text, bigint), evt_liq_retener_nuevo(bigint, text), evt_tramo_retener_nuevo(bigint, text, bigint) to tolatino_app;
select tolatino_privilegios();
commit;
