-- 1120 · 23 dic (BUS-3) · La dirección, sola en su peso del documento de búsqueda del negocio.
-- «church» traía 86 negocios porque están en Church St: la dirección iba en el peso D junto con lo de la tarjeta (oferta, cargo y tiempo). Ahora el peso D es
-- SOLO la dirección y lo de la tarjeta va en C, con «Sobre nosotros». lib/buscar.ts (sinDireccion) busca primero en A, B y C, y mira la calle solo si nada encaja.
-- El cuerpo es el de 0491: sin la dirección si trabaja desde casa.
-- compatible: la app anterior busca en los cuatro pesos, así que encuentra lo mismo que antes. Vuelta atrás: la función de 0491 y el mismo relleno. Idempotente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function businesses_search_doc() returns trigger language plpgsql as $$
declare subs text; cat text; tarjeta text;
begin
  select string_agg((s.name->>'es') || ' ' || (s.name->>'en'), ' ') into subs from subcategories s where s.id = any (new.subcategory_ids) and s.status = 'on';
  select (c.name->>'es') || ' ' || (c.name->>'en') || ' ' || (c.short->>'es') || ' ' || (c.short->>'en') into cat from categories c where c.id = new.category_id;
  tarjeta := concat_ws(' ', new.category_attrs #>> '{tarjeta,offer,es}', new.category_attrs #>> '{tarjeta,offer,en}',
                       new.category_attrs #>> '{tarjeta,fee,es}', new.category_attrs #>> '{tarjeta,eta,es}');
  new.search_doc :=
    setweight(to_tsvector('simple', unaccent(coalesce(new.name, ''))), 'A') ||
    setweight(to_tsvector('simple', unaccent(coalesce(subs, ''))), 'B') ||
    setweight(to_tsvector('simple', unaccent(coalesce(cat, ''))), 'B') ||
    setweight(to_tsvector('simple', unaccent(concat_ws(' ', new.about->>'es', new.about->>'en', tarjeta))), 'C') ||
    setweight(to_tsvector('simple', unaccent(case when new.works_from_home then '' else coalesce(new.address, '') end)), 'D');
  if coalesce(current_setting('tolatino.solo_doc', true), '') <> 'on' then new.updated_at := now(); end if;
  return new;
end $$;

-- Relleno: solo cambia el documento de quien tiene texto en la tarjeta (sin tocar updated_at: tolatino.solo_doc).
select set_config('tolatino.solo_doc', 'on', true);
update businesses set category_attrs = category_attrs 
 where concat_ws('', category_attrs #>> '{tarjeta,offer,es}', category_attrs #>> '{tarjeta,offer,en}', category_attrs #>> '{tarjeta,fee,es}', category_attrs #>> '{tarjeta,eta,es}') <> '';
select set_config('tolatino.solo_doc', '', true);

select tolatino_privilegios();
commit;
