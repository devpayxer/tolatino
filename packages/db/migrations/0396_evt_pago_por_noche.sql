-- 0396 · El día de pago de una fecha de evento cuenta por su NOCHE (encargo OP1, hallazgo A de las pruebas exploratorias). Idempotente; nada se borra.
-- · Antes: pay_on = el lunes (evt_pago_dia) estrictamente después del día LOCAL en que termina la fecha. Una fiesta del domingo que termina el lunes a las
--   2 a. m. contaba como «del lunes» y su transferencia esperaba al lunes SIGUIENTE (una semana de más); el corte no era el de la noche.
-- · Ahora: lo que termina antes de las 6 a. m. (hora de la ciudad) es de la noche anterior, la misma regla que Vida Nocturna (lib/noche.ts, NOCHE_SQL).
--   evt_noche_de(fin, zona) da esa noche y event_settlements_antes la usa al crear la liquidación. Como la industria (Eventbrite paga por la fecha de FIN
--   del evento), el pago sigue atado al fin real: la liquidación solo existe y solo pasa a 'paying' con la fecha ya terminada (lib/evt-liquidacion ›
--   crearLiquidaciones pide ends_at < now(); la base lo vuelve a mirar al pagar).
--   Ejemplos (Hazleton, America/New_York): termina sáb 11:30 p. m. → noche del sábado → lunes · termina dom 2 a. m. → noche del sábado → lunes ·
--   termina lun 2 a. m. → noche del domingo → ESE lunes (antes: el siguiente) · termina lun 6:00 a. m. → del lunes → el lunes siguiente.
-- · Las liquidaciones pendientes o retenidas que todavía no se pagaron pasan a su día con la regla nueva (como 0322: el disparador de la tabla apagado solo
--   para esa sentencia). Las que están en camino, pagadas o revertidas no se tocan.
-- compatible: la app anterior lee pay_on de la fila (lo pone la base) y solo usa evt_pago_dia en una pantalla de lectura (coalesce cuando no hay fila):
-- con la regla nueva una fecha de madrugada se pagaría una semana antes, nunca antes de terminar. La función nueva solo se agrega.
-- Volver atrás: otra migración que devuelva la línea; la app anterior funciona igual con cualquiera de las dos.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- La noche de un instante en la zona de la ciudad: antes de las 6 a. m. es la del día anterior (el mismo corte que NOCHE_SQL de lib/noche.ts).
create or replace function evt_noche_de(fin timestamptz, tz text) returns date language sql immutable as $$
  select ((fin at time zone tz) - interval '6 hours')::date
$$;

-- El disparador que crea la liquidación (0318, con el texto de 0322): solo cambia la línea de pay_on. Si la línea no está como se espera, la migración
-- se detiene (nunca se deja la regla vieja en silencio).
do $$
declare f text := pg_get_functiondef('event_settlements_antes()'::regprocedure);
begin
  if position('new.pay_on := evt_pago_dia(evt_noche_de(d.ends_at, tz));' in f) > 0 then return; end if;
  if position('new.pay_on := evt_pago_dia((d.ends_at at time zone tz)::date);' in f) = 0 then
    raise exception '0396: event_settlements_antes no tiene la línea de pay_on esperada';
  end if;
  execute replace(f, 'new.pay_on := evt_pago_dia((d.ends_at at time zone tz)::date);', 'new.pay_on := evt_pago_dia(evt_noche_de(d.ends_at, tz));');
end $$;

-- Las que todavía no se pagaron, a su día con la regla nueva.
alter table event_settlements disable trigger user;
update event_settlements s set pay_on = evt_pago_dia(evt_noche_de(d.ends_at, ci.timezone))
  from event_dates d, cities ci
 where d.id = s.event_date_id and ci.id = s.city_id and s.status in ('pending', 'held')
   and s.pay_on <> evt_pago_dia(evt_noche_de(d.ends_at, ci.timezone));
alter table event_settlements enable trigger user;

-- Comprobación: la base usa la regla de la noche (si no, nada de esto se aplica).
do $$ begin
  if position('evt_pago_dia(evt_noche_de(d.ends_at, tz))' in pg_get_functiondef('event_settlements_antes()'::regprocedure)) = 0 then
    raise exception '0396: event_settlements_antes no quedó con la regla de la noche';
  end if;
  if evt_noche_de('2026-12-14 07:00:00+00'::timestamptz, 'America/New_York') <> date '2026-12-13' then raise exception '0396: lunes 2 a. m. no es la noche del domingo'; end if;
  if evt_noche_de('2026-12-14 11:00:00+00'::timestamptz, 'America/New_York') <> date '2026-12-14' then raise exception '0396: lunes 6 a. m. ya es del lunes'; end if;
end $$;
commit;
