-- 0856 · 23 dic · C-6, pieza 8 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 2 y 14). El negocio manda de 1 a 6 fotos de su carta y sale un BORRADOR que él revisa.
--   · menu_readings: una lectura, de un negocio. leyendo → lista | fallo; lista → aplicada | descartada. Lo que ya cerró no cambia y no guarda el borrador. Una a la vez por negocio
--     (índice único). El borrador nunca trae alérgenos ni marcas de dieta (check).
--   · menu_reading_photos: la llave de cada foto, en privado/carta/. No pasa por media: no entra a ninguna galería ni a la revisión de fotos públicas. Con purged_at, su archivo ya se borró.
--   · Las dos con RLS «negocio» (como stripe_accounts, 0467): el negocio que se declara ve y escribe lo suyo, después de que el servidor comprobó «Lo que vendes»; el equipo y el sistema.
--   · menu_reading_spend y menu_reading_reservations: el tope del día de todos los negocios, contado como el de El Compa y el de las fotos: carta_reservar aparta el máximo ANTES de
--     llamar, carta_anotar pone el costo real DESPUÉS. La reserva que nadie cerró en 15 min (proceso caído) se cuenta entera: no se sabe si se cobró.
--   · Configuración › El Compa: carta_tope_dia_cents y carta_negocio_dia. Interruptor carta_foto, por ciudad, APAGADO.
-- El borrador sin aplicar se borra a los 30 días y las fotos al cerrar la lectura (lib/carta-foto.ts, en el barrido central).
-- compatible: tablas, funciones, dos claves y un interruptor nuevos; la app anterior no los usa.
-- Vuelta atrás: apagar carta_foto. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists menu_readings (
  id            uuid primary key default gen_random_uuid(),
  business_id   text not null references businesses (id),
  city_id       text not null references cities (id),
  created_by    uuid not null references users (id),
  status        text not null default 'leyendo' check (status in ('leyendo', 'lista', 'fallo', 'aplicada', 'descartada')),
  draft         jsonb,
  reason        text check (reason in ('sin_servicio', 'tope', 'error', 'nada', 'caducada', 'vencida')),
  engine        text check (engine in ('claude', 'simulador')),
  pages_n       smallint not null check (pages_n between 1 and 6),
  cost_microusd bigint not null default 0 check (cost_microusd >= 0),
  items_added   smallint check (items_added between 0 and 300),
  closed_by     uuid references users (id),
  created_at    timestamptz not null default now(),
  read_at       timestamptz,
  closed_at     timestamptz,
  constraint menu_readings_borrador check ((draft is not null) = (status = 'lista')),
  constraint menu_readings_borrador_forma check (draft is null or (jsonb_typeof(draft) = 'object' and pg_column_size(draft) <= 400000
    and draft::text !~* '"(dietary|tags|allergens?|al[eé]rgenos?|dieta)" *:'))
);
create unique index if not exists menu_readings_una_a_la_vez on menu_readings (business_id) where status = 'leyendo';
create index if not exists menu_readings_negocio_idx on menu_readings (business_id, created_at desc);
create index if not exists menu_readings_abiertas_idx on menu_readings (created_at) where status in ('leyendo', 'lista');

create table if not exists menu_reading_photos (
  id          uuid primary key,
  business_id text not null references businesses (id),
  reading_id  uuid references menu_readings (id),
  object_key  text not null unique check (object_key ~ '^privado/carta/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'),
  uploaded_by uuid not null references users (id),
  created_at  timestamptz not null default now(),
  purged_at   timestamptz
);
create index if not exists menu_reading_photos_lectura_idx on menu_reading_photos (reading_id) where reading_id is not null;
create index if not exists menu_reading_photos_por_borrar_idx on menu_reading_photos (created_at) where purged_at is null;

