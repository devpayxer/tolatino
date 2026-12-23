-- 0583 · 22 dic · Las salidas de una cita confirmada (docs/diseno/plan/citas-dinero-salidas.md, reglas 7, 11, 13 y 14).
--   · cita_nollego_min: a cuántos minutos de terminar la franja el cliente puede marcar «No llegó» en una visita a domicilio (todo lo pagado vuelve).
--   · cita_sinmarcar_h: a cuántas horas se cierra sola una cita confirmada que nadie marcó (nada nuevo se cobra).
--   · Los avisos: al negocio, que lo esperan y que el cliente marcó «No llegó»; a los dos, que la cita quedó sin marcar. Los de Doctores son neutros (sin consultorio ni paciente).
-- El motor: apps/web/lib/citas-salidas.ts.
--
-- compatible: solo filas nuevas de configuración y de avisos; la app anterior no las lee.
-- Vuelta atrás: ninguna hace falta; las filas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('cita_nollego_min', 30, 240, 60, '{"es":"minutos","en":"minutes"}', 'hogar_auto', '{"es":"Visitas · cuándo se puede marcar «No llegó»","en":"Visits · when “They did not come” can be marked"}',
    '{"es":"Minutos después de terminar la franja para que el cliente pueda marcar que el negocio no llegó. Todo lo que pagó se le devuelve.","en":"Minutes after the window ends before the customer can mark that the business did not come. Everything they paid is refunded."}', 70),
  ('cita_sinmarcar_h', 24, 336, 48, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Citas · cuándo se cierra una sin marcar","en":"Bookings · when an unmarked one closes"}',
    '{"es":"Horas después de terminar una cita confirmada para cerrarla si el negocio no marcó nada. No se cobra nada nuevo.","en":"Hours after a confirmed booking ends before it closes if the business marked nothing. Nothing new is charged."}', 70)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('biz_cita_espera', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Tu cliente te espera","en":"Your customer is waiting"}',
    '{"es":"{cliente} te espera desde las {hora}. Marca «Llegué» o escríbele ahora.","en":"{cliente} has been waiting since {hora}. Mark “I arrived” or message them now."}'),
  ('biz_cita_nollego', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Marcó que no llegaste","en":"Marked as not arrived"}',
    '{"es":"{cliente} canceló la visita del {dia}: nadie llegó en la franja.{dinero}","en":"{cliente} cancelled the {dia} visit: nobody came within the window.{dinero}"}'),
  ('biz_cita_sinmarcar', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Una cita quedó sin marcar","en":"A booking was left unmarked"}',
    '{"es":"La cita de {cliente} del {dia} se cerró sola: nadie marcó cómo terminó. No se cobró nada nuevo.","en":"The {dia} booking with {cliente} closed on its own: nobody marked how it ended. Nothing new was charged."}'),
  ('biz_sal_sinmarcar', 'biz', null, false, 'sin_push', true, true, 'negocio', false, 'citas', '{"es":"Una cita quedó sin marcar","en":"A booking was left unmarked"}',
    '{"es":"Una cita del {dia} se cerró sola: nadie marcó cómo terminó.","en":"A {dia} booking closed on its own: nobody marked how it ended."}'),
  ('cita_sinmarcar', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu cita quedó sin marcar","en":"Your booking was left unmarked"}',
    '{"es":"{negocio} no marcó cómo terminó tu cita del {dia}. No se cobró nada nuevo.{dev} Ábrela si algo no salió bien.","en":"{negocio} did not mark how your {dia} booking ended. Nothing new was charged.{dev} Open it if something went wrong."}'),
  ('sal_cita_sinmarcar', 'tx', null, false, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu cita se cerró","en":"Your booking closed"}',
    '{"es":"Tu cita del {dia} se cerró sola. No se cobró nada.","en":"Your {dia} booking closed on its own. Nothing was charged."}')
on conflict (key) do nothing;
commit;
