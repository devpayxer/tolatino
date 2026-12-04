-- 0269 · Bloque 9w-2 · Dinero del repartidor independiente (decisiones AZ y BA, 3 dic; plan docs/diseno/plan/repartidor-envios-mandao.md §2.5, §3 y §8).
-- Sin pantallas (las del repartidor son 9w-8 y las del admin 9w-9). Todo detrás de sus interruptores, APAGADOS de fábrica. Idempotente; solo expande;
-- nada se borra (estados). No toca el camino de cobro de los pedidos de hoy (payments, cobros.ts): lo de los independientes va en sus propias tablas.
--
-- (1) Interruptores «repartidor.dinero» (cobros por tramo, libro y pagos) y «repartidor.cobrar_ahora» (el pago al momento), por persona (scopable:
--     la base los lee con flag_para). Apagados: la base no deja cobrar un tramo ni pagar a nadie mientras lo estén.
-- (2) driver_stripe_accounts: la cuenta Express de la PERSONA (no de un negocio), con pagos manuales (el lunes los manda To'Latino) y su pausa con motivo.
-- (3) leg_charges: el cobro de cada tramo con CARGOS Y TRANSFERENCIAS SEPARADOS (el dinero queda en la plataforma con transfer_group 'leg-<tramo>', como
--     los boletos). Retener al pedir, capturar al «Recogí» (y SOLO con repartidor: sinRepartidorSinCobro), soltar si nadie lo tomó. Lo que se cobra y lo
--     que gana el repartidor salen de la cotización guardada (0268), nunca del cliente: tramo = precio al cliente / pago al repartidor de la cotización;
--     vuelta = el pago al repartidor de su cotización, sin comisión; cancelación con el repartidor en camino = cancel_cents de la tarifa de la cotización,
--     entero al repartidor; propina = su propio cargo, 100 % del repartidor (propinaIntegra: la base impone driver = monto, plataforma = 0).
--     leg_id SIN llave foránea: delivery_legs nace en 9w-3; la FK se ata en 9w-12 (LAUNCH).
-- (4) driver_ledger: el libro del repartidor, SOLO INSERCIÓN, con su llave única por asiento. Lo que entra sale de un cobro capturado (monto, persona y
--     tramo los pone la base desde el cobro); lo que sale, de un pago (driver_payouts); ajustes y reclamos, con quién y por qué.
-- (5) driver_balances: el saldo DERIVADO (caché del libro). Solo lo escribe el trigger del libro; nunca baja de cero (no hay sobregiro, ni por un
--     reclamo: lo que no alcanza se gestiona fuera, con nota). driver_saldo / driver_disponible / driver_libro_cuadra lo leen y lo comprueban.
-- (6) driver_payouts: el pago del lunes (uno por persona y semana ISO: weekly:<persona>:<semana>) y «Cobrar ahora» (cargo de la tarifa: fijo hasta el
--     umbral y % encima, mínimo y veces al día de la tarifa de la ciudad). La base bloquea el saldo, calcula el cargo, cuenta las veces del día y no deja
--     pedir más que lo disponible (lo retenido por una disputa abierta y lo de un pago fallido que todavía no volvió a la plataforma no cuentan). El asiento
--     del pago y el de su cargo los escribe la base al nacer el pago; un pago que falla devuelve monto y cargo con su asiento (una vez).
-- (7) Lo que dice Stripe: el payout del repartidor vive también en payouts (el libro de pagos al banco de 0141, que concilia); su estado pasa a
--     driver_payouts por trigger. disputes.leg_charge_id ata la disputa al cobro del tramo.
-- (3b) leg_charge_refunds y (6b) driver_payout_reversals: lo que SALE (la devolución al cliente de un tramo, la reversión de la transferencia de un pago
--     fallido) es una intención como la de 9t7: que se manda (sent_at) y su dato buscable (gateway_ref) antes de la pasarela, una vez; la llave vuelve a
--     valer solo una vez por ventana. Al repartidor la devolución no le quita nada (To'Latino absorbe).
-- (8) Configuración › Dinero: el costo de Connect (cuenta activa al mes, por payout, % del pago al momento) y el aviso del mes; money_alerts suma
--     'connect_cost'. Plantillas del repartidor: pago enviado y pago fallido.
-- compatible: driver_indep_requisitos sigue devolviendo false para todos (como en la 0268: nadie es independiente activo todavía); money_alerts solo
-- AMPLÍA su lista (la app anterior escribe tipos que siguen valiendo); disputes suma una columna nula que la app anterior no manda; el trigger nuevo de
-- payouts solo toca driver_payouts (vacía hasta que se encienda repartidor.dinero); lo demás son tablas y funciones nuevas que la app anterior no usa.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) Interruptores (apagados de fábrica) ════════════════════
insert into feature_flags (key, enabled, note, updated_by, scopable) values
  ('repartidor.dinero', false, 'Dinero de los repartidores independientes (9w-2): cobro por tramo con cargos separados, libro, pago del lunes. Apagado: la base no cobra tramos ni paga a nadie.', 'migración 0269', true),
  ('repartidor.cobrar_ahora', false, '«Cobrar ahora» del repartidor independiente (9w-2): el pago al momento con su cargo. Apagado: solo el pago del lunes.', 'migración 0269', true)
on conflict (key) do nothing;

-- ════════════════════ (8a) Configuración › Dinero ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('repartidor_pago_dia', 1, 5, 1, '{"es":"día de la semana (1 = lunes)","en":"weekday (1 = Monday)"}', 'dinero', '{"es":"Pago a los repartidores independientes","en":"Independent driver payout"}',
    '{"es":"El día en que To''Latino manda a cada repartidor independiente lo que ganó la semana anterior, gratis.","en":"The day To''Latino sends each independent driver what they earned the previous week, for free."}',
    false, '{"es":"Fijo los lunes por decisión del fundador (BA).","en":"Fixed on Mondays by founder decision (BA)."}', null, 956),
  ('connect_cuenta_mes_cents', 0, 1000, 200, '{"es":"centavos","en":"cents"}', 'dinero', '{"es":"Costo de Connect · cuenta activa al mes","en":"Connect cost · active account per month"}',
    '{"es":"Lo que Stripe cobra a To''Latino por cada cuenta de repartidor que recibió un pago en el mes. Solo para estimar el costo y avisar.","en":"What Stripe charges To''Latino for each driver account that received a payout in the month. Only to estimate the cost and alert."}',
    true, null, null, 957),
  ('connect_pago_cents', 0, 500, 25, '{"es":"centavos","en":"cents"}', 'dinero', '{"es":"Costo de Connect · por pago al banco","en":"Connect cost · per bank payout"}',
    '{"es":"Lo que Stripe cobra a To''Latino por cada pago al banco de un repartidor. Solo para estimar el costo y avisar.","en":"What Stripe charges To''Latino for each driver bank payout. Only to estimate the cost and alert."}',
    true, null, null, 958),
  ('connect_instant_bp', 0, 500, 150, '{"es":"centésimas de punto (150 = 1.5 %)","en":"basis points (150 = 1.5%)"}', 'dinero', '{"es":"Costo de Connect · pago al momento","en":"Connect cost · instant payout"}',
    '{"es":"El porcentaje que Stripe cobra a To''Latino por cada «Cobrar ahora». Solo para estimar el costo y avisar; lo que paga el repartidor sale de la tarifa de su ciudad.","en":"The percentage Stripe charges To''Latino for each «Cash out now». Only to estimate the cost and alert; what the driver pays comes from their city rate."}',
    true, null, null, 959),
  ('connect_tope_mes_cents', 0, 10000000, 20000, '{"es":"centavos","en":"cents"}', 'dinero', '{"es":"Costo de Connect · aviso del mes","en":"Connect cost · monthly alert"}',
    '{"es":"Si el costo estimado de Connect del mes pasa de esto, el equipo de dinero recibe una alerta (una vez al mes).","en":"If the estimated Connect cost for the month goes over this, the money team gets an alert (once a month)."}',
    true, null, null, 960)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

-- (8b) money_alerts suma 'connect_cost' (diminuta: se valida al momento).
alter table money_alerts drop constraint if exists money_alerts_kind_check;
alter table money_alerts add constraint money_alerts_kind_check
  check (kind in ('refund_stuck', 'transfer_reversal_stuck', 'dispute_due', 'recon_diff', 'recon_no_corrio', 'payout_failed', 'refund_failed', 'charge_unapplied',
                  'transfer_stuck', 'charge_stuck', 'offsession_stuck', 'offsession_unapplied', 'gateway_review', 'hold_stuck', 'extra_refund_stuck', 'notice_stuck',
                  'account_missing', 'webhook_stuck', 'connect_cost')) not valid;
alter table money_alerts validate constraint money_alerts_kind_check;

-- La tarifa vigente de la ciudad (sin las anuladas), para la base.
create or replace function reparto_tarifa_vigente(p_city text) returns delivery_rates language sql stable as $$
  select x.* from delivery_rates x where x.city_id = p_city and x.effective_from <= now()
     and not exists (select 1 from delivery_rate_voids v where v.rate_id = x.id) order by x.effective_from desc, x.id desc limit 1
$$;

-- ¿Encendido para esta persona? (flag_para, 0140: su ciudad y su cubeta).
create or replace function repartidor_dinero_on(u uuid) returns boolean language sql stable as $$
  select flag_para('repartidor.dinero', u)
$$;

-- ════════════════════ (2) La cuenta Express de la persona ════════════════════
create table if not exists driver_stripe_accounts (
  user_id           uuid primary key references users (id),
  city_id           text not null references cities (id),
  stripe_account_id text not null unique check (stripe_account_id ~ '^acct_[A-Za-z0-9_-]{3,200}$'),
  status            text not null default 'pending' check (status in ('pending', 'enabled', 'restricted')),
  payouts_enabled   boolean not null default false,
  instant_enabled   boolean not null default false,
  requirements      jsonb not null default '[]'::jsonb check (jsonb_typeof(requirements) = 'array'),
  bank_last4        text check (bank_last4 ~ '^[0-9]{4}$'),
  payouts_paused    boolean not null default false,
  paused_reason     text check (char_length(btrim(paused_reason)) between 3 and 200),
  paused_by         uuid references users (id),
  paused_at         timestamptz,
  simulated         boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint driver_stripe_accounts_pausa check (not payouts_paused or (paused_reason is not null and paused_by is not null and paused_at is not null)),
  constraint driver_stripe_accounts_sim check (simulated = (stripe_account_id ~ '^acct_sim_'))
);
create index if not exists driver_stripe_accounts_ciudad on driver_stripe_accounts (city_id, status);

create or replace function driver_stripe_accounts_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'driver_stripe_accounts: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    select p.city_id into new.city_id from driver_profiles p where p.user_id = new.user_id;
    if new.city_id is null then raise exception 'driver_stripe_accounts: % no es repartidor (sin driver_profiles)', new.user_id; end if;
    new.created_at := now();
  elsif (new.user_id, new.stripe_account_id, new.simulated, new.created_at) is distinct from (old.user_id, old.stripe_account_id, old.simulated, old.created_at) then
    raise exception 'driver_stripe_accounts: la persona, la cuenta y su origen no cambian';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists driver_stripe_accounts_antes on driver_stripe_accounts;
create trigger driver_stripe_accounts_antes before insert or update or delete on driver_stripe_accounts for each row execute function driver_stripe_accounts_antes();

-- El requisito de la cuenta de pagos para ser independiente activo ya existe; los papeles y antecedentes (9w-5) todavía no: nadie lo cumple aún.
create or replace function driver_indep_requisitos(u uuid) returns boolean language sql stable as $$
  select false and exists (select 1 from driver_stripe_accounts a where a.user_id = u and a.status = 'enabled' and a.payouts_enabled and not a.payouts_paused)
$$;

-- ════════════════════ (3) El cobro de cada tramo (cargos y transferencias separados) ════════════════════
create table if not exists leg_charges (
  id             bigint generated always as identity primary key,
  leg_id         bigint not null,                                     -- el tramo (delivery_legs nace en 9w-3; FK en 9w-12)
  kind           text not null check (kind in ('leg', 'tip', 'return', 'cancel')),
  city_id        text not null references cities (id),
  operation_id   bigint references operations (id),
  payer_user     uuid not null references users (id),
  quote_id       bigint references delivery_quotes (id),
  amount_cents   integer not null check (amount_cents > 0 and amount_cents <= 100000),
  driver_cents   integer not null check (driver_cents >= 0),
  platform_cents integer not null,                                    -- puede ser negativo: To'Latino pone la diferencia
  driver_user    uuid references users (id),
  pi             text unique check (pi ~ '^pi_[A-Za-z0-9_-]{3,250}$'),
  transfer_group text not null,
  status         text not null default 'pending' check (status in ('pending', 'held', 'captured', 'released', 'refunded', 'partially_refunded', 'failed')),
  refunded_cents integer not null default 0 check (refunded_cents >= 0),
  idem_key       text not null unique check (char_length(idem_key) between 3 and 200),
  failure_code   text check (char_length(failure_code) <= 60),
  simulated      boolean not null default false,
  created_at     timestamptz not null default now(),
  held_at        timestamptz,
  captured_at    timestamptz,
  released_at    timestamptz,
  updated_at     timestamptz not null default now(),
  constraint leg_charges_cuenta check (platform_cents = amount_cents - driver_cents),
  constraint leg_charges_propina check (kind <> 'tip' or (driver_cents = amount_cents and platform_cents = 0 and amount_cents <= 20000 and quote_id is null)),
  constraint leg_charges_cotizada check (kind = 'tip' or quote_id is not null),
  constraint leg_charges_sin_repartidor_sin_cobro check (status not in ('captured', 'refunded', 'partially_refunded') or (driver_user is not null and captured_at is not null and pi is not null)),
  constraint leg_charges_devuelto check (refunded_cents <= amount_cents and (refunded_cents = 0 or status in ('refunded', 'partially_refunded'))),
  constraint leg_charges_grupo check (transfer_group = 'leg-' || leg_id)
);
-- Un cobro vivo por tramo y tipo (soltado o fallido no cuenta: se puede volver a intentar con otra llave).
create unique index if not exists leg_charges_vivo on leg_charges (leg_id, kind) where status not in ('released', 'failed');
create index if not exists leg_charges_tramo on leg_charges (leg_id);
create index if not exists leg_charges_quien on leg_charges (payer_user, id);   -- el archivo de la persona y la purga (seudonimizar)
create index if not exists leg_charges_repartidor on leg_charges (driver_user, captured_at desc) where driver_user is not null;
create index if not exists leg_charges_pendientes on leg_charges (status, created_at) where status in ('pending', 'held');
create index if not exists leg_charges_dia on leg_charges (created_at);
create index if not exists leg_charges_ciudad on leg_charges (city_id, created_at desc);

create or replace function leg_charges_antes() returns trigger language plpgsql as $$
declare q delivery_quotes; base leg_charges; cancel integer;
begin
  if tg_op = 'DELETE' then raise exception 'leg_charges: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    -- El mismo cobro pedido otra vez (la misma llave): no es otro ni se vuelve a revisar (la cotización pudo vencer); la fila no se escribe y quien
    -- pidió lee la que quedó («on conflict do nothing» no alcanza: este trigger corre antes de mirar la llave).
    if exists (select 1 from leg_charges x where x.idem_key = new.idem_key) then return null; end if;
    if not repartidor_dinero_on(new.payer_user) then raise exception 'leg_charges: el dinero de los repartidores está apagado (repartidor.dinero)'; end if;
    if new.status <> 'pending' or new.pi is not null or new.driver_user is not null or new.refunded_cents <> 0 then
      raise exception 'leg_charges: un cobro nace pendiente, sin intento, sin repartidor y sin devoluciones';
    end if;
    if new.kind = 'tip' then
      -- La propina cuelga del cobro vivo del tramo y de quien lo pagó; entera al repartidor.
      select * into base from leg_charges b where b.leg_id = new.leg_id and b.kind = 'leg' and b.status not in ('released', 'failed') order by b.id desc limit 1;
      if base.id is null then raise exception 'leg_charges: propina sin el cobro de su tramo %', new.leg_id; end if;
      if base.payer_user <> new.payer_user then raise exception 'leg_charges: la propina la paga quien pagó el tramo'; end if;
      new.city_id := base.city_id; new.operation_id := base.operation_id; new.driver_cents := new.amount_cents;
    else
      select * into q from delivery_quotes x where x.id = new.quote_id;
      if q.id is null then raise exception 'leg_charges: cotización % no existe', new.quote_id; end if;
      if q.leg_id is not null and q.leg_id <> new.leg_id then raise exception 'leg_charges: la cotización % es de otro tramo', q.id; end if;
      new.city_id := q.city_id;
      if new.kind = 'leg' then
        if q.expires_at < now() then raise exception 'leg_charges: la cotización % venció', q.id; end if;
        new.amount_cents := q.customer_price_cents; new.driver_cents := q.driver_pay_cents;
      elsif new.kind = 'return' then
        -- La vuelta (lo que no se pudo entregar regresa): el pago del repartidor de su cotización, sin comisión de To'Latino.
        new.amount_cents := q.driver_pay_cents; new.driver_cents := q.driver_pay_cents;
      else
        -- Cancelación con el repartidor en camino: lo de la tarifa de ESA cotización, entero al repartidor.
        select r.cancel_cents into cancel from delivery_rates r where r.id = q.rate_id;
        if coalesce(cancel, 0) <= 0 then raise exception 'leg_charges: la tarifa de la cotización % no cobra cancelación', q.id; end if;
        new.amount_cents := cancel; new.driver_cents := cancel;
      end if;
    end if;
    new.platform_cents := new.amount_cents - new.driver_cents;
    new.transfer_group := 'leg-' || new.leg_id;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  -- UPDATE: lo que se cobró, a quién y de qué no cambia; el intento y el repartidor se escriben una vez; el estado solo avanza.
  if (new.id, new.leg_id, new.kind, new.city_id, new.operation_id, new.payer_user, new.quote_id, new.amount_cents, new.driver_cents, new.platform_cents,
      new.transfer_group, new.idem_key, new.created_at, new.simulated)
     is distinct from (old.id, old.leg_id, old.kind, old.city_id, old.operation_id, old.payer_user, old.quote_id, old.amount_cents, old.driver_cents, old.platform_cents,
      old.transfer_group, old.idem_key, old.created_at, old.simulated) then
    raise exception 'leg_charges: de un cobro solo cambian su intento, su repartidor y su estado';
  end if;
  if old.pi is not null and new.pi is distinct from old.pi then raise exception 'leg_charges: el intento se escribe una vez'; end if;
  if old.driver_user is not null and new.driver_user is distinct from old.driver_user then raise exception 'leg_charges: el repartidor se escribe una vez'; end if;
  if new.refunded_cents < old.refunded_cents then raise exception 'leg_charges: lo devuelto solo crece'; end if;
  if new.status <> old.status and not (
       (old.status = 'pending' and new.status in ('held', 'failed'))
    or (old.status = 'held' and new.status in ('captured', 'released', 'failed'))
    or (old.status = 'captured' and new.status in ('partially_refunded', 'refunded'))
    or (old.status = 'partially_refunded' and new.status = 'refunded')) then
    raise exception 'leg_charges: de % no se pasa a %', old.status, new.status;
  end if;
  if new.status in ('refunded', 'partially_refunded') then
    new.status := case when new.refunded_cents >= new.amount_cents then 'refunded' else 'partially_refunded' end;
    if new.refunded_cents = 0 then raise exception 'leg_charges: devuelto sin monto'; end if;
  end if;
  if new.status = 'held' and old.status <> 'held' then
    if new.pi is null then raise exception 'leg_charges: retenido sin intento'; end if;
    new.held_at := now();
  end if;
  if new.status = 'captured' and old.status <> 'captured' then
    if new.driver_user is null then raise exception 'leg_charges: sin repartidor no se cobra (tramo %)', new.leg_id; end if;
    if new.kind = 'tip' then
      -- La propina va al repartidor que llevó el tramo (el del cobro capturado del tramo).
      if not exists (select 1 from leg_charges b where b.leg_id = new.leg_id and b.kind = 'leg' and b.driver_user = new.driver_user and b.status in ('captured', 'partially_refunded', 'refunded')) then
        raise exception 'leg_charges: la propina es del repartidor que llevó el tramo %', new.leg_id;
      end if;
    end if;
    new.captured_at := now();
  end if;
  if new.status = 'released' and old.status <> 'released' then new.released_at := now(); end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists leg_charges_antes on leg_charges;
create trigger leg_charges_antes before insert or update or delete on leg_charges for each row execute function leg_charges_antes();
drop trigger if exists leg_charges_sin_truncate on leg_charges;
create trigger leg_charges_sin_truncate before truncate on leg_charges for each statement execute function reparto_solo_insercion();
-- (3b) Lo que se le devuelve al cliente de un cobro de tramo (desde la plataforma). Al repartidor no se le toca nada: To'Latino absorbe (un reclamo al
--      repartidor es otra cosa: clawback, de una persona del equipo, con nota). Intención primero ('pending', con su llave), Stripe después.
create table if not exists leg_charge_refunds (
  id               bigint generated always as identity primary key,
  charge_id        bigint not null references leg_charges (id),
  city_id          text not null references cities (id),
  amount_cents     integer not null check (amount_cents > 0),
  stripe_refund_id text unique check (stripe_refund_id ~ '^re_[A-Za-z0-9_-]{3,250}$'),
  status           text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  reason           text not null check (char_length(btrim(reason)) between 3 and 200),
  idem_key         text not null unique check (char_length(idem_key) between 3 and 200),
  created_by       uuid references users (id),
  attempts         smallint not null default 0 check (attempts between 0 and 10000),
  last_error       text check (char_length(last_error) <= 120),
  -- 9t7 (como refunds): que se manda (sent_at) y su dato buscable (gateway_ref) antes de la pasarela; la llave vuelve a valer (key_from/key_n) solo
  -- cuando la consulta dice que nunca llegó (9w-12, LAUNCH); resuelta a mano (manual_at) nunca se vuelve a mandar.
  sent_at          timestamptz,
  last_sent_at     timestamptz,
  gateway_ref      text check (gateway_ref ~ '^leg_charge_refunds:[0-9]{1,18}$'),
  key_from         timestamptz,
  key_n            smallint not null default 0 check (key_n between 0 and 100),
  manual_at        timestamptz,
  created_at       timestamptz not null default now(),
  done_at          timestamptz,
  constraint leg_charge_refunds_hecha check ((status = 'done') = (done_at is not null and (stripe_refund_id is not null or manual_at is not null)))
);
create index if not exists leg_charge_refunds_cobro on leg_charge_refunds (charge_id);
create index if not exists leg_charge_refunds_vivas on leg_charge_refunds ((coalesce(key_from, created_at))) where status = 'pending' and manual_at is null;
create index if not exists leg_charge_refunds_dia on leg_charge_refunds (done_at) where status = 'done';