create or replace function menu_readings_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'carta: una lectura no se borra'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'leyendo' then raise exception 'carta: una lectura empieza leyendo'; end if;
    select b.city_id into new.city_id from businesses b where b.id = new.business_id;
    new.created_at := now(); new.read_at := null; new.closed_at := null; new.closed_by := null; new.items_added := null; new.cost_microusd := 0;
    return new;
  end if;
  if (new.id, new.business_id, new.city_id, new.created_by, new.pages_n, new.created_at) is distinct from (old.id, old.business_id, old.city_id, old.created_by, old.pages_n, old.created_at) then
    raise exception 'carta: de una lectura solo cambia su estado';
  end if;
  if not ((old.status = 'leyendo' and new.status in ('lista', 'fallo')) or (old.status = 'lista' and new.status in ('aplicada', 'descartada'))) then
    raise exception 'carta: una lectura no pasa de % a %', old.status, new.status using errcode = '23514', constraint = 'menu_readings_pasos';
  end if;
  if old.status = 'leyendo' then new.read_at := now(); end if;
  if new.status <> 'lista' then new.closed_at := now(); end if;
  return new;
end $$;
drop trigger if exists menu_readings_antes on menu_readings;
create trigger menu_readings_antes before insert or update or delete on menu_readings for each row execute function menu_readings_antes();

-- Una foto se ata a una lectura una sola vez, del mismo negocio (lo mira quien escribe: con RLS, solo ve lo suyo), y su archivo se borra una vez.
create or replace function menu_reading_photos_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'carta: la fila de una foto no se borra'; end if;
  if (new.id, new.business_id, new.object_key, new.uploaded_by, new.created_at) is distinct from (old.id, old.business_id, old.object_key, old.uploaded_by, old.created_at)
     or (old.reading_id is not null and new.reading_id is distinct from old.reading_id) or (old.purged_at is not null and new.purged_at is distinct from old.purged_at) then
    raise exception 'carta: esa foto ya es de una lectura';
  end if;
  return new;
end $$;
drop trigger if exists menu_reading_photos_antes on menu_reading_photos;
create trigger menu_reading_photos_antes before update or delete on menu_reading_photos for each row execute function menu_reading_photos_antes();

alter table menu_readings enable row level security;
alter table menu_readings force row level security;
drop policy if exists acceso on menu_readings;
create policy acceso on menu_readings to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));
alter table menu_reading_photos enable row level security;
alter table menu_reading_photos force row level security;
drop policy if exists acceso on menu_reading_photos;
create policy acceso on menu_reading_photos to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));

-- ── El tope del día (hora de la costa este, como el mes de El Compa) ──
create table if not exists menu_reading_spend (
  day               date primary key,
  spent_microusd    bigint not null default 0 check (spent_microusd >= 0),
  reserved_microusd bigint not null default 0 check (reserved_microusd >= 0),
  updated_at        timestamptz not null default now()
);
create table if not exists menu_reading_reservations (
  id            uuid primary key default gen_random_uuid(),
  day           date not null references menu_reading_spend (day),
  model         text not null references compa_models (id),
  max_microusd  bigint not null check (max_microusd > 0),
  cost_microusd bigint check (cost_microusd >= 0),
  created_at    timestamptz not null default now(),
  closed_at     timestamptz,
  check ((cost_microusd is null) = (closed_at is null))
);
create index if not exists menu_reading_reservations_abiertas on menu_reading_reservations (created_at) where closed_at is null;
create or replace function menu_reading_reservations_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'carta: una reserva del tope no se borra'; end if;
  if old.closed_at is not null or new.closed_at is null or (new.id, new.day, new.model, new.max_microusd, new.created_at) is distinct from (old.id, old.day, old.model, old.max_microusd, old.created_at) then
    raise exception 'carta: una reserva del tope se cierra una sola vez';
  end if;
  return new;
end $$;
drop trigger if exists menu_reading_reservations_antes on menu_reading_reservations;
create trigger menu_reading_reservations_antes before update or delete on menu_reading_reservations for each row execute function menu_reading_reservations_antes();
create or replace function menu_reading_spend_no_borra() returns trigger language plpgsql as $$
begin raise exception 'carta: el gasto de un día no se borra'; end $$;
drop trigger if exists menu_reading_spend_no_borra on menu_reading_spend;
create trigger menu_reading_spend_no_borra before delete on menu_reading_spend for each row execute function menu_reading_spend_no_borra();

