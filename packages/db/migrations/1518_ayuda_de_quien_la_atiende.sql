-- 1518 · 2 ene · De quién es la ayuda de una operación: de quien hizo el trabajo y recibió el dinero.
-- compatible: dos funciones nuevas que el código de antes no llama. Repetible. Vuelta atrás: el código de antes y `drop function operacion_ayuda_de_hoy(text, bigint), cobro_de_otro_dueno(bigint)`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- De quién es un cobro: de la cuenta que lo recibió; si no consta cuál fue, de quien tenía el negocio ese día. Lo que no se sabe, de otro.
create or replace function cobro_de_otro_dueno(p_pago bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case when p.business_id is null or not negocio_tuvo_otro_dueno(p.business_id) then false
              when exists (select 1 from stripe_accounts a where a.stripe_account_id = p.cuenta_cobro) or exists (select 1 from stripe_accounts_past h where h.stripe_account_id = p.cuenta_cobro)
                then coalesce(cuenta_de_otra_persona(p.business_id, p.cuenta_cobro), true)
              else coalesce(negocio_dueno_al(p.business_id, p.created_at) <> negocio_dueno_al(p.business_id, now()), true) end
    from payments p where p.id = p_pago
$$;
-- El trabajo: lo que sigue vivo es de quien tiene hoy el negocio; lo terminado, de quien lo tenía al terminar. El dinero: cada cobro que no falló ni se soltó.
-- Hacen falta las dos cosas: con un cobro de cada quien, o una duda, la atiende el equipo. Los boletos, por quien los vendió (1247). «Hoy» es negocio_dueno_al(…, now()): sin dueño, el último que tuvo.
create or replace function operacion_ayuda_de_hoy(p_negocio text, p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case when not negocio_tuvo_otro_dueno(p_negocio) then true
              when o.kind = 'tickets' then not coalesce(operacion_de_dueno_anterior(p_negocio, o.id), true)
              else (o.status in ('pending', 'change_proposed', 'confirmed') or coalesce(negocio_dueno_al(p_negocio, coalesce(o.done_at, o.cancelled_at, case when o.status_detail = 'sinmarcar' then o.scheduled_at end, o.answered_at, o.respond_by, o.sent_at)) = negocio_dueno_al(p_negocio, now()), false))
                   and not exists (select 1 from payments p where p.operation_id = o.id and p.status not in ('failed', 'released') and coalesce(cobro_de_otro_dueno(p.id), true)) end
    from operations o where o.id = p_op and o.business_id = p_negocio
$$;
revoke execute on function cobro_de_otro_dueno(bigint) from public;
grant execute on function cobro_de_otro_dueno(bigint) to tolatino_app;
revoke execute on function operacion_ayuda_de_hoy(text, bigint) from public;
grant execute on function operacion_ayuda_de_hoy(text, bigint) to tolatino_app;
select tolatino_privilegios();
commit;
