-- 0872 · 23 dic · Transporte TR-1 (docs/diseno/plan/transporte-tr1-dinero-salidas.md, reglas 1 a 7 y 13): las salidas de un viaje confirmado que no son «llegó».
--   · viaje_*: los plazos, para cambiarlos en Configuración sin subir nada.
--   · Los avisos: el negocio canceló; pide un cambio, aceptado o no; todavía no llega; el cliente marcó que no llegaron; falta marcar un viaje; ¿llegaste bien?; se cerró solo; el negocio ya no da servicio.
-- El motor: apps/web/lib/viajes-salidas.ts.
--
-- compatible: solo filas nuevas de configuración y de avisos; la app anterior no las lee.
-- Vuelta atrás: ninguna hace falta; las filas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('viaje_aviso_min', 5, 60, 15, '{"es":"minutos","en":"minutes"}', 'negocios', '{"es":"Viajes · cuándo se avisa que no ha llegado","en":"Trips · when we say it has not arrived"}',
    '{"es":"Minutos después de la hora sin que el negocio marque «Salió»: se avisa a los dos.","en":"Minutes after the time without the business marking “Left”: both are told."}', 80),
  ('viaje_nollego_priv_min', 10, 180, 30, '{"es":"minutos","en":"minutes"}', 'negocios', '{"es":"Viajes · cancelar porque no llegó (vehículo completo)","en":"Trips · cancel because it did not come (whole vehicle)"}',
    '{"es":"Minutos después de la hora para que el cliente cancele y le vuelva todo lo pagado.","en":"Minutes after the time before the customer can cancel and get everything back."}', 81),
  ('viaje_nollego_aero_min', 5, 180, 15, '{"es":"minutos","en":"minutes"}', 'negocios', '{"es":"Viajes · cancelar porque no llegó (aeropuerto)","en":"Trips · cancel because it did not come (airport)"}',
    '{"es":"Minutos después de la hora para que el cliente cancele un viaje al aeropuerto y le vuelva todo lo pagado.","en":"Minutes after the time before the customer can cancel an airport trip and get everything back."}', 82),
  ('viaje_nollego_salida_min', 15, 240, 60, '{"es":"minutos","en":"minutes"}', 'negocios', '{"es":"Viajes · cancelar porque no salió (salida, mudanza o caja)","en":"Trips · cancel because it did not leave (departure, move or box)"}',
    '{"es":"Minutos después de la hora de una salida por asiento, una mudanza o la recogida de una caja para que el cliente cancele y le vuelva todo lo pagado.","en":"Minutes after the time of a departure by seat, a move or a box pickup before the customer can cancel and get everything back."}', 83),
  ('viaje_gracia_min', 5, 240, 60, '{"es":"minutos","en":"minutes"}', 'negocios', '{"es":"Viajes · arrepentirse gratis tras confirmar","en":"Trips · free cancellation after confirming"}',
    '{"es":"Minutos después de confirmarse un viaje pedido con menos de 24 horas en que cancelar no cuesta, si no ha salido.","en":"Minutes after a trip booked less than 24 hours ahead is confirmed when cancelling costs nothing, if it has not left."}', 84),
  ('viaje_marca_h', 1, 12, 2, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Viajes · recordar que falta marcar «Llegó»","en":"Trips · reminder to mark “Arrived”"}',
    '{"es":"Horas después de terminar un viaje que nadie marcó para recordárselo al negocio.","en":"Hours after an unmarked trip ends before reminding the business."}', 85),
  ('viaje_pregunta_h', 6, 72, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Viajes · cuándo se pregunta «¿Llegaste bien?»","en":"Trips · when we ask “Did you arrive well?”"}',
    '{"es":"Horas después de terminar un viaje que nadie marcó para preguntarle al cliente.","en":"Hours after an unmarked trip ends before asking the customer."}', 86),
  ('viaje_cierre_h', 24, 168, 48, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Viajes · cuándo se cierra uno sin marcar","en":"Trips · when an unmarked one closes"}',
    '{"es":"Horas después de terminar para cerrarlo solo. Si el negocio ya no da servicio, vuelve todo lo pagado. La caja no se cierra sola.","en":"Hours after it ends before it closes on its own. If the business no longer operates, everything paid goes back. A box never closes on its own."}', 87)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('viaje_neg_cx', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Cancelaron tu reserva","en":"Your booking was cancelled"}',
    '{"es":"{negocio} canceló {servicio} del {dia} a las {hora}: {motivo}. {dinero}","en":"{negocio} cancelled {servicio} on {dia} at {hora}: {motivo}. {dinero}"}'),
  ('viaje_sin_llegar', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"¿Todavía no llegan?","en":"Not there yet?"}',
    '{"es":"{negocio} no ha marcado que salió para tu reserva de las {hora}. Llámalos desde la app; si no llegan, desde las {desde} puedes cancelar sin pagar.","en":"{negocio} has not marked leaving for your {hora} booking. Call them from the app; if they do not come, from {desde} you can cancel without paying."}'),
  ('biz_viaje_espera', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Tu cliente te espera","en":"Your customer is waiting"}',
    '{"es":"{cliente} te espera desde las {hora} ({servicio}). Marca «Salió» o llama ahora. Desde las {desde} puede cancelar sin pagar.","en":"{cliente} has been waiting since {hora} ({servicio}). Mark “Left” or call now. From {desde} they can cancel without paying."}'),
  ('biz_viaje_nollego', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Marcó que no llegaste","en":"Marked as not arrived"}',
    '{"es":"{cliente} canceló {servicio} del {dia} a las {hora}: nadie llegó.{dinero}","en":"{cliente} cancelled {servicio} on {dia} at {hora}: nobody came.{dinero}"}'),
  ('biz_viaje_reclamo', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Dice que no llegó","en":"Says it did not arrive"}',
    '{"es":"{cliente} dice que su viaje del {dia} a las {hora} no llegó. Lo revisa el equipo de To''Latino.","en":"{cliente} says their {dia} trip at {hora} did not arrive. The To''Latino team is reviewing it."}'),
  ('biz_viaje_sinmarcar', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Falta marcar un viaje","en":"A trip is not marked"}',
    '{"es":"El viaje de {cliente} del {dia} a las {hora} sigue abierto. Marca «Llegó» si ya terminó.","en":"The {dia} trip with {cliente} at {hora} is still open. Mark “Arrived” if it is over."}'),
  ('viaje_bien', 'tx', 'cit', false, 'sin_push', true, false, 'cliente', false, null, '{"es":"¿Llegaste bien?","en":"Did you arrive well?"}',
    '{"es":"{negocio} no marcó cómo terminó tu viaje del {dia}. Dinos si llegaste bien o si pasó algo.","en":"{negocio} did not mark how your {dia} trip ended. Tell us if you arrived well or if something happened."}'),
  ('viaje_cerrado', 'tx', 'cit', false, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu viaje se cerró","en":"Your trip closed"}',
    '{"es":"Tu viaje del {dia} con {negocio} se cerró solo. Si algo no salió bien, tienes 7 días para pedir ayuda desde el viaje.","en":"Your {dia} trip with {negocio} closed on its own. If something went wrong, you have 7 days to ask for help from the trip."}'),
  ('viaje_cambio', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Te piden un cambio","en":"They ask for a change"}',
    '{"es":"{negocio} te propone {cambio} para tu reserva del {dia} a las {hora}. Si no aceptas, queda como estaba.","en":"{negocio} proposes {cambio} for your {dia} booking at {hora}. If you do not accept, it stays as it was."}'),
  ('biz_viaje_cambio_ok', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Aceptó el cambio","en":"Accepted the change"}',
    '{"es":"{cliente} aceptó el cambio: {servicio}, {dia} a las {hora}, {total}.","en":"{cliente} accepted the change: {servicio}, {dia} at {hora}, {total}."}'),
  ('biz_viaje_cambio_no', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"El cambio no se aceptó","en":"The change was not accepted"}',
    '{"es":"{cliente} no aceptó el cambio. Queda como estaba: {dia} a las {hora}.","en":"{cliente} did not accept the change. It stays as it was: {dia} at {hora}."}'),
  ('viaje_sin_servicio', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu reserva se canceló","en":"Your booking was cancelled"}',
    '{"es":"{negocio} ya no da servicio y nadie marcó tu reserva del {dia}: quedó cancelada. {dinero}","en":"{negocio} no longer operates and nobody marked your {dia} booking: it was cancelled. {dinero}"}')
on conflict (key) do nothing;
commit;