create or replace function leg_charge_refunds_antes() returns trigger language plpgsql as $$
declare c leg_charges; ya bigint;
begin
  if tg_op = 'DELETE' then raise exception 'leg_charge_refunds: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    -- La misma devolución pedida otra vez (la misma llave): no es otra; la fila no se escribe y quien pidió lee la que quedó.
    if exists (select 1 from leg_charge_refunds x where x.idem_key = new.idem_key) then return null; end if;
    -- El cobro, tomado: dos devoluciones a la vez no pasan de lo cobrado.
    select * into c from leg_charges x where x.id = new.charge_id for update;
    if c.id is null or c.status not in ('captured', 'partially_refunded') then raise exception 'leg_charge_refunds: el cobro % no está cobrado', new.charge_id; end if;
    select coalesce(sum(r.amount_cents), 0) into ya from leg_charge_refunds r where r.charge_id = c.id and r.status <> 'failed';
    if ya + new.amount_cents > c.amount_cents then raise exception 'leg_charge_refunds: no se devuelve más de lo cobrado (% + % > %)', ya, new.amount_cents, c.amount_cents; end if;
    if new.status <> 'pending' or new.stripe_refund_id is not null or new.attempts <> 0 or new.manual_at is not null then raise exception 'leg_charge_refunds: una devolución nace pendiente'; end if;
    new.city_id := c.city_id; new.created_at := now(); new.sent_at := null; new.last_sent_at := null; new.gateway_ref := null; new.key_from := null; new.key_n := 0;
    return new;
  end if;
  if (new.charge_id, new.city_id, new.amount_cents, new.reason, new.idem_key, new.created_by, new.created_at) is distinct from
     (old.charge_id, old.city_id, old.amount_cents, old.reason, old.idem_key, old.created_by, old.created_at) then
    raise exception 'leg_charge_refunds: de una devolución solo cambian su estado, su id de Stripe, su envío y sus intentos';
  end if;
  if old.stripe_refund_id is not null and new.stripe_refund_id is distinct from old.stripe_refund_id then raise exception 'leg_charge_refunds: el id de Stripe se escribe una vez'; end if;
  if old.gateway_ref is not null and new.gateway_ref is distinct from old.gateway_ref then raise exception 'leg_charge_refunds: gateway_ref se anota una vez'; end if;
  if new.gateway_ref is not null and new.gateway_ref <> ('leg_charge_refunds:' || new.id) then raise exception 'leg_charge_refunds: gateway_ref es el de esta fila'; end if;
  if (new.sent_at, new.gateway_ref) is distinct from (old.sent_at, old.gateway_ref) and old.status <> 'pending' then raise exception 'leg_charge_refunds: solo en camino se anota que se manda'; end if;
  if (new.key_from, new.key_n) is distinct from (old.key_from, old.key_n) and (old.status <> 'pending' or old.manual_at is not null or old.sent_at is null
      or new.key_from is null or new.key_n <> old.key_n + 1 or new.key_from < coalesce(old.key_from, old.created_at) + interval '23 hours') then
    raise exception 'leg_charge_refunds: la llave vuelve a valer una vez por ventana, en camino y ya mandada';
  end if;
  if old.manual_at is not null and new.manual_at is distinct from old.manual_at then raise exception 'leg_charge_refunds: «a mano» se anota una vez'; end if;
  if new.status <> old.status and not (old.status = 'pending' and new.status in ('done', 'failed')) then raise exception 'leg_charge_refunds: de % no se pasa a %', old.status, new.status; end if;
  if new.status = 'done' and old.status <> 'done' then new.done_at := now(); end if;
  return new;
