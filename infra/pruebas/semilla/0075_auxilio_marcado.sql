-- Semilla de pruebas · 24 dic · Cada servicio de grúa de la semilla dice para qué auxilio es (AUT-75): sin marca, un cambio de goma podía llegar como remolque. Solo toca los que no tienen ninguna. SOLO SANDBOX (regla 13), solo negocios de ejemplo. Idempotente.
begin;
update items i set svc_attrs = jsonb_set(coalesce(i.svc_attrs, '{}'::jsonb), '{sym}', coalesce(i.svc_attrs->'sym', '[]'::jsonb) || (case when i.name->>'es' ilike '%goma%' then '["u:ponch"]' else '["u:grua"]' end)::jsonb)
  from businesses b
 where b.id = i.business_id and b.is_demo and b.category_id = 'NEG-AUTO' and i.module = 'svc' and i.svc_kind = 'grua' and i.removed_at is null and (i.name->>'es' ilike '%goma%' or i.name->>'es' ilike 'remolque%')
   and not exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(i.svc_attrs->'sym') = 'array' then i.svc_attrs->'sym' else '[]'::jsonb end) s where s like 'u:%');
commit;
