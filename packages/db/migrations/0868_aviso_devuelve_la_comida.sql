-- 0868 · 24 dic (repartidor2-9) · Un pedido que ya salió y se cierra sin entregar («Nadie abre», «No pudimos llevarlo»): el repartidor lo tiene en la mano, y «se canceló, ya no tienes que
-- llevarlo» no le decía qué hacer con él. Como DoorDash y Uber Eats: el aviso dice que lo devuelva al local. drv_cx (0563) sigue para el que todavía no lo había recogido.
-- compatible: solo suma una fila a notif_templates (on conflict do nothing) que la app anterior no usa ni lee por nombre; no cambia ninguna tabla, columna ni fila existente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_devuelve', 'tx', null, false, 'nunca', true, false, 'delivery', null, '{"es": "Devuelve el pedido al local", "en": "Take the order back to the store"}',
    '{"es": "El pedido {num} se cerró sin entregar. Si todavía lo llevas, devuélvelo a {negocio}.", "en": "Order {num} was closed undelivered. If you still have it, take it back to {negocio}."}')
on conflict (key) do nothing;
commit;
