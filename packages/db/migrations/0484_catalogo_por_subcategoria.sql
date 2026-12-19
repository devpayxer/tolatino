-- 0484 · 18 dic · Servicios de Auto por subcategoría (fundador: «ajustar todo a una experiencia única basada en cada SUBCATEGORÍA … los servicios que
-- ofrecen … sincronizado en el panel del negocio, el Super Admin y la cuenta del usuario»). El flujo cuelga del servicio:
-- item → plantilla → subcategoría → familia.
--   · subcategory_profiles: cómo se comporta cada subcategoría (familia de flujo, botón principal, formas de cobrar permitidas, qué se le pregunta al
--     cliente, qué datos propios llena el negocio y cómo se llama su equipo). Una fila por subcategoría; sin fila, todo sigue como antes (Hogar y el resto).
--   · service_templates: los servicios sugeridos de cada subcategoría, SIN precio (el precio lo pone el negocio: ningún dato «del aire»). Nada se
--     borra: apagar es status 'off'. El contenido sale de packages/db/catalogo/auto.json (scripts/catalogo/generar.mjs, migración aparte).
--   · items.subcategory_id / items.template_id: de qué subcategoría y de qué plantilla salió un servicio del negocio (nulas: lo ya creado sigue igual).
--     Las llaves van «not valid» (no recorren items).
--   · Fusionar y Separar (0179) también mueven y devuelven los servicios: subcategory_merges.item_ids guarda cuáles se movieron. Las plantillas no se
--     mueven en una fusión (las de la fusionada quedan con ella, para cuando se separe).
--   · Arreglos de datos repetibles: NEG-AUTO-38 «deshuesadero» → «Deshuesadero» (y sus documentos de búsqueda); el ejemplo del nombre en Publica tu
--     negocio de Servicios de Auto decía el de barbería.
--
-- compatible: solo agrega (dos tablas nuevas, dos columnas nulas en items, una con valor de fábrica en subcategory_merges y llaves «not valid»); las
-- funciones de fusionar y separar conservan su firma y lo que hacían, y además mueven items.subcategory_id, que la app anterior no lee ni escribe.
-- Vuelta atrás: la app anterior ignora todo esto; para quitarlo, restaurar catalogo_fusionar y catalogo_separar de la 0179 (antes, un despliegue sin
--   lectores de items.subcategory_id); las tablas y columnas nuevas pueden quedarse (nada las lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ── Perfil de cada subcategoría ─────────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists subcategory_profiles (
  subcategory_id text primary key references subcategories (id),
  family         text not null check (family in ('taller', 'rapido', 'domicilio', 'cotiza', 'cristales', 'estetica', 'llantas', 'urgencia', 'piezas', 'flota')),
  cta            text not null check (cta in ('reservar', 'cotizar', 'pedir', 'llamar', 'piezas')),
  kinds          text[] not null check (cardinality(kinds) >= 1 and kinds <@ array[
                   'fijo', 'desde', 'cotiza', 'diag', 'lav', 'goma', 'insp', 'grua', 'visita', 'hora', 'area', 'pres', 'emer', 'plan',
                   'cons', 'tele', 'walk', 'free', 'proc', 'pct', 'pack', 'unid', 'asiento', 'priv', 'caja',
                   'cover', 'lista', 'mesa', 'vip', 'evento', 'fecha',
                   'curso', 'mes', 'semana', 'clase']::text[]),
  -- Qué se le pide al cliente: veh, vin, fotos, ubic ('req' | 'opt' | 'no'); sintomas, seguro (sí / no). Ninguna otra clave.
  ask            jsonb not null default '{}' check (
                   jsonb_typeof(ask) = 'object'
                   and (ask - array['veh', 'vin', 'fotos', 'ubic', 'sintomas', 'seguro']) = '{}'::jsonb
                   and coalesce(ask->>'veh', 'no') in ('req', 'opt', 'no') and coalesce(ask->>'vin', 'no') in ('req', 'opt', 'no')
                   and coalesce(ask->>'fotos', 'no') in ('req', 'opt', 'no') and coalesce(ask->>'ubic', 'no') in ('req', 'opt', 'no')
                   and coalesce(jsonb_typeof(ask->'sintomas'), 'boolean') = 'boolean' and coalesce(jsonb_typeof(ask->'seguro'), 'boolean') = 'boolean'),
  biz_fields     text[] not null default '{}' check (cardinality(biz_fields) <= 20 and array_to_string(biz_fields, ',') ~ '^([a-z0-9_]{2,40}(,|$))*$'),
  staff_label    jsonb check (staff_label is null or (jsonb_typeof(staff_label) = 'object' and coalesce(char_length(staff_label->>'es'), 0) between 2 and 40
                   and char_length(coalesce(staff_label->>'en', '')) <= 40 and (staff_label - array['es', 'en']) = '{}'::jsonb)),
  updated_at     timestamptz not null default now(),
  updated_by     uuid references users (id)
);

-- ── Servicios sugeridos de cada subcategoría (sin precio) ───────────────────────────────────────────────────────────────────────────
create table if not exists service_templates (
  id             bigint generated always as identity primary key,
  subcategory_id text not null references subcategories (id),
  key            text not null check (key ~ '^[a-z0-9_]{2,40}$'),
  sort           smallint not null default 0,
  -- coalesce: sin «es» (o con un nombre que no es objeto) el check falla, no pasa con NULL.
  name           jsonb not null check (coalesce(char_length(name->>'es'), 0) between 2 and 60 and char_length(coalesce(name->>'en', '')) <= 60),
  descr          jsonb not null default '{}' check (jsonb_typeof(descr) = 'object' and char_length(coalesce(descr->>'es', '')) <= 200 and char_length(coalesce(descr->>'en', '')) <= 200),
  svc_kind       text not null check (svc_kind = any (array[
                   'fijo', 'desde', 'cotiza', 'diag', 'lav', 'goma', 'insp', 'grua', 'visita', 'hora', 'area', 'pres', 'emer', 'plan',
                   'cons', 'tele', 'walk', 'free', 'proc', 'pct', 'pack', 'unid', 'asiento', 'priv', 'caja',
                   'cover', 'lista', 'mesa', 'vip', 'evento', 'fecha',
                   'curso', 'mes', 'semana', 'clase'])),
  duration_min   smallint check (duration_min between 5 and 480),
  -- Solo las claves de Attrs (apps/web/lib/oficios.ts).
  attrs          jsonb not null default '{}' check (jsonb_typeof(attrs) = 'object' and (attrs - array['rng', 'sz', 'days', 'w', 'walk', 'per', 'cred', 'alt', 'free', 'mh',
                   'u', 'min', 'sur', 'fr', 'cls', 'sym', 'inc', 'no', 'x']) = '{}'::jsonb),
  -- Hasta 3 preguntas al cliente: cada una un objeto {es, en} con «es» de 2 letras o más (un número, una lista o un objeto sin «es» fallan).
  questions      jsonb not null default '[]' check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 3
                   and not jsonb_path_exists(questions, 'strict $[*] ? (@.type() != "object")')
                   and not jsonb_path_exists(questions, 'lax $[*] ? (!(@.es.type() == "string" && @.es like_regex "\\S.*\\S" flag "s"))')),
  -- true = se coordina por teléfono (no se reserva en línea).
  coordina       boolean not null default false,
  status         text not null default 'on' check (status in ('on', 'off')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  updated_by     uuid references users (id),
  unique (subcategory_id, key)
);
create index if not exists service_templates_sub_idx on service_templates (subcategory_id, status, sort);

-- ── De dónde salió cada servicio del negocio ────────────────────────────────────────────────────────────────────────────────────────
alter table items add column if not exists subcategory_id text;
alter table items add column if not exists template_id bigint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'items_subcategory_fk') then
    alter table items add constraint items_subcategory_fk foreign key (subcategory_id) references subcategories (id) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'items_template_fk') then
    alter table items add constraint items_template_fk foreign key (template_id) references service_templates (id) not valid;
  end if;
