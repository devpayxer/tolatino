-- 0734 · 23 dic · Una visita «Lista» con la Ayuda ya contestada se cierra sola, siempre después de avisar (lib/citas-salidas.ts):
--   · help_requests.close_notice_at: cuándo se le avisó al cliente que su visita se va a cerrar sola. El plazo del cierre cuenta desde ahí.
--   · los avisos: el de antes, el de después y, al negocio, que el cliente aceptó una propuesta que en parte se arregla en persona.
--
-- compatible: una columna nueva que puede ir vacía y tres plantillas; la app anterior no las lee. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('cita_cierra_ayuda', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu visita se va a cerrar","en":"Your visit is about to close"}',
    '{"es":"{negocio} contestó tu solicitud de ayuda. Si no dices nada más {cierra}, tu visita se cierra sola.{oferta}{dinero}","en":"{negocio} replied to your help request. If you say nothing else {cierra}, your visit closes on its own.{oferta}{dinero}"}'),
  ('cita_cerrada_ayuda', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu visita quedó cerrada","en":"Your visit is closed"}',
    '{"es":"Tu visita del {dia} con {negocio} se cerró: ya estaba terminada y no dijiste nada más sobre tu solicitud. Si algo no quedó bien, ábrela y dilo ahí.","en":"Your {dia} visit with {negocio} was closed: it was already done and you said nothing else about your request. If something is not right, open it and say so there."}'),
  ('biz_ayuda_persona', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Aceptó tu propuesta","en":"They accepted your offer"}',
    '{"es":"{cliente} aceptó lo que propusiste en la solicitud {num}.{tarjeta}{persona}","en":"{cliente} accepted what you offered on request {num}.{tarjeta}{persona}"}')
on conflict (key) do nothing;

alter table help_requests add column if not exists close_notice_at timestamptz;

commit;
