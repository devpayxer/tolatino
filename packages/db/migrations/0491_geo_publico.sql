-- 0491 · 19 dic · El punto público del negocio (businesses.geo_publico).
-- Todo lo que sale a quien no es el propio negocio, su equipo o un cliente con la operación ya confirmada (millas, «a menos de N millas», orden por
-- cercanía, recuadro del mapa, zona de servicio, conteos y coordenadas) se calcula con un solo punto: businesses.geo_publico. Vale geo, o el centro
-- de la celda de 0.005° (~500 m, la misma de ZONA_GRADOS en apps/web/lib/punto.ts) si el negocio trabaja desde casa. Es un derivado: lo mantiene
-- SOLO la base (disparador antes de cada insert o update; un update directo de geo_publico se vuelve a calcular) y nunca la app. businesses.geo
-- (el exacto) queda para el panel del negocio, el Super Admin y la logística después de confirmar.
-- El evento «en mi local» (venue_mode = 'own') se ubica en el punto público de su negocio: lo pone un disparador en events (cualquier escritor) y
-- otro en businesses cuando ese punto cambia; events_despues (0106) lo copia a event_dates, y cada fecha de un evento «en mi local» toma al
-- escribirse el punto de su evento (disparador antes de insert o update en event_dates). El disparador de events lee el punto del negocio con
-- «for share»: un cambio simultáneo del negocio espera a que el evento quede escrito, y su disparador lo mueve después.
-- El texto de búsqueda (search_doc) del negocio que trabaja desde casa no lleva su dirección.
-- businesses no es tabla grande (TABLAS_GRANDES): el relleno va aquí, en una sola sentencia; el índice va aparte, concurrente (0492).
--
-- compatible: columna nueva sin default (solo metadatos) y disparadores que la llenan; la app anterior no la lee. Lo que la app anterior escribe en
-- events.geom para un evento «en mi local» lo reemplaza el disparador por el punto público; search_doc solo deja de llevar la dirección de quien
-- trabaja desde casa.
-- Vuelta atrás: la app anterior ignora geo_publico y sigue sirviendo con estos disparadores puestos. Para quitarlo (en otra migración): drop trigger
-- events_punto_publico on events, event_dates_punto_publico on event_dates, businesses_geo_publico_eventos y businesses_geo_publico on businesses,
-- y la columna cuando ningún código la lea.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table businesses add column if not exists geo_publico geography(Point, 4326);

-- El mismo redondeo que PUNTO_PUBLICO en apps/web/lib/punto.ts (round por eje a 0.005°).
create or replace function negocio_geo_publico(g geography, casa boolean) returns geography
  language sql immutable parallel safe as $$
  select case when g is null then null
              when casa then st_setsrid(st_makepoint(round(st_x(g::geometry) / 0.005) * 0.005, round(st_y(g::geometry) / 0.005) * 0.005), 4326)::geography
              else g end
$$;

create or replace function businesses_geo_publico() returns trigger language plpgsql as $$
begin
  new.geo_publico := negocio_geo_publico(new.geo, new.works_from_home);
  return new;
end $$;
drop trigger if exists businesses_geo_publico on businesses;
create trigger businesses_geo_publico before insert or update on businesses for each row execute function businesses_geo_publico();

create or replace function businesses_geo_publico_eventos() returns trigger language plpgsql as $$
begin
  update events set geom = new.geo_publico where business_id = new.id and venue_mode = 'own' and geom is distinct from new.geo_publico;
  return null;
end $$;
drop trigger if exists businesses_geo_publico_eventos on businesses;
create trigger businesses_geo_publico_eventos after update on businesses for each row
  when (old.geo_publico is distinct from new.geo_publico) execute function businesses_geo_publico_eventos();

create or replace function events_punto_publico() returns trigger language plpgsql as $$
begin
  if new.venue_mode = 'own' then
    new.geom := (select b.geo_publico from businesses b where b.id = new.business_id for share);
  end if;
  return new;
end $$;
drop trigger if exists events_punto_publico on events;
create trigger events_punto_publico before insert or update on events for each row execute function events_punto_publico();

-- Cada fecha de un evento «en mi local» lleva el punto de su evento, la escriba quien la escriba.
create or replace function event_dates_punto_publico() returns trigger language plpgsql as $$
declare g geography;
begin
  select e.geom into g from events e where e.id = new.event_id and e.venue_mode = 'own';
  if found then new.geom := g; end if;
  return new;
end $$;
drop trigger if exists event_dates_punto_publico on event_dates;
create trigger event_dates_punto_publico before insert or update of geom, event_id on event_dates for each row execute function event_dates_punto_publico();

-- El texto de búsqueda: el cuerpo de 0020/0179 sin la dirección cuando el negocio trabaja desde casa.
create or replace function businesses_search_doc() returns trigger language plpgsql as $$
declare subs text; cat text; extra text;
begin
  select string_agg((s.name->>'es') || ' ' || (s.name->>'en'), ' ') into subs from subcategories s where s.id = any (new.subcategory_ids) and s.status = 'on';
  select (c.name->>'es') || ' ' || (c.name->>'en') || ' ' || (c.short->>'es') || ' ' || (c.short->>'en') into cat from categories c where c.id = new.category_id;
  extra := concat_ws(' ', new.category_attrs #>> '{tarjeta,offer,es}', new.category_attrs #>> '{tarjeta,offer,en}',
                     new.category_attrs #>> '{tarjeta,fee,es}', new.category_attrs #>> '{tarjeta,eta,es}',
                     case when new.works_from_home then null else new.address end);
  new.search_doc :=
    setweight(to_tsvector('simple', unaccent(coalesce(new.name, ''))), 'A') ||
    setweight(to_tsvector('simple', unaccent(coalesce(subs, ''))), 'B') ||
    setweight(to_tsvector('simple', unaccent(coalesce(cat, ''))), 'B') ||
    setweight(to_tsvector('simple', unaccent(coalesce(new.about->>'es', '') || ' ' || coalesce(new.about->>'en', ''))), 'C') ||
    setweight(to_tsvector('simple', unaccent(coalesce(extra, ''))), 'D');
  if coalesce(current_setting('tolatino.solo_doc', true), '') <> 'on' then new.updated_at := now(); end if;
  return new;
end $$;

-- Relleno: los disparadores calculan geo_publico y search_doc (sin tocar updated_at: tolatino.solo_doc) y mueven sus eventos «en mi local».
select set_config('tolatino.solo_doc', 'on', true);
update businesses set geo_publico = null
 where geo_publico is distinct from negocio_geo_publico(geo, works_from_home) or works_from_home;
select set_config('tolatino.solo_doc', '', true);
update events e set geom = b.geo_publico from businesses b
 where b.id = e.business_id and e.venue_mode = 'own' and e.geom is distinct from b.geo_publico;

select tolatino_privilegios();
commit;
