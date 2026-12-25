-- 1378 · 25 dic (dinero) · Lo que se dice de un cobro sale de lo que pasó con él (apps/web/lib/cobro-dicho.ts, otra-tarjeta.ts, layaway.ts; pedidos: carril de Comida).
--   Las plantillas de antes que daban el cobro por hecho dejan de usarse desde el código nuevo; no se borran. {dinero}, {dice}, {precio}, {dep}, {mat} y {sigue} los pone el código según la base; los del negocio, sin montos para quien no lleva Cobros.
--   payments.hold_checked_at: la última vez que se miró si el banco sigue teniendo la retención de algo que sigue en pie.
-- card_attempts_retenido_idx: para el barrido de lo retenido sin respuesta (carril de Comida).
-- compatible: solo agrega (plantillas, y una columna que nadie más lee); la app anterior no los usa. Repetible. Vuelta atrás: nada que deshacer.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
insert into notif_templates (key, grp, pref, biz_pref, sms, sms_mode, push, push_private, app, title, body) values
  -- Confirmar: la misma frase de antes, con lo que de verdad pasó con el dinero.
  ('viaje_ok_din', 'tx', 'cit', null, true, 'sin_push', true, false, 'cliente', '{"es":"Viaje confirmado","en":"Trip confirmed"}', '{"es":"{negocio} confirmó tu viaje: {dia} a las {hora}. Precio cerrado: {total}.{dinero}","en":"{negocio} confirmed your trip: {dia} at {hora}. Fixed price: {total}.{dinero}"}'),
  ('biz_viaje_alt_ok_din', 'biz', null, 'citas', false, 'nunca', true, false, 'negocio', '{"es":"Aceptaron la otra salida","en":"Other departure accepted"}', '{"es":"{cliente} aceptó la salida del {dia} a las {hora}.{dinero}","en":"{cliente} accepted the {dia} {hora} departure.{dinero}"}'),
  ('biz_precio_ok_din', 'biz', null, 'citas', true, 'sin_push', true, false, 'negocio', '{"es":"Aceptaron tu precio","en":"Price accepted"}', '{"es":"{cliente} aceptó el precio cerrado{precio} para el {dia} a las {hora}.{dinero}","en":"{cliente} accepted the{precio} fixed price for {dia} at {hora}.{dinero}"}'),
  ('evp_ok_din', 'tx', null, null, true, 'sin_push', true, false, 'cliente', '{"es":"Tu evento está confirmado","en":"Your event is confirmed"}', '{"es":"Confirmado con {negocio}: {dia} a las {hora}. Depósito: {dep}.{dinero} Resta {resto}: lo pagas en el local.","en":"Confirmed with {negocio}: {dia} at {hora}. Deposit: {dep}.{dinero} {resto} left: you pay it there."}'),
  ('evp_biz_ok_din', 'biz', null, 'citas', false, 'nunca', true, false, 'negocio', '{"es":"Aceptaron tu propuesta","en":"Proposal accepted"}', '{"es":"{cliente} aceptó tu propuesta: {dia} a las {hora}, {personas} personas.{dinero}","en":"{cliente} accepted your proposal: {dia} at {hora}, {personas} guests.{dinero}"}'),
  ('biz_insc_alt_ok_din', 'biz', null, 'citas', false, 'nunca', true, false, 'negocio', '{"es":"Aceptó el otro grupo","en":"Accepted the other group"}', '{"es":"{cliente} aceptó {grupo}. Inscripción confirmada.{dinero}","en":"{cliente} accepted {grupo}. Enrollment confirmed.{dinero}"}'),
  ('biz_inscn_alt_ok_din', 'biz', null, 'citas', false, 'nunca', true, false, 'negocio', '{"es":"Aceptaron lo que propusiste","en":"Your proposal was accepted"}', '{"es":"Aceptaron lo que propusiste en {num}. Quedó confirmada.{dinero}","en":"What you proposed for {num} was accepted. It is confirmed.{dinero}"}'),
  ('biz_fiesta_alt_ok_din', 'biz', null, 'citas', false, 'nunca', true, false, 'negocio', '{"es":"Aceptaron la otra hora","en":"New time accepted"}', '{"es":"{cliente} aceptó la otra hora: {dia} a las {hora}. La fecha queda confirmada.{dinero}","en":"{cliente} accepted the new time: {dia} at {hora}. The date is confirmed.{dinero}"}'),
  ('apt_enviado_din', 'tx', null, null, true, 'sin_push', true, false, 'cliente', '{"es":"Va en camino","en":"On its way"}', '{"es":"{negocio} envió tu pedido.{dinero}","en":"{negocio} shipped your order.{dinero}"}'),
  ('lay_espera', 'tx', null, null, true, 'sin_push', true, false, 'cliente', '{"es":"La tienda aceptó tu plan","en":"The store accepted your plan"}', '{"es":"{negocio} tiene lo que apartaste.{dinero} Tu plan empieza cuando se cobre el abono.","en":"{negocio} has what you put on hold.{dinero} Your plan starts once the down payment is charged."}'),
  ('lay_no_cobro', 'tx', null, null, true, 'sin_push', true, false, 'cliente', '{"es":"Tu pago no se pudo cobrar","en":"Your payment could not be charged"}', '{"es":"{negocio}: el pago de {monto} de tu plan no se pudo cobrar y no se te cobró nada. Págalo otra vez en la app o en la tienda.","en":"{negocio}: the {monto} payment on your plan could not be charged and you were not charged anything. Pay it again in the app or at the store."}'),
  -- Lo que se supo después. Solo el número y el monto: una inscripción puede ser de un menor y una cita, de salud.
  ('cobro_hecho', 'tx', null, null, true, 'sin_push', true, true, 'cliente', '{"es":"Se cobró tu tarjeta","en":"Your card was charged"}', '{"es":"{num}: se cobraron {monto} en tu tarjeta.","en":"{num}: {monto} was charged to your card."}'),
  ('cobro_no', 'tx', null, null, true, 'sin_push', true, true, 'cliente', '{"es":"No se pudo cobrar tu tarjeta","en":"Your card could not be charged"}', '{"es":"{num}: los {monto} no se pudieron cobrar{nada}. {sigue}","en":"{num}: the {monto} could not be charged{nada}. {sigue}"}'),
  ('cobro_solto', 'tx', null, null, true, 'sin_push', true, true, 'cliente', '{"es":"Tu banco soltó lo retenido","en":"Your bank released the hold"}', '{"es":"{num}: tu banco soltó los {monto} que estaban retenidos y no se te cobró nada. Tu solicitud sigue en pie: si la aceptan, el negocio se pone de acuerdo contigo para el pago.","en":"{num}: your bank released the {monto} hold and you were not charged anything. Your request still stands: if it is accepted, the business will agree on payment with you."}'),
  ('cobro_otra', 'tx', null, null, true, 'sin_push', true, true, 'cliente', '{"es":"Elige otra tarjeta","en":"Choose another card"}', '{"es":"{num}: tu tarjeta ya no deja cobrar {monto}{nada}. Ábrelo y elige otra tarjeta para que siga.","en":"{num}: your card can no longer be charged {monto}{nada}. Open it and choose another card to keep it going."}'),
  ('cobro_tienda', 'tx', null, null, true, 'sin_push', true, true, 'cliente', '{"es":"Pagas en la tienda","en":"You pay at the store"}', '{"es":"{num}: tu tarjeta no se dejó cobrar y no se te cobró nada. Paga {monto} en la tienda al recogerlo.","en":"{num}: your card could not be charged and you were not charged anything. Pay {monto} at the store when you pick it up."}'),
  ('biz_cobro_hecho', 'biz', null, 'citas', false, 'nunca', true, true, 'negocio', '{"es":"Cobro confirmado","en":"Payment confirmed"}', '{"es":"{num}: {dice}","en":"{num}: {dice}"}'),
  ('biz_cobro_no', 'biz', null, null, true, 'sin_push', true, true, 'negocio', '{"es":"Un cobro sin confirmar","en":"A payment is not confirmed"}', '{"es":"{num}: {dice}","en":"{num}: {dice}"}'),
  ('biz_otra_tarjeta', 'biz', null, null, false, 'nunca', true, true, 'negocio', '{"es":"Ya puedes seguir","en":"You can continue"}', '{"es":"{num}: {dice}","en":"{num}: {dice}"}'),
  -- Pedidos de comida (los usa el carril de Comida).
  ('ord_sin_cobro', 'tx', null, null, true, 'sin_push', true, false, 'cliente', '{"es":"No se pudo cobrar tu tarjeta","en":"Your card could not be charged"}', '{"es":"Pedido #{num} en {negocio}: los {monto} no se pudieron cobrar y no se te cobró nada. {sigue}","en":"Order #{num} at {negocio}: the {monto} could not be charged and you were not charged anything. {sigue}"}'),
  ('biz_ord_sin_cobro', 'biz', null, null, true, 'sin_push', true, false, 'negocio', '{"es":"Un cobro sin confirmar","en":"A payment is not confirmed"}', '{"es":"Pedido #{num}: {dice}","en":"Order #{num}: {dice}"}'),
  -- Reservas de mesa (los usa el carril de Comida).
  ('biz_rsv_tarde', 'biz', null, 'reservas', false, 'nunca', true, false, 'negocio', '{"es":"Van tarde","en":"Running late"}', '{"es":"{cliente} llega {min} min tarde a su mesa {num} de las {hora}.","en":"{cliente} will be {min} min late for table {num} at {hora}."}')
on conflict (key) do nothing;
-- La del evento confirmado, como evp_ok (0115): del grupo de Eventos y sin interruptor.
update notif_templates set grp = 'events', pref = null where key = 'evp_ok_din' and (grp <> 'events' or pref is not null);
create index if not exists card_attempts_retenido_idx on card_attempts (sent_at) where status = 'retenido';
-- Las del negocio las recibe también quien lleva «Hoy y pedidos», como sus hermanas (1242).
update notif_templates set biz_parte = 'ord' where biz_parte is null and key in ('biz_viaje_alt_ok_din', 'biz_precio_ok_din', 'evp_biz_ok_din', 'biz_insc_alt_ok_din', 'biz_inscn_alt_ok_din', 'biz_fiesta_alt_ok_din',
  'biz_cobro_hecho', 'biz_cobro_no', 'biz_otra_tarjeta', 'biz_ord_sin_cobro', 'biz_rsv_tarde');
select tolatino_privilegios();
-- Lo de la tabla grande, al final: su candado dura lo que tarda el commit.
alter table payments add column if not exists hold_checked_at timestamptz;
commit;
