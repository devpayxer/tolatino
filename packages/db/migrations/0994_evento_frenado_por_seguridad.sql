-- 0994 · 23 dic (decisiones IS e IY) · Seguridad · S-46 · Un evento que el equipo oculta por seguridad se cancela y se devuelve en el mismo acto, y los pagos de eventos de
-- ese organizador quedan congelados hasta que el equipo los suelte con un motivo.
--   · event_organizers.pay_frozen_*: desde cuándo, quién y por qué. Mientras esté, ninguna liquidación suya pasa a 'paying' (lo impide la base, no solo el barrido).
--   · event_settlements.hold_kind admite 'seguridad': lo que ven el equipo y el organizador.
--   · event_settlements_antes: una en camino que nunca se mandó vuelve a retenida si se congela. Lo demás, igual que hoy (0318, 0322 y 0396).
--   · evt_liq_calc: los boletos vivos que frenan un pago son los de una FECHA cancelada. Cancelar un evento cancela sus fechas por delante; las que ya pasaron o ya
--     empezaron conservan sus boletos y se liquidan como cualquier otra. Lo demás, igual que la 0266.
--   · puerta_puede: la fecha que ya empezó sigue con su puerta aunque se cancele el resto del evento (una fecha cancelada no abre). Lo demás, igual.
--   · Avisos al negocio: evento oculto por seguridad, marca quitada a un evento ya cancelado, y pagos sueltos.
--
-- compatible: columnas nuevas y vacías, un valor más en un check, funciones con la misma firma. Repetible.
-- Vuelta atrás: quitar el disparador event_settlements_congelados y volver a crear evt_liq_calc y puerta_puede como estaban.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table event_organizers add column if not exists pay_frozen_at timestamptz;
alter table event_organizers add column if not exists pay_frozen_by uuid references users(id);
alter table event_organizers add column if not exists pay_frozen_reason text;

alter table event_settlements drop constraint if exists event_settlements_hold_kind_check;
alter table event_settlements add constraint event_settlements_hold_kind_check
  check (hold_kind in ('disputa', 'nuevo', 'admin', 'cuenta', 'devolucion', 'modo', 'seguridad')) not valid;

-- «for share»: si el equipo está congelando en ese momento, el pago espera y lee la fila ya congelada.
create or replace function event_settlements_congelados() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare f timestamptz;
begin
  if new.status = 'paying' and old.status is distinct from 'paying' then
    select o.pay_frozen_at into f from event_organizers o where o.business_id = new.business_id for share;
    if f is not null then
      raise exception 'evt_liq_congelada: los pagos de eventos de este negocio están congelados hasta que el equipo los suelte';
    end if;
  end if;
  return new;
end $$;
-- Lo mismo para leerlo (barrido, panel y equipo).
create or replace function evt_liq_congelado(biz text) returns boolean language sql stable set search_path = public, pg_temp as $$
  select exists (select 1 from event_organizers o where o.business_id = biz and o.pay_frozen_at is not null)
