-- 1265 · REP-1 · Las plantillas del cobro en efectivo que subió tarde (lib/cobro-tardio.ts › AVISO). drv_quitado ya la crea la 1282.
--   biz_cobro_tarde: al negocio, en cuanto llega. biz_cobro_tarde_sigue: a las 2 horas, si nadie lo decidió. drv_cobro_decidido: al repartidor, qué se decidió.
--   drv_no_cobres: a quien lo lleva ahora, cuando llega el cobro de otra persona.
-- Vuelta atrás: ninguna (sin la plantilla no sale el aviso). Repetible. Nada se borra.
begin;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_cobro_tarde', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"Un cobro en efectivo por decidir","en":"A cash payment to decide"}', '{"es":"{repartidor} dice que cobró {monto} del pedido #{num}, que ya no tenía o ya estaba cerrado. Ábrelo y decide qué pasó.","en":"{repartidor} says they collected {monto} for order #{num}, which they no longer had or was already closed. Open it and decide what happened."}'),
  ('biz_cobro_tarde_sigue', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"Sigue un cobro por decidir","en":"A cash payment is still waiting"}', '{"es":"El pedido #{num} sigue esperando: {repartidor} dice que cobró {monto} en efectivo. Falta que alguien decida.","en":"Order #{num} is still waiting: {repartidor} says they collected {monto} in cash. Someone needs to decide."}'),
  ('drv_cobro_decidido', 'biz', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Ya se decidió tu cobro","en":"Your payment was decided"}', '{"es":"Pedido #{num} de {negocio}: {que}. Motivo: {motivo}. Míralo en la app.","en":"Order #{num} from {negocio}: {que}. Reason: {motivo}. See it in the app."}'),
  ('drv_no_cobres', 'biz', null, false, 'nunca', true, false, 'delivery', null, '{"es":"No cobres este pedido","en":"Do not collect for this order"}', '{"es":"{negocio}: otra persona ya marcó el cobro del pedido #{num} y se está aclarando. No cobres hasta que el negocio lo decida.","en":"{negocio}: someone else already marked order #{num} as paid and it is being sorted out. Do not collect until the business decides."}')
on conflict (key) do nothing;
-- Decidirlo mueve dinero y el aviso dice el monto: a quien tiene «Cobros», no a quien solo lleva «Hoy y pedidos».
update notif_templates set biz_parte = 'pay' where key in ('biz_cobro_tarde', 'biz_cobro_tarde_sigue') and biz_parte is null;
select tolatino_privilegios();
commit;
