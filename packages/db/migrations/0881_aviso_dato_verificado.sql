-- 0881 · 24 dic · Revisión de Autos · AUT-70. Cuando el equipo verifica o quita ASE, inspector autorizado o «trabaja con seguros» de un negocio de Auto, el dueño lo
--   sabe: dos plantillas nuevas. El motivo del equipo es nota interna y no va en el aviso.
--
-- compatible: solo dos plantillas nuevas; la app anterior no las usa.
-- Vuelta atrás: ninguna; las plantillas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('biz_dato_ok', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"To''Latino verificó un dato tuyo","en":"To''Latino verified one of your details"}',
    '{"es":"«{dato}» de {negocio} ya sale en tu página y en los filtros.","en":"“{dato}” for {negocio} now shows on your page and in the filters."}'),
  ('biz_dato_no', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Quitamos la verificación de un dato tuyo","en":"We removed the verification of one of your details"}',
    '{"es":"«{dato}» de {negocio} ya no sale en tu página ni en los filtros. Si sigue vigente, escríbenos por Soporte.","en":"“{dato}” for {negocio} no longer shows on your page or in the filters. If it is still valid, write to us through Support."}')
on conflict (key) do nothing;

commit;
