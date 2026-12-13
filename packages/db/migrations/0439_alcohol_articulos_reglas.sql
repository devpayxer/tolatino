-- 0439 · 9al-1 (decisión BQ; plan docs/diseno/plan/alcohol.md §3.2 y §4.5) · Alcohol: el ARTÍCULO clasificado, las REGLAS por tipo de licencia y las
-- DIRECCIONES donde no se entrega. Lo escribe un modelo y lo revisa otro (regla 14). Solo expande; nada se borra (estados); las reglas son versiones de
-- solo inserción. Aquí NO se decide si algo se vende: eso es alcohol_puede_vender (0442, 9al-5), que lee lo de aquí.
-- (1) items: alcohol_class (cerveza · vino · rtd · licor), alcohol_ml (lo que trae UNA unidad vendida, para sumar contra el límite) y alcohol_abv
--     (informativo). Coherencia: clase y contenido van juntos; un artículo clasificado es restricted = 'alcohol' y 21+; nunca EBT.
--     items_edad_en_tienda (0064) se REEMPLAZA por «age_min = 0 or in_store_only or alcohol_class is not null»: tabaco, vape y el alcohol SIN clasificar
--     siguen atados a la tienda; que uno clasificado se pueda pedir lo decide alcohol_puede_vender, no esta restricción.
-- (2) alcohol_rules: horas, límites por clase, qué clases se entregan, transportista, RAMP, solo tarjeta y un pedido vivo, por estado y tipo de licencia,
--     versionadas y SOLO DE INSERCIÓN con quién y su motivo (3 a 200), como drive_city_rules (0421). La de fábrica la inserta solo una migración
--     (fabrica = true, sin persona) con los valores de §2.1 del plan, que NO están confirmados: nacen con verificado_por_abogado = false. El Super Admin
--     las cambia con una versión nueva (lib/alcohol-reglas.ts › nuevaVersionRegla). alcohol_regla(estado, tipo) = la última.
--     Horas: por día ISO (1 lunes … 7 domingo) un tramo [abre, cierra) en minutos del día de la ciudad, o null = cerrado; hours_domingo es el tramo del
--     domingo con permiso dominical. alcohol_en_horas(regla, permiso_domingo, momento, zona) responde con la hora LOCAL (cambio de horario incluido).
--     alcohol_limite_ml(regla, clase, permiso_vino, permiso_rtd): el máximo de una clase para esa licencia (vino y cocteles listos, 0 sin su permiso).
-- (3) alcohol_zonas_sin_entrega: zonas donde no se entrega alcohol (municipio seco, campus, otro local con licencia, otro), por código postal (GIN) o
--     polígono (GIST). Nada se borra: se retira con quién, cuándo y motivo. alcohol_direccion_prohibida(punto, zip, estado, calidad) da el motivo o null:
--     fuera de Pennsylvania, sin ubicación exacta (geo_quality distinta de numero, puerta o punto) o dentro de una zona activa = prohibida.
-- compatible: columnas nuevas con null, tablas y funciones nuevas. La restricción nueva de items acepta todo lo que aceptaba la vieja (es más ancha solo
--     para un artículo con alcohol_class, que la app anterior nunca escribe): ninguna fila existente falla al validarla.
-- Volver atrás: la app anterior no lee nada de esto. Para volver a la restricción vieja: «update items set alcohol_class = null, alcohol_ml = null» no hace
--     falta mientras ningún artículo esté clasificado; si los hay, primero se marcan in_store_only.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ════════════════════ (1) El artículo ════════════════════
alter table items add column if not exists alcohol_class text;
alter table items add column if not exists alcohol_ml integer;
alter table items add column if not exists alcohol_abv numeric(4, 1);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'items_alcohol_forma') then
    alter table items add constraint items_alcohol_forma check (
          (alcohol_class is null or alcohol_class in ('cerveza', 'vino', 'rtd', 'licor'))
      and (alcohol_ml is null or alcohol_ml between 30 and 60000)
      and (alcohol_abv is null or alcohol_abv between 0.5 and 80)
      and (alcohol_class is null) = (alcohol_ml is null)
      and (alcohol_abv is null or alcohol_class is not null)
      and (alcohol_class is null or (restricted = 'alcohol' and age_min = 21))) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'items_alcohol_sin_ebt') then
    alter table items add constraint items_alcohol_sin_ebt check (not (ebt and alcohol_class is not null)) not valid;
  end if;
