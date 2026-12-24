-- 0995 · 24 dic (decisiones IS e IY) · Seguridad · S-46 · Iglesias e inscripciones cuando To'Latino revisa o cierra un lugar por seguridad.
--   · Avisos a la persona: se canceló (con lo que pasa con su dinero), espera porque estamos confirmando su fecha, y sigue en pie. Ninguno dice por qué. Los de
--     consejería, oración y afines (insc_fen_*) no nombran el lugar ni el servicio.
--   Los índices del barrido: 0996 y 0997.
--
-- compatible: filas nuevas. Repetible. Vuelta atrás: las plantillas sin usar no hacen nada.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('insc_seg_cx', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu inscripción se canceló","en":"Your enrollment was cancelled"}', '{"es":"{negocio} ya no está disponible en To''Latino y tu inscripción se canceló. No es culpa tuya. {dinero}","en":"{negocio} is no longer available on To''Latino and your enrollment was cancelled. It is not your fault. {dinero}"}'),
  ('insc_fe_seg_cx', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu fecha se canceló","en":"Your date was cancelled"}', '{"es":"Tu fecha en {negocio} se canceló: ya no se piden fechas ahí por To''Latino. No es culpa tuya. Por favor no vayas.","en":"Your date at {negocio} was cancelled: dates there can no longer be requested on To''Latino. It is not your fault. Please do not go."}'),
  ('insc_fen_seg_cx', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu cita cambió","en":"Your appointment changed"}', '{"es":"Tu cita se canceló. No es culpa tuya. Por favor no vayas. Mira los detalles en To''Latino.","en":"Your appointment was cancelled. It is not your fault. Please do not go. See the details in To''Latino."}'),
  ('insc_espera', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Espera antes de ir","en":"Wait before you go"}', '{"es":"Estamos confirmando tu inscripción en {negocio}. No vayas todavía: te avisamos en cuanto sepamos.","en":"We are confirming your enrollment at {negocio}. Do not go yet: we will let you know as soon as we can."}'),
  ('insc_sigue', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu inscripción sigue en pie","en":"Your enrollment is still on"}', '{"es":"Tu inscripción en {negocio} sigue en pie{cuando}. Gracias por esperar.","en":"Your enrollment at {negocio} is still on{cuando}. Thanks for waiting."}'),
  ('insc_fe_espera', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Espera antes de ir","en":"Wait before you go"}', '{"es":"Estamos confirmando tu fecha en {negocio}. No vayas todavía: te avisamos en cuanto sepamos.","en":"We are confirming your date at {negocio}. Do not go yet: we will let you know as soon as we can."}'),
  ('insc_fen_espera', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Espera antes de ir","en":"Wait before you go"}', '{"es":"Estamos confirmando tu cita. No vayas todavía: te avisamos en cuanto sepamos.","en":"We are confirming your appointment. Do not go yet: we will let you know as soon as we can."}'),
  ('insc_fe_sigue', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu fecha sigue en pie","en":"Your date is still on"}', '{"es":"Tu fecha en {negocio} sigue en pie{cuando}. Gracias por esperar.","en":"Your date at {negocio} is still on{cuando}. Thanks for waiting."}'),
  ('insc_fen_sigue', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu cita sigue en pie","en":"Your appointment is still on"}', '{"es":"Tu cita sigue en pie{cuando}. Gracias por esperar.","en":"Your appointment is still on{cuando}. Thanks for waiting."}')
  ,('insc_paso', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu fecha pasó y se canceló","en":"Your date passed and was cancelled"}', '{"es":"Tu fecha en {negocio} pasó mientras la confirmábamos y se canceló. {dinero} Ya puedes pedir otra.","en":"Your date at {negocio} passed while we were confirming it and was cancelled. {dinero} You can ask for another one now."}'),
  ('insc_fe_paso', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu fecha pasó y se canceló","en":"Your date passed and was cancelled"}', '{"es":"Tu fecha en {negocio} pasó mientras la confirmábamos y se canceló. Ya puedes pedir otra. Gracias por esperar.","en":"Your date at {negocio} passed while we were confirming it and was cancelled. You can ask for another one now. Thanks for waiting."}'),
  ('insc_fen_paso', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu cita se canceló","en":"Your appointment was cancelled"}', '{"es":"Tu cita pasó mientras la confirmábamos y se canceló. Ya puedes pedir otra. Gracias por esperar.","en":"Your appointment passed while we were confirming it and was cancelled. You can ask for another one now. Thanks for waiting."}')
on conflict (key) do nothing;
-- Seguridad · S-36 (0816): ningún aviso de una iglesia nombra el lugar. Los insc_fe_* nuevos llevan el texto de su par insc_fen_*.
update notif_templates f set title = n.title, body = n.body from notif_templates n
 where starts_with(f.key, 'insc_fe_') and n.key = replace(f.key, 'insc_fe_', 'insc_fen_') and (f.title, f.body) is distinct from (n.title, n.body);
commit;
