-- 0904 · 23 dic · Fiestas FI-1a (Seguridad · S-59) · Los días en que se vende un paquete viven en items.svc_attrs.dias (0 domingo … 6 sábado; sin la llave, todos).
--   Los negocios de ejemplo que ya lo decían en el nombre quedan con sus días. A un negocio de verdad no se le adivina: los marca en su panel, que se lo recuerda.
-- compatible: solo agrega una llave a un jsonb que el código anterior ignora. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
update items i set svc_attrs = coalesce(i.svc_attrs, '{}'::jsonb) || jsonb_build_object('dias', case when i.name->>'es' like 'Viernes o domingo%' then '[0, 5]'::jsonb else '[6]'::jsonb end), updated_at = now()
  from businesses b where b.id = i.business_id and b.is_demo and b.category_id = 'NEG-FIESTA' and i.module = 'svc' and i.removed_at is null and not coalesce(i.svc_attrs ? 'dias', false)
   and (i.name->>'es' like 'Viernes o domingo%' or i.name->>'es' like 'Sábado%');
commit;
