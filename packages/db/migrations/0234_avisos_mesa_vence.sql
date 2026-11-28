-- 0234 · La mesa que vence sin respuesta avisa a los dos (LAUNCH 9t, 28 nov; sigue a la 0230).
-- Una solicitud de mesa se cerraba en silencio en dos casos: el restaurante no contestó a tiempo (rsv_exp) o el cliente no contestó la otra hora que le propuso (rsv_alt_fin).
-- Ahora el barrido (reservas › vencerMesas) manda UN aviso al cliente y UNO al restaurante, solo por la pasada que la cierra. Una mesa no cobra ni retiene nada en la app
-- (pay_mode «none», sin depósito): el texto dice que no hay reservación ni cobro. El restaurante sin SMS, en su grupo «reservas» (como biz_rsv_chg).
-- compatible: solo suma cuatro filas a notif_templates (on conflict do nothing) que la app anterior no usa ni lee por nombre; no cambia ninguna tabla, columna ni fila existente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('rsv_exp', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', null, '{"es": "Tu mesa no se confirmó", "en": "Your table was not confirmed"}', '{"es": "{negocio} no alcanzó a contestar tu solicitud de mesa del {dia} a las {hora}. No hay reservación ni se te cobró nada. Puedes pedirla otra vez.", "en": "{negocio} did not reply in time to your table request for {dia} at {hora}. No booking was made and you were not charged. You can ask again."}'),
  ('rsv_alt_fin', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', null, '{"es": "Venció la otra hora", "en": "The other time expired"}', '{"es": "Venció la otra hora que te propuso {negocio} para tu mesa del {dia}. No hay reservación ni se te cobró nada. Puedes pedirla otra vez.", "en": "The other time {negocio} proposed for your table on {dia} expired. No booking was made and you were not charged. You can ask again."}'),
  ('biz_rsv_exp', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es": "Una solicitud de mesa venció", "en": "A table request expired"}', '{"es": "No se contestó a tiempo la solicitud {num} de {cliente} para el {dia} a las {hora}. Se cerró y la mesa quedó libre.", "en": "Request {num} from {cliente} for {dia} at {hora} was not answered in time. It was closed and the table is free again."}'),
  ('biz_rsv_alt_fin', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es": "Venció la otra hora", "en": "The other time expired"}', '{"es": "{cliente} no respondió a la otra hora de la solicitud {num} ({dia}). Se cerró y la mesa quedó libre.", "en": "{cliente} did not answer the other time for request {num} ({dia}). It was closed and the table is free again."}')
on conflict (key) do nothing;
commit;
