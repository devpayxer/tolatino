-- 0423 · 9dd-2 (BN y BO; plan docs/diseno/plan/doordash-drive.md §4.5–§4.9) · DoorDash Drive: el DINERO. Lo escribe un modelo y lo revisa otro (regla 14).
-- Solo expande; nada se borra (estados). Signos: en el libro de DoorDash, negativo = lo que To'Latino le debe a DoorDash; positivo = lo que DoorDash
-- devuelve o lo que To'Latino le paga.
-- (1) drive_ledger: el libro To'Latino ↔ DoorDash, SOLO INSERCIÓN, una llave por asiento (la misma llave otra vez no escribe otra fila). Una corrección es
--     un asiento nuevo (adjustment, con nota, quién y el asiento que cita). La BASE pone los montos que salen de la entrega aceptada:
--     · fee = −(costo + impuesto) de la entrega aceptada, uno por entrega · tip = −la propina aceptada, una por entrega (es la del pedido, entera: 0422)
--     · cancel_fee y return_fee: negativos y nunca más que el costo de esa entrega · credit: positivo, nunca más que lo cobrado más el valor del pedido
--     · absorbed: positivo, NOTA de lo que pone To'Latino (no es un movimiento con DoorDash: el saldo no lo cuenta) · invoice_payment: positivo, sin entrega.
--     Saldo con DoorDash = la suma del libro sin «absorbed» (drive_saldo_doordash): un derivado, nunca una columna.
-- (1b) drive_closures: el CIERRE de cada entrega para el dinero (uno por entrega, solo inserción; cerrar dos veces no existe).
-- (2) drive_recoveries: lo que To'Latino recobra al NEGOCIO por la entrega (§4.5), SOLO INSERCIÓN, una llave por movimiento. UN SOLO CAMINO (guardián
--     driveRecobroUnCamino): el reverso de la transferencia del cobro del pedido (reverse; Stripe: transfer reversal sobre la transferencia del cargo
--     destino); lo que se le devuelve es una transferencia nueva (return); lo que no cabe en la transferencia queda como deuda del negocio (carry) y se
--     salda con un asiento propio (carry_settled). La BASE exige: una entrega ACEPTADA (nunca un recobro sin entrega); un solo reverso por pedido (índice
--     único: el doble reverso no existe); lo recobrado de una entrega (reverse + carry) nunca pasa de lo que DoorDash cobró por ella, neto de sus créditos
--     (libro); lo devuelto nunca pasa de lo revertido ni, sumado, de lo que el negocio cubrió (N); lo saldado (pagado o perdonado, con su motivo) nunca pasa de la deuda.
-- (3) drive_recovery_results: lo que contestó Stripe a cada reverso o devolución, SOLO INSERCIÓN (done con su id, o failed con su código); un solo «done».
-- (4) refunds.keep_transfer: una devolución al cliente que paga To'Latino sin tocar la transferencia del negocio (Stripe: refund sin reverse_transfer).
--     La usa SOLO el cierre de Drive cuando el recobro ya se hizo (§4.8: culpa de DoorDash o pedido perdido): el negocio no paga lo que no causó y el
--     reverso de su transferencia no se cruza con el de la devolución. Lo demás, como siempre (false).
-- (5) payments: con una entrega de DoorDash aceptada, no hay propina después (§4.6: DoorDash no deja subirla y nunca se cobra una que no llegue al Dasher).
-- (6) El simulador de pagos del sandbox (solo lo toca lib/pagos/pasarela.ts): el reverso de la transferencia de un cargo destino
--     (sim_charge_transfer_reversals y sim_intents.transfer_reversed_cents) y la devolución que no la toca (sim_intents.platform_refunded_cents).
-- (7) drive_city_starts: CUÁNDO se encendió DoorDash en cada ciudad (BO #4, M6): la vuelta de una entrega que falló por el cliente (60 % de la tarifa) la
--     pone To'Latino solo los primeros 60 días desde ese día; después, el negocio. Una fila por ciudad, SOLO INSERCIÓN, con la hora que pone la base: la
--     escribe el disparador de feature_flags al encenderse «reparto.drive» para la ciudad (la primera vez; apagarlo y volver a encenderlo no reinicia la
--     cuenta) y, por si acaso, el reparto congelado del primer pedido. drive_vuelta_absorbe(ciudad, cuándo) lo dice; sin fila, To'Latino.
-- compatible: tablas nuevas; columnas nuevas con valor por omisión (lo de hoy: false, 0); el trigger de payments solo mira propinas de pedidos con Drive
-- (no existen todavía); el de refunds solo mira keep_transfer (nuevo, false). Volver atrás: drop trigger payments_sin_propina_drive y refunds_conserva_drive;
-- lo demás queda (la app anterior no lo lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) El libro con DoorDash ════════════════════
create table if not exists drive_ledger (
  id            bigint generated always as identity primary key,
  city_id       text not null references cities (id),
  business_id   text references businesses (id),
  operation_id  bigint references operations (id),
  delivery_id   bigint references drive_deliveries (id),
  kind          text not null check (kind in ('fee', 'tip', 'cancel_fee', 'return_fee', 'adjustment', 'credit', 'absorbed', 'invoice_payment')),
  amount_cents  integer not null check (amount_cents between -1000000 and 1000000 and amount_cents <> 0),
  idem_key      text not null unique check (char_length(idem_key) between 3 and 200),
  source        text not null check (source in ('api', 'webhook', 'report', 'staff', 'system')),
  created_by    uuid references users (id),
  cites_id      bigint references drive_ledger (id),
  note          text check (note is null or char_length(btrim(note)) between 3 and 200),
  created_at    timestamptz not null default now(),
  constraint drive_ledger_signo check (
       (kind in ('fee', 'tip', 'cancel_fee', 'return_fee') and amount_cents < 0)
    or (kind in ('credit', 'absorbed', 'invoice_payment') and amount_cents > 0)
    or kind = 'adjustment'),
  constraint drive_ledger_de_que check ((kind = 'invoice_payment') = (delivery_id is null) or (kind = 'adjustment' and delivery_id is null)),
  constraint drive_ledger_quien check (kind not in ('adjustment', 'invoice_payment') or (created_by is not null and note is not null))
);
create unique index if not exists drive_ledger_un_costo on drive_ledger (delivery_id, kind) where kind in ('fee', 'tip');
create index if not exists drive_ledger_negocio on drive_ledger (business_id, created_at desc);
create index if not exists drive_ledger_entrega on drive_ledger (delivery_id);
create index if not exists drive_ledger_ciudad on drive_ledger (city_id, created_at desc);

-- Lo que DoorDash cobró por UNA entrega, neto de sus créditos (positivo = lo que To'Latino paga). Un derivado del libro.
create or replace function drive_cobrado_entrega(p_delivery bigint) returns integer language sql stable as $$
  select coalesce(-sum(l.amount_cents) filter (where l.kind in ('fee', 'tip', 'cancel_fee', 'return_fee', 'credit')), 0)::integer
    from drive_ledger l where l.delivery_id = p_delivery
$$;

create or replace function drive_ledger_antes() returns trigger language plpgsql as $$
declare d drive_deliveries; s operation_drive_splits; cargado integer;
begin
  if exists (select 1 from drive_ledger x where x.idem_key = new.idem_key) then return null; end if;
  new.created_at := now();
  if new.delivery_id is not null then
    -- El candado de la entrega: el libro y el recobro de la misma entrega van uno detrás del otro.
    select * into d from drive_deliveries where id = new.delivery_id for update;
    if d.id is null or d.accepted_at is null then raise exception 'drive: el libro solo lleva entregas aceptadas' using errcode = '23514', hint = 'drive_libro'; end if;
    new.city_id := d.city_id; new.business_id := d.business_id; new.operation_id := d.operation_id;
    if new.kind = 'fee' then new.amount_cents := -(d.fee_cents + d.tax_cents); end if;
    if new.kind = 'tip' then
      select * into s from operation_drive_splits where operation_id = d.operation_id;
      if d.tip_cents <> s.tip_cents then raise exception 'drive: la propina del libro es la del pedido, entera' using errcode = '23514', hint = 'drive_propina'; end if;
      if d.tip_cents = 0 then return null; end if;   -- sin propina no hay asiento (el libro no lleva ceros)
      new.amount_cents := -d.tip_cents;
    end if;
    if new.kind in ('fee', 'tip') and new.amount_cents = 0 then return null; end if;
    if new.kind in ('cancel_fee', 'return_fee') and -new.amount_cents > d.fee_cents + d.tax_cents then
      raise exception 'drive: un cargo de DoorDash no pasa del costo de la entrega' using errcode = '23514', hint = 'drive_libro';
    end if;
    if new.kind = 'credit' then
      select * into s from operation_drive_splits where operation_id = d.operation_id;
      cargado := coalesce(-(select sum(l.amount_cents) from drive_ledger l where l.delivery_id = d.id and l.kind in ('fee', 'tip', 'cancel_fee', 'return_fee')), 0)
               - coalesce((select sum(l.amount_cents) from drive_ledger l where l.delivery_id = d.id and l.kind = 'credit'), 0);
      if new.amount_cents > cargado + s.base_cents then
        raise exception 'drive: DoorDash no devuelve más de lo que cobró y el valor del pedido' using errcode = '23514', hint = 'drive_libro';
      end if;
    end if;
  elsif new.kind not in ('invoice_payment', 'adjustment') then
    raise exception 'drive: ese asiento va con su entrega' using errcode = '23514', hint = 'drive_libro';
  end if;
  if new.cites_id is not null and not exists (select 1 from drive_ledger x where x.id = new.cites_id) then
    raise exception 'drive: el asiento citado no existe' using errcode = '23514', hint = 'drive_libro';
  end if;
  return new;
end $$;
drop trigger if exists drive_ledger_antes on drive_ledger;
create trigger drive_ledger_antes before insert on drive_ledger for each row execute function drive_ledger_antes();
drop trigger if exists drive_ledger_inmutable on drive_ledger;
create trigger drive_ledger_inmutable before update or delete on drive_ledger for each row execute function reparto_solo_insercion();
drop trigger if exists drive_ledger_sin_truncate on drive_ledger;
create trigger drive_ledger_sin_truncate before truncate on drive_ledger for each statement execute function reparto_solo_insercion();

-- El saldo con DoorDash por ciudad: la suma del libro sin las notas de lo que pone To'Latino. Negativo = lo que se le debe a DoorDash.
create or replace view drive_saldo_doordash as
  select l.city_id, coalesce(sum(l.amount_cents) filter (where l.kind <> 'absorbed'), 0)::bigint as saldo_cents,
         coalesce(sum(l.amount_cents) filter (where l.kind = 'absorbed'), 0)::bigint as absorbido_cents
    from drive_ledger l group by l.city_id;

-- ════════════════════ (1b) El cierre de cada entrega ════════════════════
-- Uno por entrega, SOLO INSERCIÓN: cómo terminó para el dinero (quién paga qué sale de aquí, lib/drive-dinero-calculo.ts › planCierre) y lo que DoorDash se
-- quedó de una cancelada. Es la llave del cierre: cerrar dos veces no existe. La base exige una entrega ACEPTADA y TERMINADA, coherente con el cierre.
create table if not exists drive_closures (
  delivery_id          bigint primary key references drive_deliveries (id),
  operation_id         bigint not null references operations (id),
  city_id              text not null references cities (id),
  closing              text not null check (closing in ('delivered', 'customer_fault', 'lost', 'business_cancel', 'tolatino_cancel', 'doordash_cancel')),
  doordash_kept_cents  integer not null default 0 check (doordash_kept_cents between 0 and 100000),
  order_cancelled      boolean not null default false,
  customer_refund_cents integer not null default 0 check (customer_refund_cents between 0 and 1000000),
  keep_transfer        boolean not null default false,   -- la devolución al cliente la paga To'Latino (culpa de DoorDash o perdido): refunds.keep_transfer
  created_by           uuid references users (id),
  reason               text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at           timestamptz not null default now()
);
create index if not exists drive_closures_pedido on drive_closures (operation_id);

create or replace function drive_closures_antes() returns trigger language plpgsql as $$
declare d drive_deliveries;
begin
  select * into d from drive_deliveries where id = new.delivery_id for update;
  if d.id is null or d.accepted_at is null then raise exception 'drive: solo se cierra una entrega aceptada' using errcode = '23514', hint = 'drive_cierre'; end if;
  if not drive_estado_final(d.status) then raise exception 'drive: la entrega sigue en camino (%)', d.status using errcode = '23514', hint = 'drive_cierre'; end if;
  if (new.closing = 'delivered' and d.status <> 'delivered')
     or (new.closing in ('business_cancel', 'tolatino_cancel', 'doordash_cancel') and d.status <> 'cancelled')
     or (new.closing in ('customer_fault', 'lost') and (d.picked_up_at is null or d.status not in ('cancelled', 'returned'))) then
    raise exception 'drive: el cierre % no cuadra con la entrega (%)', new.closing, d.status using errcode = '23514', hint = 'drive_cierre';
  end if;
  if new.doordash_kept_cents > d.fee_cents + d.tax_cents + d.tip_cents or (new.doordash_kept_cents > 0 and new.closing not like '%_cancel') then
    raise exception 'drive: lo que DoorDash se queda de una cancelada no pasa de lo que cobró' using errcode = '23514', hint = 'drive_cierre';
  end if;
  if new.keep_transfer and new.closing <> 'lost' then
    raise exception 'drive: solo el pedido perdido se devuelve sin tocar lo del negocio' using errcode = '23514', hint = 'drive_cierre';
  end if;
  if new.customer_refund_cents > 0 and new.closing in ('delivered', 'customer_fault') then
    raise exception 'drive: un pedido entregado o que falló por el cliente no se devuelve al cerrar' using errcode = '23514', hint = 'drive_cierre';
  end if;
  new.operation_id := d.operation_id; new.city_id := d.city_id; new.created_at := now();
  return new;
end $$;
drop trigger if exists drive_closures_antes on drive_closures;
create trigger drive_closures_antes before insert on drive_closures for each row execute function drive_closures_antes();
drop trigger if exists drive_closures_inmutable on drive_closures;
create trigger drive_closures_inmutable before update or delete on drive_closures for each row execute function reparto_solo_insercion();
drop trigger if exists drive_closures_sin_truncate on drive_closures;
create trigger drive_closures_sin_truncate before truncate on drive_closures for each statement execute function reparto_solo_insercion();

-- ════════════════════ (2) El recobro al negocio ════════════════════
create table if not exists drive_recoveries (
  id            bigint generated always as identity primary key,
  city_id       text not null references cities (id),
  business_id   text not null references businesses (id),
  operation_id  bigint not null references operations (id),
  delivery_id   bigint not null references drive_deliveries (id),
  kind          text not null check (kind in ('reverse', 'return', 'carry', 'carry_settled')),
  amount_cents  integer not null check (amount_cents between 1 and 100000),
  idem_key      text not null unique check (char_length(idem_key) between 3 and 200),
  reason        text not null check (char_length(btrim(reason)) between 3 and 200),
  created_by    uuid references users (id),
  created_at    timestamptz not null default now()
);
create unique index if not exists drive_recoveries_un_reverso on drive_recoveries (operation_id) where kind = 'reverse';
create index if not exists drive_recoveries_negocio on drive_recoveries (business_id, created_at desc);
create index if not exists drive_recoveries_pedido on drive_recoveries (operation_id);
-- El barrido de lo que falta mandar a Stripe (lib/drive-dinero.ts › reintentarRecobrosDrive): solo reversos y devoluciones, por antigüedad.
create index if not exists drive_recoveries_por_mandar on drive_recoveries (created_at) where kind in ('reverse', 'return');

create or replace function drive_recoveries_antes() returns trigger language plpgsql as $$
declare d drive_deliveries; s operation_drive_splits; tomado integer; devuelto integer; deuda integer;
begin
  if exists (select 1 from drive_recoveries x where x.idem_key = new.idem_key) then return null; end if;
  select * into d from drive_deliveries where id = new.delivery_id for update;
  if d.id is null or d.accepted_at is null then
    raise exception 'drive: no hay recobro sin una entrega aceptada' using errcode = '23514', hint = 'drive_recobro';
  end if;
  -- Al CIERRE de la entrega, nunca antes (un reintento o una cancelación no recobran y devuelven: cobran una vez lo que DoorDash cobró de verdad).
  if not exists (select 1 from drive_closures k where k.delivery_id = d.id) then
    raise exception 'drive: el recobro va con el cierre de la entrega' using errcode = '23514', hint = 'drive_recobro';
  end if;
  new.city_id := d.city_id; new.business_id := d.business_id; new.operation_id := d.operation_id; new.created_at := now();
  -- Lo que se le tomó al negocio (reversos), lo que se le devolvió y lo que debe (deuda viva).
  tomado := coalesce((select sum(r.amount_cents) from drive_recoveries r where r.operation_id = d.operation_id and r.kind = 'reverse'), 0);
  devuelto := coalesce((select sum(r.amount_cents) from drive_recoveries r where r.operation_id = d.operation_id and r.kind = 'return'), 0);
  deuda := coalesce((select sum(case r.kind when 'carry' then r.amount_cents else -r.amount_cents end) from drive_recoveries r
                      where r.operation_id = d.operation_id and r.kind in ('carry', 'carry_settled')), 0);
  if new.kind in ('reverse', 'carry') then
    if coalesce((select sum(case r.kind when 'carry_settled' then -r.amount_cents else r.amount_cents end) from drive_recoveries r
                  where r.delivery_id = d.id and r.kind in ('reverse', 'carry', 'carry_settled')), 0) + new.amount_cents > drive_cobrado_entrega(d.id) then
      raise exception 'drive: no se recobra al negocio más de lo que DoorDash cobró por la entrega' using errcode = '23514', hint = 'drive_recobro';
    end if;
  elsif new.kind = 'return' then
    if new.amount_cents > tomado - devuelto then raise exception 'drive: no se devuelve más de lo recobrado' using errcode = '23514', hint = 'drive_recobro'; end if;
    -- Al negocio vuelve, como mucho, lo que cubrió de su bolsillo (N = costo − lo que pagó el cliente por la entrega), sumando todas las devoluciones:
    -- dos créditos de DoorDash con referencia distinta no devuelven N dos veces.
    select * into s from operation_drive_splits where operation_id = d.operation_id;
    if new.amount_cents > greatest(0, d.fee_cents + d.tax_cents - s.customer_cents) - devuelto then
      raise exception 'drive: al negocio no se le devuelve más de lo que cubrió' using errcode = '23514', hint = 'drive_recobro';
    end if;
  else
    if new.amount_cents > deuda then raise exception 'drive: no se salda más de lo que se debe' using errcode = '23514', hint = 'drive_recobro'; end if;
  end if;
  return new;
end $$;
drop trigger if exists drive_recoveries_antes on drive_recoveries;
create trigger drive_recoveries_antes before insert on drive_recoveries for each row execute function drive_recoveries_antes();
drop trigger if exists drive_recoveries_inmutable on drive_recoveries;
create trigger drive_recoveries_inmutable before update or delete on drive_recoveries for each row execute function reparto_solo_insercion();
drop trigger if exists drive_recoveries_sin_truncate on drive_recoveries;
create trigger drive_recoveries_sin_truncate before truncate on drive_recoveries for each statement execute function reparto_solo_insercion();

-- ════════════════════ (3) Lo que contestó Stripe ════════════════════
create table if not exists drive_recovery_results (
  id           bigint generated always as identity primary key,
  recovery_id  bigint not null references drive_recoveries (id),
  city_id      text not null references cities (id),             -- la del recobro (la pone la base)
  outcome      text not null check (outcome in ('done', 'failed')),
  stripe_id    text check (char_length(stripe_id) between 3 and 200),
  code         text check (char_length(code) <= 60),
  created_at   timestamptz not null default now(),
  constraint drive_recovery_results_forma check ((outcome = 'done') = (stripe_id is not null))
);
create unique index if not exists drive_recovery_results_un_hecho on drive_recovery_results (recovery_id) where outcome = 'done';
create index if not exists drive_recovery_results_de on drive_recovery_results (recovery_id, id desc);
create index if not exists drive_recovery_results_ciudad on drive_recovery_results (city_id, created_at desc);

create or replace function drive_recovery_results_antes() returns trigger language plpgsql as $$
declare r drive_recoveries;
begin
  -- Sin candado sobre el recobro (solo de inserción): el índice único deja un solo «done».
  select * into r from drive_recoveries where id = new.recovery_id;
  if r.kind not in ('reverse', 'return') then raise exception 'drive: la deuda no pasa por Stripe' using errcode = '23514', hint = 'drive_recobro'; end if;
  if exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done') then return null; end if;
  new.city_id := r.city_id; new.created_at := now();
  return new;
end $$;
drop trigger if exists drive_recovery_results_antes on drive_recovery_results;
create trigger drive_recovery_results_antes before insert on drive_recovery_results for each row execute function drive_recovery_results_antes();
drop trigger if exists drive_recovery_results_inmutable on drive_recovery_results;
create trigger drive_recovery_results_inmutable before update or delete on drive_recovery_results for each row execute function reparto_solo_insercion();
drop trigger if exists drive_recovery_results_sin_truncate on drive_recovery_results;
create trigger drive_recovery_results_sin_truncate before truncate on drive_recovery_results for each statement execute function reparto_solo_insercion();

-- Lo del negocio por pedido: recobrado y devuelto (solo lo que Stripe hizo), y la deuda viva. Un derivado.
create or replace view drive_recobro_pedido as
  select r.operation_id, max(r.business_id) as business_id, max(r.city_id) as city_id,
         coalesce(sum(r.amount_cents) filter (where r.kind = 'reverse' and exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done')), 0)::integer as revertido_cents,
         coalesce(sum(r.amount_cents) filter (where r.kind = 'return' and exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done')), 0)::integer as devuelto_cents,
         coalesce(sum(case r.kind when 'carry' then r.amount_cents when 'carry_settled' then -r.amount_cents else 0 end), 0)::integer as deuda_cents,
         count(*) filter (where r.kind in ('reverse', 'return') and not exists (select 1 from drive_recovery_results x where x.recovery_id = r.id and x.outcome = 'done'))::integer as pendientes
    from drive_recoveries r group by r.operation_id;

-- ════════════════════ (4) La devolución que no toca la transferencia del negocio ════════════════════
alter table refunds add column if not exists keep_transfer boolean not null default false;
-- Solo con el recobro de Drive ya puesto (el negocio pagó la entrega con el reverso): nadie más devuelve a costa de To'Latino sin tocar al negocio.
create or replace function refunds_conserva_drive() returns trigger language plpgsql as $$
begin
  if new.keep_transfer and not exists (select 1 from payments p join drive_recoveries r on r.operation_id = p.operation_id and r.kind = 'reverse' where p.id = new.payment_id) then
    raise exception 'drive: una devolución que no toca lo del negocio solo va después del recobro de DoorDash' using errcode = '23514', hint = 'drive_conserva';
  end if;
  return new;
end $$;
drop trigger if exists refunds_conserva_drive on refunds;
create trigger refunds_conserva_drive before insert on refunds for each row execute function refunds_conserva_drive();

-- ════════════════════ (5) Sin propina después con DoorDash ════════════════════
create or replace function payments_sin_propina_drive() returns trigger language plpgsql as $$
begin
  if new.kind = 'tip' and exists (select 1 from drive_deliveries d where d.operation_id = new.operation_id and d.accepted_at is not null) then
    raise exception 'drive: con DoorDash la propina se da al pagar, entera; no hay propina después' using errcode = '23514', hint = 'drive_propina';
  end if;
  return new;
end $$;
drop trigger if exists payments_sin_propina_drive on payments;
create trigger payments_sin_propina_drive before insert on payments for each row execute function payments_sin_propina_drive();

-- ════════════════════ (6) El simulador de pagos del sandbox ════════════════════
alter table sim_intents add column if not exists transfer_reversed_cents integer not null default 0;
alter table sim_intents add column if not exists platform_refunded_cents integer not null default 0;
alter table sim_intents drop constraint if exists sim_intents_drive_check;
alter table sim_intents add constraint sim_intents_drive_check check (transfer_reversed_cents >= 0 and platform_refunded_cents >= 0 and platform_refunded_cents <= refunded_cents) not valid;
alter table sim_intents validate constraint sim_intents_drive_check;
create table if not exists sim_charge_transfer_reversals (
  id              text primary key,
  payment_intent  text not null,
  amount_cents    integer not null check (amount_cents > 0),
  metadata        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

-- ════════════════════ (7) Desde cuándo hay DoorDash en cada ciudad ════════════════════
create table if not exists drive_city_starts (
  city_id     text primary key references cities (id),
  started_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create or replace function drive_city_starts_antes() returns trigger language plpgsql as $$
begin
  new.started_at := now(); new.created_at := now();   -- la hora la pone la base: nadie adelanta ni atrasa el día en que se encendió
  return new;
end $$;
drop trigger if exists drive_city_starts_antes on drive_city_starts;
create trigger drive_city_starts_antes before insert on drive_city_starts for each row execute function drive_city_starts_antes();
drop trigger if exists drive_city_starts_inmutable on drive_city_starts;
create trigger drive_city_starts_inmutable before update or delete on drive_city_starts for each row execute function reparto_solo_insercion();
drop trigger if exists drive_city_starts_sin_truncate on drive_city_starts;
create trigger drive_city_starts_sin_truncate before truncate on drive_city_starts for each statement execute function reparto_solo_insercion();

-- Al encenderse «reparto.drive» (para una ciudad o para todas), las ciudades donde ahora rige empiezan su cuenta; las que ya la tenían, la conservan.
create or replace function drive_inicio_ciudades() returns trigger language plpgsql as $$
begin
  insert into drive_city_starts (city_id) select c.id from cities c where flag_en_ciudad('reparto.drive', c.id) on conflict (city_id) do nothing;
  return null;
end $$;
drop trigger if exists feature_flags_drive_inicio on feature_flags;
create trigger feature_flags_drive_inicio after insert or update on feature_flags for each row when (new.key = 'reparto.drive') execute function drive_inicio_ciudades();
insert into drive_city_starts (city_id) select c.id from cities c where flag_en_ciudad('reparto.drive', c.id) on conflict (city_id) do nothing;

-- ¿La vuelta (60 %) de una entrega de esa ciudad, en ese momento, la pone To'Latino? Sí durante los primeros 60 días con DoorDash (o si aún no empezó).
create or replace function drive_vuelta_absorbe(p_city text, p_at timestamptz) returns boolean language sql stable as $$
  select coalesce((select p_at < s.started_at + interval '60 days' from drive_city_starts s where s.city_id = p_city), true)
$$;

select tolatino_privilegios();

commit;