$$;
-- El texto vigente (0318, con el día de pago de 0322 y la noche de 0396): igual, más la vuelta a retenida por seguridad de una que nunca se mandó.
create or replace function event_settlements_antes() returns trigger language plpgsql as $$
declare d event_dates; e events; tz text; k record; a stripe_accounts; deuda int;
begin
  if tg_op = 'DELETE' then raise exception 'una liquidación no se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    select * into d from event_dates where id = new.event_date_id;
    if not found then raise exception 'esa fecha no existe'; end if;
    select * into e from events where id = d.event_id;
    select timezone into tz from cities where id = d.city_id;
    new.event_id := d.event_id; new.business_id := e.business_id; new.city_id := d.city_id;
    new.pay_on := evt_pago_dia(evt_noche_de(d.ends_at, tz));
    new.idem_key := 'evt-liq-' || new.event_date_id;
    new.status := 'pending'; new.hold_kind := null; new.hold_note := null; new.held_at := null; new.held_by := null;
    new.released_at := null; new.released_by := null; new.release_note := null;
    new.gross_cents := 0; new.fee_cents := 0; new.refunded_cents := 0; new.disputed_cents := 0; new.base_cents := 0; new.carry_cents := 0; new.net_cents := 0;
    new.destination := null; new.transfer_id := null; new.attempts := 0; new.last_error := null; new.paying_at := null; new.paid_at := null;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  if (new.event_date_id, new.event_id, new.business_id, new.city_id, new.idem_key, new.created_at) is distinct from (old.event_date_id, old.event_id, old.business_id, old.city_id, old.idem_key, old.created_at) then
    raise exception 'de una liquidación no cambia de qué fecha es';
  end if;
  new.updated_at := now();
  -- 0318 · En camino SIN haberse mandado nunca (sent_at y transferencia nulos) y con cobros del otro lado que la cuenta que recibe: vuelve a retenida por
  -- «modo» (lib/evt-liquidacion › pagarUna, en su transacción con su auditoría). Lo calculado se suelta: se calcula otra vez al volver a pagarse.
  -- 0994 · Lo mismo si los pagos del organizador se congelaron por seguridad después de quedar en camino y antes de mandarse.
  if old.status = 'paying' and new.status = 'held' and new.hold_kind = 'seguridad' then
    if old.sent_at is not null or old.transfer_id is not null then raise exception 'evt_liq_estado: una liquidación ya mandada no vuelve a retenida'; end if;
    if not evt_liq_congelado(old.business_id) then raise exception 'evt_liq_estado: solo vuelve a retenida si los pagos del organizador están congelados'; end if;
    new.gross_cents := 0; new.fee_cents := 0; new.refunded_cents := 0; new.disputed_cents := 0; new.base_cents := 0; new.carry_cents := 0; new.net_cents := 0;
    new.destination := null; new.paying_at := null; new.paid_at := null; new.transfer_id := null; new.pay_on := old.pay_on;
    new.held_at := now(); new.held_by := null;
    return new;
  end if;
  if old.status = 'paying' and new.status = 'held' and new.hold_kind = 'modo' then
    if old.sent_at is not null or old.transfer_id is not null then raise exception 'evt_liq_estado: una liquidación ya mandada no vuelve a retenida'; end if;
    if not evt_liq_otro_lado(old.event_date_id, old.destination) then raise exception 'evt_liq_estado: solo vuelve a retenida si sus cobros son del otro lado que la cuenta'; end if;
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
  select * into k from evt_liq_calc(new.event_date_id);
  if k.abiertas > 0 then raise exception 'evt_liq_disputa: hay una disputa abierta en esta fecha'; end if;
  if k.pendientes > 0 then raise exception 'evt_liq_devolucion: hay devoluciones pendientes en esta fecha'; end if;
  if k.retenidos > 0 then raise exception 'evt_liq_cobro: hay cobros a medias en esta fecha'; end if;
  if k.vivos_cx > 0 then raise exception 'evt_liq_cancelada: la fecha se canceló y todavía hay boletos sin devolver'; end if;
  if evt_liq_retener_nuevo(new.event_id, new.business_id) then raise exception 'evt_liq_nuevo: primer evento de un organizador nuevo sobre el tope: lo revisa Confianza'; end if;
  select * into a from stripe_accounts where business_id = new.business_id;
  if not found or a.stripe_account_id is null or not a.payouts_enabled or a.payouts_paused then raise exception 'evt_liq_cuenta: la cuenta de cobro no recibe pagos'; end if;
  -- 0318 · Nunca a 'paying' con cobros de boletos del otro lado que la cuenta que recibe (simulados hacia una cuenta de Stripe, o al revés).
  if evt_liq_otro_lado(new.event_date_id, a.stripe_account_id) then raise exception 'evt_liq_modo: los cobros de esta fecha son del otro lado que la cuenta de cobro'; end if;
  -- El candado de las liquidaciones del negocio: dos a la vez no descuentan la misma deuda.
  perform pg_advisory_xact_lock(hashtext('evt-liq:' || new.business_id));
  deuda := evt_liq_deuda(new.business_id, new.id);
  new.gross_cents := k.gross; new.fee_cents := k.fee; new.refunded_cents := k.refunded; new.disputed_cents := k.disputed; new.base_cents := k.base;
  new.carry_cents := least(k.base, deuda); new.net_cents := k.base - least(k.base, deuda);
  new.destination := a.stripe_account_id; new.paying_at := now(); new.hold_kind := null; new.hold_note := null; new.transfer_id := null; new.paid_at := null;
  return new;
