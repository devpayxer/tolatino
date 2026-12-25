-- 1090 · 24 dic · Seguridad · S-97: el aviso neutro de un mensaje, para quien escribe y para el negocio (lib/aviso-neutro.ts dice en qué categorías).
--
-- compatible: dos plantillas nuevas que la app anterior no usa. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('msg_user_neutro', 'tx', null, false, 'nunca', true, false, 'cliente', false, null, '{"es":"Mensaje nuevo","en":"New message"}',
    '{"es":"Tienes un mensaje en To''Latino. Ábrelo para leerlo.","en":"You have a message on To''Latino. Open it to read it."}'),
  ('biz_msg_neutro', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'mensajes', '{"es":"Mensaje nuevo","en":"New message"}',
    '{"es":"Tienes un mensaje en To''Latino. Contéstalo en Mensajes.","en":"You have a message on To''Latino. Reply in Messages."}')
on conflict (key) do nothing;

commit;
