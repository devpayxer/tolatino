-- 0535 · 22 dic · CA-7a, porción P (P-0; docs/diseno/plan/ca7a.md, P8 y P10): un servicio sugerido puede llevar los datos que el motor de su categoría pide.
-- service_templates_attrs_check (0484, 0498) solo admitía las claves de Auto y Hogar: una plantilla de curso, lista, mesa, VIP, asiento, vehículo completo o
-- por unidad no podía llevar sus semanas, su hora, sus personas… y su motor no la daba por buena, así que nunca se sugería ni se creaba.
--   · Las claves: se PARTE de la definición vigente en la base (pg_get_constraintdef) y solo se le suman las que un motor pide: dep, plan_n, sem, horas (cursos,
--     lib/servicios.ts limpiarInsc y limpiarFe), until, pax (limpiarNoche, limpiarTrans), sal, to (limpiarTrans) y team (la liga por equipo o por jugador).
--     Así no se pierde nada que otra migración haya agregado. La misma lista está en apps/web/lib/attrs-plantilla.ts (guardián catalogoPorSubcategoria).
--   · Los valores, en un check aparte (service_templates_attrs_valores): agregar una clave después no lo rehace. dep y plan_n solo 0: un sugerido no trae
--     dinero. «u» según la forma de cobrar: por unidad (Fiestas), un texto {es, en}; en las demás, la clave de Hogar (pie2, cuarto, salida).
--   · La forma de Iglesias (service_templates.form) ya existe desde la 0528: aquí no cambia.
-- compatible: solo admite más claves en plantillas; ninguna fila de hoy lleva las nuevas ni «u», y la app anterior no las escribe. Ninguna fila cambia.
-- Vuelta atrás: la app anterior funciona con esto puesto. Para quitarlo: soltar service_templates_attrs_valores y volver a poner la regla de la 0498 (solo si
--   ninguna plantilla lleva ya una clave nueva). Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

do $$
declare
  nuevas text[] := array['dep', 'plan_n', 'sem', 'horas', 'until', 'pax', 'sal', 'to', 'team'];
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
      and (not (attrs ? 'sem') or coalesce(jsonb_path_exists(attrs, 'strict $.sem ? (@.type() == "number" && @ >= 1 && @ <= 104 && @ == @.floor())', '{}', true), false))
      and (not (attrs ? 'horas') or coalesce(jsonb_path_exists(attrs, 'strict $.horas ? (@.type() == "number" && @ >= 1 && @ <= 2000 && @ == @.floor())', '{}', true), false))
      and (not (attrs ? 'until') or coalesce(jsonb_path_exists(attrs, 'strict $.until ? (@.type() == "number" && @ >= 540 && @ <= 780 && @ % 60 == 0)', '{}', true), false))
      and (not (attrs ? 'pax') or coalesce(jsonb_path_exists(attrs, 'strict $.pax ? (@.type() == "number" && @ >= 1 && @ <= 56 && @ == @.floor())', '{}', true), false))
      and (not (attrs ? 'sal') or coalesce(jsonb_path_exists(attrs, 'strict $.sal ? (@.type() == "array" && @.size() >= 1 && @.size() <= 12)', '{}', true)
             and not jsonb_path_exists(attrs, 'strict $.sal[*] ? (@.type() != "number" || @ < 0 || @ > 23 || @ != @.floor())', '{}', true), false))
      and case when not (attrs ? 'to') then true when jsonb_typeof(attrs->'to') <> 'object' then false
            else coalesce(((attrs->'to') - array['es', 'en']) = '{}'::jsonb and jsonb_typeof(attrs#>'{to,es}') = 'string' and jsonb_typeof(attrs#>'{to,en}') = 'string'
              and attrs#>>'{to,es}' ~ '^\S(.{0,38}\S)$' and attrs#>>'{to,en}' ~ '^\S(.{0,38}\S)$', false) end
      and case when not (attrs ? 'u') then true when svc_kind is distinct from 'unid' then attrs->'u' in ('"pie2"'::jsonb, '"cuarto"'::jsonb, '"salida"'::jsonb)
            when jsonb_typeof(attrs->'u') <> 'object' then false
            else coalesce(((attrs->'u') - array['es', 'en']) = '{}'::jsonb and jsonb_typeof(attrs#>'{u,es}') = 'string' and jsonb_typeof(attrs#>'{u,en}') = 'string'
              and attrs#>>'{u,es}' ~ '^\S(.{0,18}\S)$' and attrs#>>'{u,en}' ~ '^\S(.{0,18}\S)$', false) end
    ) not valid;
  end if;
end $$;
alter table service_templates validate constraint service_templates_attrs_valores;

commit;