end $$;
drop trigger if exists leg_charge_refunds_antes on leg_charge_refunds;
create trigger leg_charge_refunds_antes before insert or update or delete on leg_charge_refunds for each row execute function leg_charge_refunds_antes();
drop trigger if exists leg_charge_refunds_sin_truncate on leg_charge_refunds;
create trigger leg_charge_refunds_sin_truncate before truncate on leg_charge_refunds for each statement execute function reparto_solo_insercion();

-- Hecha: el cobro suma lo devuelto (y queda devuelto o devuelto en parte). El libro del repartidor no se mueve.
create or replace function leg_charge_refunds_despues() returns trigger language plpgsql as $$
begin
  if new.status = 'done' and old.status <> 'done' then
    update leg_charges set refunded_cents = refunded_cents + new.amount_cents,
           status = case when refunded_cents + new.amount_cents >= amount_cents then 'refunded' else 'partially_refunded' end
     where id = new.charge_id;
  end if;
  return null;
end $$;
drop trigger if exists leg_charge_refunds_despues on leg_charge_refunds;
create trigger leg_charge_refunds_despues after update of status on leg_charge_refunds for each row execute function leg_charge_refunds_despues();

-- (7) La disputa de un cobro de tramo (registrarDisputaEn la ata por su intento).
alter table disputes add column if not exists leg_charge_id bigint references leg_charges (id);
create index if not exists disputes_tramo_idx on disputes (leg_charge_id) where leg_charge_id is not null;