-- Reservar ANTES de llamar: atómico, con muchas a la vez la suma nunca pasa. null = al tope o modelo apagado.
create or replace function carta_reservar(p_model text, p_in_max bigint, p_out_max bigint) returns uuid language plpgsql as $$
declare hoy date := (now() at time zone zona_ciudad(null))::date; /* el tope es de To'Latino, no de un negocio: el día de la casa */ maxi bigint; tope bigint := cfg_int('carta_tope_dia_cents')::bigint * 10000; r uuid;
begin
  if not exists (select 1 from compa_models where id = p_model and status = 'on') then return null; end if;
  maxi := greatest(1, compa_costo(p_model, p_in_max, 0, 0, p_out_max));
  insert into menu_reading_spend (day) values (hoy) on conflict (day) do nothing;
  update menu_reading_spend set reserved_microusd = reserved_microusd + maxi, updated_at = now() where day = hoy and spent_microusd + reserved_microusd + maxi <= tope;
  if not found then return null; end if;
  insert into menu_reading_reservations (day, model, max_microusd) values (hoy, p_model, maxi) returning id into r;
  return r;
end $$;
-- Liquidar DESPUÉS, una vez: el costo de los tokens; si no se sabe (tiempo agotado, red caída), lo reservado.
create or replace function carta_anotar(p_reserva uuid, p_in bigint, p_cache_read bigint, p_cache_write bigint, p_out bigint, p_cobrar_reservado boolean default false) returns bigint language plpgsql as $$
declare v menu_reading_reservations; costo bigint;
begin
  select * into v from menu_reading_reservations where id = p_reserva for update;
  if not found or v.closed_at is not null then raise exception 'carta: esa reserva no existe o ya se cerró' using hint = 'carta_reserva_cerrada'; end if;
  costo := case when p_cobrar_reservado then v.max_microusd else coalesce(compa_costo(v.model, p_in, p_cache_read, p_cache_write, p_out), 0) end;
  update menu_reading_reservations set cost_microusd = costo, closed_at = now() where id = p_reserva;
  update menu_reading_spend set reserved_microusd = greatest(0, reserved_microusd - v.max_microusd), spent_microusd = spent_microusd + costo, updated_at = now() where day = v.day;
  return costo;
end $$;
create or replace function carta_cerrar_colgadas(p_min integer default 15) returns integer language plpgsql as $$
declare v record; n integer := 0;
begin
  for v in select r.id from menu_reading_reservations r where r.closed_at is null and r.created_at < now() - make_interval(mins => p_min) order by r.created_at limit 500 for update skip locked loop
    perform carta_anotar(v.id, 0, 0, 0, 0, true);
    n := n + 1;
  end loop;
  return n;
end $$;

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('carta_tope_dia_cents', 0, 50000, 500, '{"es":"centavos al día","en":"cents per day"}', 'compa', '{"es":"Leer la carta de una foto · gasto al día","en":"Reading a menu photo · daily spend"}',
    '{"es":"Lo máximo que se gasta en IA en un día leyendo cartas, entre todos los negocios. Al tope se le dice al negocio y escribe sus platos a mano. 500 = $5. 0 = no se lee ninguna.","en":"The most spent on AI in one day reading menus, across every business. At the cap the business is told and types its items by hand. 500 = $5. 0 = none are read."}', 260),
  ('carta_negocio_dia', 1, 50, 5, '{"es":"lecturas","en":"readings"}', 'compa', '{"es":"Leer la carta de una foto · veces por negocio al día","en":"Reading a menu photo · times per business per day"}',
    '{"es":"Cuántas veces al día puede un negocio mandar a leer su carta. Cada vez son de 1 a 6 fotos.","en":"How many times a day a business can have its menu read. Each time takes 1 to 6 photos."}', 261)
on conflict (key) do nothing;

insert into feature_flags (key, enabled, scopable, note) values
  ('carta_foto', false, true, 'C-6 · Leer la carta de una foto: el negocio manda fotos de su carta a la IA de El Compa y revisa un borrador. Apagado de fábrica; por ciudad.')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
