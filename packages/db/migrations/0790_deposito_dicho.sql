-- 0790 · 24 dic (dinero) · Lo que se dice del depósito de una cita sale de lo que pasó con el cobro (apps/web/lib/cita-deposito.ts).
--   Cuando se cobra después (el reintento) y cuando ya no se puede cobrar: un aviso al cliente y, en lo segundo, uno al negocio. Los sal_ no nombran el consultorio ni el servicio.
-- compatible: solo agrega plantillas; la app anterior no las usa. Repetible. Vuelta atrás: nada que deshacer.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
insert into notif_templates (key, grp, pref, biz_pref, sms, sms_mode, push, push_private, app, title, body) values
  ('cita_dep_cobrado', 'tx', 'cit', null, true, 'sin_push', true, false, 'cliente', '{"es":"Se cobró tu depósito","en":"Your deposit was charged"}', '{"es":"{negocio}: se cobraron {dep} de depósito por tu cita del {dia} a las {hora}.","en":"{negocio}: {dep} was charged as the deposit for your booking on {dia} at {hora}."}'),
  ('cita_dep_no', 'tx', 'cit', null, true, 'sin_push', true, false, 'cliente', '{"es":"Tu cita sigue confirmada, sin depósito","en":"Your booking is still confirmed, with no deposit"}', '{"es":"{negocio}, {dia} a las {hora}: el depósito de {dep} no se pudo cobrar y no se te cobró nada. No tienes que hacer nada ahora: pagas el total con el negocio.","en":"{negocio}, {dia} at {hora}: the {dep} deposit could not be charged and you were not charged anything. You do not need to do anything now: you pay the full amount to the business."}'),
  ('biz_cita_dep_no', 'biz', null, 'citas', true, 'sin_push', true, false, 'negocio', '{"es":"Una cita quedó sin depósito","en":"A booking has no deposit"}', '{"es":"{cliente} · {servicio}, {dia} a las {hora}: el depósito de {dep} no se pudo cobrar. La cita sigue confirmada: cobra el total cuando lo atiendas.","en":"{cliente} · {servicio}, {dia} at {hora}: the {dep} deposit could not be charged. The booking is still confirmed: collect the full amount at the appointment."}'),
  ('sal_dep_cobrado', 'tx', 'cit', null, true, 'sin_push', true, true, 'cliente', '{"es":"Se cobró tu depósito","en":"Your deposit was charged"}', '{"es":"Se cobraron {dep} de depósito por tu cita del {dia} a las {hora}. Detalles en la app.","en":"{dep} was charged as the deposit for your visit on {dia} at {hora}. Details in the app."}'),
  ('sal_dep_no', 'tx', 'cit', null, true, 'sin_push', true, true, 'cliente', '{"es":"Tu cita sigue confirmada, sin depósito","en":"Your visit is still confirmed, with no deposit"}', '{"es":"Tu cita del {dia} a las {hora}: el depósito de {dep} no se pudo cobrar y no se te cobró nada. Detalles en la app.","en":"Your visit on {dia} at {hora}: the {dep} deposit could not be charged and you were not charged anything. Details in the app."}'),
  ('biz_sal_dep_no', 'biz', null, 'citas', true, 'sin_push', true, true, 'negocio', '{"es":"Una cita quedó sin depósito","en":"A visit has no deposit"}', '{"es":"La cita del {dia} a las {hora}: el depósito de {dep} no se pudo cobrar. Sigue confirmada.","en":"The visit on {dia} at {hora}: the {dep} deposit could not be charged. It is still confirmed."}')
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
