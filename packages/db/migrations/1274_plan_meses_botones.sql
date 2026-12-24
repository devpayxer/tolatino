-- 24 dic (KG + JP, pieza 5; dinero) · Los botones de la persona y del negocio sobre el registro por mes (plan_months). El motor, en lib/plan-botones.ts y lib/planes.ts.
--   · plan_visita_clase: la visita que contó como hecha (details.cuenta) es 'dada' también cuando la persona la canceló tarde: su mes se cobra una vez, como con «No había nadie». Lo demás no cambia.
--   · plan_pagadas_sin_visita: en un plan con filas manda la fila: un mes 'paid', sin duda en su pago y sin ninguna visita por venir, dada o por marcar. Sin filas, la cuenta de siempre (0839).
--   · Avisos: plan_tarde (canceló tarde: se repone o cuenta), plan_pago_pasa (lo pagado pasa a otro mes), plan_no_repone y biz_plan_no_repone (no se pudo reponer: qué pasa con el dinero).
--   · Meses fijos: la primera vez que una visita de un plan se mueve, su fecha original queda en details.dia0 (el tope de 60 días se cuenta desde ella, la mueva quien la mueva); la que repone a otra
--     lleva details.fija: su día se cambia en la hoja del plan, con ese tope.
-- Prueba: pruebas/e2e/plan-meses-botones.cjs. Guardián planUnMesUnPago.
-- compatible: ninguna visita cancelada lleva hoy 'cuenta' y ningún plan de antes tiene filas: las dos funciones contestan lo mismo. Repetible. Nada se borra.
-- Vuelta atrás: volver a correr plan_visita_clase de 1270 y plan_pagadas_sin_visita de 0839; las plantillas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function plan_visita_clase(p_st text, p_sd text, p_det jsonb, p_dia date, p_hoy date) returns text language sql immutable as $$
  select case when p_det ? 'repuestaPor' then 'fuera'
              when p_st = 'cancelled' and p_det ? 'cuenta' then 'dada'
              when p_st = 'done' and p_sd = 'noshow' and not (p_det ? 'cuenta') then 'perdida'
              when p_st = 'done' or (p_st = 'confirmed' and coalesce(p_sd, '') <> '') then 'dada'
              when p_st in ('pending', 'confirmed', 'change_proposed') then case when p_dia >= p_hoy then 'viva' else 'sin_marcar' end
              else 'fuera' end
$$;

