-- 0480 · 17 dic · Paquete Categorías (C-018): el cálculo inicial de los filtros que salen de la configuración (filtros_derivados, 0479) para los
-- negocios que ya existen. Va aparte de 0479 para que el «add column» de 0479 (bloqueo exclusivo de businesses) termine con el DDL: aquí solo se
-- bloquean las filas que cambian, y la función corre UNA vez por negocio. Repetible: la segunda vez no cambia nada.
--
-- compatible: solo reescribe filter_values con lo que el disparador de 0479 ya pondría en la siguiente escritura de cada negocio.
-- Vuelta atrás: no hace falta (son las etiquetas correctas); deshacer 0479 deja de recalcularlas.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

with nuevo as (select b.id, filtros_derivados(b) as fv from businesses b)
update businesses b set filter_values = n.fv from nuevo n where n.id = b.id and b.filter_values is distinct from n.fv;

commit;
