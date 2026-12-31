-- 1511 · 31 dic · Comida · Desde cuándo es de su dueño de hoy un negocio, para el cierre del día y los informes. Contesta solo a quien entra por ese negocio (o al sistema y al equipo).
-- compatible: función nueva; el código de antes no la llama. Repetible.
-- Vuelta atrás: el código de antes y drop function comida_dueno_desde(text).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function comida_dueno_desde(p_negocio text) returns timestamptz
language sql stable security definer set search_path = public, pg_temp as $$
  select greatest((select max(p.until_at) from stripe_accounts_past p where p.business_id = p_negocio and p.restored_at is null),
                  (select max(o.at) from business_owner_changes o where o.business_id = p_negocio))
   where acceso_ve_todo() or coalesce(acceso_negocio() = p_negocio, false)
$$;
revoke execute on function comida_dueno_desde(text) from public;
grant execute on function comida_dueno_desde(text) to tolatino_app;
select tolatino_privilegios();
commit;
