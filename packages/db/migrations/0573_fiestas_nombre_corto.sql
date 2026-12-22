-- 0573 · 22 dic · Fiestas: la familia «deco» se llama «Decoración, flores y más» (el nombre largo no cabía en el teléfono; decisión DM). Cambia solo el nombre visible: la clave,
-- sus subcategorías y sus sugeridos quedan igual, y un nombre que el equipo ya haya cambiado en el Super Admin no se toca.
--   · synonyms: papeleria y stationery → invitacion: quien busca «papelería» encuentra también «Invitaciones e impresión». El sinónimo suma, no reemplaza (lib/buscar.ts): la
--     «Librería y papelería» de Tiendas sigue saliendo.
-- compatible: cambia un texto y agrega filas; la app anterior los lee igual.
-- Vuelta atrás: devolver el nombre desde el Super Admin y active = false en esos dos sinónimos (nada se borra). Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

update catalog_families set name = '{"es":"Decoración, flores y más","en":"Decor, flowers & more"}'::jsonb, updated_at = now()
 where category_id = 'NEG-FIESTA' and key = 'deco' and name->>'es' = 'Decoración, flores, papelería y tienda';

insert into synonyms (term, lang, target_kind, target, created_by) values
  ('papeleria', 'es', 'query', 'invitacion', 'semilla'), ('stationery', 'en', 'query', 'invitation', 'semilla')
on conflict (term, lang, target_kind, target) do nothing;

commit;
