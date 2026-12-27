-- 1278 · 24 dic · KG + JP, pieza 6 (HGR-18): el recibo del cobro de un plan de cada mes dice que se cobra el día de cada visita y la fecha del próximo cobro ({sigue}).
-- Plantilla nueva: plan_cobro se queda como está (la app anterior la usa y no manda {sigue}; la siguen usando los planes de meses fijos).
-- compatible: solo una plantilla nueva. Repetible. Vuelta atrás: puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('plan_recibo', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es": "Cobro de tu plan", "en": "Plan charge"}',
   '{"es": "{plan}: se cobraron {monto} en tu tarjeta. {sigue}", "en": "{plan}: {monto} was charged to your card. {sigue}"}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
