-- 0268 · Bloque 9w-1 (decisiones AZ y BA, 3 dic; plan docs/diseno/plan/repartidor-envios-mandao.md §2.1 y §2.3): el repartidor como persona, sus
-- fuentes (fijo de un negocio o independiente de To'Latino), los términos del fijo, las tarifas de los independientes (versionadas, solo inserción y
-- con motivo), sus zonas, horas pico y «mal tiempo», y la cotización (una sola función, en la base; la distancia la pone el servidor con su ruta).
-- Sin pantallas. Idempotente; solo expande; nada se borra (estados).
--
-- (1) driver_profiles: una fila por persona que reparte (vehículo, interruptor «Pedidos independientes», en línea, el ÚLTIMO punto y nada más).
--     indep_status = 'active' solo si driver_indep_requisitos() lo deja: hoy NADIE (los papeles, antecedentes y la cuenta de pagos llegan en 9w-2 y
--     9w-5, que redefinen esa función). Lo más seguro mientras tanto: ningún independiente recibe.
-- (2) delivery_drivers (0035) admite business_id nulo: kind 'fixed' (del negocio, como hasta hoy) o 'independent' (de To'Latino, sin negocio). La base
--     impone (kind = 'independent') = (business_id is null); un independiente vivo por persona; city_id en cada fila (del negocio o del perfil, por
--     trigger: el código de hoy no lo manda). «receiving» es el interruptor por negocio de la hoja «Recibir pedidos de»: sin él la fila no queda en
--     línea. El interruptor de la app (lib/repartidor.ts › enLinea) sigue escribiendo «online» por fila como hoy; cuando el perfil cambia «online» (la app
--     nueva, 9w-7) las filas activas lo siguen. Toda consulta que lee delivery_drivers decidió qué hace con business_id nulo (guardián
--     repartidorSinNegocioSupuesto).
-- (3) driver_terms: lo acordado con el fijo (turno, pago por entrega, cada cuánto; paga el negocio). Una fila por propuesta; cambiar = fila nueva que el
--     repartidor acepta (la anterior queda con fin). Solo se escriben, una vez, accepted_at, rejected_at y ended_at.
-- (4) delivery_rates (como fee_rules: vale la última con effective_from <= el momento, por ciudad), con created_by y reason OBLIGATORIO (la bitácora de
--     Tarifas es la tabla misma); delivery_rate_zones (polígonos, GIST) y delivery_rate_peaks (ventanas por día) cuelgan de su versión; «mal tiempo»
--     (delivery_rate_weather) es un interruptor por ciudad con hora de fin. Todo solo inserción (guardianes tarifaSoloInsercion y tarifaConMotivo).
-- (5) delivery_quotes (solo inserción salvo atar su tramo una vez) y la cotización: cotizacion_calcular (la cuenta, en centavos exactos; medio centavo
--     hacia arriba; las líneas suman el total) y cotizar_tramo (busca la tarifa vigente, la hora pico, la zona y el mal tiempo, y guarda la fila). La
--     cotización guardada manda: lo que se cobra y se paga sale de ella; una tarifa nueva no la mueve (guardián cotizacionManda). Las millas y los minutos
--     los mide el servidor con su ruta (lib/ruta-servidor.ts; guardián millasDelServidor).
-- compatible: en delivery_drivers solo suma columnas con valor de fábrica (kind 'fixed', receiving true) y city_id, que el trigger llena del negocio en
-- cada INSERT de la app anterior (nunca la manda); los checks valen para toda fila de hoy (todas fijas, con negocio, sin independientes) y el índice único
-- solo mira independientes, que la app anterior no crea; business_id sin «not null» no cambia lo que ella escribe.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function reparto_solo_insercion() returns trigger language plpgsql as $$
begin raise exception '% es solo de inserción', tg_table_name; end $$;

-- ════════════════════ (1) La persona ════════════════════
create table if not exists driver_profiles (
  user_id            uuid primary key references users (id),
  city_id            text not null references cities (id),
  display_name       text not null check (char_length(display_name) between 2 and 40),
  vehicle_kind       text check (vehicle_kind in ('pie', 'bici', 'moto', 'auto', 'camioneta')),
  vehicle_make       text check (char_length(vehicle_make) <= 30),
  vehicle_model      text check (char_length(vehicle_model) <= 30),
  vehicle_year       smallint check (vehicle_year between 1980 and 2100),
  vehicle_color      text check (char_length(vehicle_color) <= 20),
  vehicle_plate      text check (char_length(vehicle_plate) <= 12),
  thermal_bag        boolean not null default false,
  indep_status       text not null default 'none' check (indep_status in ('none', 'applying', 'review', 'active', 'paused', 'suspended', 'ended')),
  indep_status_reason text check (char_length(indep_status_reason) <= 200),
  indep_status_at    timestamptz,
  indep_receiving    boolean not null default false,
  online             boolean not null default false,
  online_at          timestamptz,
  last_geom         geography(point, 4326),
  last_point_at      timestamptz,
  last_offer_at      timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint driver_profiles_punto_en_linea check (online or last_geom is null)
);
create index if not exists driver_profiles_punto on driver_profiles using gist (last_geom) where online;
create index if not exists driver_profiles_ciudad on driver_profiles (city_id, indep_status);

-- Lo que exige ser independiente activo. 9w-1: nada de eso existe todavía (papeles, antecedentes y cuenta de pagos son de 9w-2 y 9w-5), así que
-- nadie lo cumple. Esos bloques la redefinen; el despacho (9w-4) la usa además de indep_status.
create or replace function driver_indep_requisitos(u uuid) returns boolean language sql stable as $$
  select false and u is not null
$$;

create or replace function driver_profiles_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'driver_profiles: nada se borra (indep_status = ended)'; end if;
  if new.indep_status = 'active' and (tg_op = 'INSERT' or old.indep_status is distinct from 'active') and not driver_indep_requisitos(new.user_id) then
    raise exception 'driver_profiles: % no cumple lo que exige ser independiente activo', new.user_id;
  end if;
  if tg_op = 'UPDATE' and new.indep_status is distinct from old.indep_status then new.indep_status_at := now(); end if;
  -- Con una suspensión o un baneo vigentes (driver_sanctions, 0144) no se queda en línea, lo escriba quien lo escriba.
  if new.online and repartidor_sancionado(new.user_id) is not null then new.online := false; end if;
  if not new.online then new.last_geom := null; new.last_point_at := null; end if;   -- desconectado: sin punto
  if new.online and (tg_op = 'INSERT' or not old.online) then new.online_at := now(); end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists driver_profiles_antes on driver_profiles;
create trigger driver_profiles_antes before insert or update or delete on driver_profiles for each row execute function driver_profiles_antes();

-- ════════════════════ (2) Las fuentes: fijo o independiente ════════════════════
alter table delivery_drivers add column if not exists kind text not null default 'fixed';
alter table delivery_drivers add column if not exists receiving boolean not null default true;
alter table delivery_drivers add column if not exists city_id text references cities (id);
alter table delivery_drivers alter column business_id drop not null;
alter table delivery_drivers drop constraint if exists delivery_drivers_kind_check;
alter table delivery_drivers add constraint delivery_drivers_kind_check check (kind in ('fixed', 'independent'));
alter table delivery_drivers drop constraint if exists delivery_drivers_fuente;
alter table delivery_drivers add constraint delivery_drivers_fuente check ((kind = 'independent') = (business_id is null));
alter table delivery_drivers drop constraint if exists delivery_drivers_indep_sin_invitacion;
alter table delivery_drivers add constraint delivery_drivers_indep_sin_invitacion check (kind = 'fixed' or (invite_code is null and user_id is not null));
update delivery_drivers d set city_id = b.city_id from businesses b where b.id = d.business_id and d.city_id is null;
-- Sin «set not null» (la app anterior no manda city_id): el trigger de abajo la llena siempre y el check, «not valid», la exige a toda fila nueva.
alter table delivery_drivers drop constraint if exists delivery_drivers_con_ciudad;
alter table delivery_drivers add constraint delivery_drivers_con_ciudad check (city_id is not null) not valid;
-- Validarla no frena escrituras (share update exclusive); solo si el relleno de arriba no dejó huecos (si no, queda «not valid» y lo dice el CI).
do $v$ begin
  if not exists (select 1 from delivery_drivers where city_id is null) then alter table delivery_drivers validate constraint delivery_drivers_con_ciudad; end if;
end $v$;
create unique index if not exists delivery_drivers_un_indep on delivery_drivers (user_id) where kind = 'independent' and status <> 'removed';
create index if not exists delivery_drivers_ciudad_indep on delivery_drivers (city_id, status) where kind = 'independent';

create or replace function delivery_drivers_fuente() returns trigger language plpgsql as $$
declare p driver_profiles;
begin
  if tg_op = 'DELETE' then raise exception 'delivery_drivers: nada se borra (status = removed)'; end if;
  if tg_op = 'UPDATE' and new.kind is distinct from old.kind then raise exception 'delivery_drivers: un fijo no pasa a independiente ni al revés (es otra fila)'; end if;
  if tg_op = 'UPDATE' and new.business_id is distinct from old.business_id then raise exception 'delivery_drivers: la fila no cambia de negocio'; end if;
  if new.kind = 'fixed' then
    if new.business_id is null then raise exception 'delivery_drivers: un fijo es de un negocio (fuente)'; end if;
    -- La ciudad del fijo es la de su negocio: se pone al nacer (o en una fila vieja que no la tenía) y no se cambia a mano.
    if tg_op = 'INSERT' or old.city_id is null then select b.city_id into new.city_id from businesses b where b.id = new.business_id;
    elsif new.city_id is distinct from old.city_id then raise exception 'delivery_drivers: la ciudad de la fila no se cambia (es la de su negocio)';
    end if;
  else
    select * into p from driver_profiles where user_id = new.user_id;
    if p.user_id is null then raise exception 'delivery_drivers: un independiente necesita su perfil de repartidor'; end if;
    -- La ciudad y «en línea» del independiente son SIEMPRE los del perfil (no se escriben a mano en la fila): en línea = perfil en línea, con
    -- «Pedidos independientes» prendido y APROBADO (indep_status = 'active').
    new.city_id := p.city_id;
    new.online := p.online and p.indep_receiving and p.indep_status = 'active';
  end if;
  -- Ninguna fila queda en línea sin «receiving», fuera de un equipo activo o con una suspensión o un baneo vigentes (repartidor_sancionado, 0144).
  new.online := new.online and new.receiving and new.status = 'active' and (new.user_id is null or repartidor_sancionado(new.user_id) is null);
  return new;
end $$;
drop trigger if exists delivery_drivers_fuente on delivery_drivers;
create trigger delivery_drivers_fuente before insert or update or delete on delivery_drivers for each row execute function delivery_drivers_fuente();

-- Cuando el perfil cambia «en línea», «Pedidos independientes», su aprobación o su ciudad, sus filas vivas lo siguen. delivery_drivers_fuente decide
-- (receiving, independiente aprobado, sanción, ciudad del perfil); una fila FIJA solo cambia «en línea» si cambió el del perfil (su interruptor por
-- fila de hoy no se pisa por tocar «Pedidos independientes»).
create or replace function driver_profiles_filas() returns trigger language plpgsql as $$
begin
  update delivery_drivers d set online = case when d.kind = 'fixed' and old.online is not distinct from new.online then d.online else new.online end
   where d.user_id = new.user_id and d.status <> 'removed';
  return null;
end $$;
drop trigger if exists driver_profiles_filas on driver_profiles;
create trigger driver_profiles_filas after update of online, indep_receiving, indep_status, city_id on driver_profiles for each row
  when (old.online is distinct from new.online or old.indep_receiving is distinct from new.indep_receiving or old.indep_status is distinct from new.indep_status
        or old.city_id is distinct from new.city_id) execute function driver_profiles_filas();

-- ════════════════════ (3) Los términos del fijo ════════════════════
create table if not exists driver_terms (
  id                     bigint generated always as identity primary key,
  driver_id              bigint not null references delivery_drivers (id),
  business_id            text not null references businesses (id),
  city_id                text not null references cities (id),
  shift                  text not null check (char_length(btrim(shift)) between 2 and 80),
  pay_per_delivery_cents integer not null check (pay_per_delivery_cents between 0 and 10000),
  pay_period             text not null check (pay_period in ('weekly', 'biweekly', 'monthly')),
  payer                  text not null default 'business' check (payer in ('business')),
  proposed_by            uuid not null references users (id),
  created_at             timestamptz not null default now(),
  accepted_at            timestamptz,
  rejected_at            timestamptz,
  ended_at               timestamptz,
  ended_reason           text check (char_length(ended_reason) <= 200),
  constraint driver_terms_una_respuesta check (accepted_at is null or rejected_at is null)
);
create index if not exists driver_terms_repartidor on driver_terms (driver_id, created_at desc);
create index if not exists driver_terms_negocio on driver_terms (business_id, created_at desc);
create unique index if not exists driver_terms_uno_vigente on driver_terms (driver_id) where accepted_at is not null and ended_at is null;
create unique index if not exists driver_terms_una_propuesta on driver_terms (driver_id) where accepted_at is null and rejected_at is null and ended_at is null;

create or replace function driver_terms_antes() returns trigger language plpgsql as $$
declare d delivery_drivers;
begin
  if tg_op = 'DELETE' then raise exception 'driver_terms: nada se borra'; end if;
  if tg_op = 'INSERT' then
    select * into d from delivery_drivers where id = new.driver_id;
    if d.kind is distinct from 'fixed' or d.business_id is distinct from new.business_id then
      raise exception 'driver_terms: los términos son de un repartidor fijo de ese negocio';
    end if;
    new.city_id := d.city_id; new.created_at := now(); new.accepted_at := null; new.rejected_at := null; new.ended_at := null;
    return new;
  end if;
  -- Lo único que cambia: aceptar o rechazar una propuesta ABIERTA (una vez) y terminar (una vez). La hora la pone la base.
  if (new.driver_id, new.business_id, new.city_id, new.shift, new.pay_per_delivery_cents, new.pay_period, new.payer, new.proposed_by, new.created_at)
     is distinct from (old.driver_id, old.business_id, old.city_id, old.shift, old.pay_per_delivery_cents, old.pay_period, old.payer, old.proposed_by, old.created_at) then
    raise exception 'driver_terms: lo acordado no se edita (se propone otra fila)';
  end if;
  if new.accepted_at is distinct from old.accepted_at then
    if old.accepted_at is not null or old.rejected_at is not null or old.ended_at is not null or new.accepted_at is null then
      raise exception 'driver_terms: solo se acepta una propuesta abierta';
    end if;
    new.accepted_at := now();
  end if;
  if new.rejected_at is distinct from old.rejected_at then
    if old.accepted_at is not null or old.rejected_at is not null or old.ended_at is not null or new.rejected_at is null then
      raise exception 'driver_terms: solo se rechaza una propuesta abierta';
    end if;
    new.rejected_at := now();
  end if;
  if new.ended_at is distinct from old.ended_at or new.ended_reason is distinct from old.ended_reason then
    if old.ended_at is not null or new.ended_at is null then raise exception 'driver_terms: lo terminado no se edita'; end if;
    new.ended_at := now();
  end if;
  return new;
end $$;
drop trigger if exists driver_terms_antes on driver_terms;
create trigger driver_terms_antes before insert or update or delete on driver_terms for each row execute function driver_terms_antes();

-- Cuando la fila sale del equipo (se va, la quitan o la banean), sus términos vigentes y su propuesta abierta se terminan: nada queda «vigente» con un
-- repartidor que ya no está.
create or replace function delivery_drivers_terminos() returns trigger language plpgsql as $$
begin
  update driver_terms set ended_at = now(), ended_reason = 'fuera del equipo' where driver_id = new.id and ended_at is null and rejected_at is null;
  return null;
end $$;
drop trigger if exists delivery_drivers_terminos on delivery_drivers;
create trigger delivery_drivers_terminos after update of status on delivery_drivers for each row
  when (new.status = 'removed' and old.status is distinct from 'removed') execute function delivery_drivers_terminos();

-- ════════════════════ (4) Tarifas ════════════════════
create table if not exists delivery_rates (
  id                      bigint generated always as identity primary key,
  city_id                 text not null references cities (id),
  effective_from          timestamptz not null default now(),
  -- Lo que gana el independiente por un viaje (la propina va aparte y es 100 % suya; no cuenta para el mínimo).
  base_cents              integer not null check (base_cents between 0 and 5000),
  per_mile_cents          integer not null check (per_mile_cents between 0 and 1000),
  per_minute_on           boolean not null default false,
  per_minute_cents        integer not null default 0 check (per_minute_cents between 0 and 500),
  floor_cents             integer not null check (floor_cents between 0 and 5000),
  peak_on                 boolean not null default false,
  peak_cents              integer not null default 0 check (peak_cents between 0 and 2000),
  zone_on                 boolean not null default false,
  rain_cents              integer not null default 0 check (rain_cents between 0 and 2000),
  -- Lo que paga el cliente en un pedido que lleva un independiente (BA 1: el «servicio» es la comisión que ya paga el negocio, no un cargo nuevo).
  fee_cents               integer not null check (fee_cents between 0 and 5000),
  fee_miles               numeric(4, 1) not null check (fee_miles between 0 and 50),
  fee_extra_cents         integer not null check (fee_extra_cents between 0 and 1000),
  service_bp              integer not null check (service_bp between 0 and 3000),
  service_min_cents       integer not null check (service_min_cents between 0 and 2000),
  -- Alcance y tiempos.
  max_miles               numeric(4, 1) not null check (max_miles between 0.5 and 50),
  accept_seconds          integer not null check (accept_seconds between 10 and 120),
  search_minutes          integer not null default 15 check (search_minutes between 1 and 120),
  quote_ttl_minutes       integer not null default 15 check (quote_ttl_minutes between 1 and 1440),
  -- Envíos y Mandao: cargo de To'Latino por tramo; cancelar con el repartidor en camino (entero para el repartidor).
  envio_fee_cents         integer not null check (envio_fee_cents between 0 and 2000),
  mandao_fee_cents        integer not null check (mandao_fee_cents between 0 and 2000),
  cancel_cents            integer not null default 300 check (cancel_cents between 0 and 2000),
  -- «Cobrar ahora» (BA 3): fijo hasta el umbral, porcentaje por encima; saldo mínimo y veces por día.
  cashout_fixed_cents     integer not null default 50 check (cashout_fixed_cents between 0 and 1000),
  cashout_threshold_cents integer not null default 5000 check (cashout_threshold_cents between 0 and 100000),
  cashout_bp              integer not null default 100 check (cashout_bp between 0 and 1000),
  cashout_min_cents       integer not null default 500 check (cashout_min_cents between 0 and 10000),
  cashout_per_day         integer not null default 2 check (cashout_per_day between 0 and 10),
  created_by              uuid not null references users (id),
  reason                  text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at              timestamptz not null default now(),
  -- Revisión 3 de 9w-1 · Una tarifa se programa como mucho a 90 días (una fecha tecleada mal, p. ej. 2036, congelaría la ciudad: nada puede
  -- empezar antes que una programada). created_at lo pone la base (delivery_rates_antes).
  constraint delivery_rates_tope check (effective_from <= created_at + interval '90 days')
);
create index if not exists delivery_rates_vigente on delivery_rates (city_id, effective_from desc, id desc);

-- Anular una tarifa PROGRAMADA (que todavía no entró en vigor) sin editarla: un registro solo de inserción con quién, motivo y auditoría. La anulada
-- no cuenta nunca: ni para la vigente (cotizar_tramo, tarifaVigente), ni para la última (ultimaTarifa, nuevaTarifa), ni para «hay una programada».
create table if not exists delivery_rate_voids (
  id          bigint generated always as identity primary key,
  rate_id     bigint not null unique references delivery_rates (id),
  city_id     text not null references cities (id),
  created_by  uuid not null references users (id),
  reason      text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at  timestamptz not null default now()
);
create or replace function delivery_rate_anular() returns trigger language plpgsql as $$
declare r delivery_rates;
begin
  select * into r from delivery_rates x where x.id = new.rate_id for update;
  if r.id is null then raise exception 'reparto: la tarifa % no existe', new.rate_id; end if;
  -- Con margen (1 minuto): una que entra en vigor ya mismo no se anula a la carrera con una cotización que la está usando.
  if r.effective_from <= clock_timestamp() + interval '1 minute' then
    raise exception 'reparto: solo se anula una tarifa que entra en vigor en más de un minuto (la %)', r.id;
  end if;
  new.city_id := r.city_id;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists delivery_rate_voids_antes on delivery_rate_voids;
create trigger delivery_rate_voids_antes before insert on delivery_rate_voids for each row execute function delivery_rate_anular();

create table if not exists delivery_rate_zones (
  id          bigint generated always as identity primary key,
  rate_id     bigint not null references delivery_rates (id),
  city_id     text not null references cities (id),
  name        text not null check (char_length(btrim(name)) between 2 and 40),
  extra_cents integer not null check (extra_cents between 0 and 2000),
  area        geography(polygon, 4326) not null,
  created_at  timestamptz not null default now()
);
create index if not exists delivery_rate_zones_area on delivery_rate_zones using gist (area);
create index if not exists delivery_rate_zones_tarifa on delivery_rate_zones (rate_id);

create table if not exists delivery_rate_peaks (
  id          bigint generated always as identity primary key,
  rate_id     bigint not null references delivery_rates (id),
  city_id     text not null references cities (id),
  days        smallint[] not null check (cardinality(days) between 1 and 7 and days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),  -- 0 = domingo
  starts      time not null,
  ends        time not null,
  created_at  timestamptz not null default now(),
  check (ends > starts)
);
create index if not exists delivery_rate_peaks_tarifa on delivery_rate_peaks (rate_id);

-- La hora en que nace una tarifa la pone la base (no se escribe): es lo que delivery_rate_hija compara.
create or replace function delivery_rates_antes() returns trigger language plpgsql as $$
begin new.created_at := now(); return new; end $$;
drop trigger if exists delivery_rates_antes on delivery_rates;
create trigger delivery_rates_antes before insert on delivery_rates for each row execute function delivery_rates_antes();

-- La zona y la ventana pico son de la misma ciudad que su tarifa y nacen CON ella, en la misma transacción (created_at = now(), la hora de la
-- transacción): colgarlas de una tarifa que ya existía cambiaría el precio sin versión nueva, sin motivo y sin auditoría (guardián tarifaSoloInsercion).
create or replace function delivery_rate_hija() returns trigger language plpgsql as $$
declare r delivery_rates;
begin
  select * into r from delivery_rates x where x.id = new.rate_id;
  if r.id is null then raise exception '%: la tarifa % no existe', tg_table_name, new.rate_id; end if;
  if r.created_at <> now() then
    raise exception '%: una zona o una hora pico nace con su tarifa (una tarifa nueva, con su motivo), no se cuelga de la tarifa %', tg_table_name, r.id;
  end if;
  new.city_id := r.city_id;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists delivery_rate_zones_ciudad on delivery_rate_zones;
create trigger delivery_rate_zones_ciudad before insert on delivery_rate_zones for each row execute function delivery_rate_hija();
drop trigger if exists delivery_rate_peaks_ciudad on delivery_rate_peaks;
create trigger delivery_rate_peaks_ciudad before insert on delivery_rate_peaks for each row execute function delivery_rate_hija();

-- «Mal tiempo»: interruptor manual del Super Admin por ciudad, con hora de fin obligatoria al prenderlo. Vale la decisión MÁS NUEVA que cubre el momento
-- (mal_tiempo_en, abajo): una «prendida» cubre de starts_at a ends_at; una «apagada», desde starts_at en adelante.
create table if not exists delivery_rate_weather (
  id          bigint generated always as identity primary key,
  city_id     text not null references cities (id),
  is_on       boolean not null,
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz,
  created_by  uuid not null references users (id),
  reason      text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at  timestamptz not null default now(),
  constraint delivery_rate_weather_fin check ((not is_on) or (ends_at is not null and ends_at > starts_at and ends_at <= starts_at + interval '24 hours'))
);
create index if not exists delivery_rate_weather_ciudad on delivery_rate_weather (city_id, starts_at desc, id desc);
create or replace function mal_tiempo_en(p_city text, p_at timestamptz) returns boolean language sql stable as $$
  select coalesce((select w.is_on from delivery_rate_weather w
                    where w.city_id = p_city and w.starts_at <= p_at and (not w.is_on or w.ends_at > p_at) order by w.id desc limit 1), false)
$$;

-- Nada de esto se edita ni se borra: un cambio es una fila nueva (con su motivo).
drop trigger if exists delivery_rates_inmutable on delivery_rates;
create trigger delivery_rates_inmutable before update or delete on delivery_rates for each row execute function reparto_solo_insercion();
drop trigger if exists delivery_rate_zones_inmutable on delivery_rate_zones;
create trigger delivery_rate_zones_inmutable before update or delete on delivery_rate_zones for each row execute function reparto_solo_insercion();
drop trigger if exists delivery_rate_peaks_inmutable on delivery_rate_peaks;
create trigger delivery_rate_peaks_inmutable before update or delete on delivery_rate_peaks for each row execute function reparto_solo_insercion();
drop trigger if exists delivery_rate_weather_inmutable on delivery_rate_weather;
create trigger delivery_rate_weather_inmutable before update or delete on delivery_rate_weather for each row execute function reparto_solo_insercion();
drop trigger if exists delivery_rate_voids_inmutable on delivery_rate_voids;
create trigger delivery_rate_voids_inmutable before update or delete on delivery_rate_voids for each row execute function reparto_solo_insercion();
-- Ni un truncate.
drop trigger if exists delivery_rates_sin_truncate on delivery_rates;
create trigger delivery_rates_sin_truncate before truncate on delivery_rates for each statement execute function reparto_solo_insercion();
drop trigger if exists delivery_rate_voids_sin_truncate on delivery_rate_voids;
create trigger delivery_rate_voids_sin_truncate before truncate on delivery_rate_voids for each statement execute function reparto_solo_insercion();

-- ════════════════════ (5) Cotización ════════════════════
create table if not exists delivery_quotes (
  id                   bigint generated always as identity primary key,
  city_id              text not null references cities (id),
  rate_id              bigint not null references delivery_rates (id),
  kind                 text not null check (kind in ('pedido', 'envio', 'mandao')),
  leg_id               bigint,                                    -- el tramo (9w-3); se ata una sola vez
  pickup               geography(point, 4326),                    -- null solo tras la purga (cotización que nunca fue tramo; ver cotizacion_purgar)
  dropoff              geography(point, 4326),
  -- El origen del repartidor NO se guarda (privacidad): la base comprueba al cotizar que es su último punto (< 100 m) y quedan solo quién y cuánto
  -- manejó (driver_user, route_meters, trip_meters).
  driver_user          uuid references users (id),                -- el repartidor cuyo punto se usó de origen (null = sin acercamiento)
  route_source         text not null check (route_source in ('osrm')),
  route_meters         integer not null check (route_meters >= 0),       -- todo el viaje (desde el origen, si lo hay)
  trip_meters          integer not null check (trip_meters >= 0 and trip_meters <= route_meters),  -- recogida → entrega (el alcance)
  trip_seconds         integer not null check (trip_seconds >= 0),       -- recogida → entrega (los minutos cuentan desde que recoge)
  miles                numeric(6, 1) not null check (miles >= 0),              -- lo que maneja el repartidor (con el acercamiento): su pago
  trip_miles           numeric(6, 1) not null check (trip_miles >= 0 and trip_miles <= miles),  -- recogida → entrega: lo que paga el cliente
  minutes              integer not null check (minutes >= 0),
  peak                 boolean not null,
  zone_id              bigint references delivery_rate_zones (id),
  rain                 boolean not null,
  subtotal_cents       integer not null default 0 check (subtotal_cents >= 0),
  lines                jsonb not null,
  driver_pay_cents     integer not null check (driver_pay_cents >= 0),
  customer_fee_cents   integer not null check (customer_fee_cents >= 0),  -- pedido: el cargo de delivery; envío y Mandao: el cargo de To'Latino
  service_cents        integer not null check (service_cents >= 0),       -- pedido: la comisión que ya paga el negocio (BA 1); envío y Mandao: 0
  customer_price_cents integer not null check (customer_price_cents >= 0),
  platform_cents       integer not null,                                   -- lo que le queda a To'Latino (puede ser negativo)
  created_by           uuid references users (id),
  created_at           timestamptz not null default now(),
  expires_at           timestamptz not null,
  purged_at            timestamptz,                               -- cuándo el barrido vació recogida y entrega (nunca fue tramo)
  constraint delivery_quotes_puntos check ((pickup is null) = (dropoff is null) and (pickup is null) = (purged_at is not null)),
  constraint delivery_quotes_purga_sin_tramo check (purged_at is null or leg_id is null)
);
create index if not exists delivery_quotes_ciudad on delivery_quotes (city_id, created_at desc, id desc);
create index if not exists delivery_quotes_tramo on delivery_quotes (leg_id) where leg_id is not null;
create index if not exists delivery_quotes_tarifa on delivery_quotes (rate_id);
create index if not exists delivery_quotes_por_purgar on delivery_quotes (expires_at) where leg_id is null and purged_at is null;

create or replace function delivery_quotes_antes() returns trigger language plpgsql as $$
begin
  -- Lo único que cambia: atar el tramo, una vez. Los montos y todo lo demás quedan como se cotizaron.
  if tg_op = 'UPDATE' and old.leg_id is null and new.leg_id is not null and old.purged_at is null
     and (to_jsonb(new) - 'leg_id') = (to_jsonb(old) - 'leg_id') then return new; end if;
  -- Y la purga, una vez y solo desde cotizacion_purgar (la marca tl.cotizacion_purga): una cotización que nunca fue tramo, vencida hace más de
  -- ubic_retener_dias, pierde recogida y entrega (los montos y la ruta medida quedan).
  if tg_op = 'UPDATE' and current_setting('tl.cotizacion_purga', true) = '1' and old.leg_id is null and new.leg_id is null
     and old.purged_at is null and new.pickup is null and new.dropoff is null and new.purged_at = now()
     and old.expires_at < now() - make_interval(days => coalesce(cfg_int('ubic_retener_dias'), 14))
     and (to_jsonb(new) - 'pickup' - 'dropoff' - 'purged_at') = (to_jsonb(old) - 'pickup' - 'dropoff' - 'purged_at') then return new; end if;
  raise exception 'delivery_quotes es solo de inserción (la cotización guardada manda)';
end $$;
drop trigger if exists delivery_quotes_inmutable on delivery_quotes;
create trigger delivery_quotes_inmutable before update or delete on delivery_quotes for each row execute function delivery_quotes_antes();
drop trigger if exists delivery_quotes_sin_truncate on delivery_quotes;
create trigger delivery_quotes_sin_truncate before truncate on delivery_quotes for each statement execute function reparto_solo_insercion();

-- La purga de las cotizaciones que nunca fueron tramo (privacidad: recogida y entrega son direcciones). La llama el barrido (lib/barrido.ts ›
-- «cotizaciones»), por tandas. Plazo: ubic_retener_dias (14 por defecto), el mismo de la ruta del repartidor. Las atadas a un tramo siguen la
-- retención del tramo (9w-12).
create or replace function cotizacion_purgar(lim integer default 5000) returns integer language plpgsql as $$
declare n integer;
begin
  perform set_config('tl.cotizacion_purga', '1', true);
  with v as (select id from delivery_quotes where leg_id is null and purged_at is null
              and expires_at < now() - make_interval(days => coalesce(cfg_int('ubic_retener_dias'), 14)) order by expires_at limit lim for update skip locked),
       u as (update delivery_quotes q set pickup = null, dropoff = null, purged_at = now() from v where q.id = v.id returning 1)
  select count(*) into n from u;
  perform set_config('tl.cotizacion_purga', '', true);
  return n;
end $$;

-- La cuenta, en centavos exactos (numeric, nunca coma flotante). Una sola definición: cotizar_tramo la usa y la prueba «Hecho» (rep9w1) la compara con
-- quote() del prototipo (Tarifas-Admin). Medio centavo, hacia arriba. Las líneas suman el total. La propina no entra (va aparte, 100 % del repartidor).
-- zona_cents: el extra de la zona que toca (null = ninguna). Devuelve las líneas como claves (las palabras ES/EN las pone la app).
create or replace function cotizacion_calcular(r delivery_rates, millas numeric, minutos integer, pico boolean, zona_cents integer, lluvia boolean, subtotal_cents integer)
returns jsonb language plpgsql immutable as $$
declare l jsonb := '[]'::jsonb; t integer; c integer; fee integer; svc integer;
begin
  if millas is null or millas < 0 or minutos is null or minutos < 0 then raise exception 'cotización: millas y minutos del servidor'; end if;
  l := l || jsonb_build_object('k', 'base', 'cents', r.base_cents);
  c := round(millas * r.per_mile_cents)::integer;
  l := l || jsonb_build_object('k', 'miles', 'cents', c, 'miles', millas, 'rate_cents', r.per_mile_cents);
  t := r.base_cents + c;
  if r.per_minute_on then
    c := minutos * r.per_minute_cents; t := t + c;
    l := l || jsonb_build_object('k', 'minutes', 'cents', c, 'minutes', minutos, 'rate_cents', r.per_minute_cents);
  end if;
  if r.peak_on and pico then t := t + r.peak_cents; l := l || jsonb_build_object('k', 'peak', 'cents', r.peak_cents); end if;
  if r.zone_on and zona_cents is not null then t := t + zona_cents; l := l || jsonb_build_object('k', 'zone', 'cents', zona_cents); end if;
  if lluvia then t := t + r.rain_cents; l := l || jsonb_build_object('k', 'rain', 'cents', r.rain_cents); end if;
  if t < r.floor_cents then l := l || jsonb_build_object('k', 'floor', 'cents', r.floor_cents - t); t := r.floor_cents; end if;
  fee := r.fee_cents + round(greatest(0, millas - r.fee_miles) * r.fee_extra_cents)::integer;
  svc := greatest(r.service_min_cents, round(coalesce(subtotal_cents, 0)::numeric * r.service_bp / 10000)::integer);
  return jsonb_build_object('lines', l, 'total', t, 'fee', fee, 'svc', svc, 'margin', fee + svc - t);
end $$;

-- La cotización de un tramo, guardada. La llama SOLO lib/reparto-tarifas.ts › cotizar, con la ruta que el servidor midió (guardián millasDelServidor).
-- Con repartidor (p_driver): el origen es SU último punto, el que guarda la base (driver_profiles.last_geom, en línea); p_origin tiene que ser ese punto
-- (el que el servidor le pasó a la ruta), a menos de 100 m. p_origin NO se guarda (privacidad): queda driver_user. El acercamiento (origen → recogida) tiene el mismo tope que el viaje (max_miles) y se le paga
-- al repartidor, pero el cliente paga SOLO recogida → entrega (decisión pendiente del fundador; lo seguro: el cliente no paga el acercamiento).
-- Errores con prefijo: «reparto: sin tarifa», «reparto: muy lejos», «reparto: repartidor muy lejos», «reparto: origen».
create or replace function cotizar_tramo(p_city text, p_kind text, p_pickup geography, p_dropoff geography, p_driver uuid, p_origin geography,
                                         p_meters integer, p_trip_meters integer, p_trip_seconds integer, p_subtotal integer, p_at timestamptz, p_by uuid)
returns delivery_quotes language plpgsql as $$
declare r delivery_rates; tz text; mi numeric; mins integer; viaje numeric; acerca numeric; pico boolean; z delivery_rate_zones; lluvia boolean;
        q jsonb; qc jsonb; fila delivery_quotes; hora timestamp; punto geography;
begin
  if p_kind not in ('pedido', 'envio', 'mandao') then raise exception 'reparto: tipo de cotización %', p_kind; end if;
  if p_pickup is null or p_dropoff is null then raise exception 'reparto: recogida y entrega'; end if;
  -- Revisión 4 de 9w-1: solo ahora (ni pasado ni futuro): la tarifa, la hora pico y el mal tiempo son los de este momento.
  if p_at is null or p_at <> now() then raise exception 'reparto: la cotización es de ahora (p_at = now())'; end if;
  if p_meters is null or p_trip_meters is null or p_trip_seconds is null or p_trip_meters < 0 or p_trip_seconds < 0 or p_meters < p_trip_meters
     or (p_origin is null and p_meters <> p_trip_meters) then raise exception 'reparto: sin ruta del servidor'; end if;
  if p_origin is not null then
    select pr.last_geom into punto from driver_profiles pr where pr.user_id = p_driver and pr.online;
    if p_driver is null or punto is null or not st_dwithin(punto, p_origin, 100) then raise exception 'reparto: origen que no es el punto del repartidor'; end if;
  elsif p_driver is not null then raise exception 'reparto: origen del repartidor sin su ruta';
  end if;
  select * into r from delivery_rates x where x.city_id = p_city and x.effective_from <= p_at
     and not exists (select 1 from delivery_rate_voids v where v.rate_id = x.id) order by x.effective_from desc, x.id desc limit 1;
  if r.id is null then raise exception 'reparto: sin tarifa en %', p_city; end if;
  select timezone into tz from cities where id = p_city;
  -- Millas a la décima (lo que se enseña: «1.4 mi × $0.75» tiene que dar la línea). p_meters es todo el viaje (desde el origen si lo hay).
  mi := round(p_meters / 1609.344, 1);
  mins := round(p_trip_seconds / 60.0)::integer;
  -- El alcance se mide en el viaje del pedido (recogida → entrega, por la ruta); el acercamiento, con el mismo tope.
  viaje := round(p_trip_meters / 1609.344, 1);
  if viaje > r.max_miles then raise exception 'reparto: muy lejos (% mi, hasta % mi)', viaje, r.max_miles; end if;
  acerca := round((p_meters - p_trip_meters) / 1609.344, 1);
  if acerca > r.max_miles then raise exception 'reparto: repartidor muy lejos (% mi, hasta % mi)', acerca, r.max_miles; end if;
  hora := p_at at time zone coalesce(tz, 'America/New_York');
  pico := exists (select 1 from delivery_rate_peaks k where k.rate_id = r.id and extract(dow from hora)::smallint = any (k.days)
                   and hora::time >= k.starts and hora::time < k.ends);
  select * into z from delivery_rate_zones x where x.rate_id = r.id and (st_covers(x.area, p_pickup) or st_covers(x.area, p_dropoff))
   order by x.extra_cents desc, x.id limit 1;
  lluvia := mal_tiempo_en(p_city, p_at);
  -- Lo que gana el repartidor: todo lo que maneja. Lo que paga el cliente: solo recogida → entrega (la misma cuenta, con las millas del viaje).
  q := cotizacion_calcular(r, mi, mins, pico, z.extra_cents, lluvia, coalesce(p_subtotal, 0));
  qc := case when acerca = 0 then q else cotizacion_calcular(r, viaje, mins, pico, z.extra_cents, lluvia, coalesce(p_subtotal, 0)) end;
  insert into delivery_quotes (city_id, rate_id, kind, pickup, dropoff, driver_user, route_source, route_meters, trip_meters, trip_seconds, miles, trip_miles, minutes,
                               peak, zone_id, rain, subtotal_cents, lines, driver_pay_cents, customer_fee_cents, service_cents, customer_price_cents, platform_cents,
                               created_by, created_at, expires_at)
  values (p_city, r.id, p_kind, p_pickup, p_dropoff, p_driver, 'osrm', p_meters, p_trip_meters, p_trip_seconds,
          mi, viaje, mins, pico, z.id, lluvia, coalesce(p_subtotal, 0), q -> 'lines', (q ->> 'total')::integer,
          case p_kind when 'pedido' then (qc ->> 'fee')::integer when 'envio' then r.envio_fee_cents else r.mandao_fee_cents end,
          case p_kind when 'pedido' then (qc ->> 'svc')::integer else 0 end,
          case p_kind when 'pedido' then (qc ->> 'fee')::integer when 'envio' then (qc ->> 'total')::integer + r.envio_fee_cents else (qc ->> 'total')::integer + r.mandao_fee_cents end,
          case p_kind when 'pedido' then (qc ->> 'fee')::integer + (qc ->> 'svc')::integer - (q ->> 'total')::integer
                      when 'envio' then (qc ->> 'total')::integer + r.envio_fee_cents - (q ->> 'total')::integer
                      else (qc ->> 'total')::integer + r.mandao_fee_cents - (q ->> 'total')::integer end,
          p_by, now(), now() + make_interval(mins => r.quote_ttl_minutes))
  returning * into fila;
  return fila;
end $$;

commit;