end $$;
-- Aparte (el patrón de 0195 y 0424): «not valid» y se valida en su propia sentencia; las columnas son nuevas (todo null), ninguna fila falla.
alter table items validate constraint items_alcohol_forma;
alter table items validate constraint items_alcohol_sin_ebt;

-- contraer: items_edad_en_tienda se reemplaza por una más ancha SOLO para el alcohol clasificado; la app anterior nunca escribe alcohol_class.
alter table items drop constraint if exists items_edad_en_tienda;
alter table items add constraint items_edad_en_tienda check (age_min = 0 or in_store_only or alcohol_class is not null) not valid;
alter table items validate constraint items_edad_en_tienda;
create index if not exists items_alcohol_idx on items (business_id) where alcohol_class is not null and removed_at is null;

-- ════════════════════ (2) Las reglas por tipo de licencia ════════════════════
-- Un tramo: [abre, cierra) en minutos del día, 0 ≤ abre < cierra ≤ 1440 (no cruza la medianoche en esta versión).
create or replace function alcohol_tramo_ok(t jsonb) returns boolean language sql immutable as $$
  select t is null or t = 'null'::jsonb or (jsonb_typeof(t) = 'array' and jsonb_array_length(t) = 2
     and jsonb_typeof(t->0) = 'number' and jsonb_typeof(t->1) = 'number'
     and (t->>0)::numeric = trunc((t->>0)::numeric) and (t->>1)::numeric = trunc((t->>1)::numeric)
     and (t->>0)::int >= 0 and (t->>0)::int < (t->>1)::int and (t->>1)::int <= 1440)
