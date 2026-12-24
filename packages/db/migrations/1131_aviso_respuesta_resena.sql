-- 1131 · 24 dic · COM-22: el negocio responde una reseña y quien la escribió recibe un aviso, una vez por respuesta (lib/resenas.ts › avisarRespuesta).
-- El de Doctores y lo delicado es neutro: no dice qué negocio ni que es una reseña de uno.
--
-- compatible: dos plantillas nuevas que la app anterior no usa. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('resena_resp', 'tx', 'res', false, 'nunca', true, false, 'cliente', false, null, '{"es":"Respuesta a tu reseña","en":"Reply to your review"}',
    '{"es":"{negocio} respondió tu reseña. Ábrela para leer la respuesta.","en":"{negocio} replied to your review. Open it to read the reply."}'),
  ('sal_resena_resp', 'tx', 'res', false, 'nunca', true, true, 'cliente', false, null, '{"es":"Tienes una respuesta","en":"You have a reply"}',
    '{"es":"Tienes una respuesta en To''Latino. Ábrela para leerla.","en":"You have a reply on To''Latino. Open it to read it."}')
on conflict (key) do nothing;

commit;
