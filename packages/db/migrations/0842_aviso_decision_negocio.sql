-- 0842 · 23 dic · Hogar 2 (admin-avisos-1): al decidir un caso de Colas, el NEGOCIO también se entera (decisión, monto y enlace a su pedido o cita).
--   · Sin nombre del cliente ni el mensaje que el equipo le escribió; sin grupo de panel (biz_pref nulo): lo del dinero siempre llega.
-- compatible: una plantilla de aviso nueva.
-- Vuelta atrás: delete from notif_templates where key = 'biz_ayuda_decidida' (solo si ningún aviso la usó).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, title, body) values
  ('biz_ayuda_decidida', 'biz', null, false, 'nunca', true, false, 'negocio', false, '{"es":"Decisión de To''Latino","en":"To''Latino decision"}', '{"es":"To''Latino resolvió la solicitud {num} sobre {sobre}: {decision}.","en":"To''Latino resolved request {num} about {sobre}: {decision}."}')
on conflict (key) do nothing;

commit;
