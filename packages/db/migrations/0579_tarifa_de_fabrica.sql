-- 0579 · 22 dic · La tarifa por hora de todo negocio de Auto y Hogar (D1 de docs/diseno/plan/citas-dinero-salidas.md). Un negocio publicado por el alta podía quedar sin su
-- fila en trade_settings: «Tu herramienta» le enseñaba $95 (el valor de fábrica) y su estimado cobraba 0 × horas. Aquí se le crea a quien le falte, con los valores de fábrica
-- de la tabla (la tarifa que ya veía; sin garantía ni «listo el mismo día», que los pone el negocio). Desde ahora la crean el alta y lib/tarifa.ts. Ningún estimado cambia.
-- compatible: solo agrega filas que la app anterior ya sabe leer (son las mismas que crea «Tu herramienta» al guardar).
-- Vuelta atrás: ninguna; las filas dicen lo mismo que el panel ya enseñaba. Repetible: quien ya la tiene conserva la suya.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into trade_settings (business_id)
select b.id from businesses b
 where b.category_id in ('NEG-AUTO', 'NEG-HOGAR') and not exists (select 1 from trade_settings t where t.business_id = b.id)
on conflict (business_id) do nothing;

commit;
