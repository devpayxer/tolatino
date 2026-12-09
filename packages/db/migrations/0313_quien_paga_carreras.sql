-- 0313 · Revisión de 0312 (encargo «paga»): las carreras y de quién es la cotización. Solo reemplaza dos funciones de trigger de 0312; nada se borra.
-- (1) business_trip_ledger_antes: el «cover» bloquea la fila del pedido (for no key update, el candado que choca con quien le cambia el estado al
--     cancelarlo) ANTES del candado del reparto, y lee el estado ya bloqueado: un pedido que se cancela a la vez que se cubre queda o cancelado sin cubrir,
--     o cubierto y luego devuelto (devolverViaje). Orden de candados: pedido → reparto (quien cancela: cambia el estado y luego devuelve; igual).
-- (2) operation_trip_splits_antes: la cotización es de quien pide (delivery_quotes.created_by = operations.user_id) y su entrega es la del pedido (la
--     dirección guardada de details.to.addressId, de esa persona, a menos de 200 m del dropoff de la cotización). Sin entrega no hay viaje.
-- compatible: mismas funciones y mismos triggers; nadie congela todavía un pedido real (el pedido con independiente aún no está conectado: LAUNCH 9w-12),
-- así que la app anterior no ve diferencia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function operation_trip_splits_antes() returns trigger language plpgsql as $$
declare o operations; q delivery_quotes; dir text;
begin
  select * into o from operations where id = new.operation_id;
  if o.id is null or o.kind not in ('order', 'market_order') or o.business_id is null then
    raise exception 'viaje: la operación % no es un pedido de un negocio', new.operation_id;
  end if;
  if o.status not in ('pending', 'change_proposed') then raise exception 'viaje: el pedido ya no está por aceptar (%)', o.status; end if;
  select * into q from delivery_quotes where id = new.quote_id;
  if q.id is null or q.kind <> 'pedido' then raise exception 'viaje: la cotización % no es de un pedido', new.quote_id; end if;
  if q.city_id <> o.city_id then raise exception 'viaje: la cotización es de otra ciudad'; end if;
  if q.expires_at < now() or q.purged_at is not null then raise exception 'viaje: la cotización venció'; end if;
  if not exists (select 1 from businesses b where b.id = o.business_id and b.geo is not null and st_dwithin(b.geo, q.pickup, 200)) then
    raise exception 'viaje: la cotización no sale de este negocio';
  end if;
  -- 0313 · La cotización es de QUIEN PIDE y lleva a la entrega DEL PEDIDO (su dirección guardada, a menos de 200 m): nadie congela en su pedido el
  -- precio de otro viaje (más corto, o de otra persona).
  if q.created_by is null or q.created_by <> o.user_id then raise exception 'viaje: la cotización no es de quien pide'; end if;
  dir := o.details #>> '{to,addressId}';
  if dir is null or dir !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'viaje: el pedido no es con entrega'; end if;
  if not exists (select 1 from user_addresses a where a.id = dir::uuid and a.user_id = o.user_id and a.geo is not null and st_dwithin(a.geo, q.dropoff, 200)) then
    raise exception 'viaje: la cotización no lleva a la entrega del pedido';
  end if;
  -- Todo lo copia la base de la cotización: lo que mande quien inserta se pisa.
  new.business_id := o.business_id; new.city_id := o.city_id; new.payer_rule_id := q.payer_rule_id; new.payer_mode := q.payer_mode;
  new.trip_cents := q.customer_fee_cents; new.business_cents := q.business_cents; new.customer_cents := q.customer_fee_cents - q.business_cents;
  new.created_at := now();
  return new;
end $$;

create or replace function business_trip_ledger_antes() returns trigger language plpgsql as $$
declare s operation_trip_splits; o operations; c business_trip_ledger;
begin
  -- El mismo asiento pedido otra vez (la misma llave): no es otro; la fila no se escribe.
  if exists (select 1 from business_trip_ledger x where x.idem_key = new.idem_key) then return null; end if;
  -- 0313 · Cubrir bloquea PRIMERO la fila del pedido (el mismo candado que toma quien lo cancela al cambiarle el estado) y después el reparto: una
  -- cancelación y un «cover» no se cruzan (el negocio nunca queda cobrado por un pedido cancelado). Orden de candados, siempre: pedido → reparto.
  if new.kind = 'cover' then
    select * into o from operations where id = new.operation_id for no key update;
  end if;
  -- El candado del reparto del pedido: cubrir y devolver del mismo pedido van uno detrás del otro.
  select * into s from operation_trip_splits where operation_id = new.operation_id for update;
  if s.operation_id is null then raise exception 'viaje: el pedido % no tiene reparto del viaje', new.operation_id; end if;
  new.business_id := s.business_id; new.city_id := s.city_id;
  if new.kind = 'cover' then
    if o.status in ('declined', 'expired', 'cancelled') then raise exception 'viaje: el pedido % ya no sigue (%)', new.operation_id, o.status; end if;
    if s.business_cents <= 0 then raise exception 'viaje: el negocio no cubre nada en el pedido %', new.operation_id; end if;
    new.amount_cents := s.business_cents;
  else
    select * into c from business_trip_ledger x where x.operation_id = new.operation_id and x.kind = 'cover';
    if c.id is null then raise exception 'viaje: no hay nada que devolverle al negocio en el pedido %', new.operation_id; end if;
    new.amount_cents := c.amount_cents;
  end if;
  new.created_at := now();
  return new;
end $$;

commit;
