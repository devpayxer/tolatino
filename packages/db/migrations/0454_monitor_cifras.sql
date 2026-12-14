-- 0454 · Seguridad · S-01 · El exportador de métricas (postgres_exporter) entra con su rol, tolatino_monitor (0390: pg_monitor, sin tablas), no como el
-- dueño de la base. Lo que medía de la plataforma (infra/comun/monitoreo/postgres-consultas.yml: barrido, cola de push, respaldos, restauraciones de
-- prueba, errores nuevos, incidentes, reporte diario) lo da monitor_cifras(): solo cifras, nunca una fila. Corre como su dueño (security definer, ruta
-- fija), y la ejecuta solo tolatino_monitor (ni PUBLIC ni la app). Las consultas son las mismas de antes, una a una.
-- compatible: función nueva; la app no la usa y el exportador anterior seguía leyendo las tablas como el dueño. Vuelta atrás: drop function
-- monitor_cifras(); el exportador vuelve a la consulta directa y al dueño. Nada de datos cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function monitor_cifras() returns table (barrido_segundos float8, push_cola float8, push_vieja_segundos float8, respaldo_base_horas float8,
    restauracion_dias float8, restauracion_fallos float8, errores_nuevos_hora float8, incidentes_abiertos float8, reporte_diario_segundos float8)
  language sql stable security definer set search_path = public, pg_temp as $$
  select
    coalesce(extract(epoch from now() - (select max(last_run_at) from system_jobs where name like 'barrido.%')), 999999)::float8,
    (select count(*) from push_outbox where status = 'pendiente' and not_before <= now())::float8,
    coalesce(extract(epoch from now() - (select min(not_before) from push_outbox where status = 'pendiente' and not_before <= now())), 0)::float8,
    coalesce(extract(epoch from now() - (select max(finished_at) from backup_runs where kind = 'base' and result = 'ok' and not is_test)) / 3600, 9999)::float8,
    coalesce(extract(epoch from now() - (select max(started_at) from restore_drills where result = 'ok' and not is_test)) / 86400, 9999)::float8,
    (select count(*) from restore_drills where result = 'fallo' and not is_test and started_at > now() - interval '8 days'
       and started_at > coalesce((select max(started_at) from restore_drills where result = 'ok' and not is_test), '-infinity'))::float8,
    (select count(*) from app_error_groups where first_seen > now() - interval '1 hour')::float8,
    (select count(*) from incident_log where ended_at is null)::float8,
    coalesce(extract(epoch from now() - (select max(last_run_at) from system_jobs where name = 'barrido.reporteDiario')), 999999)::float8
$$;
revoke execute on function monitor_cifras() from public;
grant execute on function monitor_cifras() to tolatino_monitor;

commit;
