-- 0535 · 22 dic · CA-7a, porción P (P-0; docs/diseno/plan/ca7a.md, P8 y P10): un servicio sugerido puede llevar los datos que el motor de su categoría pide.
-- service_templates_attrs_check (0484, 0498) solo admitía las claves de Auto y Hogar: una plantilla de curso, lista, mesa, VIP, asiento, vehículo completo o
-- por unidad no podía llevar sus semanas, su hora, sus personas… y su motor no la daba por buena, así que nunca se sugería ni se creaba.
--   · Las claves: se PARTE de la definición vigente en la base (pg_get_constraintdef) y solo se le suman las que un motor pide: dep, plan_n, sem, horas (cursos,
--     lib/servicios.ts limpiarInsc y limpiarFe), until, pax (limpiarNoche, limpiarTrans), sal, to (limpiarTrans) y team (la liga por equipo o por jugador).
--     Así no se pierde nada que otra migración haya agregado. La misma lista está en apps/web/lib/attrs-plantilla.ts (guardián catalogoPorSubcategoria).
--   · Los valores, en un check aparte (service_templates_attrs_valores): agregar una clave después no lo rehace. dep y plan_n solo 0: un sugerido no trae
--     dinero. «u» según la forma de cobrar: por unidad (Fiestas), un texto {es, en}; en las demás, la clave de Hogar (pie2, cuarto, salida).
--   · La forma de Iglesias (service_templates.form) ya existe desde la 0528: aquí no cambia.
--   · Las marcas pasan de un check (0528) a la tabla catalog_marks, con las informativas de las 16 listas aprobadas; y la edad, a su columna (age_min).
-- compatible: solo admite más claves en plantillas; ninguna fila de hoy lleva las nuevas ni «u», y la app anterior no las escribe. Las 8 marcas de la 0528 están en
--   catalog_marks. age_min nace en 0 y ninguna categoría encendida tiene un sugerido con edad. Ninguna fila cambia.
-- Vuelta atrás: la app anterior funciona con esto puesto. Para quitarlo: soltar service_templates_attrs_valores y volver a poner la regla de la 0498 (solo si
--   ninguna plantilla lleva ya una clave nueva); reponer service_templates_marks_ok con las claves de catalog_marks y soltar service_templates_marcas, categories_edad_en_espera
--   y service_templates_edad_en_espera. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

do $$
declare
  nuevas text[] := array['dep', 'plan_n', 'sem', 'horas', 'until', 'pax', 'sal', 'to', 'team', 'mes'];
  def text; lista text; faltan text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conname = 'service_templates_attrs_check' and conrelid = 'service_templates'::regclass;
  lista := substring(def from 'attrs - ARRAY\[([^]]*)\]');
  if lista is null then raise exception 'service_templates_attrs_check no tiene la forma de la 0498: %', coalesce(def, 'no existe'); end if;
  select string_agg(quote_literal(k) || '::text', ', ' order by n) into faltan from unnest(nuevas) with ordinality u(k, n) where position(quote_literal(k) || '::text' in lista) = 0;
  if faltan is not null then
    def := regexp_replace(replace(def, 'attrs - ARRAY[' || lista || ']', 'attrs - ARRAY[' || lista || ', ' || faltan || ']'), ' NOT VALID$', '');
    alter table service_templates drop constraint service_templates_attrs_check;
    execute 'alter table service_templates add constraint service_templates_attrs_check ' || def || ' not valid';
  end if;
