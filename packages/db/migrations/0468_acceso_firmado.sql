-- 0468 · Seguridad · S-03 (paso 1 de 2, «ampliar») · Lo que hace falta para que la base verifique quién pide FIRMADO por el servidor, sin cambiar
-- todavía lo que la base cree. La verificación llega en 0469, que se sirve solo cuando el servidor ya sirve la app que firma (esta subida).
-- (1) acceso_llave: la llave con la que la app firma (lib/acceso-db.ts: «tolatino.acceso_firma» = HMAC-SHA256 de «<texto>|<pid>|<now() en µs>»), una
--     sola fila. Solo el dueño la lee o la escribe: ni el rol de la app, ni el de lectura, ni el monitor (se quitan los permisos que 0390 da por defecto a
--     cada tabla nueva). La pone packages/db/roles.sh en cada despliegue (DB_ACCESO_LLAVE, nace en el servidor como las demás claves; la misma que recibe
--     la app), en la orden sin registro. Es una tabla y no un parámetro: un parámetro propio lo lee cualquier rol con current_setting.
-- (2) acceso_ve_todo/_usuario/_negocio pasan a parallel restricted: la verificación de 0469 ata la firma a pg_backend_pid(), que en un trabajador
--     paralelo es otro; así corren siempre en el proceso de la conexión.
-- compatible: acceso_texto() no cambia (la base sigue leyendo «tolatino.acceso» como antes y no mira la firma); la app nueva declara lo mismo más la
-- firma, que esta base ignora. Sin ventana: la app vieja y la nueva ven lo mismo con esta base.
-- Vuelta atrás: drop table acceso_llave; alter function … parallel safe. Nada de datos cambia.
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

alter function acceso_ve_todo() parallel restricted;
alter function acceso_usuario() parallel restricted;
alter function acceso_negocio() parallel restricted;

select tolatino_privilegios();

commit;
