-- Seguridad · S-36 · Los avisos de una solicitud delicada son neutros: sin el lugar, la persona, el servicio ni el motivo.
-- (1) A la persona: los dos que le faltaban a Iglesias (insc_fen_oferta, insc_fen_cancelada).
-- (2) Al negocio: biz_inscn_*, uno por cada biz_insc_* de siempre, con el número de la solicitud.
-- (3) Los insc_fe_* que queden por salir llevan desde ahora el texto de su par insc_fen_*.
-- Repetible: dos veces deja lo mismo. Compatible con la app anterior: los nuevos no los manda, y los insc_fe_* los sigue mandando con las mismas variables (las que no usa el texto sobran).
-- Vuelta atrás: no hace falta para que la app anterior funcione. Los textos de antes de los insc_fe_* están en 0094 y las que la siguieron.
begin;
set local lock_timeout = '5s';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('insc_fen_oferta', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Se abrió un cupo","en":"A spot opened"}', '{"es":"Se abrió un cupo que esperabas. Te lo guardan hasta {vence}: entra a To''Latino para tomarlo.","en":"A spot you were waiting for opened. It is held for you until {vence}: open To''Latino to take it."}'),
  ('insc_fen_cancelada', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Cancelada","en":"Cancelled"}', '{"es":"Lo que pediste cancelar quedó cancelado el {fecha}. Guarda este aviso como constancia.","en":"What you asked to cancel was cancelled on {fecha}. Keep this notice as proof."}'),
  ('biz_inscn', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Nueva solicitud","en":"New request"}', '{"es":"Tienes una solicitud nueva ({num}).{mat} Responde antes de {vence}.","en":"You have a new request ({num}).{mat} Reply before {vence}."}'),
  ('biz_inscn_alt_fin', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Venció lo que propusiste","en":"Your proposal expired"}', '{"es":"No respondieron a lo que propusiste en la solicitud {num}. Se canceló y el cupo quedó libre.{dinero}","en":"There was no answer to what you proposed for request {num}. It was cancelled and the spot is free again.{dinero}"}'),
  ('biz_inscn_alt_no', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"No le sirvió lo que propusiste","en":"Your proposal did not work"}', '{"es":"No aceptaron lo que propusiste en la solicitud {num}.","en":"What you proposed for request {num} was not accepted."}'),
  ('biz_inscn_alt_ok', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Aceptaron lo que propusiste","en":"Your proposal was accepted"}', '{"es":"Aceptaron lo que propusiste en la solicitud {num}. Quedó confirmada.","en":"What you proposed for request {num} was accepted. It is confirmed."}'),
  ('biz_inscn_cancel_req', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Piden una cancelación","en":"Cancellation requested"}', '{"es":"Pidieron cancelar {num}. Confírmalo en To''Latino; a las {horas} h queda cancelada sola.","en":"They asked to cancel {num}. Confirm it in To''Latino; after {horas} h it is cancelled automatically."}'),
  ('biz_inscn_cx', 'biz', null, false, 'nunca', true, false, 'negocio', false, 'citas', '{"es":"Cancelaron una solicitud","en":"A request was cancelled"}', '{"es":"Se canceló la solicitud {num}.{dinero}","en":"Request {num} was cancelled.{dinero}"}')
on conflict (key) do nothing;

update notif_templates f set title = n.title, body = n.body, updated_at = now() from notif_templates n
 where starts_with(f.key, 'insc_fe_') and n.key = replace(f.key, 'insc_fe_', 'insc_fen_') and (f.title, f.body) is distinct from (n.title, n.body);

commit;