-- ════════════════════ (6) Los pagos al repartidor ════════════════════
create table if not exists driver_payouts (
  id                bigint generated always as identity primary key,
  user_id           uuid not null references users (id),
  city_id           text not null references cities (id),
  kind              text not null check (kind in ('weekly', 'instant')),
  week              text check (week ~ '^[0-9]{4}-W[0-9]{2}$'),
  amount_cents      integer not null check (amount_cents > 0),
  fee_cents         integer not null default 0 check (fee_cents >= 0),
  stripe_account_id text not null check (stripe_account_id ~ '^acct_[A-Za-z0-9_-]{3,200}$'),
  transfer_id       text unique check (transfer_id ~ '^tr_[A-Za-z0-9_-]{3,250}$'),
  payout_id         text unique check (payout_id ~ '^po_[A-Za-z0-9_-]{3,250}$'),
  reversal_id       text unique check (reversal_id ~ '^trr_[A-Za-z0-9_-]{3,250}$'),
  status            text not null default 'created' check (status in ('created', 'in_transit', 'paid', 'failed', 'reversed')),
  failure_code      text check (char_length(failure_code) <= 60),
  attempts          smallint not null default 0 check (attempts between 0 and 50),
  idempotency_key   text not null unique check (char_length(idempotency_key) between 3 and 200),
  requested_by      uuid references users (id),
  simulated         boolean not null default false,
  sent_at           timestamptz,                                       -- la primera vez que se mandó a Stripe (la llave vale 23 h: después, una persona)
  created_at        timestamptz not null default now(),
  transferred_at    timestamptz,
  paid_at           timestamptz,
  failed_at         timestamptz,
  reversed_at       timestamptz,
  updated_at        timestamptz not null default now(),
  constraint driver_payouts_semana check ((kind = 'weekly') = (week is not null)),
  constraint driver_payouts_cargo check (kind = 'instant' or fee_cents = 0),
  constraint driver_payouts_llave check (kind <> 'weekly' or idempotency_key = 'weekly:' || user_id::text || ':' || week),
  constraint driver_payouts_vuelta check (status <> 'reversed' or reversed_at is not null),
  constraint driver_payouts_transferido check ((transfer_id is null) = (transferred_at is null))
);
create unique index if not exists driver_payouts_una_semana on driver_payouts (user_id, week) where kind = 'weekly';
create index if not exists driver_payouts_persona on driver_payouts (user_id, created_at desc, id desc);
create index if not exists driver_payouts_vivos on driver_payouts (status, created_at) where status in ('created', 'in_transit', 'failed');
create index if not exists driver_payouts_dia on driver_payouts (created_at);
create index if not exists driver_payouts_fallidos on driver_payouts (failed_at) where failed_at is not null;
create index if not exists driver_payouts_transferido_dia on driver_payouts (transferred_at) where transfer_id is not null;
create index if not exists driver_payouts_vuelta_dia on driver_payouts (reversed_at) where reversal_id is not null;

