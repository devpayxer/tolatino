-- 0765 · 24 dic · El estimado o «Algo más» que el cliente no contesta (lib/estimado-silencio.ts) y la visita en la que el negocio no pudo entrar aunque el cliente avisó que no estaría
--   (lib/no-pude-entrar.ts).
--   · Configuración › Hogar y Auto: est_aviso1_h, est_aviso2_h y est_silencio_h, con sus límites. La espera de «No pude entrar» es la de «No llegó» (cita_nollego_resp_h, 0625).
--   · Avisos nuevos. Los de siempre (est_espera, xtra_pide) no cambian; xtra_espera es el primer recordatorio de «Algo más».
--
-- compatible: solo añade llaves y plantillas; la app anterior no las lee. Vuelta atrás: todo puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('est_aviso1_h', 1, 12, 4, '{"es":"horas","en":"hours"}', 'hogar_auto', '{"es":"Estimado sin respuesta · primer recordatorio","en":"Unanswered estimate · first reminder"}',
    '{"es":"Horas desde que el negocio mandó el estimado o preguntó por «Algo más». Solo de día.","en":"Hours since the business sent the estimate or asked about “Something else”. Daytime only."}', true, null, null, 51),
  ('est_aviso2_h', 12, 72, 24, '{"es":"horas","en":"hours"}', 'hogar_auto', '{"es":"Estimado sin respuesta · recordatorio con la hora límite","en":"Unanswered estimate · reminder with the deadline"}',
    '{"es":"Este aviso dice hasta cuándo se puede contestar. Si no sale, el plazo no empieza.","en":"This notice says how long there is to answer. If it does not go out, the deadline does not start."}', true, null, null, 51),
  ('est_silencio_h', 24, 168, 48, '{"es":"horas","en":"hours"}', 'hogar_auto', '{"es":"Estimado sin respuesta · cuándo cuenta como «no»","en":"Unanswered estimate · when it counts as “no”"}',
    '{"es":"Después del recordatorio con la hora límite quedan siempre, al menos, las horas que hay entre los dos plazos. Un cambio aquí no toca los que ya tienen su hora escrita.","en":"After the reminder with the deadline there are always at least the hours between the two. A change here does not touch the ones that already have their time written."}', true, null, null, 51)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('est_espera2', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Contesta {limite}","en":"Answer {limite}"}',
    '{"es":"{negocio} espera tu respuesta. Si no contestas {limite}, lo tomamos como que no: no se hace ningún arreglo y pagas solo lo que ya aceptaste.","en":"{negocio} is waiting for your answer. If you do not answer {limite}, we take it as a no: no work is done and you pay only what you already accepted."}'),
  ('xtra_espera', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Te espera tu OK","en":"Waiting for your OK"}',
    '{"es":"{negocio} encontró algo más en la cita {num} y espera tu respuesta.","en":"{negocio} found something else on booking {num} and is waiting for your answer."}'),
  ('xtra_espera2', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Contesta {limite}","en":"Answer {limite}"}',
    '{"es":"{negocio} paró hasta que decidas. Si no contestas {limite}, lo tomamos como que no: eso no se hace ni se cobra, y siguen con lo que ya aprobaste.","en":"{negocio} stopped until you decide. If you do not answer {limite}, we take it as a no: it is not done or charged, and they go on with what you already approved."}'),
  ('biz_est_espera2', 'biz', null, false, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"El cliente todavía no contesta","en":"The customer has not answered yet"}',
    '{"es":"{cliente} todavía no contesta en la cita {num}. Si no contesta {limite}, cuenta como que no.","en":"{cliente} has not answered on booking {num}. If they do not answer {limite}, it counts as a no."}'),
  ('est_callo', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"No se hace ningún arreglo","en":"No work will be done"}',
    '{"es":"No contestaste a {negocio} a tiempo y lo tomamos como que no.{dinero}","en":"You did not answer {negocio} in time and we took it as a no.{dinero}"}'),
  ('biz_est_callo', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"El cliente no contestó: cuenta como que no","en":"The customer did not answer: it counts as a no"}',
    '{"es":"{cliente} no contestó a tiempo en la cita {num}. No hagas ningún arreglo.{dinero}","en":"{cliente} did not answer in time on booking {num}. Do no work.{dinero}"}'),
  ('xtra_callo', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Siguen con lo que aprobaste","en":"They go on with what you approved"}',
    '{"es":"No contestaste a tiempo sobre «{que}»: no se hace ni se cobra. {negocio} sigue con lo que ya aprobaste.","en":"You did not answer in time about “{que}”: it is not done or charged. {negocio} goes on with what you already approved."}'),
  ('biz_xtra_callo', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Sigue con lo aprobado","en":"Go on with what was approved"}',
    '{"es":"{cliente} no contestó a tiempo sobre «{que}» en la cita {num}: no se hace ni se cobra. Sigue con lo que ya aprobó.","en":"{cliente} did not answer in time about “{que}” on booking {num}: it is not done or charged. Go on with what they already approved."}'),
  ('est_retiro', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"El negocio retiró lo que te mandó","en":"The business withdrew what it sent"}',
    '{"es":"{negocio} retiró {que}. No tienes que contestar nada.","en":"{negocio} withdrew {que}. There is nothing to answer."}'),
  ('cita_equipo_pide', 'tx', null, false, 'sin_push', true, false, 'cliente', false, null, '{"es":"To''Latino revisa tu cita","en":"To''Latino is reviewing your booking"}',
    '{"es":"{negocio} pidió parar el trabajo. El equipo de To''Latino habla con los dos y decide. Mientras tanto no se retiene nada nuevo en tu tarjeta.","en":"{negocio} asked to stop the work. The To''Latino team talks to both and decides. Meanwhile, nothing new is held on your card."}'),
  ('cita_noentro', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"{negocio} no pudo entrar","en":"{negocio} could not get in"}',
    '{"es":"Dice: {motivo}. En tu cita está la foto del lugar.{dinero}","en":"They say: {motivo}. The photo of the place is in your booking.{dinero}"}'),
  ('cita_siestuve_ok', 'tx', null, true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Vale lo que dijiste: sí estuviste","en":"Your word stands: you were there"}',
    '{"es":"{negocio} no contestó sobre tu cita del {dia}: vale que sí estuviste.{dinero}","en":"{negocio} did not reply about your {dia} booking: it stands that you were there.{dinero}"}'),
  ('biz_cita_siestuve_ok', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"No contestaste «Sí estuve»","en":"You did not answer “I was there”"}',
    '{"es":"{cliente} dijo que sí estuvo en su cita {num} del {dia} y no contestaste a tiempo: vale lo que dijo.{dinero}","en":"{cliente} said they were there for their {dia} booking {num} and you did not reply in time: their word stands.{dinero}"}')
on conflict (key) do nothing;
commit;
