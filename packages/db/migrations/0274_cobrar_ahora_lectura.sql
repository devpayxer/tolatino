-- 0274 · Bloque 9w-8 (revisión de Opus, A2) · La pantalla de «Cobrar ahora» LEE el cargo y lo máximo que se puede cobrar con la MISMA fórmula que el disparador
-- de driver_payouts, sin insertar nada (antes la vista previa abría una transacción de escritura que se revertía: tuplas muertas, ids gastados, WAL y un ERROR
-- en el registro por cada vista). Idempotente; solo expande; nada se borra (estados). (Se escribió como 0275 y se renumeró a 0274 antes de subir: el orden
-- de aplicación es el del nombre y 9w-9 no trae migración.)
-- (1) driver_cobro_cargo(tarifa, monto): el cargo de «Cobrar ahora» (fijo hasta el umbral, porcentaje después) con ESA fila de la tarifa. Recibe la fila, no la
--     ciudad: quien la llama ya leyó la tarifa vigente UNA vez y el mínimo, las veces por día y el cargo salen de la misma lectura.
-- (2) driver_payouts_antes: la misma función de 0269 con UNA sola diferencia: el cargo sale de driver_cobro_cargo(r, monto) (antes, la fórmula escrita ahí),
--     con la misma r que ya usaba para el mínimo y las veces por día.
-- (3) driver_cobro_ahora(persona): una fila con la razón por la que no se puede (apagado, sin_cuenta, sin_tarifa, pausa, sin_instante, veces, sin_saldo, minimo)
--     o, si se puede, lo máximo a cobrar (monto + cargo cabe en lo disponible), su cargo y lo disponible. stable: no escribe nada.
-- (4) revisión de Opus (B1): el índice de la red del barrido (capturasTramoAlLibro: lo capturado para el repartidor que no llegó a su libro), por fecha de
--     captura y solo con lo que lleva algo para el repartidor.
-- compatible: driver_payouts_antes calcula el MISMO cargo con la MISMA fórmula y el resto de su cuerpo es igual byte a byte; la app anterior escribe lo mismo y
-- recibe lo mismo; las funciones y el índice nuevos solo se suman.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function driver_cobro_cargo(r delivery_rates, p_monto integer) returns integer language sql immutable as $$
  select case when r.id is null or p_monto is null then null
              when p_monto <= r.cashout_threshold_cents then r.cashout_fixed_cents
              else ceil(p_monto::numeric * r.cashout_bp / 10000)::integer end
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
      new.fee_cents := driver_cobro_cargo(r, new.amount_cents);   -- la MISMA fórmula (y la MISMA lectura de la tarifa) que lee la pantalla (driver_cobro_ahora)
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

create or replace function driver_cobro_ahora(u uuid) returns table (razon text, monto integer, cargo integer, disponible bigint, minimo integer)
language plpgsql stable as $$
declare a driver_stripe_accounts; r delivery_rates; tz text; hoy integer; disp bigint; m bigint; m2 bigint;
begin
  disp := driver_disponible(u); disponible := disp; monto := null; cargo := null; minimo := null; razon := null;
  if not repartidor_dinero_on(u) or not flag_para('repartidor.cobrar_ahora', u) then razon := 'apagado'; return next; return; end if;
  select * into a from driver_stripe_accounts x where x.user_id = u;
  if a.user_id is null or a.status <> 'enabled' or not a.payouts_enabled then razon := 'sin_cuenta'; return next; return; end if;
  if a.payouts_paused then razon := 'pausa'; return next; return; end if;
  if not a.instant_enabled then razon := 'sin_instante'; return next; return; end if;
  r := reparto_tarifa_vigente(a.city_id);
  if r.id is null then razon := 'sin_tarifa'; return next; return; end if;
  minimo := r.cashout_min_cents;
  select c.timezone into tz from cities c where c.id = a.city_id;
  select count(*) into hoy from driver_payouts x where x.user_id = u and x.kind = 'instant' and x.status not in ('failed', 'reversed')
     and (x.created_at at time zone coalesce(tz, 'America/New_York'))::date = (now() at time zone coalesce(tz, 'America/New_York'))::date;
  if hoy >= r.cashout_per_day then razon := 'veces'; return next; return; end if;
  -- Lo máximo con monto + cargo <= disponible: en el tramo fijo (hasta el umbral) y en el del porcentaje (después); el cargo no sube parejo, se prueba cada tramo.
  m := least(r.cashout_threshold_cents::bigint, disp - r.cashout_fixed_cents);
  m2 := floor(disp::numeric * 10000 / (10000 + r.cashout_bp));
  while m2 > r.cashout_threshold_cents and m2 + ceil(m2::numeric * r.cashout_bp / 10000) > disp loop m2 := m2 - 1; end loop;
  if m2 > r.cashout_threshold_cents then m := greatest(coalesce(m, 0), m2); end if;
  if m is null or m < 1 then razon := 'sin_saldo'; return next; return; end if;
  if m < r.cashout_min_cents then razon := 'minimo'; return next; return; end if;
  monto := m::integer; cargo := driver_cobro_cargo(r, monto);
  return next;
end $$;

create index if not exists leg_charges_por_asentar on leg_charges (captured_at, id) where driver_cents > 0 and status in ('captured', 'partially_refunded', 'refunded');
-- La propina retenida que nadie intentó cobrar (capturasTramoAlLibro, paso 1b; revisión 3 de 9w-8, M1): pocas filas, por antigüedad.
create index if not exists leg_charges_propinas_retenidas on leg_charges (updated_at, id) where kind = 'tip' and status = 'held' and failure_code is null;

commit;