$$;
-- Las horas de la semana: exactamente las claves 1 … 7, cada una un tramo o null.
create or replace function alcohol_horas_ok(h jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(h) = 'object'
     and (select array_agg(k order by k) from jsonb_object_keys(h) k) = array['1', '2', '3', '4', '5', '6', '7']
     and (select bool_and(alcohol_tramo_ok(h->k)) from jsonb_object_keys(h) k)
$$;

create table if not exists alcohol_rules (
  id                     bigint generated always as identity primary key,
  state                  text not null check (state = 'PA'),
  type_key               text not null references alcohol_license_types (key),
  hours                  jsonb not null check (alcohol_horas_ok(hours)),
  hours_domingo          jsonb check (hours_domingo is null or (hours_domingo <> 'null'::jsonb and alcohol_tramo_ok(hours_domingo))),
  cerveza_ml_max         integer not null check (cerveza_ml_max between 0 and 60000),
  vino_ml_max            integer not null check (vino_ml_max between 0 and 60000),
  rtd_ml_max             integer not null check (rtd_ml_max between 0 and 60000),
  licor_ml_max           integer not null check (licor_ml_max between 0 and 60000),
  entrega_clases         text[] not null check (entrega_clases <@ array['cerveza', 'vino', 'rtd', 'licor'] and array_position(entrega_clases, null) is null),
  exige_transportista    boolean not null,
  exige_ramp             boolean not null,
  solo_tarjeta           boolean not null,
  un_pedido_activo       boolean not null,
  verificado_por_abogado boolean not null default false,
  fabrica                boolean not null default false,
  created_by             uuid references users (id),
  reason                 text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at             timestamptz not null default now(),
  constraint alcohol_rules_quien check (fabrica = (created_by is null))
);
create index if not exists alcohol_rules_vigente on alcohol_rules (state, type_key, id desc);

-- La de fábrica solo la inserta una migración (el dueño de la base); una versión del equipo lleva una persona del equipo activa.
create or replace function alcohol_rules_antes() returns trigger language plpgsql as $$
begin
  new.created_at := now();
  if new.fabrica and not acceso_es_dueno() then
    raise exception 'alcohol: la regla de fábrica solo la pone una migración' using errcode = '42501', hint = 'alc_regla_fabrica';
  end if;
  if not new.fabrica and not exists (select 1 from staff_members s where s.user_id = new.created_by and s.status = 'active') then
    raise exception 'alcohol: las reglas las cambia una persona del equipo de To''Latino' using errcode = '42501', hint = 'alc_regla_equipo';
  end if;
  if not new.fabrica then
    -- La regla vale para todo el estado: la cambia una persona del equipo de todas las ciudades, la misma que la app declaró (lib/acceso-db.ts).
    if not exists (select 1 from staff_members s where s.user_id = new.created_by and s.status = 'active' and cardinality(s.cities) = 0) then
      raise exception 'alcohol: las reglas las cambia el equipo de todas las ciudades' using errcode = '42501', hint = 'alc_regla_ciudad';
    end if;
    perform acceso_exigir_equipo(new.created_by, 'alcohol_rules.version');
  end if;
  return new;
end $$;
drop trigger if exists alcohol_rules_antes on alcohol_rules;
create trigger alcohol_rules_antes before insert on alcohol_rules for each row execute function alcohol_rules_antes();
drop trigger if exists alcohol_rules_inmutable on alcohol_rules;
create trigger alcohol_rules_inmutable before update or delete on alcohol_rules for each row execute function reparto_solo_insercion();
drop trigger if exists alcohol_rules_sin_truncate on alcohol_rules;
create trigger alcohol_rules_sin_truncate before truncate on alcohol_rules for each statement execute function reparto_solo_insercion();

-- Valores de fábrica (plan §2.1). NADA de esto está confirmado por el abogado: las horas son un tope prudente INVENTADO (9:00–23:00 de lunes a sábado,
-- domingo cerrado salvo permiso 11:00–23:00), 192 oz de cerveza (5678 ml), vino 3 L y cocteles listos 192 oz solo con su permiso, licor 0; a domicilio
-- solo cerveza, con transportista y RAMP, solo con tarjeta y un pedido vivo por persona y negocio. La E (solo cerveza): vino y cocteles en 0.
insert into alcohol_rules (state, type_key, hours, hours_domingo, cerveza_ml_max, vino_ml_max, rtd_ml_max, licor_ml_max, entrega_clases,
                           exige_transportista, exige_ramp, solo_tarjeta, un_pedido_activo, verificado_por_abogado, fabrica, created_by, reason)
select v.t, v.k, '{"1":[540,1380],"2":[540,1380],"3":[540,1380],"4":[540,1380],"5":[540,1380],"6":[540,1380],"7":null}'::jsonb, '[660,1380]'::jsonb,
       5678, v.vino, v.rtd, 0, array['cerveza'], true, true, true, true, false, true, null,
       'De fábrica (plan alcohol §2.1): tope prudente sin confirmar por el abogado'
  from (values ('PA', 'R', 3000, 5678), ('PA', 'H', 3000, 5678), ('PA', 'E', 0, 0)) v(t, k, vino, rtd)
 where not exists (select 1 from alcohol_rules r where r.state = v.t and r.type_key = v.k);

-- La regla que rige (la última versión).
create or replace function alcohol_regla(p_state text, p_type text) returns alcohol_rules language sql stable as $$
  select * from alcohol_rules r where r.state = p_state and r.type_key = p_type order by r.id desc limit 1
$$;

-- El máximo de una clase para una licencia: vino y cocteles listos solo con su permiso; una clase que no existe, 0.
create or replace function alcohol_limite_ml(p_rule bigint, p_clase text, p_vino boolean, p_rtd boolean) returns integer language sql stable as $$
  select coalesce((select case p_clase
            when 'cerveza' then r.cerveza_ml_max
            when 'vino' then case when p_vino then r.vino_ml_max else 0 end
            when 'rtd' then case when p_rtd then r.rtd_ml_max else 0 end
            when 'licor' then r.licor_ml_max
            else 0 end
     from alcohol_rules r where r.id = p_rule), 0)
$$;

-- ¿Ese momento cae dentro de las horas de la regla? Con la hora LOCAL de la zona (el cambio de horario lo resuelve «at time zone»). Domingo: el tramo
-- dominical si la licencia tiene permiso y la regla lo trae; si no, el del día 7. Sin regla: no (lo más estricto).
create or replace function alcohol_en_horas(p_rule bigint, p_domingo boolean, p_at timestamptz, p_tz text) returns boolean language sql stable as $$
  with r as (select * from alcohol_rules where id = p_rule),
       t as (select (p_at at time zone coalesce(p_tz, 'America/New_York')) as l),
       d as (select extract(isodow from t.l)::int as dia, (extract(hour from t.l) * 60 + extract(minute from t.l))::int as m from t),
       x as (select case when d.dia = 7 and p_domingo and r.hours_domingo is not null then r.hours_domingo else r.hours -> d.dia::text end as tramo, d.m
               from r, d)
  select coalesce((select jsonb_typeof(x.tramo) = 'array' and x.m >= (x.tramo->>0)::int and x.m < (x.tramo->>1)::int from x), false)
$$;

-- ════════════════════ (3) Direcciones donde no se entrega ════════════════════
create table if not exists alcohol_zonas_sin_entrega (
  id              bigint generated always as identity primary key,
  city_id         text references cities (id),
  state           text not null default 'PA' check (state ~ '^[A-Z]{2}$'),
  kind            text not null check (kind in ('municipio_seco', 'campus', 'local_con_licencia', 'otro')),
  name            text not null check (char_length(btrim(name)) between 2 and 120),
  geom            geography(MultiPolygon, 4326),
  zips            text[] not null default '{}' check (cardinality(zips) <= 200 and array_position(zips, null) is null),
  reason          text not null check (char_length(btrim(reason)) between 3 and 200),
  status          text not null default 'active' check (status in ('active', 'retired')),
  created_by      uuid not null references users (id),
  created_at      timestamptz not null default now(),
  retired_by      uuid references users (id),
  retired_at      timestamptz,
  retired_reason  text check (retired_reason is null or char_length(btrim(retired_reason)) between 3 and 200),
  constraint alcohol_zonas_sin_entrega_donde check (geom is not null or cardinality(zips) > 0),
  constraint alcohol_zonas_sin_entrega_zips check (array_to_string(zips, ',') ~ '^([0-9]{5}(,[0-9]{5})*)?$'),
  constraint alcohol_zonas_sin_entrega_retiro check ((status = 'retired') = (retired_at is not null) and (retired_at is null) = (retired_by is null) and (retired_at is null) = (retired_reason is null))
);
create index if not exists alcohol_zonas_sin_entrega_geom_idx on alcohol_zonas_sin_entrega using gist (geom) where status = 'active';
create index if not exists alcohol_zonas_sin_entrega_zips_idx on alcohol_zonas_sin_entrega using gin (zips) where status = 'active';
create index if not exists alcohol_zonas_sin_entrega_ciudad_idx on alcohol_zonas_sin_entrega (city_id, id desc);

-- Entra activa, de una persona del equipo activa; después lo único que cambia es retirarla (una vez, con quién y motivo). Nada se borra.
create or replace function alcohol_zonas_sin_entrega_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from staff_members s where s.user_id = new.created_by and s.status = 'active') then
      raise exception 'alcohol: las zonas las pone una persona del equipo de To''Latino' using errcode = '42501', hint = 'alc_zona_equipo';
    end if;
    -- De la ciudad de la zona (una zona de todo el estado, city_id null, solo el equipo de todas), la misma persona que la app declaró.
    if not exists (select 1 from staff_members s where s.user_id = new.created_by and s.status = 'active' and (cardinality(s.cities) = 0 or new.city_id = any(s.cities))) then
      raise exception 'alcohol: las zonas las pone el equipo de su ciudad' using errcode = '42501', hint = 'alc_zona_ciudad';
    end if;
    perform acceso_exigir_equipo(new.created_by, 'alcohol_zonas.agregar');
    new.status := 'active'; new.retired_by := null; new.retired_at := null; new.retired_reason := null; new.created_at := now();
    select coalesce(array_agg(distinct z order by z), '{}') into new.zips from unnest(new.zips) z;
    return new;
  end if;
  if old.status <> 'active' or new.status <> 'retired'
     or (new.city_id, new.state, new.kind, new.name, new.geom::text, new.zips, new.reason, new.created_by, new.created_at)
        is distinct from (old.city_id, old.state, old.kind, old.name, old.geom::text, old.zips, old.reason, old.created_by, old.created_at) then
    raise exception 'alcohol: una zona no se edita; se retira y se pone otra' using errcode = '23514', hint = 'alc_zona_inmutable';
  end if;
  if not exists (select 1 from staff_members s where s.user_id = new.retired_by and s.status = 'active') then
    raise exception 'alcohol: las zonas las retira una persona del equipo de To''Latino' using errcode = '42501', hint = 'alc_zona_equipo';
  end if;
  if not exists (select 1 from staff_members s where s.user_id = new.retired_by and s.status = 'active' and (cardinality(s.cities) = 0 or new.city_id = any(s.cities))) then
    raise exception 'alcohol: las zonas las retira el equipo de su ciudad' using errcode = '42501', hint = 'alc_zona_ciudad';
  end if;
  perform acceso_exigir_equipo(new.retired_by, 'alcohol_zonas.retirar');
  new.retired_at := now();
  return new;