-- ════════════════════ (4) El libro (solo inserción) ════════════════════
create table if not exists driver_ledger (
  id              bigint generated always as identity primary key,
  user_id         uuid not null references users (id),
  city_id         text not null references cities (id),
  kind            text not null check (kind in ('delivery_pay', 'tip', 'return_pay', 'cancel_pay', 'adjustment', 'clawback', 'payout', 'cashout_fee', 'payout_failed')),
  amount_cents    integer not null check (amount_cents <> 0),
  leg_id          bigint,                                              -- el tramo (FK en 9w-12)
  charge_id       bigint references leg_charges (id),
  payout_id       bigint references driver_payouts (id),
  idempotency_key text not null unique check (char_length(idempotency_key) between 3 and 200),
  note            text check (char_length(btrim(note)) between 3 and 300),
  created_by      uuid references users (id),
  created_at      timestamptz not null default now(),
  constraint driver_ledger_signo check (
       (kind in ('delivery_pay', 'tip', 'return_pay', 'cancel_pay', 'payout_failed') and amount_cents > 0)
    or (kind in ('payout', 'cashout_fee', 'clawback') and amount_cents < 0)
    or kind = 'adjustment'),
  constraint driver_ledger_de_cobro check ((kind in ('delivery_pay', 'tip', 'return_pay', 'cancel_pay')) = (charge_id is not null)),
  constraint driver_ledger_de_pago check ((kind in ('payout', 'cashout_fee', 'payout_failed')) = (payout_id is not null)),
  constraint driver_ledger_de_persona check ((kind in ('adjustment', 'clawback')) = (created_by is not null and note is not null)),
  constraint driver_ledger_reclamo check (kind <> 'clawback' or leg_id is not null)
);
create index if not exists driver_ledger_persona on driver_ledger (user_id, created_at desc, id desc);
create index if not exists driver_ledger_cobro on driver_ledger (charge_id) where charge_id is not null;
create index if not exists driver_ledger_tramo on driver_ledger (leg_id) where leg_id is not null;
create index if not exists driver_ledger_ciudad on driver_ledger (city_id, created_at desc);

-- (5) El saldo: caché del libro. Nunca baja de cero; solo lo escribe el trigger del libro.
create table if not exists driver_balances (
  user_id       uuid primary key references users (id),
  city_id       text not null references cities (id),
  balance_cents bigint not null default 0 check (balance_cents >= 0),
  entries       bigint not null default 0 check (entries >= 0),
  last_entry_id bigint,
  updated_at    timestamptz not null default now()
);

create or replace function driver_balances_antes() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('tl.saldo_libro', true), '') <> '1' then
    raise exception 'driver_balances es un derivado del libro (driver_ledger): no se escribe a mano';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists driver_balances_antes on driver_balances;
create trigger driver_balances_antes before insert or update or delete on driver_balances for each row execute function driver_balances_antes();
drop trigger if exists driver_balances_sin_truncate on driver_balances;
create trigger driver_balances_sin_truncate before truncate on driver_balances for each statement execute function reparto_solo_insercion();

create or replace function driver_ledger_antes() returns trigger language plpgsql as $$
declare c leg_charges; p driver_payouts; ciudad text;
begin
  if new.kind in ('delivery_pay', 'tip', 'return_pay', 'cancel_pay') then
    -- Lo que entra sale de un cobro CAPTURADO (con repartidor): monto, persona, ciudad y tramo los pone la base; una vez por cobro.
    select * into c from leg_charges x where x.id = new.charge_id;
    if c.id is null or c.status not in ('captured', 'partially_refunded', 'refunded') or c.driver_user is null then
      raise exception 'driver_ledger: el cobro % no está capturado con repartidor', new.charge_id;
    end if;
    if new.kind <> (case c.kind when 'leg' then 'delivery_pay' when 'tip' then 'tip' when 'return' then 'return_pay' else 'cancel_pay' end) then
      raise exception 'driver_ledger: el asiento % no es del tipo de su cobro (%)', new.kind, c.kind;
    end if;
    new.user_id := c.driver_user; new.city_id := c.city_id; new.leg_id := c.leg_id; new.amount_cents := c.driver_cents;
    new.idempotency_key := 'cargo:' || c.id; new.payout_id := null; new.created_by := null;
  elsif new.kind in ('payout', 'cashout_fee', 'payout_failed') then
    -- Lo de un pago lo escribe solo la base, desde driver_payouts.
    if coalesce(current_setting('tl.pago_repartidor', true), '') <> '1' then raise exception 'driver_ledger: los asientos de un pago los escribe la base al pagar'; end if;
    select * into p from driver_payouts x where x.id = new.payout_id;
    if p.id is null then raise exception 'driver_ledger: el pago % no existe', new.payout_id; end if;
    new.user_id := p.user_id; new.city_id := p.city_id; new.leg_id := null; new.charge_id := null; new.created_by := null;
    if new.kind = 'payout' then new.amount_cents := -p.amount_cents; new.idempotency_key := 'pago:' || p.id;
    elsif new.kind = 'cashout_fee' then new.amount_cents := -p.fee_cents; new.idempotency_key := 'cargo-pago:' || p.id;
    else
      if p.status not in ('failed', 'reversed') then raise exception 'driver_ledger: el pago % no falló', p.id; end if;
      new.amount_cents := p.amount_cents + p.fee_cents; new.idempotency_key := 'pago-fallido:' || p.id;
    end if;
  else
    -- Ajuste o reclamo: una persona del equipo, con nota (la lib exige el permiso y deja la auditoría).
    select x.city_id into ciudad from driver_profiles x where x.user_id = new.user_id;
    if ciudad is null then raise exception 'driver_ledger: % no es repartidor', new.user_id; end if;
    new.city_id := ciudad; new.charge_id := null; new.payout_id := null;
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists driver_ledger_antes on driver_ledger;
create trigger driver_ledger_antes before insert on driver_ledger for each row execute function driver_ledger_antes();

