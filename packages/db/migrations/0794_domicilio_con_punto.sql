-- 0794 · 24 dic (zona) · Un taller sin su punto en el mapa todavía no va a domicilio (lib/lugar-auto.ts zonaNegocio): sale del filtro «A domicilio», igual que en su página.
--   La app ya no se la pone (lib/oficios.ts recalcularFiltros); aquí se quita a los que la tenían. Vuelve sola al poner el punto.
-- compatible: solo datos derivados. Repetible. Vuelta atrás: nada que deshacer (se recalcula al guardar).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
update businesses set filter_values = array_remove(filter_values, 'domicilio'), updated_at = now() where category_id = 'NEG-AUTO' and geo is null and 'domicilio' = any (filter_values);
commit;
