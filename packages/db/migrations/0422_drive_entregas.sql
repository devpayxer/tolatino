-- 0422 · 9dd-2 (BN; plan docs/diseno/plan/doordash-drive.md §2.2, §2.4, §2.5, §4.3, §4.4 y §8) · DoorDash Drive: el reparto CONGELADO al pedir, la ENTREGA
-- (un intento por fila) y sus avisos. Lo que se cobra y se recobra cuelga de aquí (0423). El despacho que crea las entregas y los avisos que las mueven son de
-- 9dd-3; aquí la base pone las reglas:
-- (0) operation_drive_splits: lo que paga el cliente por la entrega, congelado AL PEDIR y SOLO DE INSERCIÓN (uno por pedido): la regla del negocio que
--     rigió, los límites de la ciudad, el subtotal sobre el que se decidió, el cargo al cliente, la propina y el tope que cubre el negocio. Todo lo pone la
--     BASE (lo que mande quien inserta se pisa) y solo en la MISMA transacción que crea el pedido (operations.sent_at = now()), con «reparto.drive»
--     encendido en su ciudad y la regla del negocio encendida. El cargo es LA cuenta (drive_cargo_cliente) y tiene que ser exactamente el delivery_cents
--     del pedido (el cliente paga lo que vio y nada más); la regla es la que rige AHORA (una pantalla con otra regla no entra). Con el reparto puesto, el
--     cargo de entrega y la propina del pedido ya no cambian (operations_drive_fijo): una regla nueva nunca mueve un pedido hecho.
-- (1) drive_deliveries: un intento por fila. La base la ata a su pedido y forma el external_delivery_id (tl-<ciudad>-<pedido>-<intento>, lo mismo que
--     lib/drive-proveedor.ts › idEntrega): nunca lo manda quien inserta. Solo un pedido de comida o del mercado, con entrega y PAGADO CON TARJETA (§4.5:
--     en efectivo nunca va por Drive), con su reparto congelado al pedir (operation_drive_splits, 0423) y un solo intento VIVO por pedido. Nada se borra.
-- (2) drive_deliveries_mover: la máquina de estados (lista cerrada de la API + requesting, quote_rejected): solo hacia adelante, con el ÚNICO retroceso que la
--     API admite (confirmed, enroute_to_pickup o arrived_at_pickup → created, el Dasher que se desasigna) y la vuelta solo después de recoger. Lo terminado
--     (delivered, returned, cancelled, quote_rejected) no se mueve. Al ACEPTARSE (pasa a created con su precio) quedan fijos para siempre el costo (fee + tax)
--     y la propina; la propina es EXACTAMENTE la del pedido (§4.6, 100 % al Dasher) y lo que cubre el negocio (costo − lo que pagó el cliente) no pasa de su
--     tope congelado salvo «Mandar igual» con su usuario (cap_override_by, §4.4).
-- (3) drive_events: los avisos de DoorDash, SOLO INSERCIÓN, con idem_key única (sha256 de external_delivery_id|event_name|created_at: DoorDash repite hasta 3
--     veces y sin id propio). Un aviso nunca mueve nada por sí solo (9dd-3 relee la API). El cuerpo va en lista blanca (lib/drive-proveedor.ts).
-- (4) drive_city_starts: CUÁNDO se encendió DoorDash en cada ciudad (BO #4, M6; lo lee 0423 › drive_vuelta_absorbe). Una fila por ciudad, SOLO INSERCIÓN, con
--     la hora que pone la base: la escribe el disparador de feature_flags al encenderse «reparto.drive» para la ciudad (la primera vez; apagarlo y volver a
--     encenderlo no reinicia la cuenta) y, por si acaso, el reparto congelado del primer pedido. Va antes del reparto congelado, que la usa.
-- Índices: lo activo por ciudad (el barrido), por pedido y por negocio (panel, por cursor). La dirección y el teléfono del cliente NO se copian aquí.
-- compatible: tablas nuevas; ninguna función existente cambia. Volver atrás: nada que deshacer (la app anterior no las usa).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (4) Desde cuándo hay DoorDash en cada ciudad (antes del reparto congelado, que la usa) ════════════════════
create table if not exists drive_city_starts (
  city_id     text primary key references cities (id),
  started_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create or replace function drive_city_starts_antes() returns trigger language plpgsql as $$
begin
  new.started_at := now(); new.created_at := now();   -- la hora la pone la base: nadie adelanta ni atrasa el día en que se encendió
  return new;
end $$;
drop trigger if exists drive_city_starts_antes on drive_city_starts;
create trigger drive_city_starts_antes before insert on drive_city_starts for each row execute function drive_city_starts_antes();
drop trigger if exists drive_city_starts_inmutable on drive_city_starts;
create trigger drive_city_starts_inmutable before update or delete on drive_city_starts for each row execute function reparto_solo_insercion();
drop trigger if exists drive_city_starts_sin_truncate on drive_city_starts;
create trigger drive_city_starts_sin_truncate before truncate on drive_city_starts for each statement execute function reparto_solo_insercion();

-- Al encenderse «reparto.drive» (para una ciudad o para todas), las ciudades donde ahora rige empiezan su cuenta; las que ya la tenían, la conservan.
create or replace function drive_inicio_ciudades() returns trigger language plpgsql as $$
begin
  insert into drive_city_starts (city_id) select c.id from cities c where flag_en_ciudad('reparto.drive', c.id) on conflict (city_id) do nothing;
  return null;
end $$;
drop trigger if exists feature_flags_drive_inicio on feature_flags;
create trigger feature_flags_drive_inicio after insert or update on feature_flags for each row when (new.key = 'reparto.drive') execute function drive_inicio_ciudades();
insert into drive_city_starts (city_id) select c.id from cities c where flag_en_ciudad('reparto.drive', c.id) on conflict (city_id) do nothing;

-- ════════════════════ (0) El reparto congelado al pedir ════════════════════
create table if not exists operation_drive_splits (
  operation_id        bigint primary key references operations (id),
  business_id         text not null references businesses (id),
  city_id             text not null references cities (id),
  rule_id             bigint not null references business_drive_rules (id),
  limits_rule_id      bigint references drive_city_rules (id),
  customer_mode       text not null check (customer_mode in ('fixed', 'free_over', 'reduced_over', 'full')),
  base_cents          integer not null check (base_cents >= 0),
  customer_cents      integer not null check (customer_cents between 0 and 5000),
  tip_cents           integer not null check (tip_cents between 0 and 100000),
  business_cap_cents  integer not null check (business_cap_cents between 0 and 1500),
  quote_cost_cents    integer check (quote_cost_cents is null),   -- 9dd-3 la conecta con su cotización de prueba (modo «full»); hasta entonces, sin cotización
  created_at          timestamptz not null default now()
);
create index if not exists operation_drive_splits_negocio on operation_drive_splits (business_id, created_at desc);

create or replace function operation_drive_splits_antes() returns trigger language plpgsql as $$
declare o operations; r business_drive_rules; l record; cargo integer;
begin
  select * into o from operations where id = new.operation_id for no key update;
  if o.id is null or o.kind not in ('order', 'market_order') or o.mode is distinct from 'delivery' then
    raise exception 'drive: la operación % no es un pedido con entrega', new.operation_id using errcode = '23514', hint = 'drive_reparto';
  end if;
  if o.sent_at <> now() then raise exception 'drive: el reparto se congela al pedir, en la misma transacción' using errcode = '23514', hint = 'drive_reparto'; end if;
  if not flag_en_ciudad('reparto.drive', o.city_id) then raise exception 'drive: DoorDash está apagado en la ciudad' using errcode = '23514', hint = 'drive_apagado'; end if;
  r := drive_regla_negocio(o.business_id);
  if r.id is null or r.drive_mode = 'off' then raise exception 'drive: el negocio no lleva DoorDash' using errcode = '23514', hint = 'drive_apagado'; end if;
  -- Al USAR Drive, no solo al guardar la regla: un negocio que dejó de vender con pedido, cambió de categoría o es una cocina de casa en una ciudad con
  -- «reparto.drive_sin_cocinas_casa» encendido cae a su entrega de siempre.
  if not drive_puede_negocio(o.business_id) then raise exception 'drive: ese negocio ya no lleva DoorDash' using errcode = '23514', hint = 'drive_apagado'; end if;
  if new.rule_id is distinct from r.id then raise exception 'drive: la regla del negocio no es la que rige' using errcode = '23514', hint = 'drive_regla'; end if;
  select * into l from drive_limites(o.city_id);
  -- Los límites de la ciudad que vio el cliente (el mínimo cambia el cargo): si cambiaron entre la pantalla y el pago, no se congela.
  if new.limits_rule_id is distinct from l.regla_id then raise exception 'drive: los límites de la ciudad no son los que rigen' using errcode = '23514', hint = 'drive_regla'; end if;
  cargo := drive_cargo_cliente(r.customer_mode, r.customer_fee_cents, r.over_cents, r.reduced_fee_cents, l.cliente_min, o.subtotal_cents, null);
  if o.delivery_cents <> cargo then
    raise exception 'drive: el cargo de entrega del pedido (%) no es el de la regla (%)', o.delivery_cents, cargo using errcode = '23514', hint = 'drive_cargo';
  end if;
  -- Todo lo pone la base.
  new.business_id := o.business_id; new.city_id := o.city_id; new.customer_mode := r.customer_mode;
  new.base_cents := o.subtotal_cents; new.customer_cents := cargo; new.tip_cents := o.tip_cents;
  new.business_cap_cents := least(r.business_cap_cents, l.tope_max);   -- un límite de la ciudad bajado después también manda
  new.quote_cost_cents := null; new.created_at := now();
  -- Por si acaso: la ciudad empieza su cuenta de DoorDash con su primer pedido si el encendido no la anotó (0423, drive_city_starts; M6).
  insert into drive_city_starts (city_id) values (o.city_id) on conflict (city_id) do nothing;
  return new;
end $$;
drop trigger if exists operation_drive_splits_antes on operation_drive_splits;
create trigger operation_drive_splits_antes before insert on operation_drive_splits for each row execute function operation_drive_splits_antes();
drop trigger if exists operation_drive_splits_inmutable on operation_drive_splits;
create trigger operation_drive_splits_inmutable before update or delete on operation_drive_splits for each row execute function reparto_solo_insercion();
drop trigger if exists operation_drive_splits_sin_truncate on operation_drive_splits;
create trigger operation_drive_splits_sin_truncate before truncate on operation_drive_splits for each statement execute function reparto_solo_insercion();

-- Con el reparto congelado, el cargo de entrega y la propina del pedido no cambian.
create or replace function operations_drive_fijo() returns trigger language plpgsql as $$
begin
  if (new.delivery_cents is distinct from old.delivery_cents or new.tip_cents is distinct from old.tip_cents)
     and exists (select 1 from operation_drive_splits s where s.operation_id = old.id) then
    raise exception 'drive: el cargo de entrega y la propina se congelan al pedir' using errcode = '23514', hint = 'drive_cargo';
  end if;
  return new;
end $$;
drop trigger if exists operations_drive_fijo on operations;
create trigger operations_drive_fijo before update of delivery_cents, tip_cents on operations for each row execute function operations_drive_fijo();

-- ════════════════════ (1) La entrega ════════════════════
create table if not exists drive_deliveries (
  id                       bigint generated always as identity primary key,
  city_id                  text not null references cities (id),
  business_id              text not null references businesses (id),
  operation_id             bigint not null references operations (id),
  attempt                  smallint not null check (attempt between 1 and 9),
  external_delivery_id     text not null unique check (external_delivery_id ~ '^tl-[a-z0-9-]{3,80}$' and external_delivery_id !~ '^tl-q-'),
  status                   text not null check (status in ('requesting', 'quote', 'quote_rejected', 'created', 'confirmed', 'enroute_to_pickup', 'arrived_at_pickup',
                             'picked_up', 'enroute_to_dropoff', 'arrived_at_dropoff', 'delivered', 'enroute_to_return', 'arrived_at_return', 'returned', 'cancelled')),
  action_if_undeliverable  text not null default 'dispose' check (action_if_undeliverable in ('dispose', 'return_to_pickup')),
  quote_fee_cents          integer check (quote_fee_cents between 0 and 100000),
  quote_tax_cents          integer check (quote_tax_cents between 0 and 100000),
  quoted_at                timestamptz,
  fee_cents                integer check (fee_cents between 0 and 100000),
  tax_cents                integer check (tax_cents between 0 and 100000),
  tip_cents                integer check (tip_cents between 0 and 100000),
  accepted_at              timestamptz,
  cap_override_by          uuid references users (id),
  dasher_at                timestamptz,
  picked_up_at             timestamptz,
  delivered_at             timestamptz,
  returned_at              timestamptz,
  cancelled_at             timestamptz,
  cancelled_by             text check (cancelled_by in ('business', 'tolatino', 'doordash', 'customer')),
  cancel_reason            text check (char_length(cancel_reason) <= 60),
  tracking_url             text check (char_length(tracking_url) <= 600 and tracking_url ~ '^https?://'),
  support_reference        text check (support_reference ~ '^[A-Za-z0-9-]{1,60}$'),
  dasher_name              text check (char_length(dasher_name) <= 40),
  dasher_vehicle           text check (char_length(dasher_vehicle) <= 80),
  pickup_eta               timestamptz,
  dropoff_eta              timestamptz,
  created_by               uuid references users (id),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint drive_deliveries_aceptada check ((fee_cents is null) = (accepted_at is null) and (tax_cents is null) = (accepted_at is null) and (tip_cents is null) = (accepted_at is null)),
  constraint drive_deliveries_intento unique (operation_id, attempt)
);
create unique index if not exists drive_deliveries_un_vivo on drive_deliveries (operation_id) where status not in ('delivered', 'returned', 'cancelled', 'quote_rejected');
create index if not exists drive_deliveries_activas on drive_deliveries (city_id, status) where status not in ('delivered', 'returned', 'cancelled', 'quote_rejected');
create index if not exists drive_deliveries_negocio on drive_deliveries (business_id, created_at desc, id desc);

-- El orden de los estados: hacia adelante; la vuelta (9–11) solo después de recoger (5–7).
create or replace function drive_estado_orden(s text) returns integer language sql immutable as $$
  select case s when 'requesting' then 0 when 'quote' then 0 when 'created' then 1 when 'confirmed' then 2 when 'enroute_to_pickup' then 3
    when 'arrived_at_pickup' then 4 when 'picked_up' then 5 when 'enroute_to_dropoff' then 6 when 'arrived_at_dropoff' then 7 when 'delivered' then 8
    when 'enroute_to_return' then 9 when 'arrived_at_return' then 10 when 'returned' then 11 else null end
$$;
create or replace function drive_estado_final(s text) returns boolean language sql immutable as $$
  select s in ('delivered', 'returned', 'cancelled', 'quote_rejected')
$$;

create or replace function drive_deliveries_antes() returns trigger language plpgsql as $$
declare o operations;
begin
  select * into o from operations where id = new.operation_id for no key update;
  if o.id is null or o.kind not in ('order', 'market_order') or o.mode is distinct from 'delivery' then
    raise exception 'drive: la operación % no es un pedido con entrega', new.operation_id using errcode = '23514', hint = 'drive_entrega';
  end if;
  if o.pay_mode <> 'app' then raise exception 'drive: un pedido sin tarjeta nunca va por DoorDash' using errcode = '23514', hint = 'drive_tarjeta'; end if;
  if o.status in ('declined', 'expired', 'cancelled') then raise exception 'drive: el pedido ya no sigue (%)', o.status using errcode = '23514', hint = 'drive_entrega'; end if;
  if not exists (select 1 from operation_drive_splits s where s.operation_id = o.id) then
    raise exception 'drive: el pedido no congeló su reparto de DoorDash al pedir' using errcode = '23514', hint = 'drive_reparto';
  end if;
  if new.status not in ('requesting', 'quote') or new.accepted_at is not null or new.fee_cents is not null then
    raise exception 'drive: un intento nace pidiendo (requesting o quote), sin precio aceptado' using errcode = '23514', hint = 'drive_entrega';
  end if;
  -- Lo pone la base: la ciudad, el negocio, el número de intento y el id que va a DoorDash.
  new.city_id := o.city_id; new.business_id := o.business_id;
  new.attempt := coalesce((select max(d.attempt) from drive_deliveries d where d.operation_id = o.id), 0) + 1;
  new.external_delivery_id := 'tl-' || regexp_replace(lower(o.city_id), '[^a-z0-9]+', '-', 'g') || '-' || regexp_replace(lower(o.number), '[^a-z0-9]+', '-', 'g') || '-' || new.attempt;
  new.created_at := now(); new.updated_at := now();
  new.dasher_at := null; new.picked_up_at := null; new.delivered_at := null; new.returned_at := null; new.cancelled_at := null; new.cap_override_by := null;
  return new;
end $$;
drop trigger if exists drive_deliveries_antes on drive_deliveries;
create trigger drive_deliveries_antes before insert on drive_deliveries for each row execute function drive_deliveries_antes();

create or replace function drive_deliveries_mover() returns trigger language plpgsql as $$
declare a integer; b integer; s operation_drive_splits;
begin
  if new.id <> old.id or new.operation_id <> old.operation_id or new.attempt <> old.attempt or new.external_delivery_id <> old.external_delivery_id
     or new.city_id <> old.city_id or new.business_id <> old.business_id or new.created_at <> old.created_at then
    raise exception 'drive: la entrega no cambia de pedido, intento ni id' using errcode = '23514', hint = 'drive_estado';
  end if;
  -- Lo aceptado no se toca: costo, impuesto, propina y su hora (lo que se cobra y se recobra sale de aquí).
  if old.accepted_at is not null and (new.fee_cents is distinct from old.fee_cents or new.tax_cents is distinct from old.tax_cents
     or new.tip_cents is distinct from old.tip_cents or new.accepted_at is distinct from old.accepted_at or new.cap_override_by is distinct from old.cap_override_by) then
    raise exception 'drive: el precio aceptado no cambia' using errcode = '23514', hint = 'drive_precio';
  end if;
  if new.status is distinct from old.status then
    if drive_estado_final(old.status) then raise exception 'drive: la entrega ya terminó (%)', old.status using errcode = '23514', hint = 'drive_estado'; end if;
    if new.status in ('requesting', 'quote') then
      if not (old.status = 'requesting' and new.status = 'quote') then raise exception 'drive: no vuelve a cotizar' using errcode = '23514', hint = 'drive_estado'; end if;
    elsif new.status = 'quote_rejected' then
      if old.status not in ('requesting', 'quote') then raise exception 'drive: solo se rechaza una cotización sin aceptar' using errcode = '23514', hint = 'drive_estado'; end if;
    elsif new.status <> 'cancelled' then
      a := drive_estado_orden(old.status); b := drive_estado_orden(new.status);
      if not (b > a or (new.status = 'created' and old.status in ('confirmed', 'enroute_to_pickup', 'arrived_at_pickup'))) then
        raise exception 'drive: de % no se pasa a %', old.status, new.status using errcode = '23514', hint = 'drive_estado';
      end if;
      if b between 9 and 11 and a < 5 then raise exception 'drive: la vuelta solo después de recoger' using errcode = '23514', hint = 'drive_estado'; end if;
      if old.status = 'delivered' or (a between 9 and 11 and b < 9) then raise exception 'drive: de % no se pasa a %', old.status, new.status using errcode = '23514', hint = 'drive_estado'; end if;
    end if;
    -- Aceptar = pasar de pedir (requesting/quote) a created o más con su precio.
    if old.status in ('requesting', 'quote') and new.status not in ('quote', 'quote_rejected', 'cancelled') then
      if new.fee_cents is null or new.tax_cents is null or new.tip_cents is null then
        raise exception 'drive: se acepta con su costo, impuesto y propina' using errcode = '23514', hint = 'drive_precio';
      end if;
      select * into s from operation_drive_splits where operation_id = new.operation_id;
      if new.tip_cents <> s.tip_cents then
        raise exception 'drive: la propina que va a DoorDash es la del pedido, entera (% ≠ %)', new.tip_cents, s.tip_cents using errcode = '23514', hint = 'drive_propina';
      end if;
      if new.fee_cents + new.tax_cents - s.customer_cents > s.business_cap_cents and new.cap_override_by is null then
        raise exception 'drive: lo que cubre el negocio pasa su tope' using errcode = '23514', hint = 'drive_tope';
      end if;
      new.accepted_at := now();
    end if;
    if drive_estado_orden(new.status) >= 2 and new.status <> 'created' and new.dasher_at is null then new.dasher_at := now(); end if;
    if new.status = 'picked_up' and new.picked_up_at is null then new.picked_up_at := now(); end if;
    if new.status = 'delivered' then new.delivered_at := now(); end if;
    if new.status = 'returned' then new.returned_at := now(); end if;
    if new.status = 'cancelled' then new.cancelled_at := now(); end if;
  elsif old.accepted_at is null and (new.fee_cents is not null or new.accepted_at is not null) then
    raise exception 'drive: el precio se acepta al pasar a created' using errcode = '23514', hint = 'drive_precio';
  end if;
  if new.dasher_at is distinct from old.dasher_at and old.dasher_at is not null then new.dasher_at := old.dasher_at; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists drive_deliveries_mover on drive_deliveries;
create trigger drive_deliveries_mover before update on drive_deliveries for each row execute function drive_deliveries_mover();
drop trigger if exists drive_deliveries_sin_borrar on drive_deliveries;
create trigger drive_deliveries_sin_borrar before delete on drive_deliveries for each row execute function reparto_solo_insercion();
drop trigger if exists drive_deliveries_sin_truncate on drive_deliveries;
create trigger drive_deliveries_sin_truncate before truncate on drive_deliveries for each statement execute function reparto_solo_insercion();

-- ════════════════════ (3) Los avisos ════════════════════
create table if not exists drive_events (
  id                    bigint generated always as identity primary key,
  city_id               text not null references cities (id),
  delivery_id           bigint not null references drive_deliveries (id),
  external_delivery_id  text not null,
  event_name            text not null check (event_name ~ '^[A-Za-z_]{3,60}$'),
  idem_key              text not null unique check (idem_key ~ '^[0-9a-f]{64}$'),
  source                text not null check (source in ('webhook', 'api', 'sweep')),
  body                  jsonb not null default '{}'::jsonb,
  received_at           timestamptz not null default now()
);
create index if not exists drive_events_entrega on drive_events (external_delivery_id, received_at);

create or replace function drive_events_antes() returns trigger language plpgsql as $$
declare d drive_deliveries;
begin
  -- El mismo aviso otra vez (DoorDash lo repite hasta 3 veces): no se escribe.
  if exists (select 1 from drive_events e where e.idem_key = new.idem_key) then return null; end if;
  select * into d from drive_deliveries where id = new.delivery_id;
  if d.id is null then raise exception 'drive: aviso de una entrega que no existe' using errcode = '23514', hint = 'drive_aviso'; end if;
  new.city_id := d.city_id; new.external_delivery_id := d.external_delivery_id; new.received_at := now();
  return new;
end $$;
drop trigger if exists drive_events_antes on drive_events;
create trigger drive_events_antes before insert on drive_events for each row execute function drive_events_antes();
drop trigger if exists drive_events_inmutable on drive_events;
create trigger drive_events_inmutable before update or delete on drive_events for each row execute function reparto_solo_insercion();
drop trigger if exists drive_events_sin_truncate on drive_events;
create trigger drive_events_sin_truncate before truncate on drive_events for each statement execute function reparto_solo_insercion();

select tolatino_privilegios();

commit;