end 
$$;
alter function event_settlements_antes() security definer set search_path = public, pg_temp;
revoke execute on function event_settlements_antes() from public;
drop trigger if exists event_settlements_congelados on event_settlements;
create trigger event_settlements_congelados before update on event_settlements for each row execute function event_settlements_congelados();

create or replace function evt_liq_calc(fid bigint, out gross int, out fee int, out refunded int, out disputed int, out base int,
                                        out abiertas int, out pendientes int, out retenidos int, out vivos_cx int)
 RETURNS record
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $$
  with p as (
    select p.id, p.amount_cents as amt, p.fee_cents as fc, p.status, o.id as op
      from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group is not null
     where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = fid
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
         (select count(*)::int from tickets t join event_dates d on d.id = t.event_date_id join events e on e.id = d.event_id
           where t.event_date_id = fid and t.kind = 'paid' and t.status in ('valid', 'used') and d.status = 'cancelled')
    from y
$$;

create or replace function puerta_puede(fid bigint, uid uuid, staff bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $$
  select exists (
    select 1 from event_dates d join events e on e.id = d.event_id
     where d.id = fid and puerta_sigue(d.id) and e.status in ('live', 'paused', 'done', 'cancelled') and d.status in ('scheduled', 'done')
       and now() between d.doors_at - make_interval(hours => cfg_int('puerta_ventana_h')) and d.ends_at + make_interval(hours => cfg_int('puerta_ventana_h'))
       and case when staff is not null then exists (select 1 from door_staff f where f.id = staff and f.user_id = uid and f.status = 'active' and f.business_id = e.business_id
                                                     and (f.scope = 'all' or e.id = any(f.event_ids)))
                else exists (select 1 from business_members m where m.business_id = e.business_id and m.user_id = uid and m.status = 'active'
                                                               and (m.kind = 'owner' or m.panel_access && array['all', 'evt']::text[])) end)
$$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('evt_oculto_seguridad', 'biz', null, false, 'nunca', true, false, 'negocio', false, null, '{"es":"To''Latino ocultó tu evento","en":"To''Latino hid your event"}', '{"es":"«{evento}» ya no sale en Eventos ni en tu página: {motivo}. {boletos} Tus pagos de eventos quedan retenidos mientras lo revisamos. Puedes apelar.","en":"«{evento}» no longer shows in Events or on your page: {motivo}. {boletos} Your event payouts are on hold while we review it. You can appeal."}'),
  ('evt_visible_cancelado', 'biz', null, false, 'nunca', true, false, 'negocio', false, null, '{"es":"Tu evento ya no está oculto","en":"Your event is no longer hidden"}', '{"es":"«{evento}» ya no está oculto. Lo que se canceló y se devolvió no vuelve: puedes publicar una fecha nueva.","en":"«{evento}» is no longer hidden. What was cancelled and refunded does not come back: you can publish a new date."}'),
  ('evt_pagos_sueltos', 'biz', null, false, 'nunca', true, false, 'negocio', false, null, '{"es":"Tus pagos de eventos siguen","en":"Your event payouts resume"}', '{"es":"Terminamos la revisión: los pagos de eventos de {negocio} vuelven a salir en su día.","en":"We finished the review: event payouts for {negocio} go out on their usual day again."}')
on conflict (key) do nothing;

alter function evt_liq_calc(bigint) security definer set search_path = public, pg_temp;
revoke execute on function evt_liq_calc(bigint), event_settlements_congelados() from public;
grant execute on function evt_liq_calc(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
