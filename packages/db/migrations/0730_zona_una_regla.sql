-- 0730 · 23 dic · La regla única de la zona: ¿ese negocio llega a ese punto? La app la pregunta solo por apps/web/lib/zona-llega.ts.
--   · negocio_llega: falta un punto = no. Radio vacío = 20 millas. «Sin límite» se pide aparte (p_sin_limite), nunca por dejar el radio vacío; también pide los dos puntos.
--   · punto_de_casa: el punto de la casa; si falta, el centro de su código postal (geo_zips); si tampoco, nulo.
--
-- compatible: dos funciones nuevas que nadie usa todavía; la app anterior no las conoce. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function negocio_llega(p_negocio geography, p_radio_mi numeric, p_destino geography, p_sin_limite boolean default false) returns boolean
  language sql immutable parallel safe set search_path = public, pg_temp as $$
  select case when p_negocio is null or p_destino is null then false
              when coalesce(p_sin_limite, false) then true
              else st_dwithin(p_negocio, p_destino, coalesce(p_radio_mi, 20) * 1609.344) end
$$;

create or replace function punto_de_casa(p_geo geography, p_zip text) returns geography language sql stable parallel safe set search_path = public, pg_temp as $$
  select coalesce(p_geo, (select z.geom::geography from geo_zips z where z.zip = left(btrim(p_zip), 5)))
$$;

grant execute on function negocio_llega(geography, numeric, geography, boolean), punto_de_casa(geography, text) to tolatino_app;
commit;
