-- 0732 · 23 dic · El aviso al cliente cuando el negocio baja el precio final de una cita de Auto u Hogar antes de terminar (lib/estimados.ts, ajustarFinal). Uno por cambio, con el
-- total de antes y el de ahora, por el mismo canal que los demás avisos de la cita.
--
-- compatible: solo añade una plantilla de aviso; la app anterior no la usa. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('est_baja', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Bajó tu precio final","en":"Your final price went down"}',
    '{"es":"{negocio} bajó el total de tu cita de {antes} a {total}. No tienes que hacer nada.","en":"{negocio} lowered your booking total from {antes} to {total}. There is nothing you need to do."}')
on conflict (key) do nothing;

commit;
