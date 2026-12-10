-- Semilla de pruebas · 9w-1 · La tarifa de los repartidores independientes de Hazleton, la del prototipo del fundador (Tarifas-Admin, R-002). SOLO SANDBOX
-- (decisión I; regla 13). Dos versiones, como la bitácora del prototipo: «Tarifa inicial de Hazleton · Lanzamiento» (2 nov, por milla $0.70) y
-- «Por milla $0.70 → $0.75 · Subió la gasolina» (20 nov). Lo demás, igual en las dos:
--   por entrega $2.50 · por milla $0.75 · por minuto $0.15 (apagado) · mínimo garantizado $4.00 · hora pico +$1.50 (apagada; 11 AM–2 PM y 5–8 PM) ·
--   zona Centro +$2.00 (prendida) · mal tiempo +$1.00 (sin prender) · el cliente paga $3.99 con 3 millas incluidas y $0.75 por milla extra ·
--   servicio 10 % con mínimo $1.50 (BA 1: es la comisión del negocio) · hasta 8 millas · 40 s para aceptar · Envíos $1.99 y Mandao $2.49 por tramo ·
--   cancelar con el repartidor en camino $3 · «Cobrar ahora» $1.00 hasta $50 y 2 % encima (BJ, 0317), saldo mínimo $5, dos veces al día (BA 3).
-- La zona Centro es un rectángulo del centro de Hazleton (Broad St y Wyoming St). Idempotente: si Hazleton ya tiene tarifa, no hace nada. Quién la
-- puso (created_by, obligatorio): la cuenta Admin de pruebas de la semilla 0049 (+1 570-555-0199); sin ella, la semilla no pone tarifa y lo dice.
begin;

do $$
declare v1 bigint; v2 bigint; quien uuid := (select id from users where phone = '+15705550199'); centro text := 'SRID=4326;POLYGON((-75.9860 40.9520, -75.9640 40.9520, -75.9640 40.9650, -75.9860 40.9650, -75.9860 40.9520))';
begin
  if not exists (select 1 from cities where id = 'hzl') or exists (select 1 from delivery_rates where city_id = 'hzl') then return; end if;
  if quien is null then raise notice 'semilla 0066: falta la cuenta Admin de pruebas (0049); Hazleton queda sin tarifa'; return; end if;
  insert into delivery_rates (city_id, effective_from, base_cents, per_mile_cents, per_minute_on, per_minute_cents, floor_cents, peak_on, peak_cents, zone_on, rain_cents,
                              fee_cents, fee_miles, fee_extra_cents, service_bp, service_min_cents, max_miles, accept_seconds, envio_fee_cents, mandao_fee_cents, created_by, reason)
  values ('hzl', '2026-11-02 10:05-05', 250, 70, false, 15, 400, false, 150, true, 100, 399, 3, 75, 1000, 150, 8, 40, 199, 249, quien, 'Tarifa inicial de Hazleton · Lanzamiento')
  returning id into v1;
  insert into delivery_rates (city_id, effective_from, base_cents, per_mile_cents, per_minute_on, per_minute_cents, floor_cents, peak_on, peak_cents, zone_on, rain_cents,
                              fee_cents, fee_miles, fee_extra_cents, service_bp, service_min_cents, max_miles, accept_seconds, envio_fee_cents, mandao_fee_cents, created_by, reason)
  values ('hzl', '2026-11-20 16:12-05', 250, 75, false, 15, 400, false, 150, true, 100, 399, 3, 75, 1000, 150, 8, 40, 199, 249, quien, 'Por milla $0.70 → $0.75 · Subió la gasolina')
  returning id into v2;
  insert into delivery_rate_zones (rate_id, name, extra_cents, area) select v, 'Centro', 200, centro::geography from unnest(array[v1, v2]) v;
  insert into delivery_rate_peaks (rate_id, days, starts, ends)
  select v, '{0,1,2,3,4,5,6}', s, e from unnest(array[v1, v2]) v, (values ('11:00'::time, '14:00'::time), ('17:00', '20:00')) w(s, e);
end $$;

commit;
