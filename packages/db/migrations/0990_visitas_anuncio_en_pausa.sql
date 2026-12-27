-- 0990 · 23 dic · S-40 · Los avisos de una visita cuando To'Latino oculta o pausa el anuncio (propiedad o carro).
--   · vis_pausa y vis_sigue: al cliente, cuando su visita queda en espera y cuando sigue en pie. La cancelada usa vis_vendido, que ya existe.
--   · biz_vis_retiradas, biz_vis_pausa y biz_vis_sigue: al negocio, uno por anuncio, con cuántas solicitudes. Ninguno dice por qué: el motivo está en su panel.
-- El motor: apps/web/lib/visitas-inm.ts (retirarAnuncio, pausarVisitas, seguirVisitas, avisarPausas).
--
-- compatible: cinco avisos nuevos que la app anterior no manda. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('vis_pausa', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu solicitud está en espera","en":"Your request is on hold"}', '{"es":"Estamos revisando «{item}». Tu solicitud {num} para el {cuando} queda en espera: no vayas hasta que te avisemos. No se cobró nada.","en":"We are reviewing “{item}”. Your request {num} for {cuando} is on hold: do not go until we let you know. Nothing was charged."}'),
  ('vis_sigue', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', false, null, '{"es":"Tu solicitud sigue en pie","en":"Your request is back on"}', '{"es":"«{item}» vuelve a estar disponible. Tu solicitud {num} para el {cuando} sigue en pie.{dir}","en":"“{item}” is available again. Your request {num} for {cuando} is back on.{dir}"}'),
  ('biz_vis_retiradas', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Solicitudes canceladas","en":"Requests cancelled"}', '{"es":"«{item}» ya no se ve en la app. Solicitudes canceladas: {n}. Ya avisamos a las personas. El motivo está en tu panel.","en":"“{item}” no longer shows in the app. Requests cancelled: {n}. We already told the people. The reason is in your dashboard."}'),
  ('biz_vis_pausa', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Solicitudes en espera","en":"Requests on hold"}', '{"es":"«{item}» está en pausa mientras lo revisamos. Solicitudes en espera: {n}. No las atiendas hasta que te avisemos. El motivo está en tu panel.","en":"“{item}” is paused while we review it. Requests on hold: {n}. Do not attend them until we let you know. The reason is in your dashboard."}'),
  ('biz_vis_sigue', 'biz', null, true, 'sin_push', true, false, 'negocio', false, 'citas', '{"es":"Tus solicitudes siguen en pie","en":"Your requests are back on"}', '{"es":"«{item}» se ve otra vez. Solicitudes que siguen en pie: {n}. Ya avisamos a las personas.","en":"“{item}” shows again. Requests back on: {n}. We already told the people."}')
on conflict (key) do nothing;
commit;
