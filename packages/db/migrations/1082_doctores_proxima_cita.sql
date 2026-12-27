-- 1082 · 24 dic · Doctores (DO-3): cuándo volver. El consultorio lo marca al terminar una cita; la persona lo ve en su cita y recibe un solo aviso, neutro, cuando ya puede pedirla.
--   · op_private.follow_on: la fecha, junto a lo demás privado de la cita (RLS: la persona y su consultorio); se borra 30 días después de esa fecha.
--   · op_private.follow_sent_at: ya se avisó, o la persona lo quitó. Desde ahí el consultorio no lo vuelve a poner en esa cita.
-- compatible: dos columnas que pueden faltar y un aviso nuevo; la app anterior no los usa. Vuelta atrás: se puede dejar puesta.
begin;
set local lock_timeout = '5s';

alter table op_private add column if not exists follow_on date, add column if not exists follow_sent_at timestamptz;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('sal_cita_volver', 'tx', 'cit', false, 'sin_push', true, true, 'cliente', false, null, '{"es":"Ya puedes pedir tu próxima cita","en":"You can request your next visit"}',
    '{"es":"Es momento de pedir tu próxima cita. Detalles en la app.","en":"It is time to request your next visit. Details in the app."}')
on conflict (key) do nothing;

commit;
