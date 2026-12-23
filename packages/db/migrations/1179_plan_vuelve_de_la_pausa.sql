-- 1179 · 23 dic · Dinero. El plan del hogar que vuelve de su pausa se lo dice a la persona: su próxima visita, su próximo cobro y que lo parado no se cobra.
--
-- compatible: solo añade una plantilla de aviso; la app anterior no la usa. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('plan_vuelve', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "Tu plan vuelve de la pausa", "en": "Your plan is back from its pause"}',
   '{"es": "{plan}: tu próxima visita es el {dia} y el próximo cobro, el {cobro}. Los meses en pausa no se cobran.", "en": "{plan}: your next visit is on {dia} and the next charge is on {cobro}. The paused months are not charged."}')
on conflict (key) do nothing;

commit;
