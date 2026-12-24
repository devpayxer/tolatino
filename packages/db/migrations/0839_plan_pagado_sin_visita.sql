-- 0839 · 24 dic (S-88, dinero). Lo pagado de un plan del Hogar nunca queda sin visita y sin que nadie lo sepa.
--   · plan_pagadas_sin_visita(plan): en un plan de cada mes, las visitas que la persona quitó (saltar, pausar o cancelar) en un mes que ya estaba cobrado, si hay más cobros en pie que visitas
--     dadas, contadas o por venir. No cuentan un cobro devuelto, con su devolución en camino, con disputa o que llegó sin aplicarse. Solo lee.
--   · Los planes ya cancelados que están así dejan su alerta al equipo de dinero (plan_visit_lost, una por visita). Desde hoy, «Cancelar el plan» la deja en su misma transacción (lib/planes.ts).
--   · plan_pausa_pagada: el aviso de la pausa cuando la próxima visita ya está pagada y sigue en pie.
-- compatible: una función que solo lee, una plantilla y alertas nuevas de un tipo que ya existe (0838). Repetible: ninguna alerta se repite. Nada se borra. Vuelta atrás: puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function plan_pagadas_sin_visita(p_plan bigint) returns table (op bigint, numero text) language sql stable set search_path = public, pg_temp as $$
  with s as (select s.id, s.operation_id, o.number, c.timezone as tz from plan_subscriptions s join operations o on o.id = s.operation_id join cities c on c.id = s.city_id where s.id = p_plan and s.visit_months is null),
  pg as (
    select date_trunc('month', coalesce((q.detail->>'next')::date, (p.captured_at at time zone s.tz)::date)::timestamp)::date as mes
      from s join payments p on p.operation_id = s.operation_id and p.kind = 'plan' and p.status in ('captured', 'partially_refunded') and p.amount_cents > p.refunded_cents
      left join offsession_charges q on q.kind = 'plan' and q.ref_id = s.id::text and q.stripe_pi = p.stripe_payment_intent
     where not exists (select 1 from money_alerts a where a.kind = 'offsession_unapplied' and a.subject_id = q.idem_key)
       and not exists (select 1 from refunds r where r.payment_id = p.id and r.status = 'pending')
       and not exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review', 'lost', 'accepted'))),
  vs as (
    select v.id, v.number, v.status, v.cancel_reason, v.scheduled_at, v.details,
           date_trunc('month', coalesce((v.details->>'reponeDe')::date, (v.scheduled_at at time zone s.tz)::date)::timestamp)::date as mes
      from s join operations v on v.kind = 'appointment' and v.details->>'plan' = s.number)
  select x.id, x.number from vs x
   where x.status = 'cancelled' and x.cancel_reason = 'plan' and not x.details ? 'repuestaPor' and x.mes in (select mes from pg)
     and not exists (select 1 from vs y where y.mes = x.mes and y.status in ('pending', 'confirmed', 'change_proposed', 'done', 'expired'))
   order by x.scheduled_at desc
   limit greatest(0, (select count(*) from pg) - (select count(*) from vs where status in ('pending', 'confirmed', 'change_proposed', 'done', 'expired') and not details ? 'repuestaPor'))
$$;
comment on function plan_pagadas_sin_visita(bigint) is 'Visitas que la persona quitó de un plan de cada mes en un mes ya cobrado, cuando sobran cobros sobre visitas (S-88). Solo lee.';
-- Con los permisos de su dueño: los pagos, las devoluciones y las disputas tienen acceso por fila, y quien cancela solo ve lo suyo. Solo la app la ejecuta, con el plan ya comprobado.
alter function plan_pagadas_sin_visita(bigint) security definer set search_path = public, pg_temp;
revoke execute on function plan_pagadas_sin_visita(bigint) from public;
grant execute on function plan_pagadas_sin_visita(bigint) to tolatino_app;

insert into money_alerts (kind, subject_id, business_id, city_id, amount_cents, detail)
select 'plan_visit_lost', 'visita:' || x.op, s.business_id, s.city_id, s.price_cents, jsonb_build_object(
         'es', 'La visita ' || x.numero || ' del plan ' || o.number || ' de ' || b.name || ' estaba pagada, la persona la quitó y canceló el plan. Mira si se devuelve o se acuerda otra fecha.',
         'en', 'Visit ' || x.numero || ' of plan ' || o.number || ' from ' || b.name || ' was paid for, the customer removed it and cancelled the plan. Decide whether to refund it or agree on another date.')
  from plan_subscriptions s join operations o on o.id = s.operation_id join businesses b on b.id = s.business_id cross join lateral plan_pagadas_sin_visita(s.id) x
 where s.status = 'cancelled'
on conflict (kind, subject_id) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('plan_pausa_pagada', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es": "Plan en pausa", "en": "Plan paused"}',
   '{"es": "Tu visita del {visita} ya está pagada y sigue en pie. Después, {plan} vuelve el {dia}: mientras, no se cobra ni hay visita.", "en": "Your visit on {visita} is already paid for and still stands. After that, {plan} resumes on {dia}: until then, no charge or visit."}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
