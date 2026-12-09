-- 0317 · Encargo cobrarahora · Decisión BJ (9 dic): «Cobrar ahora» del repartidor independiente NUNCA da pérdida a To'Latino.
-- Lo que Stripe cobra a To'Latino por cada pago al momento es connect_instant_bp (Configuración › Dinero, 150 = 1.5 %) con un mínimo de 50 centavos por
-- pago (el mínimo de Stripe para Instant Payouts en EE. UU.; el repo no lo tenía escrito: se fija aquí, en cobrar_ahora_piso, y queda en REVISION).
-- Los valores de fábrica de 0268 daban pérdida: $50 → cargo 50 ¢ contra 75 ¢ de costo; $100 → $1.00 contra $1.50.
--   (1) Valores de fábrica nuevos: $0.99 hasta $50 y 2 % encima (umbral $50 y dos veces al día, como estaban; el mínimo para cobrar sigue en $5).
--   (2) Las tarifas vigentes o programadas que siguen EXACTAMENTE con los valores de fábrica viejos (50 / 5000 / 100 / 500 / 2) reciben una versión
--       nueva con los valores nuevos (la tabla es solo de inserción: nada se edita ni se borra; tarifaSoloInsercion), con sus zonas y horas pico, su
--       motivo y su auditoría. Las que el equipo ya editó no se tocan.
--   (3) La regla en la base: ninguna tarifa entra si su cargo de «Cobrar ahora» queda por debajo del costo de Stripe en algún monto posible. Hasta el
--       umbral el cargo es fijo y el costo crece con el monto: fijo >= max(50, ceil(umbral × connect_instant_bp / 10000)). Encima del umbral el cargo
--       es un % del monto: cashout_bp >= connect_instant_bp y, en el primer monto que paga el %, el cargo ya cubre los 50 ¢. Depende de la
--       configuración, así que va en un trigger (no en un CHECK). Guardián cobrarAhoraSinPerdida; al revés alrevesCobrarAhoraSinPerdida.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) Valores de fábrica.
alter table delivery_rates alter column cashout_fixed_cents set default 99;
alter table delivery_rates alter column cashout_threshold_cents set default 5000;
alter table delivery_rates alter column cashout_bp set default 200;
alter table delivery_rates alter column cashout_per_day set default 2;

-- (3) El piso: lo mínimo que una tarifa puede cobrar para no perder con el costo de Stripe de hoy. fijo_min para el cargo fijo (hasta el umbral) y
-- bp_min para el porcentaje (encima). El primer monto que paga el % es max(umbral + 1, mínimo para cobrar); el cargo ahí, ceil(m × bp / 10000), cubre
-- los 50 ¢ si m × bp > 49 × 10000, es decir bp >= floor(490000 / m) + 1.
create or replace function cobrar_ahora_piso(p_umbral integer, p_min integer, out fijo_min integer, out bp_min integer) language plpgsql stable as $$
declare
  costo_bp integer := coalesce(cfg_int('connect_instant_bp'), 150);
  minimo_stripe constant integer := 50;
  m0 bigint;
begin
  fijo_min := greatest(minimo_stripe, ceil(greatest(p_umbral, 0)::numeric * costo_bp / 10000)::integer);
  m0 := greatest(coalesce(p_umbral, 0)::bigint + 1, coalesce(p_min, 0)::bigint, 1);
  bp_min := greatest(costo_bp, ((minimo_stripe - 1)::bigint * 10000 / m0)::integer + 1);
end $$;

create or replace function delivery_rates_sin_perdida() returns trigger language plpgsql as $$
declare p record;
begin
  select * into p from cobrar_ahora_piso(new.cashout_threshold_cents, new.cashout_min_cents);
  if new.cashout_fixed_cents < p.fijo_min then
    raise exception 'delivery_rates: «Cobrar ahora» daría pérdida: el cargo fijo (% centavos) no cubre lo que cobra Stripe hasta el umbral; mínimo % centavos', new.cashout_fixed_cents, p.fijo_min
      using errcode = 'check_violation', hint = 'cobrar_ahora_sin_perdida';
  end if;
  if new.cashout_bp < p.bp_min then
    raise exception 'delivery_rates: «Cobrar ahora» daría pérdida: el cargo después del umbral (% centésimas de punto) no cubre lo que cobra Stripe; mínimo %', new.cashout_bp, p.bp_min
      using errcode = 'check_violation', hint = 'cobrar_ahora_sin_perdida';
  end if;
  return new;
