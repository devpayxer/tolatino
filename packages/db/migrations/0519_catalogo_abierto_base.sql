-- 0519 · 21 dic · Catálogo abierto, pieza CA-1a (docs: plan «catalogo-abierto», puntos 1a, 1b y 1d; cambios 2, 6, 7, 10, 14 y 15 de su revisión). La base
-- del catálogo por subcategoría deja de estar cerrada a Auto; esta migración solo agrega lo que el código de CA-2 leerá:
--   · categories.catalog_on: la experiencia por subcategoría encendida por categoría (reemplaza CATEGORIAS_CON_EXPERIENCIA); nace encendida solo en
--     NEG-AUTO.
--   · catalog_families: las familias de cada categoría (clave, orden, nombre {es,en}, on/off; nada se borra). Se cargan las 10 de Auto con los nombres
--     públicos de hoy (apps/web/lib/catalogo-sub-comun.ts FAMILIA_PUB) en el orden de la fila «Qué necesitas» (lib/categoria-vista.ts AUTO_FAMILIAS).
--     El check fijo de subcategory_profiles.family se cambia por un disparador: la familia de un perfil existe, está encendida y es de la categoría de
--     su subcategoría. Orden de bloqueos (cambio 7): primero la familia (for share), después la subcategoría (for share, para que nadie la mueva a la
--     vez); apagar una familia que nombra un perfil se rechaza.
--   · subcategories: moverla de categoría (update of category_id) se rechaza si tiene perfil, plantillas o servicios (items.subcategory_id) que la
--     apuntan (cambio 6): en otra categoría su familia y sus formas de cobrar no existen. Acciones-catalogo.ts ya lo impide para los perfiles; la
--     base lo hace regla para todo.
--   · service_templates: module ('svc' servicio, 'menu' plato, 'shop' producto), unit y shop_kind con los mismos valores que items (0022, 0064);
--     svc_kind solo en 'svc' (cambio 10); unit y shop_kind solo en productos, y «peso» = por libra como items_shop_kind_unit.
--     subcategory_profiles.kinds admite vacío (un perfil solo de productos).
--   · items, productos de plantilla sin precio (cambio 2). Hoy items.status = 'hidden' es «lo ocultó To'Latino» (0022: con hidden_reason y
--     hidden_by; el dueño lo ve como «oculto por To'Latino» y el Super Admin lo destapa), y PLATO_VIVO y PRODUCTO_MERCADO_VIVO
--     (lib/visible-publico.ts) solo miran status y removed_at, no sell. Usar 'hidden' para «todavía sin precio» mezclaría lo que decide el
--     equipo con lo que le falta al dueño (y destapar desde el Super Admin lo pondría a la venta a $0). Por eso la regla de la base es:
--     un plato o producto que salió de una plantilla (template_id no nulo, module 'menu' o 'shop') y sigue sin quitar NO puede quedar vivo y a
--     la venta (status 'live' y sell) con precio 0: se rechaza (check_violation), no se corrige en silencio. Nace con sell = false y se vende
--     cuando el dueño pone el precio. Que además no se vea en la página es de los predicados: CA-2 agrega a PLATO_VIVO y PRODUCTO_MERCADO_VIVO
--     «sin plantilla o con precio» (hoy ningún item tiene template_id con module 'menu' o 'shop': solo los crea el alta de CA-5, que va
--     después de CA-2). El disparador no toca nada más: sin plantilla, o servicio ('svc', que ya cubre AUTO_CON_PRECIO), sigue igual.
--
-- compatible: solo agrega (una tabla nueva, columnas con valor de fábrica, disparadores que dejan pasar todo lo que la app de hoy escribe: los 40
--   perfiles de Auto con sus 10 familias, plantillas 'svc' con svc_kind, mover subcategorías sin perfil ni servicios ligados, items sin plantilla
--   de producto); los checks nuevos van «not valid» y se validan aquí mismo sobre filas que ya cumplen (module 'svc' con svc_kind en las 428
--   plantillas). El check fijo de family se suelta solo después de crear el disparador que lo reemplaza, en la misma transacción.
-- Vuelta atrás: la app anterior no lee nada de esto; para volver, soltar los disparadores catalog_families_en_uso, subcategory_profiles_familia,
--   subcategories_mover_ligada e items_plantilla_sin_precio y los checks service_templates_*; reponer el check de family de 0484
--   (family in ('taller', …, 'flota')) y el de kinds con cardinality(kinds) >= 1 (todos los perfiles de hoy lo cumplen) y svc_kind not null (solo si
--   no hay plantillas de producto). Las columnas y la tabla nuevas pueden quedarse (nadie más las lee). Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ── 1. Experiencia por subcategoría, por categoría ──────────────────────────────────────────────────────────────────────────────────
alter table categories add column if not exists catalog_on boolean not null default false;
update categories set catalog_on = true where id = 'NEG-AUTO' and not catalog_on;

