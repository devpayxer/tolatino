-- 1386 · 25 dic · Seguridad · S-149 · El aviso del equipo, con su propia plantilla: dice lo mismo que el panel (el pago no está confirmado, a quién avisarle y qué hacer). Quien lleva Cobros sigue
--   con la de siempre. Cuál le toca a cada quien lo dice lib/aviso-dinero.ts › DE_EQUIPO. Nacen con la parte, el grupo y el canal de la suya; el texto se edita en el Super Admin como los demás.
-- compatible: solo agrega plantillas; la app anterior no las usa. Repetible. Vuelta atrás: nada que deshacer.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, biz_pref, sms, sms_mode, push, push_private, app, sms_enlace, sms_promo, biz_parte, biz_suyo, title, body)
select x.key, t.grp, t.pref, t.biz_pref, t.sms, t.sms_mode, t.push, t.push_private, t.app, t.sms_enlace, t.sms_promo, t.biz_parte, t.biz_suyo, x.title::jsonb, x.body::jsonb
  from (values
  ('biz_mesa_gar_disputa_eq', 'biz_mesa_gar_disputa', '{"es":"El pago de una mesa no está confirmado","en":"A table’s payment is not confirmed"}', '{"es":"{cliente}, mesa {num}: el pago no está confirmado. Avísale a quien lleva los cobros. Si sí vinieron o cancelaron a tiempo, ábrela y quita el cargo.","en":"{cliente}, table {num}: the payment is not confirmed. Tell whoever handles payments. If they did come or canceled in time, open it and remove the charge."}'),
  ('biz_hold_fallo_eq', 'biz_hold_fallo', '{"es":"El pago de una cita no está confirmado","en":"A booking’s payment is not confirmed"}', '{"es":"Cita {num}: el pago no está confirmado. Avísale a quien lleva los cobros. Se cobra en persona, al atenderla.","en":"Booking {num}: the payment is not confirmed. Tell whoever handles payments. It is collected in person, at the appointment."}'),
  ('biz_hold_fallo_suelta_eq', 'biz_hold_fallo_suelta', '{"es":"El pago de una cita no está confirmado","en":"A booking’s payment is not confirmed"}', '{"es":"Cita {num}: el pago no está confirmado. Avísale a quien lleva los cobros.{dinero}","en":"Booking {num}: the payment is not confirmed. Tell whoever handles payments.{dinero}"}'),
  ('biz_cita_dep_no_eq', 'biz_cita_dep_no', '{"es":"El pago de una cita no está confirmado","en":"A booking’s payment is not confirmed"}', '{"es":"{cliente} · {servicio}, {dia} a las {hora}: el pago no está confirmado. Avísale a quien lleva los cobros. {sigue}","en":"{cliente} · {servicio}, {dia} at {hora}: the payment is not confirmed. Tell whoever handles payments. {sigue}"}'),
  ('biz_sal_dep_no_eq', 'biz_sal_dep_no', '{"es":"El pago de una cita no está confirmado","en":"A visit’s payment is not confirmed"}', '{"es":"La cita del {dia} a las {hora}: el pago no está confirmado. Avísale a quien lleva los cobros. {sigue}","en":"The visit on {dia} at {hora}: the payment is not confirmed. Tell whoever handles payments. {sigue}"}')
  ) as x(key, de, title, body) join notif_templates t on t.key = x.de
on conflict (key) do nothing;

commit;
