-- 0867 · C-11a (24 dic) · El restaurante propone otra hora para una mesa YA confirmada: la mesa sigue en pie hasta que el cliente contesta (como OpenTable y Resy, donde el cambio del
-- restaurante se le avisa a la persona; aquí además decide ella). Las plantillas del aviso y de la respuesta.
-- compatible: solo suma cuatro filas a notif_templates (on conflict do nothing) que la app anterior no usa ni lee por nombre; no cambia ninguna tabla, columna ni fila existente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('rsv_prop', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', null, '{"es": "Te proponen otra hora", "en": "They suggest another time"}', '{"es": "{negocio} te propone pasar tu mesa del {dia} de las {hora} a las {alt}. Tu mesa sigue en pie: contesta desde tu reservación.", "en": "{negocio} suggests moving your {dia} table from {hora} to {alt}. Your table stands: reply from your reservation."}'),
  ('biz_rsv_prop_ok', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es": "Aceptaron la otra hora", "en": "They accepted the other time"}', '{"es": "{cliente} aceptó: la mesa {num} del {dia} ahora es a las {hora}.", "en": "{cliente} accepted: table {num} on {dia} is now at {hora}."}'),
  ('biz_rsv_prop_no', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es": "Prefieren su hora", "en": "They prefer their time"}', '{"es": "{cliente} prefiere su hora: la mesa {num} del {dia} sigue a las {hora}. Si no puedes recibirle, cancélala o escríbele.", "en": "{cliente} prefers their time: table {num} on {dia} stays at {hora}. If you cannot seat them, cancel it or message them."}'),
  ('biz_rsv_prop_fin', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es": "No contestaron la otra hora", "en": "No reply about the other time"}', '{"es": "{cliente} no contestó: la mesa {num} del {dia} sigue a las {hora}. Si no puedes recibirle, cancélala o escríbele.", "en": "{cliente} did not reply: table {num} on {dia} stays at {hora}. If you cannot seat them, cancel it or message them."}')
on conflict (key) do nothing;
commit;
