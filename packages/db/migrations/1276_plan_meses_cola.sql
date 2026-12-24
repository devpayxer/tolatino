-- 1276 · 24 dic · Dinero (KG + JP, pieza 6a). La cola «plan» del Super Admin: quién la ve, su plazo y los dos avisos con lo que se decidió.
--   Las filas ya nacían (1272, queue_items 'plan' · 'plan_month') y su rama de caso_partes también. Los roles, los de «Disputas con el banco»; decidir pide además tx:aprobar (el servidor).
-- compatible: solo suma filas; la app anterior no lee esta cola ni estas plantillas. Vuelta atrás: pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into queue_roles (queue, role, allowed) select 'plan', r.key, r.key = any ('{admin,finanzas,lectura}'::text[]) from staff_roles r on conflict (queue, role) do nothing;

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('cola_sla_plan', 1, 240, 48, '{"es":"horas","en":"hours"}', 'colas', '{"es":"Plazo · Meses de planes (plan)","en":"Deadline · Plan months (plan)"}', null, 1137)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('plan_mes_decidido', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Revisamos un mes de tu plan","en":"We reviewed a month of your plan"}',
    '{"es":"{plan}, {mes}: {sigue}","en":"{plan}, {mes}: {sigue}"}'),
  ('biz_plan_mes_decidido', 'tx', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Revisamos un mes de un plan","en":"We reviewed a plan month"}',
    '{"es":"Plan de {cliente} ({plan}), {mes}: {sigue}","en":"{cliente} plan ({plan}), {mes}: {sigue}"}')
on conflict (key) do nothing;
commit;
