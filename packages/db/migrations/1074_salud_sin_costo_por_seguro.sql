-- Doctores · DO-2 (GL-5, IF): «gratis con tu seguro» dice CON CUÁLES. Lo marca el consultorio, servicio por servicio (items.svc_attrs.seg: claves de insurers); con otro
-- seguro que acepta sale «Pregunta tu copago». Lo ya guardado decía «gratis con el seguro que aceptas»: conserva justo eso, los que acepta hoy.
-- compatible: la app anterior no lee la clave. Repetible (no toca lo que ya la tiene). Vuelta atrás: quitar la clave «seg» de svc_attrs.
begin;
set local lock_timeout = '5s';
update items i set svc_attrs = coalesce(i.svc_attrs, '{}'::jsonb) || jsonb_build_object('seg', to_jsonb(h.insurers))
  from health_settings h where h.business_id = i.business_id and i.module = 'svc' and i.svc_kind = 'free' and cardinality(h.insurers) > 0 and not coalesce(i.svc_attrs, '{}'::jsonb) ? 'seg';
commit;
