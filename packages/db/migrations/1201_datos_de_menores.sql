-- 1201 · 24 dic (Niños y Deporte · Ni-1; docs/diseno/plan/ninos-1-datos.md) · Los datos de un menor: los dos plazos de «¿Sigue viniendo?» y sus avisos (los índices, en 1202 a 1204).
-- Aditiva y repetible. Lo cifra la app (la llave es suya): aquí no se lee ni se escribe ningún dato de un niño.
begin;

insert into config_keys (key, min, max, def, unit, section, label, bloqueo, editable, help, edit_in, sort) values
  ('ninos_sigue_dias', 30, 180, 90, '{"es":"días","en":"days"}', 'edu', '{"es":"Cada cuánto se pregunta si un niño sigue inscrito","en":"How often we ask if a child is still enrolled"}', null,
    true, '{"es":"Mensualidad o semana sin fecha de fin: se pregunta a la familia y al lugar.","en":"Monthly or weekly with no end date: we ask the family and the place."}', null, 64),
  ('ninos_sigue_resp_dias', 7, 60, 30, '{"es":"días","en":"days"}', 'edu', '{"es":"Para contestar si sigue; si nadie contesta, termina sola","en":"To answer whether it goes on; with no answer, it ends"}', null,
    true, '{"es":"Al terminar corre el plazo para borrar los datos del niño.","en":"Once it ends, the period to delete the child''s data starts."}', null, 64)
on conflict (key) do nothing;

-- Avisos: nunca dicen que es de un niño, su nombre, el lugar ni el servicio (guardián avisoNinosNeutro).
insert into notif_templates (key, grp, pref, sms, title, body, sms_mode, app) values
  ('insc_sigue_q', 'tx', 'cit', false, '{"es":"¿Sigue tu inscripción?","en":"Is your enrollment still going?"}',
    '{"es":"Dinos en To''Latino si sigue. Si nadie contesta antes del {hasta}, se cierra sola.","en":"Tell us in To''Latino if it goes on. If no one answers before {hasta}, it closes on its own."}', 'nunca', 'cliente'),
  ('insc_sigue_fin', 'tx', 'cit', false, '{"es":"Tu inscripción se cerró","en":"Your enrollment was closed"}',
    '{"es":"Nadie contestó si seguía y se cerró. No se cobró nada. Si sigue, inscríbete otra vez.","en":"No one said it was still going, so it was closed. Nothing was charged. If it goes on, enroll again."}', 'nunca', 'cliente')
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, title, body, sms_mode, app, biz_pref) values
  ('biz_insc_sigue', 'biz', null, false, '{"es":"¿Sigue la inscripción {num}?","en":"Is enrollment {num} still going?"}',
    '{"es":"Dinos si sigue. Si nadie contesta antes del {hasta}, se cierra sola y el cupo queda libre.","en":"Tell us if it goes on. If no one answers before {hasta}, it closes on its own and the spot opens up."}', 'nunca', 'negocio', 'citas'),
  ('biz_insc_sigue_fin', 'biz', null, false, '{"es":"Se cerró la inscripción {num}","en":"Enrollment {num} was closed"}',
    '{"es":"Nadie contestó si seguía. El cupo quedó libre.","en":"No one said it was still going. The spot is open again."}', 'nunca', 'negocio', 'citas'),
  -- Las de siempre no llevan nombre ni servicio; con una inscripción delicada (S-36) el negocio recibe la suya, que dice «solicitud».
  ('biz_inscn_sigue', 'biz', null, false, '{"es":"¿Sigue la solicitud {num}?","en":"Is request {num} still going?"}',
    '{"es":"Dinos si sigue. Si nadie contesta antes del {hasta}, se cierra sola y el cupo queda libre.","en":"Tell us if it goes on. If no one answers before {hasta}, it closes on its own and the spot opens up."}', 'nunca', 'negocio', 'citas'),
  ('biz_inscn_sigue_fin', 'biz', null, false, '{"es":"Se cerró la solicitud {num}","en":"Request {num} was closed"}',
    '{"es":"Nadie contestó si seguía. El cupo quedó libre.","en":"No one said it was still going. The spot is open again."}', 'nunca', 'negocio', 'citas')
on conflict (key) do nothing;

commit;
