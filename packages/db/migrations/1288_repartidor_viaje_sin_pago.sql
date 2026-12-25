-- 1288 · 25 dic (KU) · Un pedido que se canceló porque no se pudo cobrar, con un repartidor asignado: su aviso dice que ese viaje no se paga. No dice nada del cobro ni de quien pidió.
-- compatible: solo suma una fila a notif_templates (on conflict do nothing) que la app anterior no usa ni lee por nombre; no cambia ninguna tabla, columna ni fila existente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_cx_viaje', 'tx', null, false, 'nunca', true, false, 'delivery', null, '{"es": "Pedido cancelado", "en": "Order cancelled"}',
    '{"es": "Se canceló el pedido {num} de {negocio}. Ese viaje no se paga.", "en": "Order {num} from {negocio} was cancelled. That trip is not paid."}')
on conflict (key) do nothing;
commit;
