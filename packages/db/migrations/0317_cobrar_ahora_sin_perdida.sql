-- 0317 · Encargo cobrarahora · Decisión BJ (9 dic): «Cobrar ahora» del repartidor independiente NUNCA da pérdida a To'Latino.
-- El costo de un pago al momento es el MISMO modelo de Costos › Connect: connect_pago_cents (25 ¢, por cada payout) + max(50 ¢, ceil(monto ×
-- connect_instant_bp / 10000)) (1.5 % con el mínimo de Stripe para Instant Payouts en EE. UU.; el repo no tenía escrito ese mínimo: se fija aquí, en
-- connect_instant_min_cents, y queda en REVISION). Los valores de fábrica de 0268 daban pérdida ($50 → cargo 50 ¢ contra $1.00 de costo).
--   (1) Valores de fábrica nuevos, los redondos más bajos sin pérdida: $1.00 hasta $50 y 2 % encima (umbral $50, mínimo $5, dos veces al día). En $50 el
--       costo es justo $1.00 (25 ¢ + 75 ¢) y desde $50.01 el 2 % cubre 25 ¢ + 1.5 %.
--   (2) La regla en la base: ninguna tarifa entra si su cargo de «Cobrar ahora» queda bajo ese costo en algún monto posible (cobrar_ahora_piso y el trigger
--       delivery_rates_sin_perdida). Una tarifa con «Cobrar ahora» en 0 veces al día no cobra nunca al momento: no puede perder y entra.
--   (3) Las tarifas vigentes o programadas que quedan bajo el piso reciben una versión nueva (la tabla es solo de inserción) con lo mínimo que hace falta:
--       el fijo y el % suben hasta el piso; si el piso no cabe en los límites de la tarifa (fijo o % > 1000), esa versión queda con 0 veces al día. Con
--       zonas, horas pico, motivo y auditoría. Los valores se sacan del mismo piso que el trigger exige y el trigger se pone DESPUÉS: no puede fallar.
--   (4) Costos › Connect (connect_costo_mes) aplica el mínimo de 50 ¢ a CADA pago al momento (antes, un % de la suma).
-- Guardián cobrarAhoraSinPerdida; al revés alrevesCobrarAhoraSinPerdida; de punta a punta din9wcobro.
-- compatible: connect_costo_mes guarda su firma y sus columnas (solo el costo estimado sube con el mínimo por pago); las funciones y el trigger nuevos
-- solo exigen el piso al insertar una tarifa (la app anterior inserta las mismas columnas) y los valores de fábrica nuevos no cambian ninguna fila hecha.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) Valores de fábrica.
alter table delivery_rates alter column cashout_fixed_cents set default 100;
alter table delivery_rates alter column cashout_threshold_cents set default 5000;
alter table delivery_rates alter column cashout_bp set default 200;
alter table delivery_rates alter column cashout_per_day set default 2;

-- El mínimo de Stripe por pago al momento (centavos).
create or replace function connect_instant_min_cents() returns integer language sql immutable as $$ select 50 $$;

-- (2) El piso: lo mínimo que una tarifa puede cobrar para no perder con el costo de hoy (P = connect_pago_cents, S = el mínimo de Stripe, c =
-- connect_instant_bp). Hasta el umbral el cargo es fijo y el costo crece con el monto: fijo_min = P + max(S, ceil(umbral × c / 10000)). Encima, el
-- cargo es ceil(m × bp / 10000); desde m0 = max(umbral + 1, mínimo para cobrar) basta con (a) m0 × (bp − c) / 10000 >= P (el % de más paga el cargo por
-- pago en todo monto >= m0) y (b) ceil(m0 × bp / 10000) >= P + S (el cargo crece con el monto; la parte de S no).
create or replace function cobrar_ahora_piso(p_umbral integer, p_min integer, out fijo_min integer, out bp_min integer) language plpgsql stable as $$
declare
  costo_bp integer := coalesce(cfg_int('connect_instant_bp'), 150);
  costo_pago integer := coalesce(cfg_int('connect_pago_cents'), 25);
  minimo_stripe integer := connect_instant_min_cents();
  m0 bigint;
