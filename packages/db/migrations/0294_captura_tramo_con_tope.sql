-- 0294 · Encargo 9w-12j2 (cierre del reparto: el dinero del repartidor contra Stripe; LAUNCH «Lo que la red del barrido de 9w-8 no cubre», b). Solo expande.
-- (1) La captura de un cobro de tramo que Stripe no contesta (cobrarTramo: «sin respuesta», el cobro sigue retenido con failure_code «cobrar:…») se
--     reintentaba en cada vuelta del barrido para siempre y sin alerta propia. leg_charges.capture_tries cuenta esos intentos (solo crece; lo escribe
--     lib/repartidor-dinero.ts › cobrarTramo): al llegar al tope (CAPTURA_TOPE) queda la alerta de dinero captura-tramo:<cobro> y el barrido la reintenta
--     solo cada 30 minutos (capturasTramoAlLibro). Reintentar una captura no cobra dos veces (Stripe captura un intento una vez; lo ya capturado vuelve
--     con lo que se capturó).
-- compatible: la columna es nueva con valor por defecto (la app anterior no la manda ni la lee); el trigger nuevo solo mira esa columna.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

alter table leg_charges add column if not exists capture_tries smallint not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'leg_charges_capture_tries_rango') then
    alter table leg_charges add constraint leg_charges_capture_tries_rango check (capture_tries between 0 and 10000) not valid;
    alter table leg_charges validate constraint leg_charges_capture_tries_rango;
  end if;
end $$;

-- Los intentos solo crecen (como attempts en driver_payouts): nadie los baja para que la alerta no salga.
create or replace function leg_charges_intentos_captura() returns trigger language plpgsql as $$
begin
  if new.capture_tries < old.capture_tries then raise exception 'leg_charges: los intentos de captura solo crecen'; end if;
  if new.capture_tries <> old.capture_tries and old.status <> 'held' then raise exception 'leg_charges: solo se cuenta un intento de captura de lo retenido'; end if;
  return new;
end $$;
drop trigger if exists leg_charges_intentos_captura on leg_charges;
create trigger leg_charges_intentos_captura before update of capture_tries on leg_charges for each row execute function leg_charges_intentos_captura();

commit;
