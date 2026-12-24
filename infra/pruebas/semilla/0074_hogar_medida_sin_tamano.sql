-- Semilla de pruebas · 23 dic · Los cinco servicios de ejemplo por medida que traían además una opción de tamaño: el precio ya sale de la medida que escribe el cliente, y el tamaño lo cobraba
-- otra vez. La semilla 0013 ya nace sin ella; aquí se corrige donde estaba sembrada. SOLO SANDBOX (regla 13), solo negocios de ejemplo. Idempotente.
begin;
update items i set svc_opts = '[]'::jsonb
  from businesses b
 where b.id = i.business_id and b.is_demo and b.category_id = 'NEG-HOGAR' and i.module = 'svc' and i.svc_kind = 'area' and i.svc_opts <> '[]'::jsonb
   and i.name->>'es' in ('Hueco en la pared', 'Limpieza de ductos', 'Preparar apartamento para el nuevo inquilino', 'Pintar un cuarto');
commit;
