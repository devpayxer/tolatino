-- 1430 · 27 dic (HGR-62). «Listo» de una visita por la que el cliente no paga nada: la de un plan, la que vuelve por garantía y la gratis. El aviso no dice «antes de pagar».
--
-- compatible: tres plantillas nuevas; la app anterior no las usa. Sola: no depende de otra migración ni del orden. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('cita_listo_plan', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "Listo", "en": "Ready"}',
   '{"es": "{negocio} terminó la visita de tu plan. Revisa el trabajo y confírmalo: la cubre tu plan.", "en": "{negocio} finished your plan visit. Check the work and confirm it: your plan covers it."}'),
  ('cita_listo_gratis', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "Listo", "en": "Ready"}',
   '{"es": "{negocio} terminó la visita. Revisa el trabajo y confírmalo: no le pagas nada al negocio.", "en": "{negocio} finished the visit. Check the work and confirm it: you pay the business nothing."}'),
  ('cita_listo_dom_gratis', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "Servicio terminado", "en": "Service done"}',
   '{"es": "{negocio} terminó el servicio a tu carro. Revisa el trabajo y confírmalo: no le pagas nada al negocio.", "en": "{negocio} finished the service on your car. Check the work and confirm it: you pay the business nothing."}')
on conflict (key) do nothing;

commit;
