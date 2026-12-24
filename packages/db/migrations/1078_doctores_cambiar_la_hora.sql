-- 1078 · Carril Doctores (DO-3, S8) · El paciente cambia la hora de su cita sin cancelarla. Los tres avisos, neutros: ni el consultorio, ni el servicio, ni el paciente.
begin;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('sal_cita_chg_ok', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Cambio confirmado","en":"Change confirmed"}',
    '{"es":"Tu cita cambió: ahora es el {dia} a las {hora}. Detalles en la app.","en":"Your appointment changed: it is now on {dia} at {hora}. Details in the app."}'),
  ('sal_cita_chg_no', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu cita sigue a su hora","en":"Your appointment keeps its time"}',
    '{"es":"No se pudo cambiar tu cita. Sigue el {dia} a las {hora}. Detalles en la app.","en":"Your appointment could not be changed. It stays on {dia} at {hora}. Details in the app."}'),
  ('biz_sal_chg', 'biz', null, true, 'sin_push', true, true, 'negocio', false, 'citas', '{"es":"Piden cambiar una cita","en":"A change was requested"}',
    '{"es":"Piden mover una cita al {dia} a las {hora}. Responde en {min} minutos.","en":"Someone asks to move an appointment to {dia} at {hora}. Reply within {min} minutes."}')
on conflict (key) do nothing;
commit;