create or replace function driver_ledger_despues() returns trigger language plpgsql as $$
begin
  perform set_config('tl.saldo_libro', '1', true);
  -- Primero sumar a la fila que ya hay (un «insert … on conflict» revisa el check sobre la fila propuesta: un asiento negativo fallaría aunque el saldo
  -- alcance); la primera vez, la fila nueva (y si otra la creó en medio, se suma a esa).
  update driver_balances b set balance_cents = b.balance_cents + new.amount_cents, entries = b.entries + 1, last_entry_id = new.id, updated_at = now() where b.user_id = new.user_id;
  if not found then
    insert into driver_balances as b (user_id, city_id, balance_cents, entries, last_entry_id, updated_at)
    values (new.user_id, new.city_id, new.amount_cents, 1, new.id, now())
    on conflict (user_id) do update set balance_cents = b.balance_cents + excluded.balance_cents, entries = b.entries + 1, last_entry_id = excluded.last_entry_id, updated_at = now();
  end if;
  perform set_config('tl.saldo_libro', '', true);
  return null;
end $$;
drop trigger if exists driver_ledger_despues on driver_ledger;
create trigger driver_ledger_despues after insert on driver_ledger for each row execute function driver_ledger_despues();

drop trigger if exists driver_ledger_inmutable on driver_ledger;
create trigger driver_ledger_inmutable before update or delete on driver_ledger for each row execute function reparto_solo_insercion();
drop trigger if exists driver_ledger_sin_truncate on driver_ledger;
create trigger driver_ledger_sin_truncate before truncate on driver_ledger for each statement execute function reparto_solo_insercion();

-- El saldo (derivado) y lo disponible: lo de un tramo con una disputa abierta y lo de un pago fallido que todavía no volvió a la plataforma no se cobra.
create or replace function driver_saldo(u uuid) returns bigint language sql stable as $$
  select coalesce((select b.balance_cents from driver_balances b where b.user_id = u), 0)
$$;
create or replace function driver_retenido(u uuid) returns bigint language sql stable as $$
  select coalesce((select sum(l.amount_cents) from driver_ledger l
                    where l.user_id = u and l.charge_id is not null
                      and exists (select 1 from disputes d where d.leg_charge_id = l.charge_id and d.status in ('needs_response', 'under_review'))), 0)
       + coalesce((select sum(p.amount_cents) from driver_payouts p
                    where p.user_id = u and p.status = 'failed' and p.transfer_id is not null and p.reversal_id is null), 0)
$$;
create or replace function driver_disponible(u uuid) returns bigint language sql stable as $$
  select greatest(0, driver_saldo(u) - driver_retenido(u))
$$;
-- El saldo guardado es la suma del libro (para la conciliación, el guardián y las pruebas): las personas donde NO cuadra.
create or replace function driver_libro_cuadra() returns table (user_id uuid, saldo bigint, libro bigint) language sql stable as $$
  select coalesce(b.user_id, l.user_id), coalesce(b.balance_cents, 0), coalesce(l.s, 0)
    from driver_balances b full join (select x.user_id, sum(x.amount_cents)::bigint as s from driver_ledger x group by x.user_id) l on l.user_id = b.user_id
   where coalesce(b.balance_cents, 0) <> coalesce(l.s, 0)
$$;

create or replace function driver_payouts_antes() returns trigger language plpgsql as $$
declare a driver_stripe_accounts; r delivery_rates; tz text; hoy integer; disp bigint;
begin
  if tg_op = 'DELETE' then raise exception 'driver_payouts: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    -- El mismo pago pedido otra vez (la misma llave, o el semanal de esa persona y semana): no es otro; la fila no se escribe.
    if exists (select 1 from driver_payouts x where x.idempotency_key = new.idempotency_key
                  or (new.kind = 'weekly' and x.kind = 'weekly' and x.user_id = new.user_id and x.week = new.week)) then return null; end if;
    if new.status <> 'created' or new.transfer_id is not null or new.payout_id is not null or new.reversal_id is not null or new.attempts <> 0 or new.sent_at is not null then
      raise exception 'driver_payouts: un pago nace creado, sin transferencia ni payout';
    end if;
    if not repartidor_dinero_on(new.user_id) then raise exception 'driver_payouts: el dinero de los repartidores está apagado (repartidor.dinero)'; end if;
    if new.kind = 'instant' and not flag_para('repartidor.cobrar_ahora', new.user_id) then raise exception 'driver_payouts: «Cobrar ahora» está apagado'; end if;
    select * into a from driver_stripe_accounts x where x.user_id = new.user_id;
    if a.user_id is null or a.status <> 'enabled' or not a.payouts_enabled then raise exception 'driver_payouts: % sin cuenta de pagos lista', new.user_id; end if;
    if a.payouts_paused then raise exception 'driver_payouts: los pagos de % están en pausa', new.user_id; end if;
    if new.kind = 'instant' and not a.instant_enabled then raise exception 'driver_payouts: la cuenta de % no admite pago al momento', new.user_id; end if;
    new.stripe_account_id := a.stripe_account_id; new.simulated := a.simulated; new.city_id := a.city_id;
    if new.kind = 'weekly' then new.idempotency_key := 'weekly:' || new.user_id::text || ':' || new.week; end if;
    -- El saldo de la persona, tomado: dos pagos a la vez se esperan (y el segundo ve el saldo que dejó el primero).
    perform 1 from driver_balances b where b.user_id = new.user_id for update;
    -- El MISMO pago que otro ya hizo mientras se esperaba (dos barridos del lunes, el doble toque con la misma llave): no es otro pago, ni un «no
    -- sobregira»; la fila no se escribe (como «on conflict do nothing») y quien pidió lee la que quedó.
    if exists (select 1 from driver_payouts x where x.idempotency_key = new.idempotency_key) then return null; end if;
    if new.kind = 'instant' then
      r := reparto_tarifa_vigente(a.city_id);
      if r.id is null then raise exception 'driver_payouts: sin tarifa en %', a.city_id; end if;
      if new.amount_cents < r.cashout_min_cents then raise exception 'driver_payouts: el mínimo para cobrar ahora es % centavos', r.cashout_min_cents; end if;
      new.fee_cents := case when new.amount_cents <= r.cashout_threshold_cents then r.cashout_fixed_cents
                            else ceil(new.amount_cents::numeric * r.cashout_bp / 10000)::integer end;
      select c.timezone into tz from cities c where c.id = a.city_id;
      select count(*) into hoy from driver_payouts x where x.user_id = new.user_id and x.kind = 'instant' and x.status not in ('failed', 'reversed')
         and (x.created_at at time zone coalesce(tz, 'America/New_York'))::date = (now() at time zone coalesce(tz, 'America/New_York'))::date;
      if hoy >= r.cashout_per_day then raise exception 'driver_payouts: ya cobró % veces hoy', hoy; end if;
    else
      new.fee_cents := 0;
      new.idempotency_key := 'weekly:' || new.user_id::text || ':' || new.week;
    end if;
    disp := driver_disponible(new.user_id);
    if new.amount_cents::bigint + new.fee_cents > disp then
      raise exception 'driver_payouts: no sobregira (pide % + % y hay % disponible)', new.amount_cents, new.fee_cents, disp;
    end if;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  if (new.user_id, new.city_id, new.kind, new.week, new.amount_cents, new.fee_cents, new.stripe_account_id, new.idempotency_key, new.requested_by, new.simulated, new.created_at)
     is distinct from (old.user_id, old.city_id, old.kind, old.week, old.amount_cents, old.fee_cents, old.stripe_account_id, old.idempotency_key, old.requested_by, old.simulated, old.created_at) then
    raise exception 'driver_payouts: de un pago solo cambian su transferencia, su payout, su vuelta y su estado';
  end if;
  if (old.transfer_id is not null and new.transfer_id is distinct from old.transfer_id) or (old.payout_id is not null and new.payout_id is distinct from old.payout_id)
     or (old.reversal_id is not null and new.reversal_id is distinct from old.reversal_id) then
    raise exception 'driver_payouts: transferencia, payout y vuelta se escriben una vez';
  end if;
  if new.attempts < old.attempts then raise exception 'driver_payouts: los intentos solo crecen'; end if;
  if old.sent_at is not null and new.sent_at is distinct from old.sent_at then raise exception 'driver_payouts: la primera vez que se mandó se escribe una vez'; end if;
  if new.transfer_id is not null and old.transfer_id is null then new.transferred_at := now(); end if;
  if new.status <> old.status and not (
       (old.status = 'created' and new.status in ('in_transit', 'failed'))
    or (old.status = 'in_transit' and new.status in ('paid', 'failed'))
    or (old.status = 'failed' and new.status = 'reversed')) then
    raise exception 'driver_payouts: de % no se pasa a %', old.status, new.status;
  end if;
  if new.status = 'in_transit' and old.status <> 'in_transit' and (new.transfer_id is null or new.payout_id is null) then
    raise exception 'driver_payouts: en camino sin transferencia o sin payout';
  end if;
  if new.status = 'paid' and old.status <> 'paid' then new.paid_at := now(); end if;
  if new.status = 'failed' and old.status <> 'failed' then new.failed_at := now(); end if;
  if new.status = 'reversed' and old.status <> 'reversed' then
    -- Volvió a la plataforma: o nunca se transfirió, o la transferencia se revirtió.
    if new.transfer_id is not null and new.reversal_id is null then raise exception 'driver_payouts: vuelta sin reversión de la transferencia'; end if;
    new.reversed_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists driver_payouts_antes on driver_payouts;
