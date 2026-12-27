-- 0626 · 24 dic (cierre de Belleza) · Corregir el precio final después de «Terminada», con aviso al cliente.
-- Idempotente. Volver atrás: la app anterior no usa nada de esto.
begin;
set local lock_timeout = '10s';
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('cita_final_corrige_h', 1, 72, 24, '{"es":"horas","en":"hours"}', 'salud_pro', '{"es":"Precio final: horas para corregirlo","en":"Final price: hours to correct it"}',
    '{"es":"Belleza, cuando se reservó con precio «desde». Después de «Terminada», el negocio puede corregir el precio que puso; el cliente recibe un aviso con el de antes y el nuevo. No mueve dinero de la app.","en":"Beauty, when booked with a “from” price. After “Done”, the business can correct the price it set; the customer gets a notice with the old and the new one. It moves no money in the app."}', true, null, null, 1627)
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('cita_precio_fix', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Corrigieron el precio de tu cita","en":"Your booking price was corrected"}',
    '{"es":"{negocio} corrigió el precio final de tu cita del {dia}: decía {antes} y ahora dice {monto}. No se cobró ni se devolvió nada en la app. Si no es lo que acordaron, pide ayuda desde tu cita.","en":"{negocio} corrected the final price of your {dia} booking: it said {antes} and now says {monto}. Nothing was charged or refunded in the app. If that is not what you agreed, ask for help from your booking."}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
