-- 0437 · 9dd-10 (revisión del triángulo, 13 dic): los avisos del pedido del mercado que DoorDash DEVUELVE a la tienda (return_to_pickup → returned).
-- Como DoorDash («Your Dasher couldn't deliver your order and returned it to the store») e Instacart («We couldn't deliver your order»): el cliente sabe que
-- no se entregó, por qué se cobra (lo preparado para él, BO #4 culpa del cliente; el monto llega en merc_cobrado, al cobrar) y adónde escribir; el negocio,
-- que el pedido vuelve a su tienda y quedó cerrado como devuelto. Los manda lib/mercado.ts › devueltoPorDoorDash una sola vez (quien cierra el pedido).
-- compatible: dos plantillas nuevas; la app anterior no las usa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, title, body) values
  ('merc_devuelto', 'tx', null, true, 'sin_push', true, false, null, '{"es":"No se pudo entregar tu pedido","en":"Your order could not be delivered"}',
    '{"es":"DoorDash no pudo entregar tu pedido {num} de {negocio} y lo devolvió a la tienda. Se cobra lo que se preparó para ti; te llega el detalle del cobro. Si algo no estuvo bien, escríbenos en Ayuda.","en":"DoorDash could not deliver your order {num} from {negocio} and returned it to the store. What was prepared for you is charged; you will get the charge details. If something was wrong, write to us in Help."}'),
  ('biz_merc_devuelto', 'biz', null, true, 'sin_push', true, false, 'pedidos', '{"es":"Un pedido vuelve a tu tienda","en":"An order is coming back to your store"}',
    '{"es":"DoorDash no pudo entregar el pedido {num} de {cliente} y lo devuelve a tu tienda. Quedó cerrado como devuelto; lo que te toca está en Cobros.","en":"DoorDash could not deliver order {num} for {cliente} and is returning it to your store. It is closed as returned; your share is in Payouts."}')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
