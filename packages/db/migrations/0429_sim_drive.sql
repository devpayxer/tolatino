-- 0429 · 9dd-3 · El simulador de DoorDash Drive DENTRO de la app, para el sandbox sin cuenta (TOLATINO_DRIVE_SIMULADOR=1; en producción el adaptador
-- lanza si existe: CANDADO de lib/drive-proveedor.ts). Solo lib/drive-proveedor.ts la toca (guardián driveSimuladorAislado). En producción la tabla
-- existe vacía y nadie la escribe. No es dinero ni datos personales: el cuerpo que va a DoorDash no se guarda (solo el estado y los montos simulados).
-- compatible: tabla nueva. Volver atrás: queda (la app anterior no la lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists sim_drive (
  id             text primary key check (id ~ '^tl-[a-z0-9-]{3,80}$'),
  city_id        text references cities (id),
  status         text not null check (status in ('quote', 'created', 'confirmed', 'enroute_to_pickup', 'arrived_at_pickup', 'picked_up', 'enroute_to_dropoff',
                   'arrived_at_dropoff', 'delivered', 'enroute_to_return', 'arrived_at_return', 'returned', 'cancelled')),
  fee            integer not null check (fee between 0 and 100000),
  tax            integer not null check (tax between 0 and 100000),
  tip            integer not null check (tip between 0 and 100000),
  dasher         text check (char_length(dasher) <= 40),
  cancel_reason  text check (cancel_reason ~ '^[a-z_]{2,60}$'),
  quoted_at      timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
-- La ciudad la pone la base desde la entrega (si existe; una cotización de prueba no la tiene).
create or replace function sim_drive_antes() returns trigger language plpgsql as $$
begin
  if new.city_id is null then select d.city_id into new.city_id from drive_deliveries d where d.external_delivery_id = new.id; end if;
  return new;
end $$;
drop trigger if exists sim_drive_antes on sim_drive;
create trigger sim_drive_antes before insert on sim_drive for each row execute function sim_drive_antes();
drop trigger if exists sim_drive_sin_borrar on sim_drive;
create trigger sim_drive_sin_borrar before delete on sim_drive for each row execute function reparto_solo_insercion();

select tolatino_privilegios();

commit;
