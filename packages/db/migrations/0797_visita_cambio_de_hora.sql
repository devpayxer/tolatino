-- 0797 · 24 dic · AUT-53 · La persona cambia la hora de su visita, prueba de manejo, precalificación u oferta sin cancelar: un solo aviso al negocio, con la hora nueva, la de antes y hasta
--   cuándo contesta (siempre queda como solicitud que espera su respuesta). El motor: apps/web/lib/visitas-inm.ts › cambiarHoraVisita.
--
-- compatible: solo una fila nueva de avisos; la app anterior no la manda. Repetible.
-- Vuelta atrás: ninguna hace falta; la fila puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('biz_vis_cambio', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Cambió la hora","en":"Time changed"}',
    '{"es":"{cliente} cambió la hora de {num}: ahora es el {cuando}, antes el {antes}. Confírmala antes de {vence}.","en":"{cliente} changed the time of {num}: it is now {cuando}, was {antes}. Confirm it before {vence}."}')
on conflict (key) do nothing;
commit;
