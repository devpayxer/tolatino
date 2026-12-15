-- 0471 · Seguridad · S-02 · RLS en las tablas de datos delicados, tanda 2 (quinta parte): los cobros (payments), con la tarjeta (marca, últimos 4,
-- huella), el monto, lo devuelto, el estado y la referencia de Stripe. La lista, con su motivo, en packages/db/rls.json; el diseño en
-- docs/diseno/plan/base-acceso.md §3. Guardián rlsTablasDelicadas; al revés: pruebas/alreves/alrevesRls.cjs.
--
-- Como Stripe Dashboard y DoorDash: la persona ve sus cobros; el negocio, los cobros de su negocio (el que cobra: business_id); el equipo (con su
-- permiso) y el sistema (webhook de Stripe verificado, barridos, conciliación, liquidaciones), todos. El repartidor no lee cobros (su dinero va por
-- driver_payouts). Nadie más.
--
-- Cómo, igual que 0391, 0455, 0466, 0467 y con la forma de 0469: RLS forzada y una política, solo para tolatino_app, con quién pide en «(select …)» (una
-- verificación de la firma por sentencia). Quién pide lo declara el servidor (lib/acceso-db.ts) después de comprobar el permiso como siempre; las
-- comparaciones son cerradas (coalesce(…, false)): sin declaración, ninguna fila. Lee y escribe igual.
--   payments   la persona que paga (user_id), el negocio que cobra (business_id), el equipo y el sistema.
-- Lo que ya cuida esta tabla (disparadores de devoluciones, disputas, cotizaciones privadas, Soporte, Drive) y lo que la suma para otra parte (la
-- liquidación de un evento, el recobro de Drive) pasa a correr como su dueño (security definer, search_path fijo); su lógica no cambia.
--   acceso_exigir_pago(p, q)   sí o 42501: quien pide puede ver ese cobro (su persona, su negocio, el equipo o el sistema). Forma cerrada.
--   refunds_al_banco(p)        escribe como su dueño: exige acceso_exigir_pago al empezar (la disputa la cierra el webhook o el equipo; la devolución
--                              fallida, quien la pidió: la persona, el negocio, el equipo o el sistema).
--   analitica_cobros(c, d)     solo sumas por ciudad, negocio, tipo y estado (Analítica por la réplica): ni persona ni tarjeta.
--   metricas_resumir(d)        escribe como su dueño: exige al equipo o al sistema al empezar (el barrido de Analítica declara al sistema).
-- Las vistas de Analítica de Eventos (0137) leen con los derechos de quien consulta (security_invoker): sus tablas de caché las llena metricas_resumir.
-- compatible: ninguna función cambia de firma; refunds_al_banco y metricas_resumir solo exigen quién pide al empezar (su lógica, la de 0266 y 0137).
-- Mientras dura el cambio, la versión anterior de la app (que no declara quién pide en payments) no ve ningún cobro: ve «sin cobro», no cobra, no
-- devuelve y los barridos no encuentran nada que hacer (falla cerrada); refunds_al_banco y metricas_resumir le responden 42501. Nunca ve ni escribe el
-- cobro de otro. Un cobro que esa app ya autorizó en el proveedor antes de fallar su insert queda como retención sin fila (la conciliación diaria la
-- marca); en el sandbox es el simulador; en producción no aplica: 0471 y la app que declara salen en el mismo primer paquete.
-- Vuelta atrás: alter table payments no force row level security, disable row level security; drop policy acceso on payments; las funciones vuelven a
-- security invoker (y refunds_al_banco y metricas_resumir a su cuerpo de 0266 y 0137); alter view … reset (security_invoker);
-- drop function acceso_exigir_pago(bigint, text), analitica_cobros(text[], integer). Nada de datos cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ── Los cobros: la persona que paga, el negocio que cobra, el equipo y el sistema ──
alter table payments enable row level security;
alter table payments force row level security;
drop policy if exists acceso on payments;
create policy acceso on payments to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false))
  with check ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false));

-- Quien pide puede ver ese cobro (la misma regla que la política): sí o 42501. Un cobro que no existe (o nulo), no.
create or replace function acceso_exigir_pago(p_pago bigint, p_que text) returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not coalesce(acceso_es_dueno() or acceso_ve_todo() or exists (select 1 from payments p where p.id = p_pago
       and (acceso_usuario() is not distinct from p.user_id or acceso_negocio() is not distinct from p.business_id)), false) then
    raise exception 'acceso: % la llama solo la persona del cobro, su negocio, el equipo o el sistema (declarado en esta transacción)', p_que using errcode = '42501';
  end if;