end $$;
create index if not exists items_subcategory_idx on items (subcategory_id) where subcategory_id is not null;
-- Cuántos servicios de negocios salieron de cada plantilla (ficha de la subcategoría en el Super Admin): por índice, sin recorrer items.
create index if not exists items_template_idx on items (template_id) where template_id is not null;

-- ── Fusionar y Separar también llevan los servicios ─────────────────────────────────────────────────────────────────────────────────
alter table subcategory_merges add column if not exists item_ids bigint[] not null default '{}';

-- Fusionar A en B (misma categoría). Devuelve el id de la fusión. Lo llama acciones-catalogo.ts dentro de su transacción (con la auditoría).
create or replace function catalogo_fusionar(a text, b text, actor uuid, motivo text) returns bigint language plpgsql as $$
declare x subcategories; y subcategories; ids text[]; ambos text[]; apagados bigint[]; nuevos bigint[]; extra bigint[]; mid bigint;
        xes text; xen text; yes text; yen text; its bigint[];
begin
  select * into x from subcategories where id = a for update;
  select * into y from subcategories where id = b for update;
  if x.id is null or y.id is null then raise exception 'catalogo_fusionar: no existe' using errcode = 'check_violation'; end if;
  if x.id = y.id or x.status = 'merged' or y.status <> 'on' or x.category_id <> y.category_id then
    raise exception 'catalogo_fusionar: solo se fusiona una subcategoría en otra encendida de su misma categoría' using errcode = 'check_violation';
  end if;
  xes := catalogo_norm(x.name->>'es'); xen := catalogo_norm(coalesce(nullif(x.name->>'en', ''), x.name->>'es'));
  yes := catalogo_norm(y.name->>'es'); yen := catalogo_norm(coalesce(nullif(y.name->>'en', ''), y.name->>'es'));
  select coalesce(array_agg(id order by id), '{}'), coalesce(array_agg(id order by id) filter (where subcategory_ids @> array[b]), '{}') into ids, ambos
    from businesses where subcategory_ids @> array[a];
  perform set_config('tolatino.solo_doc', 'on', true);
  update businesses set subcategory_ids = case when subcategory_ids @> array[b] then array_remove(subcategory_ids, a) else array_replace(subcategory_ids, a, b) end
   where subcategory_ids @> array[a];
  perform set_config('tolatino.solo_doc', '', true);
  -- Los servicios de los negocios que colgaban de A pasan a B (las plantillas se quedan con A).
  with m as (update items set subcategory_id = b where subcategory_id = a returning id)
  select coalesce(array_agg(id order by id), '{}') into its from m;
  -- Los sinónimos que llevaban al nombre de A llevan al de B (los de A se apagan, no se borran).
  with v as (
    select s.term, s.lang, case when catalogo_norm(s.target) = xes then yes else yen end as destino
      from synonyms s where s.active and s.target_kind = 'query' and catalogo_norm(s.target) in (xes, xen)),
  ins as (
    insert into synonyms (term, lang, target_kind, target, created_by, updated_at)
    select distinct v.term, v.lang, 'query', v.destino, actor::text, now() from v where catalogo_norm(v.term) <> v.destino
    on conflict (term, lang, target_kind, target) do nothing returning id)
  select coalesce((select array_agg(id) from ins), '{}') into nuevos;
  with off as (
    update synonyms s set active = false, updated_at = now()
     where s.active and s.target_kind = 'query' and catalogo_norm(s.target) in (xes, xen) and not (s.id = any(nuevos)) returning s.id)
  select coalesce(array_agg(id), '{}') into apagados from off;
  -- El nombre de A queda como sinónimo de B: quien busque el nombre viejo encuentra lo que ahora es B.
  with p (term, lang, destino) as (values (xes, 'es', yes), (xen, 'en', yen)),
  ins as (
    insert into synonyms (term, lang, target_kind, target, created_by, updated_at)
    select term, lang, 'query', destino, actor::text, now() from p where char_length(term) >= 2 and term <> destino
    on conflict (term, lang, target_kind, target) do nothing returning id)
  select coalesce((select array_agg(id) from ins), '{}') into extra;
  update subcategories set status = 'merged', merged_into = b, status_reason = motivo, status_at = now(), updated_at = now() where id = a;
  insert into subcategory_merges (from_id, into_id, business_ids, had_both, syn_off, syn_new, reason, created_by, item_ids)
  values (a, b, ids, ambos, apagados, nuevos || extra, motivo, actor, its) returning id into mid;
  return mid;
