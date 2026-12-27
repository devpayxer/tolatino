-- 0900 · 23 dic · FI-1a (D1) · El depósito que un negocio de Fiestas contestó en su alta se guardaba solo en category_attrs.onb.tool.dep (en dólares), donde nadie lo lee:
--   contestó $100 y sus fechas se apartaban sin depósito. Aquí pasa a fiesta_settings (en centavos, de $50 en $50, hasta $1,000) para los que ya publicaron.
--   Solo a quien todavía no tiene fila: si ya tocó «Calendario y depósito», manda lo que puso ahí. El alta nueva ya escribe la fila (app/(app)/publica/acciones.ts).
-- compatible: solo agrega filas que la app anterior ya sabe leer.
-- Vuelta atrás: ninguna hace falta; el negocio cambia su depósito en su panel.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into fiesta_settings (business_id, deposit_cents)
select b.id, least(1000, round((b.category_attrs #>> '{onb,tool,dep}')::numeric / 50) * 50)::int * 100
  from businesses b
 where b.category_id = 'NEG-FIESTA'
   and jsonb_typeof(b.category_attrs #> '{onb,tool,dep}') = 'number'
   and (b.category_attrs #>> '{onb,tool,dep}')::numeric > 0
on conflict (business_id) do nothing;
commit;
