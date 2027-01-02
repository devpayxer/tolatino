-- 1529 · 2 ene · OA (docs/diseno/plan/hora-ciudad.md, tanda 4) · Una ciudad nueva dice su zona horaria.
--   · cities.timezone ya no nace en la hora del Este: crear una ciudad sin decirla falla (la columna sigue siendo obligatoria).
--   · La zona tiene que ser un nombre de pg_timezone_names, escrito igual. La restricción de 0201 (cities_zona_valida) se queda: caza lo vacío y lo que Postgres no entiende, pero
--     deja pasar una regla suelta como «Hazleton5», que Postgres lee como «5 horas detrás de UTC» y la app no conoce. Una restricción no puede consultar una vista: va en un disparador,
--     que solo mira al crear la ciudad o al cambiarle la zona.
-- compatible: la app no crea ciudades y solo escribe zonas de su lista (ZONAS_HORARIAS); las filas que hay no se tocan. Repetible.
-- Vuelta atrás: alter table cities alter column timezone set default con la zona del Este; drop trigger cities_zona_existe on cities.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table cities alter column timezone drop default;

create or replace function cities_zona_existe() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if new.timezone is not distinct from old.timezone then return new; end if;
  end if;
  -- Sin zona lo dice la columna (not null). posix/ y right/ son copias del sistema que la app no conoce.
  if new.timezone is not null and (new.timezone ~ '^(posix|right)/' or not exists (select 1 from pg_timezone_names z where z.name = new.timezone)) then
    raise exception 'cities: la zona horaria «%» no existe', new.timezone using errcode = '23514', constraint = 'cities_zona_existe';
  end if;
  return new;
end $$;
drop trigger if exists cities_zona_existe on cities;
create trigger cities_zona_existe before insert or update of timezone on cities for each row execute function cities_zona_existe();

select tolatino_privilegios();
commit;