end $$;

-- ── Lo que ya cuida esta tabla corre como su dueño (su lógica no cambia) ──
alter function refunds_tope() security definer set search_path = public, pg_temp;
alter function private_event_quotes_antes() security definer set search_path = public, pg_temp;
alter function support_refunds_antes() security definer set search_path = public, pg_temp;
alter function disputes_une_cobro() security definer set search_path = public, pg_temp;
alter function payments_une_disputas() security definer set search_path = public, pg_temp;
alter function drive_recoveries_antes() security definer set search_path = public, pg_temp;
alter function refunds_conserva_drive() security definer set search_path = public, pg_temp;
alter function evt_liq_calc(bigint) security definer set search_path = public, pg_temp;
alter function evt_liq_retener_nuevo(bigint, text) security definer set search_path = public, pg_temp;
alter function evt_liq_fallidas(bigint) security definer set search_path = public, pg_temp;
alter function evt_liq_otro_lado(bigint, text) security definer set search_path = public, pg_temp;
alter function drive_transferencia_resta(bigint) security definer set search_path = public, pg_temp;

-- La disputa perdida o aceptada (0266): con el candado del cobro, las devoluciones fallidas que ya devolvió el banco. La lógica, la de 0266; exige al
-- empezar que quien pide pueda ver ese cobro.
create or replace function refunds_al_banco(pid bigint) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare tope int; usado int; did bigint; dst text; ciudad text; r record; n int := 0;
begin
  perform acceso_exigir_pago(pid, 'refunds_al_banco');
  if pid is null then return 0; end if;
  select p.city_id into ciudad from payments p where p.id = pid for update;
  select coalesce(sum(d.amount_cents), 0)::int into tope from disputes d where d.payment_id = pid and d.status in ('lost', 'accepted');
  if tope = 0 then return 0; end if;
  select d.id, d.status into did, dst from disputes d where d.payment_id = pid and d.status in ('lost', 'accepted') order by d.closed_at desc nulls last, d.id desc limit 1;
  select coalesce(sum(x.amount_cents), 0)::int into usado from refunds x where x.payment_id = pid and x.chargeback_at is not null;
  for r in select x.id, x.amount_cents from refunds x where x.payment_id = pid and x.status = 'failed' and evt_liq_fallida_abierta(x.id) order by x.created_at, x.id loop
    exit when usado + r.amount_cents > tope;
    -- (Revisión de Fable de d46aac2, M2) Si alguien la resolvió mientras esperaba su fila (por fuera, a mano), se omite: el cierre de la disputa no se cae.
    update refunds set chargeback_dispute_id = did where id = r.id and outside_at is null and manual_at is null and chargeback_at is null;
    continue when not found;
    insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason)
    values ('system', null, 'dinero.devolucion.devuelta_por_el_banco', 'refund', r.id::text, ciudad,
            jsonb_build_object('disputa', did, 'monto_cents', r.amount_cents, 'estado', 'devuelta por el banco (disputa ' || case when dst = 'lost' then 'perdida' else 'aceptada' end || ')'),
            'El banco ya le devolvió el dinero a la persona por una disputa sobre ese cobro.');
    usado := usado + r.amount_cents; n := n + 1;
  end loop;
  return n;
end $$;

-- Analítica (0137): rehace las métricas desde ese día. La lógica, la de 0137; exige al empezar al equipo o al sistema (el barrido declara al sistema).
create or replace function metricas_resumir(desde date) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer := 0; m integer;
  t0 timestamptz := (desde - 1)::timestamp at time zone 'UTC';      -- un día antes: cubre cualquier huso de las ciudades
  hoy date := (now() at time zone 'America/New_York')::date;
  v text;
