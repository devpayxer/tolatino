-- 0390 · Mínimo privilegio por servicio (decisión BM, 10 dic; encargo E5; docs/diseno/plan/base-acceso.md §1).
-- · Tres roles nuevos, además del dueño del esquema (tolatino, el de migrar.sh, las semillas, los respaldos y el diagnóstico):
--     tolatino_app      la app (y lo que corre dentro: barrido, push, webhooks, purga, fusión, exportación): filas sí, DDL no, truncate no, delete no
--                       en las tablas de solo inserción, nunca bypassrls.
--     tolatino_lectura  Analítica en la réplica: solo select (RLS aplica).
--     tolatino_monitor  el exportador de métricas: pg_monitor, sin tablas.
--   Nacen con LOGIN y SIN clave: nadie entra hasta que packages/db/roles.sh les pone la suya (del entorno, nunca en el repo).
-- · La base deja de estar abierta a PUBLIC (connect/temp) y el esquema public no admite create de nadie más que su dueño.
-- · Lo que el barrido hacía como dueño (crear y soltar los meses de app_events, refrescar el vocabulario de búsqueda) pasa a funciones del dueño con
--   security definer y search_path fijo: la app solo las ejecuta.
-- · tolatino_privilegios() deriva de los disparadores qué tablas son de solo inserción (el disparador rechaza siempre el delete) y le quita el delete al rol
--   de la app; también quita truncate, references y trigger a los dos roles. La corre esta migración y migrar.sh después de cada despliegue (una tabla
--   nueva de solo inserción queda igual sin lista a mano). Guardián rolesMinimoPrivilegio; al revés pruebas/alreves/roles-base.cjs.
-- compatible: la app anterior sigue entrando con tolatino (el dueño): nada de esto la toca. La app nueva entra con tolatino_app cuando su despliegue le pone
-- la clave al rol (roles.sh) y cambia DATABASE_URL.
-- Volver atrás: la app anterior usa tolatino; los roles nuevos sin uso no estorban.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'tolatino_app') then create role tolatino_app; end if;
  if not exists (select 1 from pg_roles where rolname = 'tolatino_lectura') then create role tolatino_lectura; end if;
  if not exists (select 1 from pg_roles where rolname = 'tolatino_monitor') then create role tolatino_monitor; end if;
end $$;
alter role tolatino_app login nosuperuser nocreatedb nocreaterole noreplication nobypassrls noinherit;
alter role tolatino_lectura login nosuperuser nocreatedb nocreaterole noreplication nobypassrls noinherit connection limit 40;
alter role tolatino_monitor login nosuperuser nocreatedb nocreaterole noreplication nobypassrls inherit connection limit 5;

-- La base: solo entran los roles con nombre (el dueño siempre).
do $$
begin
  execute format('revoke all on database %I from public', current_database());
  execute format('grant connect on database %I to tolatino_app, tolatino_lectura, tolatino_monitor', current_database());
end $$;

-- El esquema: usarlo sí, crear en él no.
revoke create on schema public from public;
grant usage on schema public to tolatino_app, tolatino_lectura;

-- Las filas: todo lo que hay y todo lo que cree una migración (el dueño).
grant select, insert, update, delete on all tables in schema public to tolatino_app;
grant usage, select on all sequences in schema public to tolatino_app;
grant select on all tables in schema public to tolatino_lectura;
alter default privileges in schema public grant select, insert, update, delete on tables to tolatino_app;
alter default privileges in schema public grant usage, select on sequences to tolatino_app;
alter default privileges in schema public grant select on tables to tolatino_lectura;
grant pg_monitor to tolatino_monitor;

-- Lo que el barrido hace con DDL: del dueño, con search_path fijo; la app solo lo ejecuta.
alter function app_events_mes(date) security definer set search_path = public, pg_temp;
alter function app_events_al_dia() security definer set search_path = public, pg_temp;
alter function refrescar_busqueda() security definer set search_path = public, pg_temp;
revoke execute on function app_events_mes(date), app_events_al_dia(), refrescar_busqueda() from public;
grant execute on function app_events_mes(date), app_events_al_dia(), refrescar_busqueda() to tolatino_app;

-- Solo inserción y lo que nunca se le da a la app.
create or replace function tolatino_privilegios() returns integer language plpgsql set search_path = public, pg_temp as $$
declare
  r record;
  n integer := 0;
begin
  -- truncate se salta los disparadores; references y trigger son del esquema: nunca para la app ni la lectura.
  for r in select c.oid, c.oid::regclass::text as t from pg_class c join pg_namespace s on s.oid = c.relnamespace
            where s.nspname = 'public' and c.relkind in ('r', 'p')
              and (has_table_privilege('tolatino_app', c.oid, 'TRUNCATE') or has_table_privilege('tolatino_app', c.oid, 'REFERENCES') or has_table_privilege('tolatino_app', c.oid, 'TRIGGER')
                or has_table_privilege('tolatino_lectura', c.oid, 'TRUNCATE') or has_table_privilege('tolatino_lectura', c.oid, 'REFERENCES') or has_table_privilege('tolatino_lectura', c.oid, 'TRIGGER')
                or has_table_privilege('tolatino_lectura', c.oid, 'INSERT') or has_table_privilege('tolatino_lectura', c.oid, 'UPDATE') or has_table_privilege('tolatino_lectura', c.oid, 'DELETE'))
  loop
    execute format('revoke truncate, references, trigger on %s from tolatino_app', r.t);
    execute format('revoke insert, update, delete, truncate, references, trigger on %s from tolatino_lectura', r.t);
    n := n + 1;
  end loop;
  -- Solo inserción: un disparador BEFORE … DELETE por fila, encendido, cuya función solo rechaza (begin raise exception …; end). El update lo sigue
  -- frenando el disparador (la app no es dueña: no lo puede apagar) y el permiso se queda para select … for update y on conflict.
  for r in select distinct c.oid, c.oid::regclass::text as t
             from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_namespace s on s.oid = c.relnamespace join pg_proc p on p.oid = g.tgfoid
            where s.nspname = 'public' and not g.tgisinternal and g.tgenabled <> 'D' and (g.tgtype & 1) <> 0 and (g.tgtype & 2) <> 0 and (g.tgtype & 8) <> 0
              and p.prosrc ~* '^\s*begin\s+raise\s+exception[^;]*;\s*end;?\s*$'
              and has_table_privilege('tolatino_app', c.oid, 'DELETE')
  loop
    execute format('revoke delete on %s from tolatino_app', r.t);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function tolatino_privilegios() from public;
select tolatino_privilegios();
commit;
