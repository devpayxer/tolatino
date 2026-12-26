-- 1402 · 26 dic (F-2, KZ, LG) · Pagarle al negocio lo de sus ventas con fecha: el cobro se queda en la plataforma y se transfiere al día siguiente de cada día de entrega. Motor: apps/web/lib/fogon-liquidacion.ts.
--   · Solo lo entregado (o cerrado porque nadie lo recogió o recibió). Cada pedido entra en UNA liquidación (llave primaria) y sus cuentas quedan escritas; lo retenido entra en una posterior.
--   · neto = cobrado - devuelto - perdido en disputa - comisión - impuesto - cargos del cliente. Lo que se devuelve sale de los productos y baja en esa proporción la comisión, el impuesto y los cargos; el envío y la propina son del negocio. Las partes suman siempre lo que quedó.
--   · Lo devuelto o perdido DESPUÉS de transferir se le revierte de su transferencia; lo que no se pudo revertir se resta de la siguiente.
--   · Cada quien cobra lo que vendió: por tramo de dueño, como en los eventos (1247).
-- compatible: tablas y funciones nuevas. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create table if not exists fogon_liquidaciones (
  id              bigint generated always as identity primary key,
  business_id     text not null references businesses(id),
  city_id         text not null references cities(id),
  tramo           bigint not null default 0,
  dia             date not null, -- el día (de su ciudad) en que se paga
  pedidos         integer not null check (pedidos > 0),
  cobrado_cents   integer not null check (cobrado_cents >= 0),
  devuelto_cents  integer not null check (devuelto_cents >= 0),
  perdido_cents   integer not null check (perdido_cents >= 0),
  comision_cents  integer not null check (comision_cents >= 0),
  impuesto_cents  integer not null check (impuesto_cents >= 0),
  cargos_cents    integer not null check (cargos_cents >= 0),
  resta_cents     integer not null default 0 check (resta_cents >= 0), -- lo que debía de una anterior
  net_cents       integer not null check (net_cents >= 0),
  destino         text not null,
  status          text not null default 'paying' check (status in ('paying', 'paid')),
  key_n           smallint not null default 0 check (key_n between 0 and 1000), -- cambia solo cuando Stripe contestó que no
  key_from        timestamptz not null default now(),
  attempts        integer not null default 0,
  next_at         timestamptz not null default now(),
  last_error      text,
  sent_at         timestamptz,
  gateway_ref     text, -- por dónde se la busca en Stripe (tl_intencion), anotado antes de mandarla
  transfer_id     text,
  paid_at         timestamptz,
  created_at      timestamptz not null default now(),
  constraint fogon_liquidaciones_cuadra check (net_cents = cobrado_cents - devuelto_cents - perdido_cents - comision_cents - impuesto_cents - cargos_cents - resta_cents),
  constraint fogon_liquidaciones_pagada check (status <> 'paid' or paid_at is not null and (net_cents = 0 or transfer_id is not null))
);
create index if not exists fogon_liquidaciones_negocio_idx on fogon_liquidaciones (business_id, id desc);
create index if not exists fogon_liquidaciones_vivas_idx on fogon_liquidaciones (next_at) where status = 'paying';
create table if not exists fogon_liquidacion_pedidos (
  operation_id   bigint primary key references operations(id), -- un pedido, una liquidación
  liquidacion_id bigint not null references fogon_liquidaciones(id),
  business_id    text not null references businesses(id),
  city_id        text not null references cities(id),
  neto_cents     integer not null check (neto_cents >= 0),
  created_at     timestamptz not null default now()
);
create index if not exists fogon_liquidacion_pedidos_liq_idx on fogon_liquidacion_pedidos (liquidacion_id);
create table if not exists fogon_reversas (
  id             bigint generated always as identity primary key,
  liquidacion_id bigint not null references fogon_liquidaciones(id),
  operation_id   bigint not null references operations(id),
  business_id    text not null references businesses(id),
  city_id        text not null references cities(id),
  tramo          bigint not null,
  amount_cents   integer not null check (amount_cents > 0),
  status         text not null default 'pending' check (status in ('pending', 'done', 'resta')), -- resta: no se pudo revertir; sale de su siguiente pago
  restado_cents  integer not null default 0 check (restado_cents >= 0),
  attempts       integer not null default 0,
  last_error     text,
  reversal_id    text,
  sent_at        timestamptz,
  last_sent_at   timestamptz,
  gateway_ref    text, -- por dónde se la busca en Stripe (tl_intencion), anotado antes de mandarla
  key_from       timestamptz, -- desde cuándo vale su llave, si Stripe dijo que nunca llegó
  manual_at      timestamptz, -- la resolvió una persona del equipo en Stripe
  done_at        timestamptz,
  created_at     timestamptz not null default now(),
  constraint fogon_reversas_restado check (restado_cents <= amount_cents and (status = 'resta' or restado_cents = 0))
);
create index if not exists fogon_reversas_op_idx on fogon_reversas (operation_id);
create index if not exists fogon_reversas_vivas_idx on fogon_reversas (created_at) where status = 'pending';
create index if not exists fogon_reversas_resta_idx on fogon_reversas (business_id, tramo) where status = 'resta';

