-- 0563 · 23 dic (A-1, Pedidos sin callejón, pieza 3): los avisos de un pedido aceptado que se cancela, para lo que ord_cx_neg y drv_ord_cx (0433) no cubren.
--   · merc_cx_neg: al cliente, el mercado canceló su pedido ya aceptado, con el motivo de la lista y lo que pasó con su dinero.
--   · drv_cx: al repartidor que lo tenía, lo cancele quien lo cancele.
--   {num} ya trae su forma (#1051, M-…), como en 0561. Ninguno lleva la dirección ni el código.
-- compatible: filas nuevas; la app anterior no las usa. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('merc_cx_neg', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"{negocio} canceló tu pedido","en":"{negocio} cancelled your order"}',
    '{"es":"{negocio} canceló tu pedido {num}: {motivo}.{dinero}","en":"{negocio} cancelled your order {num}: {motivo}.{dinero}"}'),
  ('drv_cx', 'tx', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Pedido cancelado","en":"Order cancelled"}',
    '{"es":"El pedido {num} de {negocio} se canceló. Ya no tienes que llevarlo.","en":"Order {num} from {negocio} was cancelled. You no longer need to deliver it."}')
on conflict (key) do nothing;

commit;
