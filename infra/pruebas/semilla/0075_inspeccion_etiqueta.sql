-- Semilla de pruebas · 24 dic · La inspección del estado pide la etiqueta de inspector verificada (0792). Los talleres de ejemplo que la ofrecen la declararon; Lube Express Hazleton sigue sin
-- comprobar: su inspección no sale y su caso está en la cola de Licencias. SOLO SANDBOX (regla 13), solo negocios de ejemplo. Idempotente.
begin;
update businesses b set category_attrs = jsonb_set(coalesce(b.category_attrs, '{}'::jsonb), '{declarado}', coalesce(b.category_attrs->'declarado', '{}'::jsonb) || '{"inspector_pa": true}'::jsonb, true),
       filter_values = case when b.id = 'lube-express-hazleton' then array_remove(b.filter_values, 'inspector') else b.filter_values end
 where b.is_demo and b.category_id = 'NEG-AUTO' and exists (select 1 from items i join service_templates t on t.id = i.template_id where i.business_id = b.id and i.removed_at is null and t.license_need = 'inspeccion_estado');
update items i set name = '{"es":"Inspección estatal de seguridad","en":"State safety inspection"}'::jsonb
  from businesses b where b.id = i.business_id and b.is_demo and b.category_id = 'NEG-AUTO' and i.module = 'svc' and i.name->>'es' in ('Inspección de seguridad', 'Inspección de seguridad de PA');
-- Mientras no esté comprobada, sus propias palabras no la anuncian.
update businesses set about = '{"es":"Cambio de aceite sin cita en unos 20 minutos y baterías instaladas en el momento.","en":"Walk-in oil changes in about 20 minutes and batteries installed on the spot."}'::jsonb,
       category_attrs = case when category_attrs #> '{tarjeta,offer}' is null then category_attrs else category_attrs #- '{tarjeta,offer}' end
 where id = 'lube-express-hazleton' and is_demo;
-- Los de ejemplo sin punto en el mapa no salen como «A domicilio» (0794).
update businesses set filter_values = array_remove(filter_values, 'domicilio') where is_demo and category_id = 'NEG-AUTO' and geo is null and 'domicilio' = any (filter_values);
commit;
