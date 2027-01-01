-- 1511 · 31 dic · Comida · Desde cuándo es de su dueño de hoy un negocio, para el cierre del día y los informes. Contesta solo a quien entra por ese negocio (o al sistema y al equipo).
-- Si el dueño de hoy ya lo fue antes, no hay fecha: ve sus días de las dos veces, y cada pedido dice de quién es (operacion_de_dueno_anterior).
-- compatible: función nueva; el código de antes no la llama. Repetible.
-- Vuelta atrás: el código de antes y drop function comida_dueno_desde(text).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function comida_dueno_desde(p_negocio text) returns timestamptz
language sql stable security definer set search_path = public, pg_temp as $$
  select greatest((select max(p.until_at) from stripe_accounts_past p where p.business_id = p_negocio and p.restored_at is null),
                  (select max(o.at) from business_owner_changes o where o.business_id = p_negocio))
   where (acceso_ve_todo() or coalesce(acceso_negocio() = p_negocio, false))
     and not exists (select 1 from business_owner_changes o join businesses b on b.id = o.business_id where o.business_id = p_negocio and cuenta_que_queda(o.from_owner) = cuenta_que_queda(b.owner_user_id))
$$;
revoke execute on function comida_dueno_desde(text) from public;
grant execute on function comida_dueno_desde(text) to tolatino_app;
select tolatino_privilegios();
commit;