begin
  fijo_min := costo_pago + greatest(minimo_stripe, ceil(greatest(p_umbral, 0)::numeric * costo_bp / 10000)::integer);
  m0 := greatest(coalesce(p_umbral, 0)::bigint + 1, coalesce(p_min, 0)::bigint, 1);
  bp_min := greatest(costo_bp + ceil(costo_pago::numeric * 10000 / m0)::integer, ((costo_pago + minimo_stripe - 1)::bigint * 10000 / m0)::integer + 1);
end $$;

create or replace function delivery_rates_sin_perdida() returns trigger language plpgsql as $$
declare p record;
begin
  if new.cashout_per_day = 0 then return new; end if;   -- sin «Cobrar ahora» no hay pago al momento: no hay costo
  select * into p from cobrar_ahora_piso(new.cashout_threshold_cents, new.cashout_min_cents);
  if new.cashout_fixed_cents < p.fijo_min then
    raise exception 'delivery_rates: «Cobrar ahora» daría pérdida: el cargo fijo (% centavos) no cubre lo que cuesta el pago al momento hasta el umbral; mínimo % centavos', new.cashout_fixed_cents, p.fijo_min
      using errcode = 'check_violation', hint = 'cobrar_ahora_sin_perdida';
  end if;
  if new.cashout_bp < p.bp_min then
    raise exception 'delivery_rates: «Cobrar ahora» daría pérdida: el cargo después del umbral (% centésimas de punto) no cubre lo que cuesta el pago al momento; mínimo %', new.cashout_bp, p.bp_min
      using errcode = 'check_violation', hint = 'cobrar_ahora_sin_perdida';
  end if;
  return new;
end $$;

-- (3) Las tarifas vigentes o programadas bajo el piso: una versión nueva por cada una, en el orden de su entrada en vigor (la programada queda con id
-- mayor). La programada conserva su fecha; la vigente vale desde ahora. Una programada que otra versión más nueva ya tapa no se copia.
do $$
declare v record; p record; nuevo bigint; fijo integer; bp integer; veces integer;
begin
  for v in
    select r.* from delivery_rates r
     where not exists (select 1 from delivery_rate_voids x where x.rate_id = r.id)
       and r.cashout_per_day > 0
       and (r.id = (reparto_tarifa_vigente(r.city_id)).id
            or (r.effective_from > now() and not exists (select 1 from delivery_rates y where y.city_id = r.city_id and y.id > r.id and y.effective_from >= r.effective_from
                                                           and not exists (select 1 from delivery_rate_voids x2 where x2.rate_id = y.id))))
     order by r.effective_from, r.id
  loop
    select * into p from cobrar_ahora_piso(v.cashout_threshold_cents, v.cashout_min_cents);
    continue when v.cashout_fixed_cents >= p.fijo_min and v.cashout_bp >= p.bp_min;
    if p.fijo_min <= 1000 and p.bp_min <= 1000 then
      fijo := greatest(v.cashout_fixed_cents, p.fijo_min); bp := greatest(v.cashout_bp, p.bp_min); veces := v.cashout_per_day;
    else
      fijo := v.cashout_fixed_cents; bp := v.cashout_bp; veces := 0;   -- el piso no cabe en la tarifa: sin «Cobrar ahora» hasta que el equipo la cambie
    end if;
    insert into delivery_rates (city_id, effective_from, base_cents, per_mile_cents, per_minute_on, per_minute_cents, floor_cents, peak_on, peak_cents, zone_on, rain_cents,
                                fee_cents, fee_miles, fee_extra_cents, service_bp, service_min_cents, max_miles, accept_seconds, search_minutes, quote_ttl_minutes,
                                envio_fee_cents, mandao_fee_cents, cancel_cents, cashout_fixed_cents, cashout_threshold_cents, cashout_bp, cashout_min_cents, cashout_per_day,
                                created_by, reason)
    values (v.city_id, greatest(v.effective_from, now()), v.base_cents, v.per_mile_cents, v.per_minute_on, v.per_minute_cents, v.floor_cents, v.peak_on, v.peak_cents, v.zone_on, v.rain_cents,
            v.fee_cents, v.fee_miles, v.fee_extra_cents, v.service_bp, v.service_min_cents, v.max_miles, v.accept_seconds, v.search_minutes, v.quote_ttl_minutes,
            v.envio_fee_cents, v.mandao_fee_cents, v.cancel_cents, fijo, v.cashout_threshold_cents, bp, v.cashout_min_cents, veces,
            v.created_by, 'Cobrar ahora sin pérdida (BJ): el cargo sube a lo que cuesta el pago al momento')
    returning id into nuevo;
    insert into delivery_rate_zones (rate_id, name, extra_cents, area) select nuevo, z.name, z.extra_cents, z.area from delivery_rate_zones z where z.rate_id = v.id order by z.id;
    insert into delivery_rate_peaks (rate_id, days, starts, ends) select nuevo, k.days, k.starts, k.ends from delivery_rate_peaks k where k.rate_id = v.id order by k.id;
    insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason)
      values ('system', null, 'reparto.tarifa.nueva', 'delivery_rate', nuevo::text, v.city_id,
              jsonb_build_object('tarifa', v.id::text, 'cashout_fixed_cents', v.cashout_fixed_cents, 'cashout_bp', v.cashout_bp, 'cashout_per_day', v.cashout_per_day),
              jsonb_build_object('tarifa', nuevo::text, 'cashout_fixed_cents', fijo, 'cashout_bp', bp, 'cashout_per_day', veces, 'desde', greatest(v.effective_from, now())),
              'Cobrar ahora sin pérdida (BJ): el cargo sube a lo que cuesta el pago al momento');
  end loop;
