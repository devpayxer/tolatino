-- 1085 · 24 dic · Doctores (DO-3, decisión 8 del fundador): los mensajes con un consultorio se guardan 12 meses desde el último. Un mes antes se avisa a la persona; si alguien escribe, se quedan.
--   · chat_threads.purge_notice_at: cuándo se avisó. Sin un aviso de hace 30 días, y posterior al último mensaje, no se borra nada (lib/salud-mensajes.ts).
--   · sal_msg_borrar: el aviso, neutro y sin interruptor: después no hay vuelta.
-- compatible: una columna que puede faltar y un aviso nuevo; la app anterior no los usa. Vuelta atrás: se puede dejar puesta.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table chat_threads add column if not exists purge_notice_at timestamptz;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('sal_msg_borrar', 'tx', null, false, 'sin_push', true, true, 'cliente', false, null, '{"es":"Una conversación se borra en 30 días","en":"A conversation will be deleted in 30 days"}',
    '{"es":"Lleva casi un año sin mensajes. Si quieres conservarla, escribe algo ahí. Mira cuál es en la app.","en":"It has had no messages for almost a year. To keep it, write something there. See which one in the app."}')
on conflict (key) do nothing;

commit;