create trigger driver_payouts_antes before insert or update or delete on driver_payouts for each row execute function driver_payouts_antes();
drop trigger if exists driver_payouts_sin_truncate on driver_payouts;
create trigger driver_payouts_sin_truncate before truncate on driver_payouts for each statement execute function reparto_solo_insercion();

-- Los asientos del pago: al nacer, el pago (y su cargo); al fallar, la vuelta de los dos (una vez: la llave del asiento).
create or replace function driver_payouts_despues() returns trigger language plpgsql as $$
begin
  perform set_config('tl.pago_repartidor', '1', true);
  if tg_op = 'INSERT' then
    insert into driver_ledger (user_id, city_id, kind, amount_cents, payout_id, idempotency_key) values (new.user_id, new.city_id, 'payout', -new.amount_cents, new.id, 'pago:' || new.id);
    if new.fee_cents > 0 then
      insert into driver_ledger (user_id, city_id, kind, amount_cents, payout_id, idempotency_key) values (new.user_id, new.city_id, 'cashout_fee', -new.fee_cents, new.id, 'cargo-pago:' || new.id);
    end if;
  elsif new.status = 'failed' and old.status <> 'failed' then
    insert into driver_ledger (user_id, city_id, kind, amount_cents, payout_id, idempotency_key) values (new.user_id, new.city_id, 'payout_failed', new.amount_cents + new.fee_cents, new.id, 'pago-fallido:' || new.id)
    on conflict (idempotency_key) do nothing;
  end if;
  perform set_config('tl.pago_repartidor', '', true);
  return null;
end $$;
drop trigger if exists driver_payouts_despues on driver_payouts;
create trigger driver_payouts_despues after insert or update of status on driver_payouts for each row execute function driver_payouts_despues();

-- (6b) La transferencia de un pago que falló vuelve a la plataforma (reversión), con su intención como la de un organizador (9t7): la base la anota al
--      fallar el pago; la lib la manda con su llave (drvrev-<pago>) y la cierra; hecha, el pago queda «devuelto» (reversed) con su id.
create table if not exists driver_payout_reversals (
  id                 bigint generated always as identity primary key,
  payout_id          bigint not null unique references driver_payouts (id),
  city_id            text not null references cities (id),
  transfer_id        text not null check (transfer_id ~ '^tr_[A-Za-z0-9_-]{3,250}$'),
  amount_cents       integer not null check (amount_cents > 0),
  idem_key           text not null unique check (idem_key ~ '^drvrev-[0-9]{1,18}$'),
  status             text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  stripe_reversal_id text unique check (stripe_reversal_id ~ '^trr_[A-Za-z0-9_-]{3,250}$'),
  attempts           smallint not null default 0 check (attempts between 0 and 10000),
  last_error         text check (char_length(last_error) <= 120),
  sent_at            timestamptz,
  last_sent_at       timestamptz,
  gateway_ref        text check (gateway_ref ~ '^driver_payout_reversals:[0-9]{1,18}$'),
  key_from           timestamptz,
  key_n              smallint not null default 0 check (key_n between 0 and 100),
  manual_at          timestamptz,
  created_at         timestamptz not null default now(),
  done_at            timestamptz,
  constraint driver_payout_reversals_hecha check ((status = 'done') = (done_at is not null and stripe_reversal_id is not null))
);
create index if not exists driver_payout_reversals_vivas on driver_payout_reversals ((coalesce(key_from, created_at))) where status = 'pending' and manual_at is null;
create index if not exists driver_payout_reversals_dia on driver_payout_reversals (done_at) where status = 'done';