end $$;

-- Separar (deshacer la fusión viva de A): A vuelve encendida a los negocios que la tenían, sus servicios vuelven a colgar de A y los sinónimos
-- vuelven como estaban. Devuelve cuántos negocios recuperaron A.
create or replace function catalogo_separar(a text, actor uuid, motivo text) returns integer language plpgsql as $$
declare m subcategory_merges; n integer;
begin
  select * into m from subcategory_merges where from_id = a and undone_at is null for update;
  if m.id is null then raise exception 'catalogo_separar: no está fusionada' using errcode = 'check_violation'; end if;
  -- Si su destino B se fusionó a su vez en otra, los servicios irían a parar a la subcategoría equivocada: primero se separa B.
  if exists (select 1 from subcategories where id = m.into_id and status = 'merged') then
    raise exception 'catalogo_separar: separa primero la otra' using errcode = 'check_violation';
  end if;
  update subcategories set status = 'on', merged_into = null, status_reason = null, status_at = now(), updated_at = now() where id = a and status = 'merged';
  perform set_config('tolatino.solo_doc', 'on', true);
  with u as (
    update businesses set subcategory_ids = case when id = any(m.had_both) or not (subcategory_ids @> array[m.into_id]) then array_append(subcategory_ids, a)
                                                 else array_replace(subcategory_ids, m.into_id, a) end
     where id = any(m.business_ids) and not (subcategory_ids @> array[a]) returning 1)
  select count(*)::int into n from u;
  perform set_config('tolatino.solo_doc', '', true);
  -- Los servicios que la fusión movió y siguen en B vuelven a A.
  update items set subcategory_id = a where id = any(m.item_ids) and subcategory_id = m.into_id;
  update synonyms set active = true, updated_at = now() where id = any(m.syn_off);
  update synonyms set active = false, updated_at = now() where id = any(m.syn_new);
  update subcategory_merges set undone_at = now(), undone_by = actor, undone_reason = motivo where id = m.id;
  return n;
end $$;

-- ── Arreglos de datos (repetibles: solo si todavía dicen lo viejo) ──────────────────────────────────────────────────────────────────
do $$ begin
  if exists (select 1 from subcategories where id = 'NEG-AUTO-38' and name->>'es' = 'deshuesadero') then
    update subcategories set name = jsonb_set(name, '{es}', '"Deshuesadero"'), updated_at = now() where id = 'NEG-AUTO-38';
    perform catalogo_refrescar_docs('NEG-AUTO-38');
  end if;
end $$;
update categories set onb = jsonb_set(onb, '{ph_nombre}', '{"es":"Ej.: Taller Hermanos Peña","en":"E.g.: Peña Brothers Auto Repair"}'::jsonb), updated_at = now()
 where id = 'NEG-AUTO' and onb->'ph_nombre'->>'es' = 'Ej.: Barbería Don Fello';

select tolatino_privilegios();

commit;
