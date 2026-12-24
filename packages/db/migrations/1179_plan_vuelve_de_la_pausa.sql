-- 1179 · 23 dic · Dinero. El plan del hogar que vuelve de su pausa se lo dice a la persona: su próxima visita, su próximo cobro y que lo parado no se cobra.
--
-- Y money_alerts admite served_unbilled: una mensualidad perdonada cuyo servicio sí se dio (el equipo de dinero decide). Se amplía desde la definición que tenga la base.
--
-- compatible: una plantilla y un tipo más en una lista cerrada (los de antes siguen valiendo); la app anterior no los usa. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('plan_vuelve', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "Tu plan vuelve de la pausa", "en": "Your plan is back from its pause"}',
   '{"es": "{plan}: tu próxima visita es el {dia} y el próximo cobro, el {cobro}. Los meses en pausa no se cobran.", "en": "{plan}: your next visit is on {dia} and the next charge is on {cobro}. The paused months are not charged."}')
on conflict (key) do nothing;

do $$
declare
  tipo_nuevo constant text := 'served_unbilled';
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