create or replace function driver_payout_reversals_antes() returns trigger language plpgsql as $$
declare p driver_payouts;
begin
  if tg_op = 'DELETE' then raise exception 'driver_payout_reversals: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    select * into p from driver_payouts x where x.id = new.payout_id;
    if p.id is null or p.status <> 'failed' or p.transfer_id is null then raise exception 'driver_payout_reversals: solo la transferencia de un pago fallido'; end if;
    new.city_id := p.city_id; new.transfer_id := p.transfer_id; new.amount_cents := p.amount_cents; new.idem_key := 'drvrev-' || p.id;
    new.status := 'pending'; new.stripe_reversal_id := null; new.attempts := 0; new.sent_at := null; new.last_sent_at := null; new.gateway_ref := null;
    new.key_from := null; new.key_n := 0; new.manual_at := null; new.created_at := now(); new.done_at := null;
    return new;
  end if;
  if (new.payout_id, new.city_id, new.transfer_id, new.amount_cents, new.idem_key, new.created_at) is distinct from
     (old.payout_id, old.city_id, old.transfer_id, old.amount_cents, old.idem_key, old.created_at) then
    raise exception 'driver_payout_reversals: de una reversión solo cambian su estado, su id de Stripe, su envío y sus intentos';
  end if;
  if old.stripe_reversal_id is not null and new.stripe_reversal_id is distinct from old.stripe_reversal_id then raise exception 'driver_payout_reversals: el id de Stripe se escribe una vez'; end if;
  if old.gateway_ref is not null and new.gateway_ref is distinct from old.gateway_ref then raise exception 'driver_payout_reversals: gateway_ref se anota una vez'; end if;
  if new.gateway_ref is not null and new.gateway_ref <> ('driver_payout_reversals:' || new.id) then raise exception 'driver_payout_reversals: gateway_ref es el de esta fila'; end if;
  if (new.sent_at, new.gateway_ref) is distinct from (old.sent_at, old.gateway_ref) and old.status <> 'pending' then raise exception 'driver_payout_reversals: solo en camino se anota que se manda'; end if;
  if (new.key_from, new.key_n) is distinct from (old.key_from, old.key_n) and (old.status <> 'pending' or old.manual_at is not null or old.sent_at is null
      or new.key_from is null or new.key_n <> old.key_n + 1 or new.key_from < coalesce(old.key_from, old.created_at) + interval '23 hours') then
    raise exception 'driver_payout_reversals: la llave vuelve a valer una vez por ventana, en camino y ya mandada';
  end if;
  if old.manual_at is not null and new.manual_at is distinct from old.manual_at then raise exception 'driver_payout_reversals: «a mano» se anota una vez'; end if;
  if new.status <> old.status and not (old.status = 'pending' and new.status in ('done', 'failed')) then raise exception 'driver_payout_reversals: de % no se pasa a %', old.status, new.status; end if;
  if new.status = 'done' and old.status <> 'done' then new.done_at := now(); end if;
  return new;
end $$;
drop trigger if exists driver_payout_reversals_antes on driver_payout_reversals;
create trigger driver_payout_reversals_antes before insert or update or delete on driver_payout_reversals for each row execute function driver_payout_reversals_antes();
drop trigger if exists driver_payout_reversals_sin_truncate on driver_payout_reversals;
create trigger driver_payout_reversals_sin_truncate before truncate on driver_payout_reversals for each statement execute function reparto_solo_insercion();

-- Hecha: el pago queda «devuelto» (reversed) con el id de la reversión; el dinero volvió a la plataforma y ya cuenta como disponible.
create or replace function driver_payout_reversals_despues() returns trigger language plpgsql as $$
begin
  if new.status = 'done' and old.status <> 'done' then
    update driver_payouts set reversal_id = new.stripe_reversal_id, status = 'reversed' where id = new.payout_id and status = 'failed';
  end if;
  return null;
end $$;
drop trigger if exists driver_payout_reversals_despues on driver_payout_reversals;
create trigger driver_payout_reversals_despues after update of status on driver_payout_reversals for each row execute function driver_payout_reversals_despues();

-- Al fallar un pago con transferencia, la base anota su reversión (una: payout_id único). Sin transferencia, el dinero nunca salió: queda «devuelto».
create or replace function driver_payouts_revertir() returns trigger language plpgsql as $$
begin
  if new.status = 'failed' and old.status <> 'failed' then
    if new.transfer_id is not null then
      insert into driver_payout_reversals (payout_id, city_id, transfer_id, amount_cents, idem_key) values (new.id, new.city_id, new.transfer_id, new.amount_cents, 'drvrev-' || new.id)
      on conflict (payout_id) do nothing;
    else
      update driver_payouts set status = 'reversed' where id = new.id and status = 'failed' and transfer_id is null;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists driver_payouts_revertir on driver_payouts;
create trigger driver_payouts_revertir after update of status on driver_payouts for each row execute function driver_payouts_revertir();

-- ════════════════════ (7) Lo que dice Stripe ════════════════════
-- El estado del payout (payouts, 0141: lo escribe el webhook o el simulador) pasa al pago del repartidor.
create or replace function driver_payout_desde_stripe(p_payout text) returns void language plpgsql as $$
declare s payouts;
begin
  select * into s from payouts x where x.stripe_payout_id = p_payout;
  if s.id is null then return; end if;
  update driver_payouts d set status = case when s.status = 'paid' then 'paid' else 'failed' end,
         failure_code = case when s.status = 'paid' then d.failure_code else coalesce(s.failure_code, s.status) end
   where d.payout_id = p_payout and d.status = 'in_transit' and s.status in ('paid', 'failed', 'canceled');
end $$;
create or replace function payouts_repartidor() returns trigger language plpgsql as $$
begin
  perform driver_payout_desde_stripe(new.stripe_payout_id);
  return null;
end $$;
drop trigger if exists payouts_repartidor on payouts;
create trigger payouts_repartidor after insert or update of status on payouts for each row execute function payouts_repartidor();


-- (8c) Costos › Connect: lo estimado del mes (Este) de los pagos a repartidores: cuentas que recibieron un pago, payouts y el % de los pagos al momento.
create or replace function connect_costo_mes(p_mes date default null) returns table (cuentas integer, pagos integer, instante_cents bigint, costo_cents bigint)
language sql stable as $$
  with m as (select coalesce(date_trunc('month', p_mes)::date, date_trunc('month', now() at time zone 'America/New_York')::date) as ini),
       p as (select x.user_id, x.kind, x.amount_cents from driver_payouts x, m
              where x.payout_id is not null and x.created_at >= (m.ini::timestamp at time zone 'America/New_York')
                and x.created_at < ((m.ini + interval '1 month')::timestamp at time zone 'America/New_York'))
  select count(distinct p.user_id)::integer, count(*)::integer, coalesce(sum(p.amount_cents) filter (where p.kind = 'instant'), 0)::bigint,
         (count(distinct p.user_id) * coalesce(cfg_int('connect_cuenta_mes_cents'), 200) + count(*) * coalesce(cfg_int('connect_pago_cents'), 25)
          + ceil(coalesce(sum(p.amount_cents) filter (where p.kind = 'instant'), 0) * coalesce(cfg_int('connect_instant_bp'), 150) / 10000.0))::bigint
    from p
$$;

-- ════════════════════ Avisos al repartidor ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_pago_enviado', 'tx', null, false, 'nunca', true, true, 'delivery', null, '{"es":"Te mandamos {monto}","en":"We sent you {monto}"}',
    '{"es":"Tu pago de {monto} va a tu banco (termina en {banco}). Llega en {llega}.","en":"Your {monto} payout is on its way to your bank (ending in {banco}). It arrives {llega_en}."}'),
  ('drv_pago_fallido', 'tx', null, true, 'sin_push', true, true, 'delivery', null, '{"es":"Tu pago no llegó al banco","en":"Your payout did not reach the bank"}',
    '{"es":"El banco devolvió tu pago de {monto}. El dinero sigue en tu saldo; revisa tu cuenta de pagos en la app y lo mandamos otra vez.","en":"The bank returned your {monto} payout. The money is still in your balance; check your payout account in the app and we will send it again."}')
on conflict (key) do nothing;

commit;
