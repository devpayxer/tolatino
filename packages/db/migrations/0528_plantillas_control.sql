-- 0528 · 22 dic · CA-7a, porción H (Hogar; docs/diseno/plan/ca7a.md, H1 y H5; permisos). La plantilla de un servicio sugerido (service_templates, 0484 y 0519)
-- guarda todo lo que trae la lista aprobada, que hasta hoy se perdía al cargar:
--   · control: 'normal', 'permiso' (pide una licencia; license_need dice de qué clase) o 'abogado' (lo revisa un abogado), con su motivo {es, en}
--     (control_reason), que el Super Admin enseña. MIENTRAS NO EXISTA EL MOTOR DE PERMISOS (porción P) todo lo que no es normal está apagado, y lo hace
--     cumplir la base: service_templates_control_apagado. La porción P cambia ese check cuando haya quien compruebe la licencia; nadie antes.
--   · section {es, en}: la sección de la lista. alias: otras formas de decirlo, para Buscar. marks: marcas informativas de una lista cerrada. notice {es, en}:
--     un aviso para el cliente. form: la forma de Iglesias (gratis, donativo, total, curso); la usa la porción P, aquí solo se guarda.
--   · opts: los grupos de opciones, con la MISMA forma de items.svc_opts (0043: [{t: {es, en}, o: [{n: {es, en}, p, m}]}], hasta 3). Se guardan y NO se copian al
--     servicio del negocio: hoy cada grupo es obligatorio al reservar y, sin precio por opción, el cliente elegiría «4 cuartos» pagando lo de uno. Sin precio
--     (p = 0): un sugerido no lleva precio.
--   · alias_doc: el documento de Buscar de los alias (sin acentos, peso A como el nombre en items.search_doc, 0180), que mantiene un disparador, con su índice
--     GIN. Es su propia rama en Buscar (lib/buscar-platos.ts), unida por items.template_id, que ya tiene índice (items_template_idx, 0484).
--
-- compatible: solo agrega columnas con valor de fábrica, checks que cumplen las 428 plantillas de Auto (control normal, todo lo demás vacío), un disparador y un
--   índice en una tabla chica. La app anterior no lee nada de esto y sus escrituras (agregar y editar una plantilla) entran igual.
-- Vuelta atrás: la app anterior funciona con las columnas puestas. Para quitarlas: soltar el disparador service_templates_alias_doc, el índice
--   service_templates_alias_gin y las columnas. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table service_templates add column if not exists control text not null default 'normal';
alter table service_templates add column if not exists control_reason jsonb;
alter table service_templates add column if not exists license_need text;
alter table service_templates add column if not exists section jsonb;
alter table service_templates add column if not exists opts jsonb not null default '[]'::jsonb;
alter table service_templates add column if not exists alias text[] not null default '{}';
alter table service_templates add column if not exists marks text[] not null default '{}';
alter table service_templates add column if not exists notice jsonb;
alter table service_templates add column if not exists form text;
alter table service_templates add column if not exists alias_doc tsvector;

do $$
declare x record;
begin
  for x in select * from (values
    ('service_templates_control_ok', $c$control in ('normal', 'permiso', 'abogado')$c$),
    -- Lo que pide permiso o abogado no se enciende: lo quita la porción P, con su motor.
    ('service_templates_control_apagado', $c$control = 'normal' or status = 'off'$c$),
    -- Lo apagado por control dice por qué, y lo de permiso, de qué clase. Sin nulos que dejen pasar el check.
    ('service_templates_control_motivo', $c$(control = 'normal') = (control_reason is null) and (control = 'permiso') = (license_need is not null)
      and (control_reason is null or (jsonb_typeof(control_reason) = 'object' and coalesce(char_length(control_reason->>'es'), 0) between 5 and 400
           and coalesce(char_length(control_reason->>'en'), 0) between 5 and 400 and (control_reason - array['es', 'en']) = '{}'::jsonb))$c$),
    ('service_templates_license_need_ok', $c$license_need is null or license_need ~ '^[a-z0-9_]{2,40}$'$c$),
    ('service_templates_section_ok', $c$section is null or (jsonb_typeof(section) = 'object' and coalesce(char_length(section->>'es'), 0) between 2 and 40
      and char_length(coalesce(section->>'en', '')) <= 40 and (section - array['es', 'en']) = '{}'::jsonb)$c$),
    ('service_templates_notice_ok', $c$notice is null or (jsonb_typeof(notice) = 'object' and coalesce(char_length(notice->>'es'), 0) between 5 and 400
      and coalesce(char_length(notice->>'en'), 0) between 5 and 400 and (notice - array['es', 'en']) = '{}'::jsonb)$c$),
    -- Hasta 3 grupos, como items.svc_opts; cada uno con su nombre y sus opciones, y ninguna con precio.
    ('service_templates_opts_ok', $c$jsonb_typeof(opts) = 'array' and jsonb_array_length(opts) <= 3
      and not jsonb_path_exists(opts, 'strict $[*] ? (@.type() != "object")')
      and not jsonb_path_exists(opts, 'lax $[*] ? (!(@.t.es.type() == "string") || !(@.o.size() >= 2))')
      and not jsonb_path_exists(opts, 'lax $[*].o[*] ? (!(@.n.es.type() == "string") || !(@.p == 0))')$c$),
    ('service_templates_alias_ok', $c$cardinality(alias) <= 12 and array_position(alias, null) is null and char_length(array_to_string(alias, ' ')) <= 400$c$),
    ('service_templates_marks_ok', $c$marks <@ array['licencia', 'hic', 'plomo', 'pesticida', 'permiso', 'gas', 'en_local', 'temporada']::text[]$c$),
    ('service_templates_form_ok', $c$form is null or form in ('gratis', 'don', 'tot', 'curso')$c$)
  ) v(nombre, regla) loop
    if not exists (select 1 from pg_constraint where conrelid = 'service_templates'::regclass and conname = x.nombre) then
      execute format('alter table service_templates add constraint %I check (%s) not valid', x.nombre, x.regla);
      execute format('alter table service_templates validate constraint %I', x.nombre);
    end if;
  end loop;
end $$;

-- El documento de los alias: nadie lo escribe a mano (como items_search_doc, 0180). Sin alias, nulo (y fuera del índice).
create or replace function service_templates_alias_doc() returns trigger language plpgsql as $$
begin
  new.alias_doc := case when cardinality(new.alias) > 0 then setweight(to_tsvector('simple', unaccent(array_to_string(new.alias, ' '))), 'A') end;
  return new;
end $$;
drop trigger if exists service_templates_alias_doc on service_templates;
create trigger service_templates_alias_doc before insert or update of alias, alias_doc on service_templates
  for each row execute function service_templates_alias_doc();
create index if not exists service_templates_alias_gin on service_templates using gin (alias_doc) where alias_doc is not null;

-- Una función nueva: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
