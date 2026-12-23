-- 23 dic (Confianza · pieza 3) · El equipo puede quitar la única foto de un negocio: al quedar sin fotos, el dueño lo sabe, con el motivo. Sin grupo de
-- preferencias: llega siempre.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('biz_sin_fotos', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu página quedó sin fotos","en":"Your page has no photos"}',
    '{"es":"Quitamos la foto de {negocio}: {motivo}. Sube otra en Tu página › Fotos y portada.","en":"We removed the photo of {negocio}: {motivo}. Upload another one in Your page › Photos and cover."}')
on conflict (key) do nothing;
commit;
