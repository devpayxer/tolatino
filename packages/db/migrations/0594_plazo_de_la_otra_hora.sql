-- 0594 · 23 dic · Hogar H-1b, pieza 5 (docs/diseno/plan/hogar-1b.md) · Cuánto tiene el cliente para contestar cuando el negocio le propone otra hora.
--   · cita_prop_h: las horas, una sola cuenta para la solicitud nueva contestada con «Otra hora» (antes, 2 h fijas) y para la cita ya confirmada (antes, el plazo del negocio).
--     Se copia al proponer (change_proposals.respond_by): cambiarla no toca lo ya propuesto. Nunca pasa de la hora propuesta ni, en la confirmada, de la hora de la cita.
--   · cita_alt y sal_cita_alt decían «2 h» escrito: ahora {hasta}, la hora límite con su día. Solo si el texto sigue como venía.
--   · cita_prop_ret y sal_cita_prop_ret: el negocio retiró la hora que propuso. El de Doctores es neutro.
-- El motor: apps/web/lib/citas-salidas.ts (abrirPropuesta) y citas-negocio.ts (retirarHora).
--
-- compatible: una clave y dos avisos nuevos, que la app anterior no lee, y dos textos. Mientras corre la app anterior (el minuto del cambio), su «Otra hora» saldría con la llave {hasta}
-- escrita: por eso el texto la lleva al final, después de lo que hay que saber. Vuelta atrás: los dos textos se editan en Super Admin › Notificaciones. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('cita_prop_h', 2, 72, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Citas · cuánto tiene el cliente para contestar otra hora","en":"Bookings · how long the client has to answer another time"}',
    '{"es":"Horas que tiene el cliente cuando el negocio le propone otra hora. Vence antes si llega la hora propuesta o la hora de su cita. Lo ya propuesto conserva su plazo.","en":"Hours the client has when the business proposes another time. It expires earlier if the proposed time or the booking time comes first. Proposals already sent keep their deadline."}', 71)
on conflict (key) do nothing;

update notif_templates set body = '{"es":"{negocio} no puede a las {hora}. Te propone {alt}. Si no contestas, no hay cita. Tienes hasta las {hasta}.","en":"{negocio} cannot do {hora}. They propose {alt}. If you do not reply, there is no booking. You have until {hasta}."}'
 where key = 'cita_alt' and body->>'es' = '{negocio} no puede a las {hora}. Te propone {alt}. Tienes 2 h para aceptar.' and body->>'en' = '{negocio} cannot do {hora}. They propose {alt}. You have 2 h to accept.';
update notif_templates set body = '{"es":"Te proponen otra hora para tu cita. Contesta en la app; si no, no hay cita. Tienes hasta las {hasta}.","en":"Another time was proposed for your visit. Reply in the app; otherwise there is no visit. You have until {hasta}."}'
 where key = 'sal_cita_alt' and body->>'es' = 'Te proponen otra hora para tu cita. Tienes 2 h para aceptar en la app.' and body->>'en' = 'Another time was proposed for your visit. You have 2 h to accept in the app.';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('cita_prop_ret', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu cita sigue a su hora","en":"Your booking keeps its time"}',
    '{"es":"{negocio} retiró la otra hora que te propuso. Tu cita sigue el {dia} a las {hora}. No tienes que contestar nada.","en":"{negocio} withdrew the other time it proposed. Your booking stays on {dia} at {hora}. You do not need to reply."}'),
  ('sal_cita_prop_ret', 'tx', 'cit', true, 'sin_push', true, true, 'cliente', false, null, '{"es":"Tu cita sigue a su hora","en":"Your appointment keeps its time"}',
    '{"es":"Retiraron la otra hora que te propusieron. Tu cita sigue el {dia} a las {hora}.","en":"The other time you were offered was withdrawn. Your appointment stays on {dia} at {hora}."}')
on conflict (key) do nothing;
commit;