end $$;
drop trigger if exists delivery_rates_sin_perdida on delivery_rates;
create trigger delivery_rates_sin_perdida before insert on delivery_rates for each row execute function delivery_rates_sin_perdida();

-- (2) Las tarifas con los valores de fábrica viejos, vigentes o programadas: una versión nueva por cada una, en el orden de su entrada en vigor (la
-- programada queda con id mayor, como si el equipo la hubiera puesto después). La programada conserva su fecha; la vigente vale desde ahora.
do $$
declare v record; nuevo bigint;
begin
  for v in
    select r.* from delivery_rates r
     where not exists (select 1 from delivery_rate_voids x where x.rate_id = r.id)
       and r.cashout_fixed_cents = 50 and r.cashout_threshold_cents = 5000 and r.cashout_bp = 100 and r.cashout_min_cents = 500 and r.cashout_per_day = 2
       and (r.id = (reparto_tarifa_vigente(r.city_id)).id
            -- la programada que nadie tapó todavía (otra versión más nueva que entra a la vez o después ya manda sobre ella)
            or (r.effective_from > now() and not exists (select 1 from delivery_rates y where y.city_id = r.city_id and y.id > r.id and y.effective_from >= r.effective_from
                                                           and not exists (select 1 from delivery_rate_voids x2 where x2.rate_id = y.id))))
     order by r.effective_from, r.id
  loop
    insert into delivery_rates (city_id, effective_from, base_cents, per_mile_cents, per_minute_on, per_minute_cents, floor_cents, peak_on, peak_cents, zone_on, rain_cents,
                                fee_cents, fee_miles, fee_extra_cents, service_bp, service_min_cents, max_miles, accept_seconds, search_minutes, quote_ttl_minutes,
                                envio_fee_cents, mandao_fee_cents, cancel_cents, cashout_fixed_cents, cashout_threshold_cents, cashout_bp, cashout_min_cents, cashout_per_day,
                                created_by, reason)
    values (v.city_id, greatest(v.effective_from, now()), v.base_cents, v.per_mile_cents, v.per_minute_on, v.per_minute_cents, v.floor_cents, v.peak_on, v.peak_cents, v.zone_on, v.rain_cents,
            v.fee_cents, v.fee_miles, v.fee_extra_cents, v.service_bp, v.service_min_cents, v.max_miles, v.accept_seconds, v.search_minutes, v.quote_ttl_minutes,
            v.envio_fee_cents, v.mandao_fee_cents, v.cancel_cents, 99, 5000, 200, v.cashout_min_cents, v.cashout_per_day,
            v.created_by, 'Cobrar ahora sin pérdida (BJ): $0.99 hasta $50 y 2 % encima')
    returning id into nuevo;
    insert into delivery_rate_zones (rate_id, name, extra_cents, area) select nuevo, z.name, z.extra_cents, z.area from delivery_rate_zones z where z.rate_id = v.id order by z.id;
    insert into delivery_rate_peaks (rate_id, days, starts, ends) select nuevo, k.days, k.starts, k.ends from delivery_rate_peaks k where k.rate_id = v.id order by k.id;
    insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason)
      values ('system', null, 'reparto.tarifa.nueva', 'delivery_rate', nuevo::text, v.city_id,
              jsonb_build_object('tarifa', v.id::text, 'cashout_fixed_cents', 50, 'cashout_threshold_cents', 5000, 'cashout_bp', 100),
              jsonb_build_object('tarifa', nuevo::text, 'cashout_fixed_cents', 99, 'cashout_threshold_cents', 5000, 'cashout_bp', 200, 'desde', greatest(v.effective_from, now())),
              'Cobrar ahora sin pérdida (BJ): $0.99 hasta $50 y 2 % encima');
  end loop;
end $$;

-- La llave del costo ya no es «solo para estimar»: también es el piso de la tarifa.
update config_keys set help = '{"es":"El porcentaje que Stripe cobra a To''Latino por cada «Cobrar ahora» (con un mínimo de $0.50 por pago). Sirve para estimar el costo y avisar, y es el piso de la tarifa: ninguna tarifa se guarda con un cargo de «Cobrar ahora» menor que este costo. Lo que paga el repartidor sale de la tarifa de su ciudad.","en":"The percentage Stripe charges To''Latino for each «Cash out now» (with a $0.50 minimum per payout). It is used to estimate the cost and alert, and it is the floor for rates: no rate is saved with a «Cash out now» fee below this cost. What the driver pays comes from their city rate."}'::jsonb
 where key = 'connect_instant_bp';

commit;
