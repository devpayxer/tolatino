-- 0701 · 23 dic (decisiones DE y EB, «lo vivo», subida 2) · Los avisos y el plazo de lo que se cierra solo cuando una de las partes ya no está.
--   · cierre_cliente, sal_cierre: al cliente, que lo que pidió se canceló y qué pasó con su dinero. biz_cierre, biz_sal_cierre: al negocio, que una solicitud se canceló. Ninguno dice
--     por qué; los de Doctores y lo reservado, neutros.
--   · biz_plan_sin_marcar: al negocio, que una visita pagada de un plan quedó sin marcar y hasta cuándo puede marcarla. plan_visita_dev y biz_plan_visita_dev: que no se marcó y volvió lo pagado.
--   · plan_sinhecha_h (Configuración › Negocios, 48): esas horas.
-- compatible: solo filas nuevas que la app anterior no lee. Vuelta atrás: pueden quedarse. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('plan_sinhecha_h', 12, 336, 48, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Planes · plazo para marcar una visita pagada","en":"Plans · time to mark a paid visit"}',
    '{"es":"Horas que tiene un negocio que ya no da servicio, desde que se le avisa, para marcar como hecha una visita pagada de un plan. Si no la marca, al cliente le vuelve lo pagado de ese mes.","en":"Hours a business that no longer gives service has, from the notice, to mark a paid plan visit as done. If it does not, the customer gets back what they paid for that month."}', 71)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('cierre_cliente', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Se canceló lo que pediste","en":"Your request was cancelled"}',
    '{"es":"{negocio} no está dando servicio por ahora y no llegó a confirmar: {cosa} {numero} se canceló. {dinero}","en":"{negocio} is not giving service right now and had not confirmed: {cosa} {numero} was cancelled. {dinero}"}'),
  ('sal_cierre', 'tx', null, false, 'nunca', true, true, 'cliente', null, '{"es":"Se canceló una solicitud","en":"A request was cancelled"}',
    '{"es":"Una solicitud tuya no llegó a confirmarse y se canceló. Mira los detalles en la app.","en":"One of your requests was not confirmed and was cancelled. See the details in the app."}'),
  ('biz_cierre', 'biz', null, false, 'nunca', true, false, 'negocio', null, '{"es":"Se canceló una solicitud","en":"A request was cancelled"}',
    '{"es":"{cosa} {numero} se canceló: ese cliente ya no está disponible. No tienes que hacer nada.","en":"{cosa} {numero} was cancelled: that customer is no longer available. You do not need to do anything."}'),
  ('biz_sal_cierre', 'biz', null, false, 'nunca', true, true, 'negocio', null, '{"es":"Se canceló una solicitud","en":"A request was cancelled"}',
    '{"es":"Una solicitud que tenías por contestar se canceló. No tienes que hacer nada.","en":"A request you had to answer was cancelled. You do not need to do anything."}'),
  ('biz_plan_sin_marcar', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Marca la visita del plan","en":"Mark the plan visit"}',
    '{"es":"La visita {cita} del plan {plan} ({dia}) ya pasó y no está marcada. Si la hiciste, márcala: tienes {horas} horas. Si no, al cliente le vuelve lo que pagó ese mes.","en":"Visit {cita} of plan {plan} ({dia}) has passed and is not marked. If you did it, mark it: you have {horas} hours. Otherwise the customer gets back what they paid for that month."}'),
  ('plan_visita_dev', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Tu visita no se dio","en":"Your visit did not happen"}',
    '{"es":"{negocio} no marcó como hecha la visita de {plan} del {dia}. {dinero}","en":"{negocio} did not mark the {plan} visit of {dia} as done. {dinero}"}'),
  ('biz_plan_visita_dev', 'biz', null, false, 'nunca', true, false, 'negocio', null, '{"es":"La visita del plan se cerró sin marcar","en":"The plan visit was closed unmarked"}',
    '{"es":"Nadie marcó como hecha la visita {cita} del plan {plan} ({dia}): se cerró.{dinero}","en":"Nobody marked visit {cita} of plan {plan} ({dia}) as done: it was closed.{dinero}"}')
on conflict (key) do nothing;
commit;
