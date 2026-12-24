-- 1270 · 24 dic · Dinero (KG + JP, pieza 1 de 6). Un registro por mes de cada plan mensual del Hogar: qué visita es la de ese mes y si está pagada.
--   · plan_months: una fila por plan y mes. Los planes de meses fijos (visit_months) no tienen filas: siguen con el cobro de hoy.
--   · Llaves: un plan no tiene dos veces el mismo mes; un pago cubre un solo mes; 'paid' y 'refunded' llevan un pago de ESE plan; nada se borra; 'open' (lo que
--     se puede cobrar) solo es un estado de nacimiento: ningún mes vuelve a 'open', y uno en 'review' solo cuando lo decide el equipo (motivo 'equipo').
--   · plan_meses_calcular(plan): SOLO LEE. Dice las filas que le tocan a un plan ya vendido, con el motivo de cada una. Es la única copia de esa cuenta.
--   · plan_meses_convertir(plan): inserta exactamente lo que dice la anterior, una vez. Aquí NO se llama: ni la migración ni la app de hoy la usan, y nada del cobro
--     de hoy cambia (next_charge_on no se toca). El informe en seco: scripts/datos/plan-meses-en-seco.mjs.
-- Prueba: pruebas/e2e/plan-meses-base.cjs. Guardián planUnMesUnPago.
-- compatible: una tabla y unas funciones nuevas que la app anterior no conoce; ninguna tabla, función ni disparador de antes cambia.
-- Vuelta atrás: drop function plan_meses_convertir(bigint, date), plan_meses_calcular(bigint, date); drop table plan_months.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists plan_months (
  id          bigint generated always as identity primary key,
  plan_id     bigint not null references plan_subscriptions (id),
  city_id     text not null references cities (id),
  month       date not null check (extract(day from month) = 1),
  visit_op    bigint references operations (id),           -- la visita viva o dada de ese mes (si se repuso, la repuesta)
  counted_on  date,                                        -- «No había nadie» que cuenta como hecha: su día
  state       text not null check (state in ('open', 'paid', 'skipped', 'moved', 'refunded', 'review')),
  payment_id  bigint references payments (id),             -- el que la paga; en 'moved', el que se fue a otro mes
  charge_from date,                                        -- no se cobra antes de este día
  motivo      text not null check (motivo ~ '^[a-z_]{3,40}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint plan_months_un_mes unique (plan_id, month),
  constraint plan_months_con_pago check (state not in ('paid', 'refunded') or payment_id is not null)
);
create unique index if not exists plan_months_un_pago_un_mes on plan_months (payment_id) where state in ('paid', 'refunded');
create index if not exists plan_months_pago_idx on plan_months (payment_id) where payment_id is not null;
create index if not exists plan_months_visita_idx on plan_months (visit_op) where visit_op is not null;
create index if not exists plan_months_revisar_idx on plan_months (city_id, id) where state = 'review';

-- Lo que la base no deja escribir, lo pida quien lo pida.
create or replace function plan_months_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s record;
  p record;
begin
  if tg_op = 'UPDATE' and (new.plan_id, new.city_id, new.month, new.created_at) is distinct from (old.plan_id, old.city_id, old.month, old.created_at) then
    raise exception 'plan_mes_fijo: de un mes del plan no cambian el plan, la ciudad ni el mes' using errcode = '23514', constraint = 'plan_mes_fijo';
  end if;
  select x.operation_id as op, x.city_id as city, o.number as num into s from plan_subscriptions x join operations o on o.id = x.operation_id where x.id = new.plan_id;
  if new.city_id is distinct from s.city then
    raise exception 'plan_mes_ciudad: la ciudad del mes es la de su plan' using errcode = '23514', constraint = 'plan_mes_ciudad';
  end if;
  -- 'open' es lo único que se cobra: se nace así; solo el equipo lo decide sobre uno en revisión.
  if tg_op = 'UPDATE' and new.state = 'open' and old.state <> 'open' and not (old.state = 'review' and new.motivo = 'equipo') then
    raise exception 'plan_mes_no_reabre: un mes % no vuelve a cobrarse solo', old.state using errcode = '23514', constraint = 'plan_mes_no_reabre';
  end if;
  if new.payment_id is not null and (tg_op = 'INSERT' or (new.payment_id, new.state) is distinct from (old.payment_id, old.state)) then
    select y.operation_id as op, y.kind, y.status into p from payments y where y.id = new.payment_id;
    if p.op is distinct from s.op or p.kind is distinct from 'plan' then
      raise exception 'plan_mes_pago_ajeno: ese pago no es una mensualidad de este plan' using errcode = '23514', constraint = 'plan_mes_pago_ajeno';
    end if;
    if new.state = 'paid' and p.status not in ('captured', 'partially_refunded') then
      raise exception 'plan_mes_sin_cobrar: ese pago no está cobrado (%)', p.status using errcode = '23514', constraint = 'plan_mes_sin_cobrar';
    end if;
  end if;
  if new.visit_op is not null and (tg_op = 'INSERT' or new.visit_op is distinct from old.visit_op)
     and not exists (select 1 from operations v where v.id = new.visit_op and v.kind = 'appointment' and v.details->>'plan' = s.num) then
    raise exception 'plan_mes_visita_ajena: esa visita no es de este plan' using errcode = '23514', constraint = 'plan_mes_visita_ajena';
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function plan_months_antes() from public;
drop trigger if exists plan_months_antes on plan_months;
create trigger plan_months_antes before insert or update on plan_months for each row execute function plan_months_antes();
create or replace function plan_months_no_borra() returns trigger language plpgsql as $$
begin
  raise exception 'plan_months no se borra (estados)';
end $$;
drop trigger if exists plan_months_no_borra on plan_months;
create trigger plan_months_no_borra before delete on plan_months for each row execute function plan_months_no_borra();
revoke delete on plan_months from tolatino_app;

-- El mes de una visita: el que lleva anotado (details.mes, 'AAAA-MM-01'); si no, el de la original cuando repone a otra (reponeDe); si no, el de su día.
create or replace function plan_mes_de_visita(p_det jsonb, p_at timestamptz, p_tz text) returns date language sql stable as $$
  select date_trunc('month', coalesce((p_det->>'mes')::date, (p_det->>'reponeDe')::date, (p_at at time zone p_tz)::date)::timestamp)::date
$$;
-- Qué es una visita para su mes: viva (por venir) · dada (hecha, en curso o contada) · sin_marcar (pasó y nadie dijo) · perdida («No había nadie» sin reponer
-- ni contar) · fuera (cancelada, vencida o ya repuesta por otra).
create or replace function plan_visita_clase(p_st text, p_sd text, p_det jsonb, p_dia date, p_hoy date) returns text language sql immutable as $$
  select case when p_det ? 'repuestaPor' then 'fuera'
              when p_st = 'done' and p_sd = 'noshow' and not (p_det ? 'cuenta') then 'perdida'
              when p_st = 'done' or (p_st = 'confirmed' and coalesce(p_sd, '') <> '') then 'dada'
              when p_st in ('pending', 'confirmed', 'change_proposed') then case when p_dia >= p_hoy then 'viva' else 'sin_marcar' end
              else 'fuera' end
$$;
-- Por qué un pago no se puede mover ni dar por bueno ahora (nulo = está limpio).
create or replace function plan_pago_en_duda(p_pago bigint) returns text language sql stable as $$
  select case when exists (select 1 from disputes d where d.payment_id = p_pago and d.status in ('needs_response', 'under_review', 'lost', 'accepted')) then 'disputa'
              when exists (select 1 from refunds r where r.payment_id = p_pago and r.status = 'pending') then 'devolucion_en_camino'
              when exists (select 1 from refunds r where r.payment_id = p_pago and r.status = 'failed' and r.manual_at is null and r.outside_at is null and r.chargeback_at is null
                              and not exists (select 1 from refunds y where y.retry_of = r.id)) then 'devolucion_fallida' end
$$;

-- Las filas de un plan ya vendido. Solo lee. p_hoy: el día en que se mira (por omisión, hoy en la ciudad del plan).
-- La duda nunca se cobra: va a 'review'. Sin filas: meses fijos, y el mes sin pagar de un plan en pausa (nace al volver).
create or replace function plan_meses_calcular(p_plan bigint, p_hoy date default null)
  returns table (mes date, visita bigint, contada date, estado text, pago bigint, desde date, motivo text)
  language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  s record;
  r record;
  v_hoy date;
  v_anunciado date;            -- el día en que el cobro de hoy cobraría ese mes (nulo = no lo cobraría)
  c_mes date[] := '{}';        -- meses pagados sin visita, por usar: el primero que quepa se lo lleva
  c_pago bigint[] := '{}';
  i int;
begin
  perform acceso_exigir_ve_todo('plan_meses_calcular'); -- sin ver los pagos, un mes pagado parecería sin pagar
  select x.id, x.operation_id as op, x.status as st, x.next_visit_on as visita, x.next_charge_on as cobro, x.charge_day as dia, x.visit_months as fijos, o.number as num, ci.timezone as tz
    into s from plan_subscriptions x join operations o on o.id = x.operation_id join cities ci on ci.id = x.city_id where x.id = p_plan;
  if not found or s.fijos is not null then return; end if;
  v_hoy := coalesce(p_hoy, (now() at time zone s.tz)::date);
  for r in
    with v0 as (
      select o.id, plan_mes_de_visita(o.details, o.scheduled_at, s.tz) as m, (o.scheduled_at at time zone s.tz)::date as dia, o.details ? 'cuenta' as cuenta,
             plan_visita_clase(o.status, o.status_detail, o.details, (o.scheduled_at at time zone s.tz)::date, v_hoy) as clase
        from operations o where o.kind = 'appointment' and o.details->>'plan' = s.num
    ), v as (
      select * from v0
      union all -- la próxima, si su cita todavía no se ha puesto (la misma regla que lib/planes.ts › crearVisita)
      select null, date_trunc('month', s.visita::timestamp)::date, s.visita, false, 'viva'
       where s.st in ('active', 'paused') and s.visita >= v_hoy
         and not exists (select 1 from v0 where v0.m = date_trunc('month', s.visita::timestamp)::date and v0.clase <> 'fuera')
         and not exists (select 1 from operations o where o.kind = 'appointment' and o.details->>'plan' = s.num and (o.scheduled_at at time zone s.tz)::date = s.visita
                            and (o.status <> 'cancelled' or o.cancel_reason in ('no_llego', 'negocio', 'lic_vencida')) and not (o.details ? 'repone'))
    ), p0 as (
      select p.id, p.status, p.stripe_payment_intent as pi, date_trunc('month', coalesce((q.detail->>'next')::date, (coalesce(p.captured_at, p.created_at) at time zone s.tz)::date)::timestamp)::date as m,
             exists (select 1 from money_alerts a where a.kind = 'offsession_unapplied' and a.subject_id = q.idem_key) as suelto
        from payments p left join lateral (select z.detail, z.idem_key from offsession_charges z where z.stripe_pi = p.stripe_payment_intent and z.kind = 'plan' and z.ref_id = s.id::text order by z.id desc limit 1) q on true
       where p.operation_id = s.op and p.kind = 'plan' and p.status in ('captured', 'partially_refunded', 'refunded')
    ), p as (select * from p0 where not suelto
    ), q as ( -- cobros en camino, y cobros hechos cuyo pago no se aplicó ni se devolvió: por mes, en los dos formatos de propósito
      select to_date(substr(z.purpose, 9, 7), 'YYYY-MM') as m, true as camino from offsession_charges z where z.kind = 'plan' and z.ref_id = s.id::text and z.status = 'pending' and z.purpose ~ '^periodo-[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      union all
      select to_date(substr(z.purpose, 9, 7), 'YYYY-MM'), false from offsession_charges z where z.kind = 'plan' and z.ref_id = s.id::text and z.status = 'done' and z.purpose ~ '^periodo-[0-9]{4}-[0-9]{2}-[0-9]{2}$'
         and not exists (select 1 from p0 where p0.pi = z.stripe_pi and (p0.status = 'refunded' or not p0.suelto))
    ), m as (select v.m from v union select p.m from p union select q.m from q),
    vm as (
      select v.m, count(*) filter (where v.clase <> 'fuera') as n, bool_or(v.clase = 'fuera') as cayo,
             bool_or(v.clase = 'dada') as dada, bool_or(v.clase = 'viva') as viva, bool_or(v.clase = 'perdida') as perdida,
             max(v.id) filter (where v.clase <> 'fuera') as op, max(v.dia) filter (where v.clase <> 'fuera') as dia, max(v.dia) filter (where v.clase = 'dada' and v.cuenta) as contada
        from v group by v.m
    ), pm as (
      select p.m, count(*) filter (where p.status <> 'refunded') as n, count(*) filter (where p.status = 'refunded') as dev,
             max(p.id) filter (where p.status <> 'refunded') as id, max(p.id) filter (where p.status = 'refunded') as devuelto from p group by p.m
    )
    select m.m as mes, coalesce(vm.n, 0) as n, coalesce(vm.cayo, false) as cayo, coalesce(vm.dada, false) as dada, coalesce(vm.viva, false) as viva, coalesce(vm.perdida, false) as perdida,
           vm.op, vm.dia, vm.contada, coalesce(pm.n, 0) as pagos, coalesce(pm.dev, 0) as devs, pm.id as pago, pm.devuelto, plan_pago_en_duda(pm.id) as duda,
           coalesce((select bool_or(q.camino) from q where q.m = m.m), false) as camino, coalesce((select bool_or(not q.camino) from q where q.m = m.m), false) as suelto
      from m left join vm on vm.m = m.m left join pm on pm.m = m.m order by m.m
  loop
    mes := r.mes; visita := r.op; contada := r.contada; pago := null; desde := null; estado := 'review';
    v_anunciado := case when s.st = 'cancelled' or s.cobro is null then null
                        when date_trunc('month', s.cobro::timestamp)::date = r.mes then s.cobro
                        when s.cobro < r.mes and r.mes + (s.dia - 1) >= v_hoy then r.mes + (s.dia - 1) end;
    if r.pagos > 0 then
      pago := r.pago;
      if r.pagos > 1 then motivo := 'dos_pagos';
      elsif r.duda is not null then motivo := r.duda;
      elsif r.n > 1 then motivo := 'dos_visitas';
      elsif r.dada or r.viva then estado := 'paid'; motivo := 'pagado';
      elsif r.n = 1 then motivo := case when r.perdida then 'nadie_sin_reponer' else 'visita_sin_marcar' end;
      elsif s.st = 'cancelled' then motivo := 'pagado_sin_visita';
      else c_mes := c_mes || r.mes; c_pago := c_pago || r.pago; continue; -- se decide con la siguiente visita
      end if;
    elsif r.devs > 0 then
      pago := r.devuelto;
      if r.n > 0 and not r.dada then motivo := 'devuelto_con_visita'; else estado := 'refunded'; motivo := 'devuelto'; end if;
    elsif r.n = 0 then
      if r.cayo then
        if s.st = 'paused' and r.mes >= date_trunc('month', s.visita::timestamp)::date then continue; end if; -- nace al volver
        estado := 'skipped'; motivo := 'sin_visita';
      elsif r.camino then
        if s.st = 'active' then estado := 'open'; end if; -- sin visita no tiene día de cobro: solo espera el cierre del que va en camino
        motivo := 'cobro_en_camino';
      else continue; end if;
    elsif r.suelto then motivo := 'cobro_sin_aplicar';
    elsif r.n > 1 then motivo := 'dos_visitas';
    elsif not (r.dada or r.viva) then motivo := case when r.perdida then 'nadie_sin_reponer' else 'visita_sin_marcar' end;
    elsif s.st <> 'cancelled' and not r.camino and cardinality(c_mes) > 0
          and (v_anunciado is null or (r.viva and r.mes = date_trunc('month', s.visita::timestamp)::date and s.cobro > s.visita)) then
      -- Saltó con lo pagado: el pago del mes sin visita es el de este.
      mes := c_mes[1]; visita := null; contada := null; estado := 'moved'; pago := c_pago[1]; motivo := 'credito_movido'; return next;
      mes := r.mes; visita := r.op; contada := r.contada; estado := 'paid'; motivo := 'credito';
      c_mes := c_mes[2:]; c_pago := c_pago[2:];
    elsif s.st = 'cancelled' then motivo := case when r.dada then 'dada_sin_cobro' else 'cancelado_con_visita' end;
    elsif s.st = 'paused' then
      if r.viva and r.op is null and not r.camino then continue; end if; -- nace al volver
      motivo := case when r.camino then 'cobro_en_camino' when r.dada then 'dada_sin_cobro' else 'pausa_con_visita' end;
    elsif v_anunciado is null then motivo := case when r.camino then 'cobro_en_camino' when r.dada then 'dada_sin_cobro' else 'por_venir_sin_cobro' end;
    else
      estado := 'open'; motivo := case when r.dada then 'dada_por_cobrar' else 'por_venir' end;
      desde := case when r.dada then v_anunciado when r.dia < v_anunciado and r.dia - v_hoy < 7 then v_anunciado end;
    end if;
    return next;
  end loop;
  for i in 1 .. cardinality(c_mes) loop
    mes := c_mes[i]; visita := null; contada := null; estado := 'review'; pago := c_pago[i]; desde := null; motivo := 'pagado_sin_visita';
    return next;
  end loop;
end $$;
revoke execute on function plan_meses_calcular(bigint, date) from public;
grant execute on function plan_meses_calcular(bigint, date) to tolatino_app;

-- Pone las filas de un plan: las que dice plan_meses_calcular, ni una más. Un plan que ya tiene filas se deja como está. Devuelve cuántas puso.
-- Candados: las citas del negocio y después el plan (el orden de lib/planes.ts).
create or replace function plan_meses_convertir(p_plan bigint, p_hoy date default null) returns integer language plpgsql set search_path = public, pg_temp as $$
declare
  v_n integer;
begin
  perform acceso_exigir_ve_todo('plan_meses_convertir');
  perform pg_advisory_xact_lock(hashtext('cita:' || s.business_id)) from plan_subscriptions s where s.id = p_plan;
  perform 1 from plan_subscriptions where id = p_plan for update;
  if exists (select 1 from plan_months where plan_id = p_plan) then return 0; end if;
  with puestas as (
    insert into plan_months (plan_id, city_id, month, visit_op, counted_on, state, payment_id, charge_from, motivo)
    select s.id, s.city_id, x.mes, x.visita, x.contada, x.estado, x.pago, x.desde, x.motivo from plan_subscriptions s cross join lateral plan_meses_calcular(s.id, p_hoy) x where s.id = p_plan
    returning 1
  ) select count(*)::int into v_n from puestas;
  if v_n > 0 then
    insert into operation_events (operation_id, kind, actor, note)
      select s.operation_id, 'plan_months', 'system', jsonb_build_object('es', 'El plan pasó a un registro por mes: ' || v_n, 'en', 'The plan moved to one record per month: ' || v_n) from plan_subscriptions s where s.id = p_plan;
  end if;
  return v_n;
end $$;
revoke execute on function plan_meses_convertir(bigint, date) from public;
grant execute on function plan_meses_convertir(bigint, date) to tolatino_app;

select tolatino_privilegios();
commit;
