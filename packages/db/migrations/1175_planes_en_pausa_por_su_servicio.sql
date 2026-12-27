-- 1175 · 23 dic · S-46 y POR-2 (planes del Hogar).
--   · plan_subscriptions.pause_reason admite 'servicio': el plan espera a su servicio (lib/partes-vivas.ts › frenarPlan). Se borra sola al salir de la pausa (0556).
--   · plan_subs_parado_servicio_idx, plan_subs_por_servicio_idx e items_ocultos_idx: el barrido encuentra por índice los planes que se paran y los que siguen.
--   · Avisos: plan_sin_servicio y biz_plan_sin_servicio (la pausa); plan_sin_tarjeta y biz_plan_sin_tarjeta (la tarjeta del plan ya no está guardada: no es un
--     «no» del banco); biz_pro_sin_tarjeta (quien pagaba Pro lo soltó).
--
-- compatible: la app anterior no escribe 'servicio'. Vuelta atrás: puede quedarse. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table plan_subscriptions drop constraint if exists plan_subscriptions_pause_reason;
alter table plan_subscriptions add constraint plan_subscriptions_pause_reason check (pause_reason in ('negocio', 'cuenta', 'servicio')) not valid;
alter table plan_subscriptions validate constraint plan_subscriptions_pause_reason;

create index if not exists plan_subs_parado_servicio_idx on plan_subscriptions (item_id) where status = 'paused' and pause_reason = 'servicio';
create index if not exists plan_subs_por_servicio_idx on plan_subscriptions (item_id) where status = 'active';
create index if not exists items_ocultos_idx on items (id) where status = 'hidden';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('plan_sin_servicio', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu plan está en pausa","en":"Your plan is paused"}',
    '{"es":"El servicio de {plan} con {negocio} no está disponible por ahora: no se te cobra nada y no hay visitas. Si ya pagaste una visita que no se dio, la revisa To''Latino. Te avisamos si tu plan sigue.","en":"The {plan} service with {negocio} is not available right now: you are not charged and there are no visits. If you already paid for a visit that did not happen, To''Latino reviews it. We will let you know if your plan continues."}'),
  ('biz_plan_sin_servicio', 'tx', null, false, 'nunca', true, false, 'negocio', null, '{"es":"Un plan quedó en pausa","en":"A plan was paused"}',
    '{"es":"El plan de {cliente} ({plan}) está en pausa porque ese servicio no se muestra en tu página: no se cobra y no hay visitas. Sigue solo cuando el servicio vuelva a mostrarse.","en":"The plan for {cliente} ({plan}) is paused because that service is not shown on your page: it is not charged and there are no visits. It continues by itself once the service is shown again."}'),
  ('plan_sin_tarjeta', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Cambia la tarjeta de tu plan","en":"Change your plan card"}',
    '{"es":"La tarjeta de {plan} ya no está guardada: no se cobró nada. {sigue}","en":"The card for {plan} is no longer saved: nothing was charged. {sigue}"}'),
  ('biz_plan_sin_tarjeta', 'tx', null, false, 'nunca', true, false, 'negocio', null, '{"es":"El cobro de un plan espera","en":"A plan charge is waiting"}',
    '{"es":"El cobro de este mes del plan de {cliente} ({plan}) no se hizo: le pedimos que elija otra tarjeta. No tienes que hacer nada.","en":"This month''s charge for the {cliente} plan ({plan}) was not made: we asked them to choose another card. You do not need to do anything."}'),
  ('biz_pro_sin_tarjeta', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Tu Pro se quedó sin tarjeta","en":"Your Pro has no card"}',
    '{"es":"Quien pagaba Pro de {negocio} dejó de pagarlo. Elige otra tarjeta en Cobros y plan para que tu página no pase a Free.","en":"The person paying {negocio} Pro stopped paying for it. Choose another card in Payouts and plan so your page does not switch to Free."}')
on conflict (key) do nothing;
commit;
