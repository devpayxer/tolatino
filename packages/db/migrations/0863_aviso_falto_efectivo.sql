-- 0863 · 24 dic (C-6 · JW, propina en efectivo). El aviso al negocio cuando a su repartidor le dieron menos de lo que es del negocio: qué pedido y cuánto faltó.
--   {num} es el número del pedido; {monto}, lo que faltó. No lleva el nombre ni la dirección del cliente.
-- compatible: una fila nueva; la app anterior no la usa. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_dlv_falta', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Faltó efectivo en un pedido","en":"Cash was short on an order"}',
    '{"es":"El pedido #{num} se entregó, pero al negocio le faltan {monto}: el cliente dio menos. Ábrelo y mira qué pasó.","en":"Order #{num} was delivered, but the business is {monto} short: the customer gave less. Open it to see what happened."}')
on conflict (key) do nothing;

commit;