begin
  perform acceso_exigir_ve_todo('metricas_resumir');
  perform set_config('tl.metricas_barrido', 'on', true);
  perform set_config('tl.analitica_desde', t0::text, true);

  -- Dinero por tipo de operación
  delete from metricas_dinero_dia where dia >= desde;
  with pg as (select o.city_id, (p.captured_at at time zone ci.timezone)::date as dia, o.kind as tipo, count(distinct o.id) as operaciones,
                     sum(p.amount_cents) as bruto, sum(p.fee_cents) as comision
                from payments p join operations o on o.id = p.operation_id join cities ci on ci.id = o.city_id
               where p.captured_at is not null and p.captured_at >= t0 group by 1, 2, 3),
       dv as (select o.city_id, (r.created_at at time zone ci.timezone)::date as dia, o.kind as tipo, count(*) as devoluciones, sum(r.amount_cents) as devuelto
                from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id join cities ci on ci.id = o.city_id
               where r.status = 'done' and r.created_at >= t0 group by 1, 2, 3),
       ce as (select o.city_id, (o.scheduled_at at time zone ci.timezone)::date as dia, o.kind as tipo,
                     count(*) filter (where o.status = 'done' or o.status_detail = 'noshow') as cerradas, count(*) filter (where o.status_detail = 'noshow') as no_llegaron
                from operations o join cities ci on ci.id = o.city_id
               where o.kind in ('appointment', 'table', 'night', 'visit') and o.scheduled_at >= t0 and o.scheduled_at < now() group by 1, 2, 3),
       k as (select city_id, dia, tipo from pg union select city_id, dia, tipo from dv union select city_id, dia, tipo from ce),
       ins as (insert into metricas_dinero_dia (city_id, dia, tipo, operaciones, bruto_cents, comision_cents, devoluciones, devuelto_cents, cerradas, no_llegaron)
               select k.city_id, k.dia, k.tipo, coalesce(pg.operaciones, 0), coalesce(pg.bruto, 0), coalesce(pg.comision, 0), coalesce(dv.devoluciones, 0), coalesce(dv.devuelto, 0),
                      coalesce(ce.cerradas, 0), coalesce(ce.no_llegaron, 0)
                 from k left join pg using (city_id, dia, tipo) left join dv using (city_id, dia, tipo) left join ce using (city_id, dia, tipo)
                where k.dia >= desde and (coalesce(pg.operaciones, 0) + coalesce(dv.devoluciones, 0) + coalesce(ce.cerradas, 0)) > 0
               returning 1)
  select count(*) into m from ins; n := n + m;

  -- Pro: lo que pasó cada día (de la historia de solo inserción) y la foto de hoy
  with ev as (select b.city_id, (e.at at time zone ci.timezone)::date as dia,
                     count(*) filter (where e.kind = 'trial_start') as iniciadas,
                     count(*) filter (where e.kind = 'decided_card') as con_tarjeta,
                     count(*) filter (where e.kind = 'charged') as cobros,
                     coalesce(sum(e.amount_cents) filter (where e.kind = 'charged'), 0) as cobrado,
                     count(*) filter (where e.kind = 'charged' and not exists (select 1 from subscription_events z where z.business_id = e.business_id and z.kind = 'charged' and z.at < e.at)) as primeros,
                     count(*) filter (where e.kind = 'ended') as a_free
                from subscription_events e join businesses b on b.id = e.business_id join cities ci on ci.id = b.city_id
               where e.at >= t0 and e.kind in ('trial_start', 'decided_card', 'charged', 'ended') group by 1, 2),
       tt as (select b.city_id, (s.trial_ends_at at time zone ci.timezone)::date as dia, count(*) as terminadas
                from subscriptions s join businesses b on b.id = s.business_id join cities ci on ci.id = b.city_id
               where s.trial_ends_at >= t0 and s.trial_ends_at <= now() group by 1, 2),
       sn as (select b.city_id, hoy as dia,
                     coalesce(round(sum(case when s.cycle = 'year' then s.price_cents / 12.0 else s.price_cents end) filter (where s.status in ('active', 'past_due', 'canceling'))), 0)::bigint as mrr,
                     count(*) filter (where s.status in ('active', 'past_due', 'canceling'))::int as pagando, count(*) filter (where s.status = 'trial')::int as prueba
                from subscriptions s join businesses b on b.id = s.business_id group by 1),
       k as (select city_id, dia from ev union select city_id, dia from tt union select city_id, dia from sn),
       ins as (insert into metricas_pro_dia (city_id, dia, pruebas_iniciadas, pruebas_con_tarjeta, pruebas_terminadas, primeros_cobros, cobros, cobrado_cents, a_free, mrr_cents, pro_pagando, en_prueba)
               select k.city_id, k.dia, coalesce(ev.iniciadas, 0), coalesce(ev.con_tarjeta, 0), coalesce(tt.terminadas, 0), coalesce(ev.primeros, 0), coalesce(ev.cobros, 0),
                      coalesce(ev.cobrado, 0), coalesce(ev.a_free, 0), sn.mrr, sn.pagando, sn.prueba
                 from k left join ev using (city_id, dia) left join tt using (city_id, dia) left join sn using (city_id, dia)
                where k.dia >= desde
               on conflict (city_id, dia) do update set
                 pruebas_iniciadas = excluded.pruebas_iniciadas, pruebas_con_tarjeta = excluded.pruebas_con_tarjeta, pruebas_terminadas = excluded.pruebas_terminadas,
                 primeros_cobros = excluded.primeros_cobros, cobros = excluded.cobros, cobrado_cents = excluded.cobrado_cents, a_free = excluded.a_free,
                 mrr_cents = case when excluded.dia = hoy then excluded.mrr_cents else metricas_pro_dia.mrr_cents end,
                 pro_pagando = case when excluded.dia = hoy then excluded.pro_pagando else metricas_pro_dia.pro_pagando end,
                 en_prueba = case when excluded.dia = hoy then excluded.en_prueba else metricas_pro_dia.en_prueba end,
                 refreshed_at = now()
               returning 1)
  select count(*) into m from ins; n := n + m;
  -- Un día de la ventana que ya no tiene nada (se corrigió un evento) queda en cero, con su foto.
  update metricas_pro_dia x set pruebas_iniciadas = 0, pruebas_con_tarjeta = 0, pruebas_terminadas = 0, primeros_cobros = 0, cobros = 0, cobrado_cents = 0, a_free = 0, refreshed_at = now()
   where x.dia >= desde and x.refreshed_at < now();

  -- Retención por cohorte semanal: las cohortes cuyos 30 días todavía pueden cambiar (desde − 37 días) se rehacen; sin personas (solo cuántos).
  delete from metricas_retencion where cohorte >= date_trunc('week', (desde - 37)::timestamp)::date;
  with c as (select u.id, u.home_city_id as city_id, (u.created_at at time zone ci.timezone)::date as d0
               from users u join cities ci on ci.id = u.home_city_id
              where not u.is_test and u.created_at >= date_trunc('week', (desde - 37)::timestamp)::date - interval '1 day'),
       ins as (insert into metricas_retencion (city_id, cohorte, nuevos, base_d1, d1, base_d7, d7, base_d30, d30)
               select c.city_id, date_trunc('week', c.d0::timestamp)::date as cohorte, count(*),
                      count(*) filter (where c.d0 + 1 <= hoy), count(*) filter (where c.d0 + 1 <= hoy and exists (select 1 from user_days x where x.user_id = c.id and x.day = c.d0 + 1)),
                      count(*) filter (where c.d0 + 7 <= hoy), count(*) filter (where c.d0 + 7 <= hoy and exists (select 1 from user_days x where x.user_id = c.id and x.day = c.d0 + 7)),
                      count(*) filter (where c.d0 + 30 <= hoy), count(*) filter (where c.d0 + 30 <= hoy and exists (select 1 from user_days x where x.user_id = c.id and x.day = c.d0 + 30))
                 from c where c.d0 >= date_trunc('week', (desde - 37)::timestamp)::date
                group by 1, 2
               returning 1)
  select count(*) into m from ins; n := n + m;

  -- Las seis tablas de Analítica (Eventos, El Compa y Soporte): desde ese día, de sus vistas (que ya leen solo desde analitica_desde()).
  foreach v in array array['evt_analitica_dia', 'evt_asistencia_dia', 'evt_ventas_negocio_dia', 'evp_analitica_dia', 'compa_analitica_dia', 'soporte_analitica_dia'] loop
    execute format('delete from %I where dia >= $1', v || '_cache') using desde;
    execute format('with ins as (insert into %I select v.*, now() from %I v where v.dia >= $1 returning 1) select count(*)::int from ins', v || '_cache', v) using desde into m;
    n := n + m;
  end loop;

  -- Las huellas de «vistas sin repetidos» de hace más de 2 días ya no sirven (solo cuentan el día).
  delete from business_view_marks where day < hoy - 2;

  insert into platform_config (key, value, note, updated_by) values ('metricas_ventana_at', to_jsonb(now()), 'Los derivados de Analítica se rehicieron (barrido).', 'sistema')
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = 'sistema';
  if desde <= date '2000-01-02' then
    insert into platform_config (key, value, note, updated_by) values ('metricas_completo_at', to_jsonb(now()), 'Los derivados de Analítica se rehicieron con toda la historia (barrido).', 'sistema')
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = 'sistema';
  end if;
  perform set_config('tl.analitica_desde', '', true);
  perform set_config('tl.metricas_barrido', 'off', true);
  return n;
