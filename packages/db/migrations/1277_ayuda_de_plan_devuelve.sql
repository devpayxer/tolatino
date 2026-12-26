-- 1277 · 24 dic · S-111: al devolver el mes de una visita de plan por una solicitud de ayuda, el negocio también recibe cuánto salió.
-- compatible: una plantilla de aviso nueva.
-- Vuelta atrás: delete from notif_templates where key = 'biz_ayuda_devuelto' (solo si ningún aviso la usó).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_ayuda_devuelto', 'tx', null, false, 'nunca', true, false, 'negocio', null, '{"es":"Se devolvió dinero de un plan","en":"Plan money was refunded"}',
    '{"es":"Volvieron {monto} a la tarjeta de {cliente} por la visita {num} de su plan (solicitud {sol}).","en":"{monto} went back to {cliente}''s card for plan visit {num} (request {sol})."}')
on conflict (key) do nothing;

commit;
