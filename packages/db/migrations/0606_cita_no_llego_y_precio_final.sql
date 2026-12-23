-- 0606 · POR-8 (23 dic) · Lo que el cliente no se enteraba de su cita: que marcaron que no llegó (con lo que pasó con su depósito) y que el precio final fue más que el «desde».
--   · cita_noshow (y su versión neutra de Doctores, sal_cita_noshow) y cita_precio_final. Mismo grupo y canales que cita_nadie y sal_cita_biz_cx.
-- Idempotente: solo agrega plantillas.
begin;
set local lock_timeout = '10s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('cita_noshow', 'tx', null, true, 'sin_push', true, false, 'cliente', '{"es":"Marcaron que no llegaste","en":"You were marked as a no-show"}',
    '{"es":"{negocio} marcó que no llegaste a tu cita del {dia} a las {hora}.{dinero}","en":"{negocio} marked that you did not come to your {dia} booking at {hora}.{dinero}"}'),
  ('sal_cita_noshow', 'tx', null, true, 'sin_push', true, true, 'cliente', '{"es":"Marcaron que no llegaste","en":"You were marked as a no-show"}',
    '{"es":"Marcaron que no llegaste a tu cita del {dia} a las {hora}. Si no fue así, escríbeles desde la app.","en":"You were marked as a no-show for your {dia} appointment at {hora}. If that is not right, message them from the app."}'),
  ('cita_precio_final', 'tx', null, true, 'sin_push', true, false, 'cliente', '{"es":"El precio final de tu cita","en":"The final price of your booking"}',
    '{"es":"{negocio} cerró tu cita del {dia}: el precio final es {monto}. Al reservar viste desde {desde}. Si no es lo que acordaste, pide ayuda desde tu cita.","en":"{negocio} closed your {dia} booking: the final price is {monto}. When you booked you saw from {desde}. If that is not what you agreed, ask for help from your booking."}')
on conflict (key) do nothing;
commit;
