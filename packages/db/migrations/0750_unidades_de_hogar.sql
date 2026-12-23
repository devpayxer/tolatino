-- 0750 · 23 dic · Hogar H-2, pieza 3 (docs/diseno/plan/hogar-2.md) · Un servicio sugerido por medida puede ser por pie lineal, por cuadro de techo (100 pies cuadrados), por
-- yarda cúbica o por punto (toma, luz o salida de pared), además de pie2, cuarto y salida. Las claves son las de apps/web/lib/cobro/hogar.ts (guardián llantaPorCantidad).
-- service_templates_attrs_valores (0535): se PARTE de la definición vigente y solo se le suman las claves que falten, para no perder lo de otro carril. Se valida en la 0751.
--
-- compatible: solo admite más valores; la app anterior no los escribe. Repetible.
-- Vuelta atrás: la app anterior funciona con esto puesto. La regla vieja solo vuelve si ninguna plantilla lleva ya una clave nueva.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

do $$
declare def text; lista text; faltan text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint where conname = 'service_templates_attrs_valores' and conrelid = 'service_templates'::regclass;
  lista := substring(def from 'ARRAY\[(''"pie2"''::jsonb[^]]*)\]');
  if lista is null then raise exception 'service_templates_attrs_valores no tiene la forma de la 0535: %', coalesce(def, 'no existe'); end if;
  select string_agg(quote_literal(to_jsonb(k)::text) || '::jsonb', ', ' order by n) into faltan
    from unnest(array['pie', 'cuadro', 'yarda', 'punto']) with ordinality u(k, n) where position(quote_literal(to_jsonb(k)::text) || '::jsonb' in lista) = 0;
  if faltan is not null then
    def := regexp_replace(replace(def, lista, lista || ', ' || faltan), ' NOT VALID$', '');
    alter table service_templates drop constraint service_templates_attrs_valores;
    execute 'alter table service_templates add constraint service_templates_attrs_valores ' || def || ' not valid';
  end if;
end $$;

commit;