end $$;

-- ── Las vistas de Analítica de Eventos leen con los derechos de quien consulta ──
alter view evt_analitica_dia set (security_invoker = true);
alter view evt_ventas_negocio_dia set (security_invoker = true);
alter view evp_analitica_dia set (security_invoker = true);

-- Analítica (Super Admin › Analítica, por la réplica con tolatino_lectura): solo sumas de los cobros por ciudad, negocio, tipo de operación, tipo de
-- cobro y estado, y si la operación (o el cobro) cae en los últimos p_dias. Ni persona, ni tarjeta, ni referencia de Stripe. Como su dueño: la lectura
-- no ve los cobros fila a fila (RLS forzada, la política es solo para tolatino_app).
create or replace function analitica_cobros(p_ciudades text[], p_dias integer)
returns table (ciudad_op text, ciudad_cobro text, negocio text, tipo_op text, tipo_cobro text, estado text, perdio boolean, no_llegaron boolean, en_envio boolean, en_cobro boolean,
               cobros integer, monto_cents bigint, devuelto_cents bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  -- La app (sin réplica aparte) declara quién pide: el equipo o el sistema. session_user, no current_user (aquí dentro es el dueño). La lectura no declara.
  if session_user = 'tolatino_app' then perform acceso_exigir_ve_todo('analitica_cobros'); end if;
  return query
  select o.city_id, p.city_id, p.business_id, o.kind, p.kind, p.status, coalesce((o.details->>'perdio')::boolean, false), coalesce(o.status_detail in ('nollegaron', 'noid'), false),
         coalesce(o.sent_at > now() - make_interval(days => p_dias), false), p.created_at > now() - make_interval(days => p_dias),
         count(*)::int, sum(p.amount_cents)::bigint, sum(p.refunded_cents)::bigint
    from payments p join operations o on o.id = p.operation_id
   where (o.sent_at > now() - make_interval(days => p_dias) or p.created_at > now() - make_interval(days => p_dias))
     and (coalesce(cardinality(p_ciudades), 0) = 0 or o.city_id = any(p_ciudades) or p.city_id = any(p_ciudades))
   group by 1, 2, 3, 4, 5, 6, 7, 8, 9, 10;
end $$;
revoke execute on function analitica_cobros(text[], integer) from public;
-- La lectura (réplica); y la app, porque sin DATABASE_URL_ANALISIS (sandbox, pruebas) dbAnalisis() es la conexión principal.
grant execute on function analitica_cobros(text[], integer) to tolatino_lectura, tolatino_app;

revoke execute on function acceso_exigir_pago(bigint, text) from public;
revoke execute on function refunds_al_banco(bigint), metricas_resumir(date), evt_liq_calc(bigint), evt_liq_retener_nuevo(bigint, text), evt_liq_fallidas(bigint),
  evt_liq_otro_lado(bigint, text), drive_transferencia_resta(bigint) from public;
grant execute on function refunds_al_banco(bigint), metricas_resumir(date), evt_liq_calc(bigint), evt_liq_retener_nuevo(bigint, text), evt_liq_fallidas(bigint),
  evt_liq_otro_lado(bigint, text), drive_transferencia_resta(bigint) to tolatino_app;
grant execute on function acceso_exigir_pago(bigint, text) to tolatino_app;
revoke execute on function refunds_tope(), private_event_quotes_antes(), support_refunds_antes(), disputes_une_cobro(), payments_une_disputas(),
  drive_recoveries_antes(), refunds_conserva_drive() from public;

-- Los permisos del rol de la app (como en cada migración que crea una función: guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
