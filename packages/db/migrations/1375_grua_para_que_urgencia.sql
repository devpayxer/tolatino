-- 1375 · 24 dic · AUT-75 · Los servicios sugeridos de grúa dicen para qué urgencia son (attrs.sym). Venían sin marca: con varios de la misma especialidad, la urgencia
--   salía con el más barato aunque fuera otro trabajo. Los que no son una de las cinco urgencias (recuperación, rescate, remolque de moto, inflado) se quedan sin marca y no salen solos.
--   También los servicios ya creados desde esos sugeridos que el negocio nunca marcó. El motor: apps/web/lib/solicitudes.ts › GRUA_SIN_MARCAR.
--
-- compatible: `sym` ya era una clave admitida y la app anterior la lee igual. Repetible: no toca lo que ya tiene una marca de urgencia.
-- Vuelta atrás: ninguna hace falta; la marca se cambia en Catálogo (Super Admin) y en el servicio (panel).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

update service_templates t set attrs = t.attrs || jsonb_build_object('sym', coalesce(t.attrs->'sym', '[]'::jsonb) || jsonb_build_array(x.u)), updated_at = now()
  from (values
    ('NEG-AUTO-02', 'paso_de_corriente', 'u:corr'),
    ('NEG-AUTO-15', 'paso_de_corriente', 'u:corr'),
    ('NEG-AUTO-33', 'apertura_de_carro_con_la_llave_adentro', 'u:llave'),
    ('NEG-AUTO-34', 'remolque_local', 'u:grua'),
    ('NEG-AUTO-34', 'remolque_en_plataforma', 'u:grua'),
    ('NEG-AUTO-35', 'paso_de_corriente', 'u:corr'),
    ('NEG-AUTO-35', 'cambio_de_llanta_en_carretera', 'u:ponch'),
    ('NEG-AUTO-35', 'entrega_de_gasolina', 'u:gas'),
    ('NEG-AUTO-35', 'apertura_de_carro', 'u:llave'),
    ('NEG-AUTO-35', 'remolque_si_no_se_arregla_en_el_lugar', 'u:grua')
  ) as x(sub, key, u)
 where t.subcategory_id = x.sub and t.key = x.key and t.svc_kind = 'grua' and coalesce(t.attrs->>'sym', '') not like '%"u:%';

update items i set svc_attrs = coalesce(i.svc_attrs, '{}'::jsonb) || jsonb_build_object('sym', coalesce(i.svc_attrs->'sym', '[]'::jsonb) || (t.attrs->'sym'))
  from service_templates t
 where t.id = i.template_id and t.svc_kind = 'grua' and t.attrs->>'sym' like '%"u:%' and i.module = 'svc' and i.svc_kind = 'grua' and i.removed_at is null
   and coalesce(i.svc_attrs->>'sym', '') not like '%"u:%';
commit;
