-- 0609 · S-85 (24 dic) · El negocio contestó «sí se atendió» a un «No me atendieron»: al cliente, qué dijo y hasta cuándo pedir la revisión antes de que la cita se cierre.
--   · cita_noat_si y su versión neutra de Doctores, sal_noat_si. Mismo grupo y canales que cita_noatendio.
-- Idempotente: solo agrega plantillas.
begin;
set local lock_timeout = '10s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('cita_noat_si', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', '{"es":"El negocio dice que sí te atendió","en":"The business says they did see you"}',
    '{"es":"{negocio} contestó que sí te atendió. Si no fue así, pide que To''Latino lo revise antes de las {hasta}: después la cita se cierra.","en":"{negocio} replied that they did see you. If that is not right, ask To''Latino to review it before {hasta}: after that the booking closes."}'),
  ('sal_noat_si', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', '{"es":"Contestaron tu solicitud","en":"Your request got a reply"}',
    '{"es":"Contestaron tu solicitud. Si no estás de acuerdo, pide la revisión en la app antes de las {hasta}.","en":"Your request got a reply. If you disagree, ask for a review in the app before {hasta}."}')
on conflict (key) do nothing;
commit;
