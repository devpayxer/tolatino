-- 1333 · 24 dic · event_settlements_antes con sus tres partes: el tramo de quien vendió los boletos (1247), la cuenta de ese dueño (1144) y la vuelta a retenida con los pagos del organizador
-- congelados (0994, que la 1332 había juntado con la 1144). La 1247 y la 1332 la definen cada una por su lado: desde cero manda la 1332 y en una base ya servida, la 1247. Esta va después de las dos.
-- compatible: misma firma y mismas respuestas. Vuelta atrás: el cuerpo de la 1247. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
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
  -- 0994 · Lo mismo si los pagos del organizador se congelaron por seguridad después de quedar en camino y antes de mandarse.
  if old.status = 'paying' and new.status = 'held' and new.hold_kind = 'seguridad' then
    if old.sent_at is not null or old.transfer_id is not null then raise exception 'evt_liq_estado: una liquidación ya mandada no vuelve a retenida'; end if;
    if not evt_liq_congelado(old.business_id) then raise exception 'evt_liq_estado: solo vuelve a retenida si los pagos del organizador están congelados'; end if;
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
revoke execute on function event_settlements_antes() from public;
select tolatino_privilegios();
commit;