end $$;
drop trigger if exists alcohol_zonas_sin_entrega_antes on alcohol_zonas_sin_entrega;
create trigger alcohol_zonas_sin_entrega_antes before insert or update on alcohol_zonas_sin_entrega for each row execute function alcohol_zonas_sin_entrega_antes();
drop trigger if exists alcohol_zonas_sin_entrega_sin_borrar on alcohol_zonas_sin_entrega;
create trigger alcohol_zonas_sin_entrega_sin_borrar before delete on alcohol_zonas_sin_entrega for each row execute function reparto_solo_insercion();
drop trigger if exists alcohol_zonas_sin_entrega_sin_truncate on alcohol_zonas_sin_entrega;
create trigger alcohol_zonas_sin_entrega_sin_truncate before truncate on alcohol_zonas_sin_entrega for each statement execute function reparto_solo_insercion();

-- ¿Se puede entregar alcohol en esa dirección? null = sí; si no, {motivo, zona, nombre}. Lo más estricto ante la duda: fuera de PA o sin ubicación exacta,
-- no. Por los índices GIN (zips) y GIST (geom) de las zonas activas.
create or replace function alcohol_direccion_prohibida(p_geo geography, p_zip text, p_state text, p_quality text) returns jsonb language sql stable as $$
  select case
    when coalesce(p_state, '') <> 'PA' then jsonb_build_object('motivo', 'fuera_de_pa', 'zona', null, 'nombre', null)
    when p_geo is null or coalesce(p_quality, '') not in ('numero', 'puerta', 'punto') then jsonb_build_object('motivo', 'ubicacion', 'zona', null, 'nombre', null)
    else (select jsonb_build_object('motivo', 'zona', 'zona', a.id, 'nombre', a.name)
            from alcohol_zonas_sin_entrega a
           where a.status = 'active'
             and ((p_zip is not null and a.zips @> array[p_zip]) or (a.geom is not null and st_covers(a.geom, p_geo)))
           order by a.id limit 1)
  end
$$;

select tolatino_privilegios();

commit;
