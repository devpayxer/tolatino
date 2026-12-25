-- 1343 · Seguridad · S-115. También espera el dinero que se le va a pagar a la persona: al borrarse la cuenta, su teléfono se queda mientras tenga saldo de repartidor sin pagar, un pago en
-- camino, un ajuste por decidir o un premio por recomendar ya ganado. Con lo que ya esperaba (1174: una devolución). Lo demás de la cuenta sale a su fecha.
--   · cuenta_por_pagar(persona): lo de arriba, en centavos; suyo o de sus cuentas fusionadas. Las condiciones son las de lib/datos/fusion-dinero.ts (saldo, pago, ajuste, premio). Un ajuste
--     pedido o una entrega sin cerrar cuentan aunque no se sepa el monto (mínimo 1).
--   · cuenta_con_dinero(persona): cuenta_con_devolucion, o cuenta_por_pagar mientras el equipo no la dé por resuelta. Nunca es para siempre: a los 14 días de espera el barrido avisa al
--     equipo de dinero (refund_stuck «por-pagar:<cuenta>») y al cerrar esa alerta con su motivo (se le pagó por fuera, no le toca) el teléfono sale.
--   · users_purga_devolucion pregunta por ella.
-- compatible: la app anterior sigue llamando a cuenta_con_devolucion, que no cambia. Vuelta atrás: el disparador de la 1174. No cambia ninguna fila. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function cuenta_por_pagar(p_user uuid) returns bigint language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ids uuid[] := array(select f.id from fusionadas_en(p_user) f) || p_user;
begin
  return coalesce((select sum(b.balance_cents) from driver_balances b where b.user_id = any (ids) and b.balance_cents > 0), 0)
       + coalesce((select sum(l.driver_cents) from leg_charges l where l.driver_user = any (ids) and l.driver_cents > 0
                    and (l.status in ('pending', 'held') or (l.status in ('captured', 'partially_refunded', 'refunded') and not exists (select 1 from driver_ledger e where e.charge_id = l.id)))), 0)
       + coalesce((select sum(y.amount_cents) from driver_payouts y where y.user_id = any (ids) and y.status in ('created', 'in_transit')), 0)
       + coalesce((select sum(r.reward_cents) from business_referrals r where r.promoter_user_id = any (ids) and r.status = 'calificado' and r.reward_cents > 0), 0)
       + (select count(*) from driver_adjust_requests a where a.user_id = any (ids) and a.status = 'pending');
end $$;

create or replace function cuenta_con_dinero(p_user uuid) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  return cuenta_con_devolucion(p_user)
      or (not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'por-pagar:' || p_user
            and (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) in ('resuelta', 'resuelta_a_mano')) and cuenta_por_pagar(p_user) > 0);
end $$;

create or replace function users_purga_devolucion() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if cuenta_con_dinero(old.id) then new.phone := old.phone; end if;
  return new;
end $$;

revoke execute on function cuenta_por_pagar(uuid), cuenta_con_dinero(uuid), users_purga_devolucion() from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant execute on function cuenta_por_pagar(uuid), cuenta_con_dinero(uuid) to tolatino_app; end if;
end $$;
select tolatino_privilegios();
commit;
