-- 1271 · 24 dic · Dinero (KG + JP, pieza 2 de 6). «¿Está pagada esta visita del plan?» sale de la fila de su mes (plan_months, 1270) cuando ese mes la tiene; si no, de la señal de siempre.
--   · plan_mes_pagado(plan, mes): LA respuesta. Verdadero, falso o nulo (ese mes no tiene fila: decide la señal de antes). La usan la base y la app (lib/plan-meses.ts › estaPagada,
--     lib/partes-vivas.ts › frenarPlan, lib/planes.ts).
--   · operations_partes (0555): la visita de un mes pagado nace siempre, como antes; la de un mes 'open' de un plan activo nace con el negocio oculto o en borrador, si el negocio no se fue y
--     la cuenta de la persona no se está borrando. Los demás estados ('review', 'moved', 'skipped', 'refunded') no abren la excepción.
--   · operacion_en_curso (0556): el plan sigue vivo mientras le quede una visita pagada, también la que repone a otra y cae en otro mes.
-- Lo demás de las dos funciones no cambia. Prueba: pruebas/e2e/plan-meses-pagada.cjs. Guardianes planUnMesUnPago y parteQueSeVa.
-- compatible: hoy ningún plan tiene filas, y sin filas las dos funciones contestan lo mismo que antes; la app anterior no nota nada. Repetible. Nada se borra.
-- Vuelta atrás: volver a correr las dos definiciones de 0555 y 0556 y después drop function plan_mes_pagado(bigint, date) (la app nueva la necesita).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function plan_mes_pagado(p_plan bigint, p_mes date) returns boolean language sql stable set search_path = public, pg_temp as $$
  select m.state = 'paid' from plan_months m where m.plan_id = p_plan and m.month = p_mes
$$;

create or replace function operations_partes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  det jsonb := coalesce(new.details, '{}'::jsonb);
  de_su_gente boolean := new.kind = 'shipment' or (new.kind = 'tickets' and det->>'comp' = 'true' and new.total_cents = 0 and new.pay_mode = 'none');
begin
  if not coalesce((select f.enabled from feature_flags f where f.key = 'operaciones.partes_vivas'), false) then return new; end if;
  if tg_op = 'INSERT' and new.total_cents = 0 then
    -- La visita de un plan, del mismo plan, negocio y persona: la que ya pagó (la fila de su mes o, sin fila, antes de su próximo cobro); o la de un mes abierto
    -- de un plan activo, si nadie se fue.
    if new.kind = 'appointment' and exists (
      select 1 from operations p join plan_subscriptions s on s.operation_id = p.id join cities c on c.id = s.city_id
        cross join lateral (select plan_mes_de_visita(det, new.scheduled_at, c.timezone) as mes) x
       where p.number = det->>'plan' and p.kind = 'plan' and p.business_id = new.business_id and p.user_id = new.user_id
         and (coalesce(plan_mes_pagado(s.id, x.mes), s.charges_ok > 0 and (new.scheduled_at at time zone c.timezone)::date < s.next_charge_on)
           or (s.status = 'active' and not negocio_se_fue(new.business_id) and persona_recibe(new.user_id)
             and exists (select 1 from plan_months m where m.plan_id = s.id and m.month = x.mes and m.state = 'open')))) then return new; end if;
    -- La reposición sin costo de un pedido suyo en ese negocio.
    if new.kind = 'order' and new.pay_mode = 'none' and exists (
      select 1 from operations o where o.number = det->>'repone' and o.kind = 'order' and o.business_id = new.business_id and o.user_id = new.user_id
         and o.confirmed_at is not null) then return new; end if;
  end if;
  if not negocio_recibe(new.business_id) then raise exception 'parte_fuera:negocio' using hint = 'parte_fuera'; end if;
  if not de_su_gente and not persona_recibe(new.user_id) then raise exception 'parte_fuera:persona' using hint = 'parte_fuera'; end if;
  return new;
end $$;

create or replace function operacion_en_curso(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select case
      -- Sin contestar: hasta su plazo para contestar.
      when o.confirmed_at is null and o.status in ('pending', 'change_proposed') then coalesce(o.respond_by > now(), false)
      when o.status not in ('confirmed', 'change_proposed') then false
      -- El plan del Hogar: mientras le quede una visita pagada (la próxima; o, con filas por mes, cualquiera que siga en pie).
      when o.kind = 'plan' then exists (select 1 from plan_subscriptions s join cities c on c.id = s.city_id where s.operation_id = o.id and s.status <> 'cancelled'
                                           and ((s.next_visit_on >= (now() - interval '1 day')::date
                                                 and coalesce(plan_mes_pagado(s.id, date_trunc('month', s.next_visit_on::timestamp)::date), s.charges_ok > 0 and s.next_visit_on < s.next_charge_on))
                                             or (exists (select 1 from plan_months m where m.plan_id = s.id and m.state = 'paid')
                                                 and exists (select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number and v.status in ('pending', 'confirmed', 'change_proposed')
                                                                and v.scheduled_at > now() - interval '1 day' and plan_mes_pagado(s.id, plan_mes_de_visita(v.details, v.scheduled_at, c.timezone))))))
      -- Boletos: hasta 2 días después de su última fecha.
      when o.kind = 'tickets' then exists (select 1 from tickets t join event_dates d on d.event_id = t.event_id and (d.id = t.event_date_id or d.day_index = any (t.valid_days))
                                              where t.operation_id = o.id and t.status in ('valid', 'used') and d.ends_at + interval '2 days' > now())
      -- Renta: hasta 30 días después de devolverla o de cuando tocaba.
      when o.kind = 'rental' then exists (select 1 from rentals r where r.operation_id = o.id and r.status <> 'cancelled' and coalesce(r.back_at, r.due_on::timestamptz) + interval '30 days' > now())
      -- Plan de pagos de una tienda: hasta 30 días después del próximo pago.
      when o.kind = 'hold' and exists (select 1 from layaway_plans l where l.operation_id = o.id and l.next_due_at + interval '30 days' > now() and l.status in ('active', 'late')) then true
      -- Lo demás: hasta 30 días después de su fecha.
      else coalesce(o.scheduled_at, o.ready_at, o.confirmed_at, o.sent_at) + interval '30 days' > now() end
    from operations o where o.id = p_op), false) $$;

revoke execute on function operations_partes(), operacion_en_curso(bigint) from public;
grant execute on function operacion_en_curso(bigint) to tolatino_app;
grant execute on function plan_mes_pagado(bigint, date) to tolatino_app;
select tolatino_privilegios();
commit;
