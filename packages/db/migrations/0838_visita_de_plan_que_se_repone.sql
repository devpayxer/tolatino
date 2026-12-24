-- 0838 · 24 dic (S-88, decisión KA). La visita de un plan mensual que no se dio dice qué pasa con ella: la fecha de la que la repone, que cuenta como hecha, o que no se pudo reponer sola.
--
-- Y money_alerts admite plan_visit_lost: una visita ya pagada que no se pudo reponer (el equipo de dinero decide). Se amplía desde la definición que tenga la base.
--
-- compatible: plantillas nuevas y un tipo más en una lista cerrada (los de antes siguen valiendo); la app anterior no los usa. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('plan_nadie_repone', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "No había nadie en casa", "en": "Nobody was home"}',
   '{"es": "{negocio} llegó y no pudo entrar. Tu plan repone esta visita sin costo: {nueva}. Puedes cambiar la hora. Otra vez este mes cuenta como hecha.", "en": "{negocio} arrived and could not get in. Your plan makes up this visit at no cost: {nueva}. You can change the time. Another time this month counts as done."}'),
  ('plan_nadie_cuenta', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "No había nadie en casa", "en": "Nobody was home"}',
   '{"es": "{negocio} llegó y no pudo entrar. Ya se repuso una visita este mes, así que esta cuenta como hecha. Si sí estabas, dilo en la visita.", "en": "{negocio} arrived and could not get in. One visit was already made up this month, so this one counts as done. If you were home, say so on the visit."}'),
  ('plan_nadie_sin', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "No había nadie en casa", "en": "Nobody was home"}',
   '{"es": "{negocio} llegó y no pudo entrar. No pudimos poner otra fecha sola: nuestro equipo lo revisa. También puedes pedir ayuda en la visita.", "en": "{negocio} arrived and could not get in. We could not set a new date automatically: our team is reviewing it. You can also ask for help on the visit."}'),
  ('plan_cx_repone', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', null, '{"es": "Cambió la fecha de tu visita", "en": "Your visit has a new date"}',
   '{"es": "{negocio} canceló la visita del {dia} de tu plan. La nueva es el {nueva}, sin costo. Puedes cambiar la hora.{dinero}", "en": "{negocio} cancelled your plan visit on {dia}. The new one is {nueva}, at no cost. You can change the time.{dinero}"}'),
  ('plan_cx_sin', 'tx', 'cit', true, 'sin_push', true, false, 'cliente', null, '{"es": "Visita de tu plan cancelada", "en": "Plan visit cancelled"}',
   '{"es": "{negocio} canceló la visita del {dia} de tu plan. No pudimos poner otra fecha sola: nuestro equipo lo revisa.{dinero}", "en": "{negocio} cancelled your plan visit on {dia}. We could not set a new date automatically: our team is reviewing it.{dinero}"}')
on conflict (key) do nothing;

do $$
declare
  tipo_nuevo constant text := 'plan_visit_lost';
  de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'money_alerts'::regclass and conname = 'money_alerts_kind_check';
  if position(quote_literal(tipo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(tipo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(tipo_nuevo) in ampliada) = 0 then raise exception 'money_alerts_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table money_alerts drop constraint money_alerts_kind_check;
  execute format('alter table money_alerts add constraint %I %s not valid', 'money_alerts_kind_check', ampliada);
  alter table money_alerts validate constraint money_alerts_kind_check;
end $$;

commit;
