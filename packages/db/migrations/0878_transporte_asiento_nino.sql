-- Transporte TR-2 (regla 6): «Asiento de niño» marcado al publicar quedaba en el filtro de la rampa y sin encender en Tu herramienta. Se arregla lo ya publicado: se enciende el
-- asiento de niño donde nadie tocó la herramienta después, y el filtro queda según lo guardado.
-- compatible: solo datos de Transporte, categoría que nadie ve todavía; la app anterior lee las mismas columnas.
-- Vuelta atrás: nada que deshacer (el dueño lo apaga en Tu herramienta).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into trans_settings (business_id, child_seat)
select id, true from businesses where category_id = 'NEG-TRANS' and category_attrs->'onb'->'tool'->>'silla' = 'true'
on conflict (business_id) do nothing;

update businesses b set filter_values = (
  select coalesce(array_agg(distinct x), '{}') from (
    select unnest(b.filter_values) as x except select unnest(array['silla', 'nino'])
    union select 'nino' from trans_settings t where t.business_id = b.id and t.child_seat
    union select 'silla' from trans_settings t where t.business_id = b.id and t.ramp) z)
 where category_id = 'NEG-TRANS' and category_attrs->'onb'->'tool'->>'silla' = 'true';
commit;
