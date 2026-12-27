-- 0621 · 24 dic · Cierre de Belleza (docs/diseno/plan/belleza-cierre.md, Pieza B) · Aviso al negocio cuando una persona cambia su cita y queda guardada sola (solicitud sin contestar,
--   o cita confirmada con el sí automático): antes solo se enteraba si abría el panel. Ahora el cambio puede traer también a otra persona del equipo.
-- El motor: apps/web/lib/citas-flujo.ts › avisarCitaMovida.
--
-- compatible: solo una fila nueva de avisos; la app anterior no la lee. Repetible.
-- Vuelta atrás: ninguna hace falta; la fila puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('biz_cita_movida', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Cambió su cita","en":"Booking changed"}',
    '{"es":"{cliente} cambió su cita. Ahora es el {dia} a las {hora}{con}.","en":"{cliente} changed their booking. It is now {dia} at {hora}{con}."}')
on conflict (key) do nothing;
commit;