create or replace function plan_pagadas_sin_visita(p_plan bigint) returns table (op bigint, numero text) language sql stable security definer set search_path = public, pg_temp as $$
  select acceso_exigir_ve_todo('plan_pagadas_sin_visita');
  with s as (select s.id, s.operation_id, o.number, c.timezone as tz, exists (select 1 from plan_months m where m.plan_id = s.id) as filas
               from plan_subscriptions s join operations o on o.id = s.operation_id join cities c on c.id = s.city_id where s.id = p_plan and s.visit_months is null),
  pg as (
    select date_trunc('month', coalesce((q.detail->>'next')::date, (p.captured_at at time zone s.tz)::date)::timestamp)::date as mes
      from s join payments p on p.operation_id = s.operation_id and p.kind = 'plan' and p.status in ('captured', 'partially_refunded') and p.amount_cents > p.refunded_cents
      left join offsession_charges q on q.kind = 'plan' and q.ref_id = s.id::text and q.stripe_pi = p.stripe_payment_intent
     where not s.filas
       and not exists (select 1 from money_alerts a where a.kind = 'offsession_unapplied' and a.subject_id = q.idem_key)
       and not exists (select 1 from refunds r where r.payment_id = p.id and r.status = 'pending')
       and not exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review', 'lost', 'accepted'))),
  vs as (
    select v.id, v.number, v.status, v.cancel_reason, v.scheduled_at, v.details,
           date_trunc('month', coalesce((v.details->>'reponeDe')::date, (v.scheduled_at at time zone s.tz)::date)::timestamp)::date as mes
      from s join operations v on v.kind = 'appointment' and v.details->>'plan' = s.number),
  viejas as (
    select x.id, x.number from vs x
     where x.status = 'cancelled' and x.cancel_reason = 'plan' and not x.details ? 'repuestaPor' and x.mes in (select mes from pg)
       and not exists (select 1 from vs y where y.mes = x.mes and y.status in ('pending', 'confirmed', 'change_proposed', 'done', 'expired'))
     order by x.scheduled_at desc
     limit greatest(0, (select count(*) from pg) - (select count(*) from vs where status in ('pending', 'confirmed', 'change_proposed', 'done', 'expired') and not details ? 'repuestaPor'))),
  filas as (
    select u.id, u.number from s join plan_months m on s.filas and m.plan_id = s.id and m.state = 'paid' and plan_pago_en_duda(m.payment_id) is null
      cross join lateral (select v.id, v.number, v.status from operations v where v.kind = 'appointment' and v.details->>'plan' = s.number and plan_mes_de_visita(v.details, v.scheduled_at, s.tz) = m.month
                           order by v.id desc limit 1) u
     where u.status = 'cancelled' and not exists (select 1 from operations y where y.kind = 'appointment' and y.details->>'plan' = s.number and plan_mes_de_visita(y.details, y.scheduled_at, s.tz) = m.month
             and plan_visita_clase(y.status, y.status_detail, y.details, (y.scheduled_at at time zone s.tz)::date, (now() at time zone s.tz)::date) in ('viva', 'dada', 'sin_marcar')))
  select id, number from viejas union all select id, number from filas
$$;
revoke execute on function plan_pagadas_sin_visita(bigint) from public;
grant execute on function plan_pagadas_sin_visita(bigint) to tolatino_app;

create or replace function plan_visita_dia0() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if not new.details ? 'dia0' then
    new.details := new.details || jsonb_build_object('dia0', (select (old.scheduled_at at time zone c.timezone)::date::text from cities c where c.id = new.city_id));
  end if;
  return new;
end $$;
drop trigger if exists plan_visita_dia0 on operations;
create trigger plan_visita_dia0 before update of scheduled_at on operations for each row
  when (new.kind = 'appointment' and new.details ? 'plan' and old.scheduled_at is distinct from new.scheduled_at) execute function plan_visita_dia0();
update operations v set details = v.details || '{"fija": true}' from plan_subscriptions s join operations o on o.id = s.operation_id
 where s.visit_months is not null and v.kind = 'appointment' and v.details->>'plan' = o.number and v.details ? 'repone' and v.status in ('pending', 'confirmed', 'change_proposed') and not v.details ? 'fija';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('plan_tarde', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Cancelaste tarde tu visita","en":"You cancelled your visit late"}',
    '{"es":"Cancelaste tarde la visita del {dia} de tu plan con {negocio}. {sigue}","en":"You cancelled your plan visit on {dia} with {negocio} late. {sigue}"}'),
  ('plan_pago_pasa', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Tu pago pasa a otra visita","en":"Your payment moves to another visit"}',
    '{"es":"Lo que ya pagaste de {plan} pasa a la visita del {dia}. Esa no se cobra otra vez.","en":"What you already paid for {plan} moves to the visit on {dia}. That one is not charged again."}'),
  ('plan_no_repone', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Una visita de tu plan no se da","en":"A plan visit will not happen"}',
    '{"es":"La visita del {dia} de tu plan con {negocio} no se da y no se pudo poner otra fecha. {sigue}","en":"Your plan visit on {dia} with {negocio} will not happen and no other date could be set. {sigue}"}'),
  ('biz_plan_no_repone', 'tx', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Una visita de un plan no se repone","en":"A plan visit is not made up"}',
    '{"es":"La visita del {dia} del plan de {cliente} no se da y no se pudo poner otra fecha. {sigue}","en":"The {dia} visit for the {cliente} plan will not happen and no other date could be set. {sigue}"}')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
