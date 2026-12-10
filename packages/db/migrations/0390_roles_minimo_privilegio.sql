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
--   nueva de solo inserción queda igual sin lista a mano). Guardián rolesMinimoPrivilegio; al revés pruebas/alreves/alrevesRolesBase.cjs.
-- · Además: las tablas del esquema (schema_migrations, schema_seeds, spatial_ref_sys) solo se leen; las de solo inserción cuyo disparador también
--   rechaza el update no le dan update a la app (salvo las que el código bloquea con for update); ninguna función security definer la ejecuta PUBLIC.
-- · Una migración posterior que crea tablas o disparadores termina con select tolatino_privilegios(); (guardián): sin ventana entre su commit y el
--   refresco de migrar.sh.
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
-- app_events_mes corre como el dueño (crea tablas): quien no es superusuario solo pide meses de hoy ± 3 (app_events_al_dia pide este y los dos que
-- siguen). La app no la llama directo (app_events_al_dia sí, como el dueño): no la ejecuta. La carga de scripts/carga (como el dueño) sigue igual.
create or replace function app_events_mes(p date) returns text language plpgsql as $$
declare
  d date := date_trunc('month', p)::date;
  hasta date := (date_trunc('month', p) + interval '1 month')::date;
  a timestamptz := d::timestamp at time zone 'UTC';
  z timestamptz := hasta::timestamp at time zone 'UTC';
  nom text := 'app_events_' || to_char(d, 'YYYY_MM');
begin
  if p is null or (not coalesce((select r.rolsuper from pg_roles r where r.rolname = session_user), false)
       and (d < date_trunc('month', now() at time zone 'UTC' - interval '3 months')::date or d > date_trunc('month', now() at time zone 'UTC' + interval '3 months')::date)) then
    raise exception 'app_events_mes: % fuera de hoy ± 3 meses', p using errcode = '22008';
  end if;
  if to_regclass(nom) is not null then return nom; end if;
  if exists (select 1 from app_events_otros where at >= a and at < z) then
    execute format('create table %I (like app_events including defaults including constraints)', nom);
    execute format('insert into %I select * from app_events_otros where at >= $1 and at < $2', nom) using a, z;
    delete from app_events_otros where at >= a and at < z;
    execute format('alter table app_events attach partition %I for values from (%L) to (%L)', nom, a, z);
  else
    execute format('create table %I partition of app_events for values from (%L) to (%L)', nom, a, z);
  end if;
  return nom;
end $$;
alter function app_events_mes(date) security definer set search_path = public, pg_temp;
alter function app_events_al_dia() security definer set search_path = public, pg_temp;
alter function refrescar_busqueda() security definer set search_path = public, pg_temp;
revoke execute on function app_events_mes(date), app_events_al_dia(), refrescar_busqueda() from public;
revoke execute on function app_events_mes(date) from tolatino_app;
grant execute on function app_events_al_dia(), refrescar_busqueda() to tolatino_app;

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
  -- …y si su disparador también rechaza el update, sin update: la app no puede ni intentarlo (update … where false incluido). Salvo las que el código
  -- bloquea con for update (eso pide el permiso de update); el guardián rolesMinimoPrivilegio exige que cada for update / do update sobre una tabla de
  -- solo inserción esté en esta lista.
  for r in select distinct c.oid, c.oid::regclass::text as t
             from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_namespace s on s.oid = c.relnamespace join pg_proc p on p.oid = g.tgfoid
            where s.nspname = 'public' and not g.tgisinternal and g.tgenabled <> 'D' and (g.tgtype & 1) <> 0 and (g.tgtype & 2) <> 0 and (g.tgtype & 8) <> 0 and (g.tgtype & 16) <> 0
              and p.prosrc ~* '^\s*begin\s+raise\s+exception[^;]*;\s*end;?\s*$'
              and c.relname <> all (array['delivery_rates', 'event_changes', 'money_alerts', 'operation_trip_splits', 'purge_runs', 'subscription_events', 'tax_rules'])
              and has_table_privilege('tolatino_app', c.oid, 'UPDATE')
  loop
    execute format('revoke update on %s from tolatino_app', r.t);
    n := n + 1;
  end loop;
  -- Las tablas del esquema (qué migraciones y semillas corrieron; la de PostGIS): la app solo las lee.
  for r in select c.oid::regclass::text as t from pg_class c join pg_namespace s on s.oid = c.relnamespace
            where s.nspname = 'public' and c.relname in ('schema_migrations', 'schema_seeds', 'spatial_ref_sys')
              and (has_table_privilege('tolatino_app', c.oid, 'INSERT') or has_table_privilege('tolatino_app', c.oid, 'UPDATE') or has_table_privilege('tolatino_app', c.oid, 'DELETE'))
  loop
    execute format('revoke insert, update, delete on %s from tolatino_app', r.t);
    n := n + 1;
  end loop;
  -- Una función security definer corre como su dueño: nunca la ejecuta PUBLIC (cada migración la revoca y la da a quien la llama; esto es la red).
  for r in select p.oid::regprocedure::text as f from pg_proc p join pg_namespace s on s.oid = p.pronamespace
            where s.nspname = 'public' and p.prosecdef and has_function_privilege('public', p.oid, 'EXECUTE')
              and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public', r.f);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function tolatino_privilegios() from public;
select tolatino_privilegios();
commit;
