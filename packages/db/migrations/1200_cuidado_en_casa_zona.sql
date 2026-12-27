-- 1200 · 23 dic (Niños y Deporte) · El cuidado infantil en casa y la niñera trabajan desde casa: lo dice la base, no quien escribe.
-- businesses.works_from_home decide que lo público lleve la zona aproximada y no la dirección (0491). Hasta aquí la ponía cada escritor (alta, semilla,
-- importación, Super Admin). Ahora la enciende un disparador según el tipo del negocio: el forzado por el Super Admin (insc_settings.kind_override) si
-- vale; si no, el de sus subcategorías; y siempre que tenga «Cuidado infantil en casa», «Niñera por horas» o «Nana de tiempo completo», aunque otra
-- subcategoría gane el tipo. Un forzado que no es de casa (una guardería con local) la deja como la escribieron. Solo enciende: nunca apaga.
-- El disparador se llama businesses_casa_ninos para correr antes de businesses_geo_publico y businesses_search_doc_trg (orden alfabético), que leen la marca.
--
-- compatible: solo disparadores y un relleno; la app anterior ya lee works_from_home en todas partes.
-- Vuelta atrás: drop trigger businesses_casa_ninos on businesses; drop trigger insc_settings_casa_ninos on insc_settings; drop trigger
-- subcategories_casa_ninos on subcategories. Las marcas puestas se quedan (la dirección sigue sin salir) hasta que el equipo las quite.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function ninos_en_casa(negocio text, cat text, subs text[]) returns boolean language sql stable as $$
  select cat = 'NEG-NINOS' and case
    when f.k in ('casa', 'ninera') then true
    when f.k in ('guard', 'after', 'camp', 'clase', 'terapia', 'juego', 'fiesta', 'familia', 'svc') then false
    else tipo_negocio(cat, subs) in ('casa', 'ninera') or coalesce(subs, '{}') && array['NEG-NINOS-02', 'NEG-NINOS-06', 'NEG-NINOS-07'] end
    from (select (select s.kind_override from insc_settings s where s.business_id = negocio) as k) f
$$;

create or replace function businesses_casa_ninos() returns trigger language plpgsql as $$
begin
  if new.category_id = 'NEG-NINOS' and not new.works_from_home and ninos_en_casa(new.id, new.category_id, new.subcategory_ids) then
    new.works_from_home := true;
  end if;
  return new;
end $$;
drop trigger if exists businesses_casa_ninos on businesses;
create trigger businesses_casa_ninos before insert or update on businesses for each row execute function businesses_casa_ninos();

-- El tipo forzado cambia en insc_settings: el negocio se vuelve a mirar.
create or replace function insc_settings_casa_ninos() returns trigger language plpgsql as $$
begin
  update businesses b set works_from_home = true, updated_at = now()
   where b.id = new.business_id and b.category_id = 'NEG-NINOS' and not b.works_from_home and ninos_en_casa(b.id, b.category_id, b.subcategory_ids);
  return null;
end $$;
drop trigger if exists insc_settings_casa_ninos on insc_settings;
create trigger insc_settings_casa_ninos after insert or update of kind_override on insc_settings for each row execute function insc_settings_casa_ninos();

-- El tipo de una subcategoría (o si está encendida) cambia en el Super Admin: sus negocios se vuelven a mirar.
create or replace function subcategories_casa_ninos() returns trigger language plpgsql as $$
begin
  update businesses b set works_from_home = true, updated_at = now()
   where b.category_id = 'NEG-NINOS' and b.subcategory_ids && array[new.id] and not b.works_from_home and ninos_en_casa(b.id, b.category_id, b.subcategory_ids);
  return null;
end $$;
drop trigger if exists subcategories_casa_ninos on subcategories;
create trigger subcategories_casa_ninos after update of business_type, business_type_rank, status on subcategories for each row
  when (new.category_id = 'NEG-NINOS') execute function subcategories_casa_ninos();

update businesses b set works_from_home = true, updated_at = now()
 where b.category_id = 'NEG-NINOS' and not b.works_from_home and ninos_en_casa(b.id, b.category_id, b.subcategory_ids);
select tolatino_privilegios();
commit;