-- ── 2. Familias de cada categoría ───────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists catalog_families (
  category_id text not null references categories (id),
  key         text not null check (key ~ '^[a-z0-9_]{2,40}$'),
  sort        smallint not null default 0,
  -- Como staff_label de 0484: objeto {es, en}, es de 2 a 40, en hasta 40, ninguna otra clave.
  name        jsonb not null check (jsonb_typeof(name) = 'object' and coalesce(char_length(name->>'es'), 0) between 2 and 40
                and char_length(coalesce(name->>'en', '')) <= 40 and (name - array['es', 'en']) = '{}'::jsonb),
  status      text not null default 'on' check (status in ('on', 'off')),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references users (id),
  primary key (category_id, key)
);

-- on conflict do nothing: no corrige lo ya cargado (un nombre cambiado en el Super Admin se respeta).
insert into catalog_families (category_id, key, sort, name) values
  ('NEG-AUTO', 'taller',    1,  '{"es": "Mecánica", "en": "Mechanic"}'),
  ('NEG-AUTO', 'rapido',    2,  '{"es": "Servicio rápido", "en": "Quick service"}'),
  ('NEG-AUTO', 'domicilio', 3,  '{"es": "A domicilio", "en": "Mobile service"}'),
  ('NEG-AUTO', 'llantas',   4,  '{"es": "Llantas", "en": "Tires"}'),
  ('NEG-AUTO', 'estetica',  5,  '{"es": "Lavado y estética", "en": "Wash and detailing"}'),
  ('NEG-AUTO', 'cotiza',    6,  '{"es": "Carrocería y accesorios", "en": "Body and accessories"}'),
  ('NEG-AUTO', 'cristales', 7,  '{"es": "Cristales", "en": "Auto glass"}'),
  ('NEG-AUTO', 'urgencia',  8,  '{"es": "Grúa y auxilio", "en": "Towing and roadside"}'),
  ('NEG-AUTO', 'piezas',    9,  '{"es": "Repuestos", "en": "Parts"}'),
  ('NEG-AUTO', 'flota',     10, '{"es": "Flotas y traslado", "en": "Fleets and transport"}')
on conflict (category_id, key) do nothing;

-- Todo perfil que ya existe tiene su familia, encendida y de la categoría de su subcategoría (si no, la migración entera se deshace).
do $$
declare malos text;
begin
  select string_agg(p.subcategory_id || ' (' || p.family || ')', ', ' order by p.subcategory_id) into malos
    from subcategory_profiles p join subcategories s on s.id = p.subcategory_id
    left join catalog_families f on f.category_id = s.category_id and f.key = p.family and f.status = 'on'
   where f.key is null;
  if malos is not null then raise exception '0519: perfiles sin su familia en catalog_families: %', malos; end if;
end $$;

-- El perfil nombra una familia encendida de la categoría de su subcategoría. Bloqueos en el orden del plan: la familia y después la subcategoría.
create or replace function subcategory_profiles_familia() returns trigger language plpgsql as $$
declare cat text; cat2 text;
begin
  select category_id into cat from subcategories where id = new.subcategory_id;
  if cat is null then raise exception 'La subcategoría % no existe.', new.subcategory_id using errcode = 'foreign_key_violation'; end if;
  perform 1 from catalog_families where category_id = cat and key = new.family and status = 'on' for share;
  if not found then
    raise exception 'La familia «%» no existe o está apagada en la categoría % de la subcategoría %.', new.family, cat, new.subcategory_id using errcode = 'check_violation';
  end if;
  select category_id into cat2 from subcategories where id = new.subcategory_id for share;
  if cat2 is distinct from cat then
    raise exception 'La subcategoría % cambió de categoría mientras se guardaba su perfil.', new.subcategory_id using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists subcategory_profiles_familia on subcategory_profiles;
create trigger subcategory_profiles_familia before insert or update of family, subcategory_id on subcategory_profiles
  for each row execute function subcategory_profiles_familia();

-- Apagar una familia (o cambiarle la clave o la categoría) que nombra algún perfil se rechaza. Nada se borra: tampoco una familia.
create or replace function catalog_families_en_uso() returns trigger language plpgsql as $$
declare n int;
begin
  if tg_op = 'DELETE' then
    raise exception 'Las familias no se borran: se apagan.' using errcode = 'check_violation';
  end if;
  if (new.status = 'off' and old.status = 'on') or new.key <> old.key or new.category_id <> old.category_id then
    select count(*) into n from subcategory_profiles p join subcategories s on s.id = p.subcategory_id
     where s.category_id = old.category_id and p.family = old.key;
    if n > 0 then
      raise exception 'La familia «%» de % la usan % perfiles: cámbialos de familia antes de apagarla.', old.key, old.category_id, n using errcode = 'check_violation';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists catalog_families_en_uso on catalog_families;