create index if not exists operation_encargos_fogon_idx on operation_encargos (fecha, operation_id) where clase = 'fogon';

-- ── De quién es cada cosa: el negocio ve lo suyo; escribe solo el sistema ──
do $$ declare t text; begin
  foreach t in array array['fogon_liquidaciones', 'fogon_liquidacion_pedidos', 'fogon_reversas'] loop
    execute format('alter table %I enable row level security', t); execute format('alter table %I force row level security', t);
    execute format('drop policy if exists lee on %I', t); execute format('drop policy if exists escribe on %I', t);
    execute format('create policy lee on %I for select to tolatino_app using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false))', t);
    execute format('create policy escribe on %I to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()))', t);
  end loop;
end $$;

-- ── El dinero de un pedido, hoy ──
create or replace function fogon_dinero(p_op bigint, out cobrado int, out devuelto int, out perdido int, out comision int, out impuesto int, out cargos int, out neto int) language sql stable security definer set search_path = public, pg_temp as $$
  with p as (select p.id, p.amount_cents as amt, greatest(0, p.fee_cents - coalesce(p.service_cents, 0)) as com, coalesce(p.service_cents, 0) as serv, o.tax_cents as tax, greatest(0, p.amount_cents - coalesce(o.delivery_cents, 0) - coalesce(o.tip_cents, 0)) as prod
               from payments p join operations o on o.id = p.operation_id where p.operation_id = p_op and p.kind = 'full' and p.transfer_group like 'fog-%' and p.status in ('captured', 'partially_refunded', 'refunded')),
  d as (select p.*, least(p.amt, coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and not r.keep_transfer /* esa la puso To'Latino */ and (r.status in ('pending', 'done') or r.status = 'failed' and r.outside_at is not null)), 0))::int as dev,
               coalesce((select sum(x.amount_cents) from disputes x where x.payment_id = p.id and x.status in ('lost', 'accepted')), 0)::int as lost from p),
  q as (select d.*, least(lost, amt - dev) as per, amt - dev - least(lost, amt - dev) as rest from d),
  -- Lo que se devuelve sale primero de los productos: el envío y la propina son enteros del negocio («nadie lo recibió» deja justo eso). Comisión, impuesto y cargos bajan con los productos; el negocio se queda con lo que resta, al centavo.
  v as (select q.*, coalesce(greatest(0, prod - dev - per)::numeric / nullif(prod, 0), 0) as f from q),
  w as (select v.*, round(com * f)::int as c1, round(tax * f)::int as t1, round(serv * f)::int as s1 from v)
  select amt, dev, per, least(c1, rest), least(t1, rest - least(c1, rest)), least(s1, rest - least(c1, rest) - least(t1, rest - least(c1, rest))), greatest(0, rest - c1 - t1 - s1) from w $$;
