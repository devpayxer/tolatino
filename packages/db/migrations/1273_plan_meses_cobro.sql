-- 24 dic (KG + JP, pieza 4; dinero) · El cambio: los planes que se empiezan desde hoy cobran por mes, el día de cada visita. Aquí lo que necesita la base; el motor, en lib/planes.ts y
-- lib/plan-meses.ts.
--   · plan_dia_de_cobro(plan): LA cuenta del próximo cobro, una sola para la base y la app: entre las filas 'open', la que antes toque. El día de cada una es el de su visita por venir o
--     dada (o el día en que contó), y nunca antes de charge_from. Una visita pasada que nadie marcó no tiene día: no se cobra hasta que se sepa si se dio.
--   · plan_subscriptions.next_charge_on es la copia de esa cuenta: en un plan con filas la pone este disparador, lo escriba quien lo escriba. Un plan sin filas (los vendidos antes, los de
--     meses fijos) no cambia en nada.
--   · plan_subscriptions.month_check_at: a la visita de un plan con filas le cambiaron el día o el estado; el barrido cuadra sus meses en la siguiente vuelta (plan-meses › alDia la vacía).
--   · Avisos: biz_plan_no_cobro (el banco dijo que no: el negocio decide si va), plan_visita_quitada y biz_plan_visita_quitada (una visita sin pagar que se quitó porque una de las partes ya
--     no está), plan_cobro_vuelve (un cobro que llegó cuando su visita ya no estaba: vuelve entero).
-- Prueba: pruebas/e2e/plan-meses-cambio.cjs. Guardián planUnMesUnPago.
-- compatible: sin filas nada cambia; la app anterior no lee la columna nueva ni las plantillas. Repetible. Nada se borra.
-- Vuelta atrás: drop trigger plan_subs_copia_cobro on plan_subscriptions y drop trigger plan_visita_cambia on operations; lo demás puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

alter table plan_subscriptions add column if not exists month_check_at timestamptz;
create index if not exists plan_subs_revisar_mes_idx on plan_subscriptions (id) where month_check_at is not null;
create index if not exists plan_subs_mes_debido_idx on plan_subscriptions (next_charge_on) where status in ('paused', 'cancelled') and next_charge_on is not null;

create or replace function plan_dia_de_cobro(p_plan bigint) returns table (mes date, dia date) language sql stable security definer set search_path = public, pg_temp as $$
  select m.month, greatest(coalesce(m.counted_on, d.dia), m.charge_from)
    from plan_months m join cities ci on ci.id = m.city_id left join operations v on v.id = m.visit_op
    left join lateral (select (v.scheduled_at at time zone ci.timezone)::date as dia
                        where plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone ci.timezone)::date, (now() at time zone ci.timezone)::date) not in ('fuera', 'perdida', 'sin_marcar')) d on true
   where m.plan_id = p_plan and m.state = 'open' and coalesce(m.counted_on, d.dia) is not null
   order by 2, 1 limit 1
$$;
revoke execute on function plan_dia_de_cobro(bigint) from public;
grant execute on function plan_dia_de_cobro(bigint) to tolatino_app;

create or replace function plan_subs_copia_cobro() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from plan_months m where m.plan_id = new.id) then
    new.next_charge_on := (select d.dia from plan_dia_de_cobro(new.id) d);
  end if;
  return new;
end $$;
revoke execute on function plan_subs_copia_cobro() from public;
drop trigger if exists plan_subs_copia_cobro on plan_subscriptions;
create trigger plan_subs_copia_cobro before update on plan_subscriptions for each row execute function plan_subs_copia_cobro();

create or replace function plan_visita_cambia() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update plan_subscriptions s set month_check_at = now() from operations o
   where o.number = new.details->>'plan' and o.kind = 'plan' and s.operation_id = o.id and exists (select 1 from plan_months m where m.plan_id = s.id);
  return null;
end $$;
revoke execute on function plan_visita_cambia() from public;
drop trigger if exists plan_visita_cambia on operations;
create trigger plan_visita_cambia after update of scheduled_at, status on operations for each row
  when (new.kind = 'appointment' and new.details ? 'plan' and (new.scheduled_at, new.status) is distinct from (old.scheduled_at, old.status)) execute function plan_visita_cambia();

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_plan_no_cobro', 'tx', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"No se cobró un plan","en":"A plan was not charged"}',
    '{"es":"El banco no dejó cobrar este mes del plan de {cliente} ({plan}). {sigue}","en":"The bank did not allow this month''s charge for the {cliente} plan ({plan}). {sigue}"}'),
  ('plan_visita_quitada', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu visita se quitó","en":"Your visit was removed"}',
    '{"es":"Tu visita de {plan} del {dia} con {negocio} se quitó: no estaba pagada y no se te cobra. Tu plan está en pausa.","en":"Your {plan} visit on {dia} with {negocio} was removed: it was not paid and you are not charged. Your plan is paused."}'),
  ('biz_plan_visita_quitada', 'tx', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Se quitó una visita de un plan","en":"A plan visit was removed"}',
    '{"es":"La visita del plan de {cliente} ({plan}) del {dia} se quitó: no estaba pagada y el plan está en pausa. No vayas.","en":"The visit for the {cliente} plan ({plan}) on {dia} was removed: it was not paid and the plan is paused. Do not go."}'),
  ('plan_cobro_vuelve', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Te devolvemos un cobro de tu plan","en":"We are refunding a plan charge"}',
    '{"es":"El cobro de {monto} de {plan} era de una visita que ya no se da. Te lo devolvemos completo a tu tarjeta.","en":"The {monto} charge for {plan} was for a visit that will not happen. We are refunding it in full to your card."}')
on conflict (key) do nothing;

-- (0839, S-88) Lee pagos (con RLS) y corría como quien la llama: si esa transacción no declaró quién pide, no veía el pago y «cancelar» no avisaba al equipo. Solo la llama el servidor.
alter function plan_pagadas_sin_visita(bigint) security definer set search_path = public, pg_temp;
revoke execute on function plan_pagadas_sin_visita(bigint) from public;
grant execute on function plan_pagadas_sin_visita(bigint) to tolatino_app;

select tolatino_privilegios();
commit;