create trigger catalog_families_en_uso before update of status, key, category_id or delete on catalog_families
  for each row execute function catalog_families_en_uso();

-- El check fijo de las 10 familias de Auto sale al final, con el disparador ya puesto.
alter table subcategory_profiles drop constraint if exists subcategory_profiles_family_check;

-- ── 3. Una subcategoría con perfil, plantillas o servicios no se mueve de categoría ─────────────────────────────────────────────────
create or replace function subcategories_mover_ligada() returns trigger language plpgsql as $$
begin
  if new.category_id is distinct from old.category_id and (
       exists (select 1 from subcategory_profiles where subcategory_id = old.id)
    or exists (select 1 from service_templates where subcategory_id = old.id)
    or exists (select 1 from items where subcategory_id = old.id)) then
    raise exception 'La subcategoría % tiene perfil, servicios sugeridos o servicios de negocios: no se mueve de categoría.', old.id using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists subcategories_mover_ligada on subcategories;
create trigger subcategories_mover_ligada before update of category_id on subcategories
  for each row execute function subcategories_mover_ligada();

-- ── 4. Plantillas de producto y perfiles solo de productos ──────────────────────────────────────────────────────────────────────────
alter table service_templates add column if not exists module text not null default 'svc';
alter table service_templates add column if not exists unit text;
alter table service_templates add column if not exists shop_kind text;
alter table service_templates alter column svc_kind drop not null;
alter table service_templates drop constraint if exists service_templates_module_ok;
alter table service_templates add constraint service_templates_module_ok check (module in ('svc', 'menu', 'shop')) not valid;
-- Los mismos valores que items.unit (0022) e items.shop_kind (0064).
alter table service_templates drop constraint if exists service_templates_unit_ok;
alter table service_templates add constraint service_templates_unit_ok check (unit is null or unit in ('u', 'lb', 'hora', 'dia', 'semana', 'mes', 'persona')) not valid;
alter table service_templates drop constraint if exists service_templates_shop_kind_ok;
alter table service_templates add constraint service_templates_shop_kind_ok check (shop_kind is null or shop_kind in ('peso', 'unid', 'plato', 'talla', 'plan', 'serv')) not valid;
-- svc_kind solo y siempre en un servicio; unidad solo en un producto; shop_kind solo en la tienda, y «peso» = por libra (como items_shop_kind_unit).
alter table service_templates drop constraint if exists service_templates_kind_modulo;
alter table service_templates add constraint service_templates_kind_modulo check ((svc_kind is not null) = (module = 'svc')) not valid;
alter table service_templates drop constraint if exists service_templates_producto;
alter table service_templates add constraint service_templates_producto check (
  (module <> 'svc' or (unit is null and shop_kind is null))
  and (shop_kind is null or module = 'shop')
  and (shop_kind is null or (shop_kind = 'peso') = (coalesce(unit, 'u') = 'lb'))) not valid;
alter table service_templates validate constraint service_templates_module_ok;
alter table service_templates validate constraint service_templates_unit_ok;
alter table service_templates validate constraint service_templates_shop_kind_ok;
alter table service_templates validate constraint service_templates_kind_modulo;
alter table service_templates validate constraint service_templates_producto;

-- kinds admite vacío (perfil solo de productos): la misma lista de 0484 sin «cardinality(kinds) >= 1».
alter table subcategory_profiles drop constraint if exists subcategory_profiles_kinds_check;
alter table subcategory_profiles drop constraint if exists subcategory_profiles_kinds_ok;
alter table subcategory_profiles add constraint subcategory_profiles_kinds_ok check (kinds <@ array[
  'fijo', 'desde', 'cotiza', 'diag', 'lav', 'goma', 'insp', 'grua', 'visita', 'hora', 'area', 'pres', 'emer', 'plan',
  'cons', 'tele', 'walk', 'free', 'proc', 'pct', 'pack', 'unid', 'asiento', 'priv', 'caja',
  'cover', 'lista', 'mesa', 'vip', 'evento', 'fecha',
  'curso', 'mes', 'semana', 'clase']::text[]) not valid;
alter table subcategory_profiles validate constraint subcategory_profiles_kinds_ok;

-- ── 5. Un plato o producto de plantilla a $0 no queda a la venta (ver la cabecera) ──────────────────────────────────────────────────
create or replace function items_plantilla_sin_precio() returns trigger language plpgsql as $$
begin
  if new.removed_at is null and new.status = 'live' and new.sell and new.price_cents <= 0 then
    raise exception 'Este producto salió de los sugeridos y no tiene precio: no se vende hasta que tenga precio.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists items_plantilla_sin_precio on items;
create trigger items_plantilla_sin_precio before insert or update of status, sell, price_cents, template_id, module, removed_at on items
  for each row when (new.template_id is not null and new.module in ('menu', 'shop')) execute function items_plantilla_sin_precio();

-- Una tabla y disparadores nuevos: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