-- Terminó y lo que quedó cobrado es del negocio: entregado, cerrado porque nadie lo recogió o recibió, o cancelado quedándose una parte (refund_dues ya hecha).
create or replace function fogon_terminado(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select o.status = 'done' or o.status = 'cancelled' and (coalesce(o.cancel_reason, '') in ('no_recogido', 'enc_nadie', 'nadie') or exists (select 1 from refund_dues d where d.operation_id = o.id and d.status = 'done' and d.keep_cents > 0))
    from operations o where o.id = p_op $$;
create or replace function fogon_cuenta(p_negocio text, p_tramo bigint) returns table (cuenta text, recibe boolean) language sql stable security definer set search_path = public, pg_temp as $$
  with d as (select evt_tramo_dueno(p_negocio, p_tramo) as uid),
       k as (select a.stripe_account_id, a.payouts_enabled and not a.payouts_paused as va, 0 as n, a.created_at as t from d join stripe_accounts a on a.business_id = p_negocio
              where cuenta_que_queda(a.owner_user_id) = d.uid or not exists (select 1 from business_owner_changes o where o.business_id = p_negocio)
             union all
             select p.stripe_account_id, p.payouts_enabled and not p.payouts_paused, 1, p.until_at from d join stripe_accounts_past p on p.business_id = p_negocio and cuenta_que_queda(p.owner_user_id) = d.uid where p.restored_at is null)
  select k.stripe_account_id, coalesce(k.va, false) from k order by k.n, k.t desc limit 1 $$;
-- Congelado por el equipo: suspendido, o con sus pagos detenidos por seguridad.
create or replace function fogon_frenado(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select evt_liq_congelado(p_negocio) or exists (select 1 from businesses b where b.id = p_negocio and b.status = 'suspended') $$;
-- Lo que falta por pagarle a un negocio (o a todos), pedido por pedido, y por qué espera. razon null = se paga ya.
create or replace function fogon_por_pagar(p_negocio text default null) returns table (operation_id bigint, business_id text, city_id text, tramo bigint, fecha date, cobrado int, devuelto int, perdido int, comision int, impuesto int, cargos int, neto int, razon text)
language sql stable security definer set search_path = public, pg_temp as $$
  with o as (
    select o.*, e.fecha as dia, evt_tramo(o.business_id, o.sent_at) as tr, p.id as pid, p.stripe_payment_intent as pi, p.amount_cents as amt from operation_encargos e join operations o on o.id = e.operation_id
      join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group like 'fog-%' and p.status in ('captured', 'partially_refunded', 'refunded')
     where e.clase = 'fogon' and (p_negocio is null or e.business_id = p_negocio) and e.fecha > (now() - interval '400 days')::date
       and not exists (select 1 from fogon_liquidacion_pedidos l where l.operation_id = o.id)
       and (o.status in ('confirmed', 'done') or o.status = 'cancelled' and p.status <> 'refunded'))
  select o.id, o.business_id, o.city_id, o.tr, o.dia, m.cobrado, m.devuelto, m.perdido, m.comision, m.impuesto, m.cargos, m.neto,
         case when o.status = 'confirmed' then 'sin_entregar'
              when cobro_en_disputa(o.pid) then 'disputa'
              when exists (select 1 from refunds r where r.payment_id = o.pid and (r.status = 'pending' or r.status = 'failed' and r.manual_at is null and r.outside_at is null and r.chargeback_at is null and not exists (select 1 from refunds y where y.retry_of = r.id)))
                or exists (select 1 from refund_dues d where d.operation_id = o.id and d.done_at is null) then 'devolucion'
              when not fogon_terminado(o.id) then 'devolucion'
              when exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved') then 'reclamo'
              when fogon_frenado(o.business_id) then 'seguridad'
              when greatest(o.dia, (coalesce(o.done_at, o.cancelled_at, o.updated_at) at time zone zona_ciudad(o.city_id))::date) >= (now() at time zone zona_ciudad(o.city_id))::date then 'manana'
              when k.cuenta is null or not k.recibe then 'cuenta'
              when (left(o.pi, 7) = 'pi_sim_') <> (left(k.cuenta, 9) = 'acct_sim_') then 'modo'
              -- Su primera vez y mucho dinero: espera una semana (lo que dura un reclamo) y sale solo.
              when o.dia > (now() - interval '7 days')::date and not exists (select 1 from fogon_liquidaciones l where l.business_id = o.business_id and l.status = 'paid' and l.net_cents > 0 and l.created_at < now() - interval '7 days' and evt_tramo_dueno(o.business_id, l.tramo) is not distinct from evt_tramo_dueno(o.business_id, o.tr))
                   and sum(o.amt) over (partition by o.business_id, o.tr) > cfg_int('evt_retener_nuevo_cents') then 'nuevo'
         end
    from o cross join lateral fogon_dinero(o.id) m left join lateral fogon_cuenta(o.business_id, o.tr) k on true $$;

-- ── Las reglas, en la base ──
create or replace function fogon_liquidacion_pedidos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o operations; dia date; l fogon_liquidaciones;
begin
  if tg_op <> 'INSERT' then raise exception 'fogon_liquidacion_pedidos: solo inserción'; end if;
  select * into o from operations where id = new.operation_id for share;
  select fecha into dia from operation_encargos where operation_id = new.operation_id and clase = 'fogon';
  select * into l from fogon_liquidaciones where id = new.liquidacion_id;
  if dia is null or fogon_terminado(new.operation_id) is not true then raise exception 'fogon: sin entregar no se paga' using hint = 'fogon_sin_entregar'; end if;
  if dia >= (now() at time zone zona_ciudad(o.city_id))::date then raise exception 'fogon: se paga desde el día siguiente' using hint = 'fogon_sin_entregar'; end if;
  if l.business_id <> o.business_id or l.tramo <> evt_tramo(o.business_id, o.sent_at) then raise exception 'fogon: ese pedido lo vendió otro'; end if;
  new.business_id := o.business_id; new.city_id := o.city_id;
  return new;
end $$;
drop trigger if exists fogon_liquidacion_pedidos_antes on fogon_liquidacion_pedidos;
create trigger fogon_liquidacion_pedidos_antes before insert or update or delete on fogon_liquidacion_pedidos for each row execute function fogon_liquidacion_pedidos_antes();
create or replace function fogon_liquidaciones_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception '%: nada se borra', tg_table_name; end if;
  if tg_table_name = 'fogon_liquidaciones' then
    if (new.business_id, new.city_id, new.tramo, new.dia, new.pedidos, new.cobrado_cents, new.devuelto_cents, new.perdido_cents, new.comision_cents, new.impuesto_cents, new.cargos_cents, new.resta_cents, new.net_cents, new.destino)
       is distinct from (old.business_id, old.city_id, old.tramo, old.dia, old.pedidos, old.cobrado_cents, old.devuelto_cents, old.perdido_cents, old.comision_cents, old.impuesto_cents, old.cargos_cents, old.resta_cents, old.net_cents, old.destino) then
      raise exception 'fogon_liquidaciones: el monto y el destino no cambian';
    end if;
    if old.status = 'paid' then raise exception 'fogon_liquidaciones: una pagada no cambia'; end if;
    if new.key_n not in (old.key_n, old.key_n + 1) then raise exception 'fogon_liquidaciones: la llave avanza de una en una'; end if;
  else
    if (new.liquidacion_id, new.operation_id, new.business_id, new.tramo, new.amount_cents) is distinct from (old.liquidacion_id, old.operation_id, old.business_id, old.tramo, old.amount_cents) or old.status <> 'pending' and new.status <> old.status or new.restado_cents < old.restado_cents then
      raise exception 'fogon_reversas: lo que se revierte no cambia';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists fogon_liquidaciones_antes on fogon_liquidaciones;
create trigger fogon_liquidaciones_antes before update or delete on fogon_liquidaciones for each row execute function fogon_liquidaciones_antes();
drop trigger if exists fogon_reversas_antes on fogon_reversas;
create trigger fogon_reversas_antes before update or delete on fogon_reversas for each row execute function fogon_liquidaciones_antes();

-- Junta lo que ya se le puede pagar a un negocio, una por tramo de dueño, y resta lo que debía. Un negocio a la vez.
create or replace function fogon_liquidar(p_negocio text) returns setof bigint language plpgsql as $$
declare t record; r record; liq bigint; resta int; falta int; toma int; cta text; foto jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('fogon-liq:' || p_negocio, 0));
  -- Una sola foto: el total y las cuentas de cada pedido salen de la misma lectura. Lo que cambie después se revierte (fogon_anotar_reversas).
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into foto from fogon_por_pagar(p_negocio) x where x.razon is null;
  for t in select x.tramo, min(x.city_id) as city, count(*)::int as n, sum(x.cobrado)::int as cob, sum(x.devuelto)::int as dev, sum(x.perdido)::int as per, sum(x.comision)::int as com, sum(x.impuesto)::int as imp, sum(x.cargos)::int as car, sum(x.neto)::int as neto from jsonb_to_recordset(foto) as x (operation_id bigint, business_id text, city_id text, tramo bigint, cobrado int, devuelto int, perdido int, comision int, impuesto int, cargos int, neto int) group by x.tramo order by x.tramo loop
    select k.cuenta into cta from fogon_cuenta(p_negocio, t.tramo) k;
    select least(t.neto, coalesce(sum(v.amount_cents - v.restado_cents), 0))::int into resta from fogon_reversas v where v.business_id = p_negocio and v.tramo = t.tramo and v.status = 'resta';
    insert into fogon_liquidaciones (business_id, city_id, tramo, dia, pedidos, cobrado_cents, devuelto_cents, perdido_cents, comision_cents, impuesto_cents, cargos_cents, resta_cents, net_cents, destino)
      values (p_negocio, t.city, t.tramo, (now() at time zone zona_ciudad(t.city))::date, t.n, t.cob, t.dev, t.per, t.com, t.imp, t.car, resta, t.neto - resta, cta) returning id into liq;
    insert into fogon_liquidacion_pedidos (operation_id, liquidacion_id, business_id, city_id, neto_cents) select x.operation_id, liq, x.business_id, x.city_id, x.neto from jsonb_to_recordset(foto) as x (operation_id bigint, business_id text, city_id text, tramo bigint, cobrado int, devuelto int, perdido int, comision int, impuesto int, cargos int, neto int) where x.tramo = t.tramo order by x.operation_id;
    falta := resta;
    for r in select v.id, v.amount_cents - v.restado_cents as q from fogon_reversas v where v.business_id = p_negocio and v.tramo = t.tramo and v.status = 'resta' and v.restado_cents < v.amount_cents order by v.id for update loop
      exit when falta <= 0; toma := least(falta, r.q);
      update fogon_reversas set restado_cents = restado_cents + toma where id = r.id; falta := falta - toma;
    end loop;
    return next liq;
  end loop;
end $$;
-- Lo devuelto o perdido después de pagado que todavía no se le descontó, pedido por pedido.
create or replace function fogon_anotar_reversas() returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  perform acceso_exigir_sistema('fogon_anotar_reversas');
  perform pg_advisory_xact_lock(hashtextextended('fogon-reversas', 0));
  with x as (insert into fogon_reversas (liquidacion_id, operation_id, business_id, city_id, tramo, amount_cents)
    select l.id, x.operation_id, x.business_id, x.city_id, l.tramo, x.neto_cents - m.neto - coalesce(v.ya, 0)
      from fogon_liquidacion_pedidos x join fogon_liquidaciones l on l.id = x.liquidacion_id and l.status = 'paid' cross join lateral fogon_dinero(x.operation_id) m
      left join lateral (select sum(y.amount_cents)::int as ya from fogon_reversas y where y.operation_id = x.operation_id) v on true
     where x.created_at > now() - interval '400 days' and x.neto_cents - m.neto - coalesce(v.ya, 0) > 0
       -- Una devolución en camino todavía puede no salir: se espera a que se haga.
       and not exists (select 1 from refunds r join payments p on p.id = r.payment_id where p.operation_id = x.operation_id and r.status = 'pending')
       and exists (select 1 from payments p where p.operation_id = x.operation_id and (p.status <> 'captured' or exists (select 1 from disputes d where d.payment_id = p.id)))
  returning 1) select count(*)::int into n from x;
  return n;
end $$;
revoke execute on function fogon_terminado(bigint), fogon_dinero(bigint), fogon_cuenta(text, bigint), fogon_por_pagar(text), fogon_frenado(text), fogon_anotar_reversas(), fogon_liquidacion_pedidos_antes() from public;
grant execute on function fogon_terminado(bigint), fogon_dinero(bigint), fogon_cuenta(text, bigint), fogon_por_pagar(text), fogon_frenado(text), fogon_anotar_reversas() to tolatino_app;

-- Preguntarle a la pasarela (0203) también por estas dos.
alter table gateway_checks drop constraint if exists gateway_checks_subject_kind_check;
alter table gateway_checks add constraint gateway_checks_subject_kind_check check (subject_kind in ('subscription_charges', 'offsession_charges', 'event_settlements', 'hold_renewals', 'gateway_refunds', 'refunds', 'event_settlement_reversals', 'sponsorship_refunds', 'leg_charge_refunds', 'driver_payout_reversals', 'driver_payouts', 'leg_charges', 'driver_payout_extra_reversals', 'fogon_liquidaciones', 'fogon_reversas'));

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, v.grp, t.pref, t.sms, t.sms_mode, t.push, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values ('fog_pago', 'biz', 'evt_pago', '{"es":"Te pagamos lo de tus ventas con fecha","en":"We paid you for your dated sales"}', '{"es":"{pedidos}: {monto} van a tu banco. Lo ves en Panel › Cobros.","en":"{pedidos}: {monto} is on its way to your bank. See it in Dashboard › Payouts."}'),
               ('fog_pago_antes', 'biz', 'evt_pago_antes', '{"es":"Te pagamos lo que vendiste","en":"We paid you for what you sold"}', '{"es":"{pedidos}: {monto} van a tu banco. Son los pedidos que se vendieron cuando {negocio} era tuyo.","en":"{pedidos}: {monto} is on its way to your bank. These orders were sold while {negocio} was yours."}'),
               ('biz_ape_sin_marcar', 'biz', 'biz_ape_prep', '{"es":"Un pedido quedó sin cerrar","en":"An order was left open"}', '{"es":"El pedido #{num} era para el {dia}. Márcalo entregado o di qué pasó: hasta entonces su dinero no sale.","en":"Order #{num} was for {dia}. Mark it handed over or say what happened: its money is not paid out until then."}')) v (key, grp, de, title, body)
  join notif_templates t on t.key = v.de
on conflict (key) do nothing;
select tolatino_privilegios();
commit;