end $$;

-- El trigger, después de los datos: la migración no puede caer por una tarifa vieja.
drop trigger if exists delivery_rates_sin_perdida on delivery_rates;
create trigger delivery_rates_sin_perdida before insert on delivery_rates for each row execute function delivery_rates_sin_perdida();

-- (4) Costos › Connect: el mínimo de Stripe va en CADA pago al momento.
create or replace function connect_costo_mes(p_mes date default null) returns table (cuentas integer, pagos integer, instante_cents bigint, costo_cents bigint)
language sql stable as $$
  with m as (select coalesce(date_trunc('month', p_mes)::date, date_trunc('month', now() at time zone 'America/New_York')::date) as ini),
       p as (select x.user_id, x.kind, x.amount_cents from driver_payouts x, m
              where x.payout_id is not null and x.created_at >= (m.ini::timestamp at time zone 'America/New_York')
                and x.created_at < ((m.ini + interval '1 month')::timestamp at time zone 'America/New_York'))
  select count(distinct p.user_id)::integer, count(*)::integer, coalesce(sum(p.amount_cents) filter (where p.kind = 'instant'), 0)::bigint,
         (count(distinct p.user_id) * coalesce(cfg_int('connect_cuenta_mes_cents'), 200) + count(*) * coalesce(cfg_int('connect_pago_cents'), 25)
          + coalesce(sum(greatest(connect_instant_min_cents(), ceil(p.amount_cents * coalesce(cfg_int('connect_instant_bp'), 150) / 10000.0)::integer)) filter (where p.kind = 'instant'), 0))::bigint
    from p
$$;

-- Las llaves del costo ya no son «solo para estimar»: también son el piso de la tarifa.
update config_keys set help = '{"es":"El porcentaje que Stripe cobra a To''Latino por cada «Cobrar ahora», con un mínimo de $0.50 por pago. Sirve para estimar el costo y avisar, y es parte del piso de la tarifa: ninguna tarifa se guarda con un cargo de «Cobrar ahora» menor que lo que cuesta el pago. Lo que paga el repartidor sale de la tarifa de su ciudad.","en":"The percentage Stripe charges To''Latino for each «Cash out now», with a $0.50 minimum per payout. It is used to estimate the cost and alert, and it is part of the floor for rates: no rate is saved with a «Cash out now» fee below what the payout costs. What the driver pays comes from their city rate."}'::jsonb
 where key = 'connect_instant_bp';
update config_keys set help = '{"es":"Lo que Stripe cobra a To''Latino por cada pago al banco de un repartidor (también cada «Cobrar ahora»). Sirve para estimar el costo y avisar, y es parte del piso de la tarifa de «Cobrar ahora».","en":"What Stripe charges To''Latino for each driver bank payout (each «Cash out now» too). It is used to estimate the cost and alert, and it is part of the floor for the «Cash out now» rate."}'::jsonb
 where key = 'connect_pago_cents';

commit;
