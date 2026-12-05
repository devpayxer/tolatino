-- 0298 · Encargo 9w-12k3 (auditoría de 9w, B-2; plan repartidor-envios-mandao.md §3.8). El repartidor que ya llegó a la recogida puede negarse a llevar algo prohibido
-- o abierto («No puedo recogerlo»): el tramo pasa a «cancelled» (la base ya lo permitía solo desde «at_pickup»: tramo_mover, 0290), se suelta lo retenido y se abre la
-- incidencia del equipo. Lo único que faltaba en la base es el aviso al negocio de un Envío: la plantilla de abajo (a quien pidió un Mandao se le avisa con
-- mandao_cancelado, que ya existe). Solo expande; nada se borra.
-- compatible: una clave de aviso nueva; la app anterior no la usa y nada de lo anterior la lee.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_env_no_recogido', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"El repartidor no pudo recoger un envío","en":"The driver could not pick up a delivery"}',
    '{"es":"El repartidor no pudo recoger el envío {numero} y quedó cancelado. No se cobró nada. Nuestro equipo ya lo está revisando; si todavía lo necesitas, pídelo otra vez desde tu panel.","en":"The driver could not pick up delivery {numero} and it was canceled. You were not charged. Our team is already looking into it; if you still need it, order it again from your panel."}')
on conflict (key) do nothing;

commit;
