-- 0498 · 20 dic · C-2b de Auto, segunda parte (decisión CT): llantas por medida. Dinero y datos personales.
-- · svc_attrs.pm («precio según la medida»): las plantillas llantas_nuevas_instaladas y llantas_usadas_instaladas (NEG-AUTO-13) y los servicios vivos
--   de los negocios que nacieron de ellas (items.template_id, por llanta) lo llevan. Un servicio pm no se reserva directo: se pregunta el precio
--   («Preguntar precio», el motor de la pieza con forma de llanta, lib/solicitudes.ts) o se reserva con un pre-estimado o presupuesto del mismo servicio
--   (lib/visitas.ts preparar). La regla de las claves de service_templates.attrs admite «pm».
-- · operations: en una cita, details.n (la cantidad de un servicio por unidad, lib/visitas.ts) es un entero de 1 a 6 si existe, y details.medida (la
--   medida de las llantas) cumple la misma regla que user_vehicles_tire_size_check (NNN/NNRNN) si existe. CHECK nuevos en dos pasos (NOT VALID aquí y
--   VALIDATE en la 0501, en otra transacción).
-- Las preguntas de las plantillas NO cambian (las respuestas van por posición, 0487). La fuente de la carga inicial (packages/db/catalogo/auto.json)
-- no cambia: su migración es la 0497 y pm lo enciende esta.
-- compatible: la app anterior ignora svc_attrs.pm (lo lee como cualquier clave de más: no lo muestra ni lo exige) y no escribe details.n fuera de 1 a 6
-- (calcularVisita lo valida desde la primera parte) ni details.medida. Orden (cambio 11 de la revisión): primero el código (que entiende pm) y después
-- esta migración; con la app anterior, un servicio pm se sigue reservando directo como hoy (seguro: el precio es el del servicio).
-- Vuelta atrás: la app anterior funciona con esto puesto. Para apagar pm: update service_templates / items quitando la clave «pm» de attrs y
-- svc_attrs; los checks de operations pueden quedarse (la app anterior los cumple). Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ La regla de las claves de una plantilla admite «pm» ════════════════════
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'service_templates_attrs_check' and conrelid = 'service_templates'::regclass
                  and pg_get_constraintdef(oid) like '%''pm''%') then
    alter table service_templates drop constraint if exists service_templates_attrs_check;
    alter table service_templates add constraint service_templates_attrs_check check (jsonb_typeof(attrs) = 'object' and (attrs - array['rng', 'sz', 'days', 'w', 'walk', 'per', 'cred', 'alt', 'free', 'mh',
                   'u', 'min', 'sur', 'fr', 'cls', 'sym', 'inc', 'no', 'x', 'pm']) = '{}'::jsonb and (not (attrs ? 'pm') or attrs->'pm' = 'true'::jsonb)) not valid;
  end if;
end $$;
alter table service_templates validate constraint service_templates_attrs_check;

-- ════════════════════ pm en las plantillas de llantas y en los servicios que nacieron de ellas ════════════════════
update service_templates t set attrs = t.attrs || '{"pm": true}'::jsonb, updated_at = now()
 where t.subcategory_id = 'NEG-AUTO-13' and t.key in ('llantas_nuevas_instaladas', 'llantas_usadas_instaladas') and t.svc_kind = 'goma'
   and not (t.attrs ? 'pm');
-- Solo los vivos por llanta (svc_kind goma sin otra unidad, o per goma): lo que el negocio cambió a otra forma de cobrar no lo lleva.
update items i set svc_attrs = coalesce(i.svc_attrs, '{}'::jsonb) || '{"pm": true}'::jsonb
  from service_templates t
 where i.template_id = t.id and t.subcategory_id = 'NEG-AUTO-13' and t.key in ('llantas_nuevas_instaladas', 'llantas_usadas_instaladas')
   and i.module = 'svc' and i.removed_at is null
   and ((i.svc_kind = 'goma' and coalesce(i.svc_attrs->>'per', 'goma') = 'goma') or (i.svc_kind in ('fijo', 'desde') and i.svc_attrs->>'per' = 'goma'))
   and not (coalesce(i.svc_attrs, '{}'::jsonb) ? 'pm');

-- ════════════════════ La cantidad y la medida de una cita ════════════════════
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'operations_cita_cantidad_chk' and conrelid = 'operations'::regclass) then
    alter table operations add constraint operations_cita_cantidad_chk check (
      kind <> 'appointment'
      or ((not (details ? 'n') or (jsonb_typeof(details->'n') = 'number' and details->>'n' ~ '^[1-6]$'))
          and (not (details ? 'medida') or (jsonb_typeof(details->'medida') = 'string' and details->>'medida' ~ '^[0-9]{3}/[0-9]{2}R[0-9]{2}$')))) not valid;
  end if;
end $$;
-- Se valida en la 0501 (otra transacción: VALIDATE no frena escrituras; aquí correría bajo el candado exclusivo del ADD).

select tolatino_privilegios();
commit;
