-- 0861 · 24 dic · DoorDash: «recogido» cuenta desde cualquier paso posterior (docs/diseno/plan/doordash-culpas.md, regla 7).
--   La hora de recogida solo se ponía al pasar justo por «picked_up». Si esa lectura se perdía (se lee «en camino», o ya «cancelada» con el aviso de que recogió), la entrega contaba
--   como no recogida: el sistema podía pedir solo otro viaje de una comida que ya salió, y el equipo no podía decidir. Ahora la pone la base:
--   · al llegar a cualquier estado desde «recogió»; · al cancelarse, si algún aviso de DoorDash dijo que recogió.
--   · al guardarse un aviso de que recogió, aunque la entrega ya estuviera cancelada. Y ningún otro repartidor toma un pedido ya recogido.
-- compatible: disparadores que solo llenan una hora vacía y una regla que ya existía, más estricta; la app anterior la lee igual. Vuelta atrás: quitar el disparador. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create or replace function drive_deliveries_recogida() returns trigger language plpgsql as $$
begin
  if drive_estado_orden(new.status) >= 5 then new.picked_up_at := now();
  elsif new.status = 'cancelled' then
    select min(e.received_at) into new.picked_up_at from drive_events e where e.external_delivery_id = new.external_delivery_id and e.delivery_id = new.id
      and e.event_name in ('DASHER_PICKED_UP', 'DASHER_CONFIRMED_DROPOFF_ARRIVAL', 'DASHER_DROPPED_OFF', 'DELIVERY_RETURN_INITIALIZED', 'DASHER_CONFIRMED_RETURN_ARRIVAL', 'DELIVERY_RETURNED');
  end if;
  return new;
end $$;
-- Corre después de drive_deliveries_mover (por orden de nombre), que ya comprobó el cambio de estado.
drop trigger if exists drive_deliveries_recogida on drive_deliveries;
create trigger drive_deliveries_recogida before update of status on drive_deliveries for each row
  when (new.picked_up_at is null and new.status is distinct from old.status) execute function drive_deliveries_recogida();
-- El aviso de que recogió puede llegar DESPUÉS de leer «cancelada»: llena la hora al guardarse, venga cuando venga.
create or replace function drive_events_recogida() returns trigger language plpgsql as $$
begin
  update drive_deliveries set picked_up_at = new.received_at where id = new.delivery_id and picked_up_at is null and accepted_at is not null and status <> 'quote_rejected';
  return null;
end $$;
drop trigger if exists drive_events_recogida on drive_events;
create trigger drive_events_recogida after insert on drive_events for each row
  when (new.delivery_id is not null and new.event_name in ('DASHER_PICKED_UP', 'DASHER_CONFIRMED_DROPOFF_ARRIVAL', 'DASHER_DROPPED_OFF', 'DELIVERY_RETURN_INITIALIZED', 'DASHER_CONFIRMED_RETURN_ARRIVAL', 'DELIVERY_RETURNED'))
  execute function drive_events_recogida();
-- Un solo reparto (0427), también después de recoger: la comida ya salió con DoorDash y lo decide el equipo; no la toma otro repartidor.
create or replace function operations_un_solo_reparto() returns trigger language plpgsql as $$
begin
  if new.driver_id is not null and new.driver_id is distinct from old.driver_id
     and exists (select 1 from drive_deliveries d where d.operation_id = new.id and (not drive_estado_final(d.status) or d.picked_up_at is not null)) then
    raise exception 'drive: el pedido va por DoorDash; el equipo no lo toma' using errcode = '23514', hint = 'drive_vivo';
  end if;
  return new;
end $$;
select tolatino_privilegios();
commit;
