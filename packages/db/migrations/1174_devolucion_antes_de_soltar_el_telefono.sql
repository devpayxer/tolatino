-- 1174 · Seguridad · S-115. Al borrarse una cuenta (30 días) sale todo a su fecha. Solo su teléfono espera si a esa persona se le está devolviendo dinero: es con lo que el equipo
-- la encuentra para dárselo. En cuanto la devolución llega o se resuelve, la siguiente vuelta del barrido saca el teléfono y la purga queda completa.
--   · cuenta_con_devolucion(persona): una devolución en camino, por firmar, fallida sin resolver o por hacer, suya o de sus cuentas fusionadas. Resuelta = hecha, a mano, por fuera,
--     por el banco, otra vez, o su alerta cerrada por el equipo (las mismas marcas que lib/disputas.ts y lib/dinero-alertas.ts).
--   · users_purga_devolucion: en la purga, el teléfono no se vacía mientras tanto. Lo demás de la fila, sí (nombre, correo, foto…; status «deleted»).
-- compatible: la app anterior solo ve una purga incompleta, que ya sabe repetir. Vuelta atrás: quitar el disparador. No cambia ninguna fila. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function cuenta_con_devolucion(p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  with q as (select array(select f.id from fusionadas_en(p_user) f) || p_user as ids),
       cerrada as (select a.subject_id from money_alerts a where a.kind = 'refund_failed'
                      and (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) in ('resuelta', 'resuelta_a_mano', 'resuelta_sola'))
  select exists (select 1 from q, payments p join refunds r on r.payment_id = p.id where p.user_id = any (q.ids) and r.manual_at is null and r.outside_at is null and r.chargeback_at is null
                    and (r.status = 'pending' or (r.status = 'failed' and not exists (select 1 from refunds g where g.retry_of = r.id) and not exists (select 1 from cerrada x where x.subject_id = r.id::text))))
      or exists (select 1 from q, payments p join support_refunds r on r.payment_id = p.id where p.user_id = any (q.ids) and r.status = 'pending')
      or exists (select 1 from q, operations o join refund_dues d on d.operation_id = o.id where o.user_id = any (q.ids) and d.status <> 'done')
      or exists (select 1 from q, leg_charges l join leg_charge_refunds r on r.charge_id = l.id where l.payer_user = any (q.ids) and r.manual_at is null
                    and (r.status in ('awaiting', 'pending') or (r.status = 'failed' and not exists (select 1 from cerrada x where x.subject_id = 'leg_charge_refunds:' || r.id))))
      or exists (select 1 from q, reservation_guarantees g where g.user_id = any (q.ids) and g.status = 'owed_back')
      or exists (select 1 from q, gateway_refunds r where r.manual_at is null and (r.status = 'pending' or (r.status = 'failed' and not exists (select 1 from gateway_refunds g where g.stripe_id = r.stripe_id and g.id > r.id)))
                    and ((r.subject_kind = 'offsession_charges' and r.subject_id in (select f.id from offsession_charges f where f.payer_user_id = any (q.ids)))
                      or (r.subject_kind = 'subscription_charges' and r.subject_id in (select s.id from subscription_charges s where s.payer_user_id = any (q.ids)))))
      or exists (select 1 from q, sponsorship_payments s join sponsorship_refunds r on r.payment_id = s.id where s.payer_user_id = any (q.ids) and r.manual_at is null
                    and (r.status = 'pending' or (r.status = 'failed' and not exists (select 1 from sponsorship_refunds g where g.payment_id = r.payment_id and g.id > r.id)))) $$;

create or replace function users_purga_devolucion() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if cuenta_con_devolucion(old.id) then new.phone := old.phone; end if;
  return new;
end $$;
drop trigger if exists users_purga_devolucion on users;
create trigger users_purga_devolucion before update of phone on users for each row
  when (current_setting('tl.purga', true) = 'si' and old.phone is not null and new.phone is null) execute function users_purga_devolucion();

revoke execute on function cuenta_con_devolucion(uuid), users_purga_devolucion() from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant execute on function cuenta_con_devolucion(uuid) to tolatino_app; end if;
end $$;
commit;
