-- 0478 · 17 dic (el fundador: las siete cocinas nuevas van JUNTAS con los demás países, no al final de la lista): reordena Comida y Bebidas.
-- Solo cambia `sort` (el orden en que se muestran las subcategorías de NEG-FOOD: catálogo del Super Admin, Publica, panel, búsqueda). Ningún id cambia:
-- los negocios ya registrados guardan NEG-FOOD-10, NEG-FOOD-49… y siguen viendo la misma cocina. Nuevo orden = posición de la lista en
-- docs/diseno/plan/taxonomia-negocios.md (… Hondureña, Nicaragüense, Costarricense, Panameña, Argentina, Chilena, Boliviana, Uruguaya, Paraguaya, Brasileña…).
-- Solo toca las que siguen en NEG-FOOD: una subcategoría que el Super Admin movió a otra categoría conserva su orden allí.
-- Las subcategorías que el Super Admin agregó después (sort 61 en adelante) quedan después de las 60 de la lista.
-- Repetible: el mismo resultado la segunda vez (solo actualiza lo que difiere).
--
-- compatible: solo cambia el orden de filas existentes; la app anterior las lee igual (ordena por sort).
-- Vuelta atrás: update subcategories set sort = substring(id from '-(\d+)$')::int where category_id = 'NEG-FOOD' and id in (…las 60 de abajo…).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

update subcategories s set sort = n.sort, updated_at = now()
  from (values
  ('NEG-FOOD-01', 1),
  ('NEG-FOOD-02', 2),
  ('NEG-FOOD-03', 3),
  ('NEG-FOOD-04', 4),
  ('NEG-FOOD-05', 5),
  ('NEG-FOOD-06', 6),
  ('NEG-FOOD-07', 7),
  ('NEG-FOOD-08', 8),
  ('NEG-FOOD-09', 9),
  ('NEG-FOOD-10', 10),
  ('NEG-FOOD-11', 11),
  ('NEG-FOOD-12', 12),
  ('NEG-FOOD-13', 13),
  ('NEG-FOOD-14', 14),
  ('NEG-FOOD-15', 15),
  ('NEG-FOOD-16', 16),
  ('NEG-FOOD-17', 17),
  ('NEG-FOOD-18', 18),
  ('NEG-FOOD-19', 19),
  ('NEG-FOOD-54', 20),
  ('NEG-FOOD-55', 21),
  ('NEG-FOOD-56', 22),
  ('NEG-FOOD-20', 23),
  ('NEG-FOOD-57', 24),
  ('NEG-FOOD-58', 25),
  ('NEG-FOOD-59', 26),
  ('NEG-FOOD-60', 27),
  ('NEG-FOOD-21', 28),
  ('NEG-FOOD-22', 29),
  ('NEG-FOOD-23', 30),
  ('NEG-FOOD-24', 31),
  ('NEG-FOOD-25', 32),
  ('NEG-FOOD-26', 33),
  ('NEG-FOOD-27', 34),
  ('NEG-FOOD-28', 35),
  ('NEG-FOOD-29', 36),
  ('NEG-FOOD-30', 37),
  ('NEG-FOOD-31', 38),
  ('NEG-FOOD-32', 39),
  ('NEG-FOOD-33', 40),
  ('NEG-FOOD-34', 41),
  ('NEG-FOOD-35', 42),
  ('NEG-FOOD-36', 43),
  ('NEG-FOOD-37', 44),
  ('NEG-FOOD-38', 45),
  ('NEG-FOOD-39', 46),
  ('NEG-FOOD-40', 47),
  ('NEG-FOOD-41', 48),
  ('NEG-FOOD-42', 49),
  ('NEG-FOOD-43', 50),
  ('NEG-FOOD-44', 51),
  ('NEG-FOOD-45', 52),
  ('NEG-FOOD-46', 53),
  ('NEG-FOOD-47', 54),
  ('NEG-FOOD-48', 55),
  ('NEG-FOOD-49', 56),
  ('NEG-FOOD-50', 57),
  ('NEG-FOOD-51', 58),
  ('NEG-FOOD-52', 59),
  ('NEG-FOOD-53', 60)
  ) as n(id, sort)
 where s.id = n.id and s.category_id = 'NEG-FOOD' and s.sort is distinct from n.sort;

select tolatino_privilegios();

commit;
