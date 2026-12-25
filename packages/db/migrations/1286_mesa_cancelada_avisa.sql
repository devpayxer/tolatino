-- 1286 · COM-30 (25 dic) · Cuando el cliente cancela su mesa, el restaurante recibe un aviso (como OpenTable y Resy). Antes solo lo veía al abrir la reservación.
-- compatible: solo suma una fila a notif_templates (on conflict do nothing) que la app anterior no usa ni lee por nombre; no cambia ninguna tabla, columna ni fila existente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_rsv_cx', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es": "Cancelaron una mesa", "en": "A table was cancelled"}', '{"es": "{cliente} canceló su mesa {num} del {dia} a las {hora}. Quedó libre.", "en": "{cliente} cancelled table {num} on {dia} at {hora}. It is free again."}')
on conflict (key) do nothing;
commit;
