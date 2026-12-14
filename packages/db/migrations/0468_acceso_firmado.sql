-- 0468 · Seguridad · S-03 · Quién pide (lib/acceso-db.ts) llega a la base FIRMADO por el servidor, y la base solo cree lo que verifica.
-- Hasta aquí acceso_texto() devolvía «tolatino.acceso» tal cual. Desde aquí lo devuelve solo si «tolatino.acceso_firma» es su HMAC-SHA256 con la llave
-- del entorno sobre «<texto>|<pg_backend_pid()>|<now() en microsegundos>»: la firma vale para ESA transacción de ESA conexión (now() es la hora del
-- begin) y para ninguna otra. Si no casa (sin firma, firma de otra llave, de otra transacción, texto cambiado, o la base sin llave) devuelve '' y todo lo
-- que lee de ella cierra en falso: acceso_ve_todo() falso, acceso_usuario() y acceso_negocio() nulos, las acceso_exigir_* niegan (42501) y la RLS de las
-- tablas delicadas no deja ver ni escribir ninguna fila. El dueño (superusuario: migraciones, semilla) sigue pasando por acceso_es_dueno(), sin firma.
-- (1) acceso_llave: la llave, una sola fila. Solo el dueño la lee o la escribe: ni el rol de la app, ni el de lectura, ni el monitor (se quitan los
--     permisos que 0390 da por defecto a cada tabla nueva). La pone packages/db/roles.sh en cada despliegue (DB_ACCESO_LLAVE, nace en el servidor como
--     las demás claves; la misma que recibe la app), sin registro de la orden. No es un parámetro: cualquier rol lee current_setting de uno propio.
-- (2) acceso_texto(): plpgsql security definer (lee la llave como su dueño), ruta fija y nombres con su esquema. Parallel restricted: pg_backend_pid() de un
--     trabajador paralelo no es el de la conexión, así que corre siempre en el proceso de la conexión (y las tres que la leen, igual).
--     Nunca nulo (devuelve el texto verificado o ''), para que «if not (…)» de las acceso_exigir_* no quede en nulo.
-- Costo: una verificación por llamada (HMAC de unos 60 bytes y una fila por llave primaria): unos 6 µs por llamada en plpgsql (la versión sql
--     medía 11 µs; la de 0391, 1,5 µs). Las políticas evalúan por fila; envolverlas en «(select acceso_…())» (una vez por sentencia) es la mejora siguiente.
-- compatible: misma firma de acceso_texto/_ve_todo/_usuario/_negocio. La app que firma (acceso-db.ts nueva) y esta migración van juntas: el despliegue
-- migra, pone la llave (roles.sh) y DESPUÉS cambia la app; la app vieja (sin firma) entre la migración y el cambio solo vería cero filas de las tablas
-- delicadas y sus escrituras como dueño se negarían (cierra en falso, nunca abre).
-- Vuelta atrás: la acceso_texto() de 0391 con la ruta de 0392 (no recomendable: la base vuelve a creer el texto sin firma); la tabla puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists acceso_llave (
  id smallint primary key check (id = 1),
  llave bytea not null check (octet_length(llave) >= 32),
  puesta_en timestamptz not null default now()
);
revoke all on table acceso_llave from public;
revoke all on table acceso_llave from tolatino_app, tolatino_lectura, tolatino_monitor;

create or replace function acceso_texto() returns text language plpgsql stable parallel restricted security definer set search_path = pg_catalog, pg_temp as $$
declare
  t text := coalesce(current_setting('tolatino.acceso', true), '');
  f text := coalesce(current_setting('tolatino.acceso_firma', true), '');
  k bytea;
begin
  if t = '' or f = '' then return ''; end if;
  select l.llave into k from public.acceso_llave l where l.id = 1;
  if k is null or f is distinct from encode(public.hmac(convert_to(t || '|' || pg_backend_pid() || '|' || (extract(epoch from now()) * 1000000)::bigint, 'UTF8'), k, 'sha256'), 'hex') then
    return '';
  end if;
  return t;
end $$;

alter function acceso_ve_todo() parallel restricted;
alter function acceso_usuario() parallel restricted;
alter function acceso_negocio() parallel restricted;
-- Como su dueño: no la ejecuta PUBLIC; la llama el rol de la app (las políticas) y las funciones del dueño (acceso_exigir_*).
revoke execute on function acceso_texto() from public;
grant execute on function acceso_texto() to tolatino_app;

select tolatino_privilegios();

commit;
