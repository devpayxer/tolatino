-- 0866 · C-11a (24 dic) · La mesa confirmada ya no deja a nadie sin salida: el restaurante puede cancelarla (con motivo), «No llegaron» se le dice al cliente al momento
-- (con «Sí fuimos»), y el restaurante lo corrige. Comparado con OpenTable y Resy: los dos avisan de la cancelación del restaurante, y OpenTable deja disputar el «no-show».
-- compatible: solo suma cuatro filas a notif_templates (on conflict do nothing) que la app anterior no usa ni lee por nombre; no cambia ninguna tabla, columna ni fila existente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('rsv_noshow', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', null, '{"es": "Marcaron que no llegaste", "en": "You were marked as a no-show"}', '{"es": "{negocio} marcó que no llegaste a tu mesa del {dia} a las {hora}. No hay cargo. Si sí fuiste, dilo desde tu reservación.", "en": "{negocio} marked that you did not come to your {dia} table at {hora}. There is no charge. If you did go, say so from your reservation."}'),
  ('rsv_noshow_fix', 'tx', 'cit', true, 'nunca', true, false, 'cliente', null, '{"es": "Corrigieron tu reservación", "en": "Your reservation was corrected"}', '{"es": "{negocio} corrigió tu mesa del {dia}: ya no dice que no llegaste.", "en": "{negocio} corrected your {dia} table: it no longer says you did not come."}'),
  ('rsv_biz_cx', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', null, '{"es": "El restaurante canceló tu mesa", "en": "The restaurant cancelled your table"}', '{"es": "{negocio} canceló tu mesa del {dia} a las {hora}: {motivo} No hay cargo. En tu reservación hay otras mesas.", "en": "{negocio} cancelled your {dia} table at {hora}: {motivo} There is no charge. Your reservation shows other tables."}'),
  ('biz_rsv_si_fuimos', 'biz', null, false, 'nunca', true, false, 'negocio', 'reservas', '{"es": "Dicen que sí fueron a su mesa", "en": "They say they did come"}', '{"es": "{cliente} dice que sí fue a su mesa {num} del {dia}. Si fue así, corrígelo en su reservación.", "en": "{cliente} says they did come to table {num} on {dia}. If so, correct it in the reservation."}')
on conflict (key) do nothing;
commit;
