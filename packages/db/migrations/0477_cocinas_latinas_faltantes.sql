-- 0477 · 17 dic (el fundador: «todos los países latinos, y solo latinos» en Comida y Bebidas › Por país): siete cocinas que faltaban como
-- subcategorías de NEG-FOOD (ids 54–60, a continuación de las 53 que ya existen; los ids no se reordenan porque Publica y los negocios los usan).
-- La subcategoría 22 (Española) NO se toca: nada se borra; solo sale de la fila «Por país» (packages/taxonomy/paginas.json).
-- La misma fila vive en packages/db/seeds/catalogo.sql (repetible); esta migración la deja en la base aunque la semilla aún no haya corrido.
--
-- compatible: solo filas nuevas (on conflict do nothing); la app anterior no las conoce ni las necesita.
-- Vuelta atrás: delete from subcategories where id in ('NEG-FOOD-54','NEG-FOOD-55','NEG-FOOD-56','NEG-FOOD-57','NEG-FOOD-58','NEG-FOOD-59','NEG-FOOD-60') and no negocio las use.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

insert into subcategories (id, category_id, sort, name) values
  ('NEG-FOOD-54', 'NEG-FOOD', 54, '{"es":"Nicaragüense","en":"Nicaraguan"}'::jsonb),
  ('NEG-FOOD-55', 'NEG-FOOD', 55, '{"es":"Costarricense","en":"Costa Rican"}'::jsonb),
  ('NEG-FOOD-56', 'NEG-FOOD', 56, '{"es":"Panameña","en":"Panamanian"}'::jsonb),
  ('NEG-FOOD-57', 'NEG-FOOD', 57, '{"es":"Chilena","en":"Chilean"}'::jsonb),
  ('NEG-FOOD-58', 'NEG-FOOD', 58, '{"es":"Boliviana","en":"Bolivian"}'::jsonb),
  ('NEG-FOOD-59', 'NEG-FOOD', 59, '{"es":"Uruguaya","en":"Uruguayan"}'::jsonb),
  ('NEG-FOOD-60', 'NEG-FOOD', 60, '{"es":"Paraguaya","en":"Paraguayan"}'::jsonb)
on conflict (id) do nothing;

select tolatino_privilegios();

commit;
