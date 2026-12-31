-- 1470 · 28 dic · Las ventas de un evento tras un cambio de dueño. La pantalla de ventas del panel sumaba los tramos leyendo ella misma la lista de cambios de dueño, y no la tenía completa:
-- al dueño nuevo le salía $0 de lo que él vendió. Desde aquí la lista de tramos que son del dueño de hoy sale de esta función, que solo contesta a quien entra por ese negocio (o al sistema
-- y al equipo); la tabla sigue como estaba. La cuenta de cada tramo no cambia: evt_tramo_calc (1372).
-- compatible: función nueva; el código de antes no la llama. Repetible.
-- Vuelta atrás: el código de antes y drop function evt_tramos_de_hoy(text).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function evt_tramos_de_hoy(p_negocio text) returns table (tramo bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select z.t from (select 0::bigint as t union all select o.id from business_owner_changes o where o.business_id = p_negocio) z
   where (acceso_ve_todo() or coalesce(acceso_negocio() = p_negocio, false)) and evt_tramo_de_hoy(p_negocio, z.t)
$$;
revoke execute on function evt_tramos_de_hoy(text) from public;
grant execute on function evt_tramos_de_hoy(text) to tolatino_app;
select tolatino_privilegios();
commit;