end $$;
alter table service_templates validate constraint service_templates_attrs_check;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'service_templates_attrs_valores' and conrelid = 'service_templates'::regclass) then
    -- Con «strict» un arreglo no se abre solo ([8] no vale por 8), y lo que no es del tipo pedido es falso.
    alter table service_templates add constraint service_templates_attrs_valores check (
      (not (attrs ? 'dep') or attrs->'dep' = '0'::jsonb)
      and (not (attrs ? 'plan_n') or attrs->'plan_n' = '0'::jsonb)
      and (not (attrs ? 'team') or jsonb_typeof(attrs->'team') = 'boolean')
      and (not (attrs ? 'mes') or jsonb_typeof(attrs->'mes') = 'boolean')
      and (not (attrs ? 'sem') or coalesce(jsonb_path_exists(attrs, 'strict $.sem ? (@.type() == "number" && @ >= 1 && @ <= 104 && @ == @.floor())', '{}', true), false))
      and (not (attrs ? 'horas') or coalesce(jsonb_path_exists(attrs, 'strict $.horas ? (@.type() == "number" && @ >= 1 && @ <= 2000 && @ == @.floor())', '{}', true), false))
      and (not (attrs ? 'until') or coalesce(jsonb_path_exists(attrs, 'strict $.until ? (@.type() == "number" && @ >= 540 && @ <= 780 && @ % 60 == 0)', '{}', true), false))
      and (not (attrs ? 'pax') or coalesce(jsonb_path_exists(attrs, 'strict $.pax ? (@.type() == "number" && @ >= 1 && @ <= 56 && @ == @.floor())', '{}', true), false))
      and (not (attrs ? 'sal') or coalesce(jsonb_path_exists(attrs, 'strict $.sal ? (@.type() == "array" && @.size() >= 1 && @.size() <= 12)', '{}', true)
             and not jsonb_path_exists(attrs, 'strict $.sal[*] ? (@.type() != "number" || @ < 0 || @ > 23 || @ != @.floor())', '{}', true), false))
      and case when not (attrs ? 'to') then true when jsonb_typeof(attrs->'to') <> 'object' then false
            else coalesce(((attrs->'to') - array['es', 'en']) = '{}'::jsonb and jsonb_typeof(attrs#>'{to,es}') = 'string' and jsonb_typeof(attrs#>'{to,en}') = 'string'
              and attrs#>>'{to,es}' ~ '^\S(.{0,38}\S)$' and attrs#>>'{to,en}' ~ '^\S(.{0,38}\S)$', false) end
      -- «u»: un texto en «unid»; en «cotiza», un texto o la clave de siempre («Desde $25 por página»); en las demás, solo la clave.
      and case when not (attrs ? 'u') then true when svc_kind is distinct from 'unid' and (svc_kind is distinct from 'cotiza' or jsonb_typeof(attrs->'u') <> 'object') then attrs->'u' in ('"pie2"'::jsonb, '"cuarto"'::jsonb, '"salida"'::jsonb)
            when jsonb_typeof(attrs->'u') <> 'object' then false
            else coalesce(((attrs->'u') - array['es', 'en']) = '{}'::jsonb and jsonb_typeof(attrs#>'{u,es}') = 'string' and jsonb_typeof(attrs#>'{u,en}') = 'string'
              and attrs#>>'{u,es}' ~ '^\S(.{0,18}\S)$' and attrs#>>'{u,en}' ~ '^\S(.{0,18}\S)$', false) end
    ) not valid;
  end if;
end $$;
alter table service_templates validate constraint service_templates_attrs_valores;

-- ── Las marcas de un sugerido (service_templates.marks) ──────────────────────────────────────────────────────────────────────────────
-- La lista deja de estar en un check (service_templates_marks_ok, 0528), que cada carril tendría que rehacer borrando lo del otro, y pasa a UNA tabla, como las formas de
-- cobro (0525 a 0527). Agregar una marca es un insert con «on conflict (key) do nothing» en la migración de cada carril y su nombre en lib/marcas/<categoría>.ts.
-- Son INFORMATIVAS. Edad, tabaco, alcohol, EBT y «solo en la tienda» son reglas que la app hace cumplir, no marcas: la edad va en age_min (abajo).
-- Solo inserción y solo por migraciones: la app no la escribe; una clave no se borra ni se cambia (marks es un arreglo sin llave foránea: quedaría huérfano).
create table if not exists catalog_marks (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,29}$' and key not in ('alcohol', 'tabaco', 'ebt', 'tienda', 'edad18', 'edad21')),
  name       jsonb not null check (jsonb_typeof(name) = 'object' and coalesce(char_length(name->>'es'), 0) between 2 and 40
               and coalesce(char_length(name->>'en'), 0) between 2 and 40 and (name - array['es', 'en']) = '{}'::jsonb),
  created_at timestamptz not null default now()
);
insert into catalog_marks (key, name) values
  ('licencia', '{"es":"Pide licencia","en":"License required"}'),
  ('domicilio', '{"es":"A domicilio","en":"At your location"}'),
  ('consulta_previa', '{"es":"Con consulta previa","en":"Consultation first"}'),
  ('en_linea', '{"es":"En línea","en":"Online"}'),
  ('prueba_gratis', '{"es":"Primera clase gratis","en":"First class free"}'),
  ('menores', '{"es":"Para niños o jóvenes","en":"For kids or teens"}'),
  ('opcional', '{"es":"Opcional","en":"Optional"}'),
  ('no_legal', '{"es":"No es asesoría legal","en":"Not legal advice"}'),
  ('informacion', '{"es":"Información general","en":"General information"}'),
  ('encargo', '{"es":"Por encargo","en":"Made or ordered on request"}'),
  ('hic', '{"es":"Registro de contratista","en":"Contractor registration"}'),
  ('plomo', '{"es":"Pintura con plomo","en":"Lead paint"}'),
  ('pesticida', '{"es":"Usa pesticidas","en":"Uses pesticides"}'),
  ('permiso', '{"es":"Permiso municipal","en":"City permit"}'),
  ('gas', '{"es":"Gas o combustión","en":"Gas or combustion"}'),
  ('en_local', '{"es":"En el local","en":"At the shop"}'),
  ('temporada', '{"es":"De temporada","en":"Seasonal"}'),
  ('deposito', '{"es":"Con depósito","en":"Deposit"}'),
  ('orden', '{"es":"Con orden o referido médico","en":"Doctor’s order or referral"}'),
  ('tutor', '{"es":"Menores con padre, madre o tutor","en":"Minors with a parent or guardian"}'),
  ('preparacion', '{"es":"Con preparación previa","en":"Preparation needed"}'),
  ('gobierno', '{"es":"Más tarifa del gobierno","en":"Plus government fee"}'),
  ('remoto', '{"es":"También por video o teléfono","en":"Also by video or phone"}'),
  ('credito', '{"es":"Se descuenta si lo contratas","en":"Credited if you hire them"}'),
  ('mensual', '{"es":"Plan por mes","en":"Monthly plan"}'),
  ('documentos', '{"es":"Lleva lista de documentos","en":"Has a document list"}'),
  ('montaje', '{"es":"Montaje incluido","en":"Setup included"}'),
  ('entrega_recogida', '{"es":"Se lleva y se recoge","en":"Delivered and picked up"}'),
  ('adulto', '{"es":"Con un adulto presente","en":"An adult must be present"}'),
  ('exterior', '{"es":"Solo al aire libre","en":"Outdoors only"}'),
  ('cruza_estado', '{"es":"Sale del estado","en":"Leaves the state"}'),
  ('accesible', '{"es":"Silla de ruedas o rampa","en":"Wheelchair or ramp"}'),
  ('menores_solos', '{"es":"Viajan menores sin sus padres","en":"Minors travel without parents"}'),
  ('despacho', '{"es":"Va el primero que acepta","en":"First to accept goes"}'),
  ('consumo_minimo', '{"es":"Consumo mínimo en el local","en":"Minimum spend at the venue"}'),
  ('espacio_privado', '{"es":"Espacio privado","en":"Private space"}'),
  ('sin_alcohol', '{"es":"Sin alcohol","en":"Alcohol-free"}'),
  ('b2b', '{"es":"Para locales y organizadores","en":"For venues and organizers"}'),
  ('oficial', '{"es":"Certificado oficial","en":"Official certificate"}'),
  ('constancia', '{"es":"Constancia del negocio","en":"Certificate of completion"}'),
  ('examen_aparte', '{"es":"Examen oficial aparte","en":"Official exam paid separately"}'),
  ('plan_pagos', '{"es":"Admite plan de pagos","en":"Payment plan possible"}'),
  ('principiantes', '{"es":"Para principiantes","en":"For beginners"}'),
  ('subsidio', '{"es":"Acepta subsidio de cuidado infantil","en":"Accepts child care subsidy"}'),
  ('da_certificado', '{"es":"Entrega certificado","en":"Gives a certificate"}'),
  ('contrato', '{"es":"Puede llevar contrato","en":"May need a contract"}'),
  ('primera_gratis', '{"es":"Primera clase gratis","en":"First class free"}'),
  ('por_equipo', '{"es":"Cuota por equipo","en":"Fee per team"}'),
  ('por_jugador', '{"es":"Cuota por jugador","en":"Fee per player"}'),
  ('renuncia', '{"es":"Se firma una renuncia","en":"Waiver signed on site"}'),
  ('equipo_incluido', '{"es":"Equipo incluido","en":"Gear included"}'),
  ('certificado', '{"es":"Instructor certificado","en":"Certified instructor"}'),
  ('fecha', '{"es":"Se pide fecha","en":"A date is requested"}'),
  ('cupo_dia', '{"es":"Un día con cupo","en":"One day with limited spots"}'),
  ('sin_papeles', '{"es":"Sin papeles ni ID","en":"No papers or ID needed"}'),
  ('no_terapia', '{"es":"No es terapia médica","en":"Not medical therapy"}'),
  ('pica', '{"es":"Picante","en":"Spicy"}'),
  ('veg', '{"es":"Vegetariano","en":"Vegetarian"}'),
  ('mar', '{"es":"Mariscos","en":"Shellfish"}'),
  ('lac', '{"es":"Lácteos","en":"Dairy"}'),
  ('hue', '{"es":"Huevo","en":"Egg"}'),
  ('nuez', '{"es":"Nueces","en":"Nuts"}'),
  ('sg', '{"es":"Sin gluten","en":"Gluten-free"}'),
  ('frio', '{"es":"Frío o congelado","en":"Cold or frozen"}'),
  ('usado', '{"es":"Usado","en":"Used"}'),
  ('talla', '{"es":"Con tallas","en":"Comes in sizes"}'),
  ('entrega', '{"es":"Con entrega","en":"Delivery available"}'),
  ('instalacion', '{"es":"Con instalación","en":"Installation available"}')
on conflict (key) do nothing;

create or replace function catalog_marks_fija() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Una marca del catálogo no se borra.' using errcode = 'check_violation';
  end if;
  if new.key <> old.key then
    raise exception 'La clave de una marca del catálogo no cambia.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists catalog_marks_fija on catalog_marks;
create trigger catalog_marks_fija before update or delete on catalog_marks for each row execute function catalog_marks_fija();
revoke insert, update, delete on catalog_marks from tolatino_app;

create or replace function service_templates_marcas() returns trigger language plpgsql as $$
declare mala text;
begin
  select coalesce(x.k, 'vacía') into mala from unnest(new.marks) as x(k) where not exists (select 1 from catalog_marks c where c.key = x.k) limit 1;
  if found then
    raise exception 'La marca «%» no existe en el catálogo.', mala using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists service_templates_marcas on service_templates;
create trigger service_templates_marcas before insert or update of marks on service_templates for each row execute function service_templates_marcas();
-- El check sale cuando el disparador ya vale, en la misma transacción.
alter table service_templates drop constraint if exists service_templates_marks_ok;

-- ── La edad de un sugerido ───────────────────────────────────────────────────────────────────────────────────────────────────────────
-- age_min guarda la edad que pide (18 o 21; 0 = ninguna). Quien la exige es el motor de cada categoría, y hoy ninguno lo hace: mientras el suyo no la exija, un sugerido
-- encendido con edad y la categoría encendida no pueden estar juntos. Se comprueba por los dos lados (encender la categoría; cargar, encender o ponerle edad al sugerido)
-- con la categoría bloqueada. catalog_age_ready es la lista de las categorías cuyo motor YA la exige: nace VACÍA y cada carril agrega la suya, en su migración y con su
-- prueba (guardián marcasDelCatalogo), sin rehacer esta función. La app no la escribe.
create table if not exists catalog_age_ready (
  category_id text primary key references categories(id),
  created_at  timestamptz not null default now()
);
revoke insert, update, delete on catalog_age_ready from tolatino_app;
alter table service_templates add column if not exists age_min smallint not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'service_templates'::regclass and conname = 'service_templates_age_min_ok') then
    alter table service_templates add constraint service_templates_age_min_ok check (age_min in (0, 18, 21)) not valid;
    alter table service_templates validate constraint service_templates_age_min_ok;
  end if;
end $$;
create or replace function catalogo_edad_en_espera() returns trigger language plpgsql as $$
declare n int; enc boolean; cat text;
begin
  if tg_table_name = 'categories' then
    if exists (select 1 from catalog_age_ready r where r.category_id = new.id) then return new; end if;
    select count(*) into n from service_templates t join subcategories s on s.id = t.subcategory_id where s.category_id = new.id and t.status = 'on' and t.age_min > 0;
    if n > 0 then
      raise exception 'La categoría % tiene % sugeridos con edad mínima y nadie la exige todavía: no se enciende.', new.id, n using errcode = 'check_violation';
    end if;
    return new;
  end if;
  select c.catalog_on, c.id into enc, cat from categories c join subcategories s on s.category_id = c.id where s.id = new.subcategory_id for share of c;
  if enc and not exists (select 1 from catalog_age_ready r where r.category_id = cat) then
    raise exception 'Un sugerido con edad mínima no se enciende en una categoría encendida: nadie la exige todavía.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists categories_edad_en_espera on categories;
create trigger categories_edad_en_espera before update of catalog_on on categories
  for each row when (new.catalog_on and not old.catalog_on) execute function catalogo_edad_en_espera();
drop trigger if exists service_templates_edad_en_espera on service_templates;
create trigger service_templates_edad_en_espera before insert or update of status, age_min, subcategory_id on service_templates
  for each row when (new.age_min > 0 and new.status = 'on') execute function catalogo_edad_en_espera();

-- Una tabla y funciones nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
