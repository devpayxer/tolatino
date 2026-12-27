-- 1419 · 27 dic (F-3, tanda para la 14) · Un pedido de una venta con fecha que quedó sin marcar cuando su día ya pasó: el negocio o el equipo dicen después que se entregó.
--   En su día sigue haciendo falta el código o la identificación; «negocio» y «equipo» solo valen desde el día siguiente, y quien pidió recibe el aviso con 7 días para pedir ayuda.
-- compatible: la función acepta lo mismo de antes y dos valores más. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create or replace function operations_fogon_recoge() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare con text := coalesce(new.details->>'recogido_con', '');
begin
  if con in ('codigo', 'identificacion') or not exists (select 1 from fogon_apartados a where a.operation_id = new.id) then return new; end if;
  if con in ('negocio', 'equipo') and exists (select 1 from operation_encargos e where e.operation_id = new.id and e.clase = 'fogon' and e.fecha < (now() at time zone zona_ciudad(new.city_id))::date) then return new; end if;
  raise exception 'fogon: se entrega con su código o su identificación' using hint = 'fogon_codigo';
end $$;
revoke execute on function operations_fogon_recoge() from public;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, v.grp, t.pref, false, 'nunca', t.push, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values ('fog_entregado', 'tx', 'ord_no_recogido', '{"es":"Tu pedido quedó como entregado","en":"Your order was marked as handed over"}', '{"es":"{quien} marcó como entregado tu pedido {num} de {negocio}. Si no lo recibiste, ábrelo y pide ayuda: tienes 7 días.","en":"{quien} marked your order {num} from {negocio} as handed over. If you did not get it, open it and ask for help: you have 7 days."}'),
               ('biz_fog_cerrado', 'biz', 'biz_ape_sin_marcar', '{"es":"To’Latino cerró un pedido sin marcar","en":"To’Latino closed an order you left open"}', '{"es":"El pedido #{num} quedó como {como}. No se devolvió nada y su dinero sale con tu siguiente pago.","en":"Order #{num} was closed as {como}. Nothing was refunded, and its money goes out with your next payout."}')) v (key, grp, de, title, body)
  join notif_templates t on t.key = v.de
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
