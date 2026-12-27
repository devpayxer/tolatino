-- 1430 · 27 dic (HGR-62). «Listo» de la visita de un plan: la cubre el plan, así que el aviso no dice «antes de pagar».
--
-- compatible: una plantilla nueva; la app anterior no la usa. Sola: no depende de otra migración ni del orden. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('cita_listo_plan', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "Listo", "en": "Ready"}',
   '{"es": "{negocio} terminó la visita de tu plan. Revisa el trabajo y confírmalo: la cubre tu plan.", "en": "{negocio} finished your plan visit. Check the work and confirm it: your plan covers it."}')
on conflict (key) do nothing;

commit;
