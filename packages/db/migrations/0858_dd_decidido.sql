-- 0858 · 23 dic · DoorDash: el equipo decide qué pasó con un pedido recogido y no entregado (docs/diseno/plan/doordash-culpas.md, reglas 3, 4 y 8).
--   · status_detail 'dd_perdido' (DoorDash lo perdió) o 'dd_cliente' (fue por el cliente), con status 'done'. No es «cancelado»: los barridos que devuelven cancelados no lo tocan.
--   · Solo desde un pedido en curso con su última entrega de DoorDash recogida, terminada sin entregar y sin otra viva. La decisión es final y no cambia la etapa (no es «Entregado»).
--   · Un encargo con fecha también se puede terminar así: no hay prueba de entrega porque no se entregó.
-- compatible: la app anterior no escribe estos detalles; lo demás sigue igual.
-- Vuelta atrás: volver a poner operations_encargo_entrega de 0552 y quitar el disparador nuevo. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function operations_dd_decidido() returns trigger language plpgsql as $$
declare d drive_deliveries;
begin
  if old.status_detail in ('dd_perdido', 'dd_cliente') then
    if new.status is distinct from old.status or new.status_detail is distinct from old.status_detail or new.stage is distinct from old.stage then
      raise exception 'drive: lo decidido ya no cambia' using errcode = '23514', hint = 'dd_decidido';
    end if;
    return new;
  end if;
  select * into d from drive_deliveries x where x.operation_id = new.id order by x.id desc limit 1;
  if old.status <> 'confirmed' or new.status <> 'done' or new.stage is distinct from old.stage or coalesce(new.stage, '') in ('delivered', 'picked_up') or d.id is null
     or d.accepted_at is null or d.picked_up_at is null or d.status not in ('cancelled', 'returned')
     or exists (select 1 from drive_deliveries x where x.operation_id = new.id and not drive_estado_final(x.status)) then
    raise exception 'drive: solo se decide un pedido en curso que DoorDash recogió y no entregó' using errcode = '23514', hint = 'dd_no_toca';
  end if;
  return new;
end $$;
drop trigger if exists operations_dd_decidido on operations;
create trigger operations_dd_decidido before update of status, status_detail, stage on operations for each row
  when (new.status_detail in ('dd_perdido', 'dd_cliente') or old.status_detail in ('dd_perdido', 'dd_cliente')) execute function operations_dd_decidido();

create or replace function operations_encargo_entrega() returns trigger language plpgsql as $$
declare m text;
begin
  -- 0858 · Recogido por DoorDash y no entregado: no hay prueba de entrega que pedir (operations_dd_decidido mira que de verdad fue así).
  if new.status = 'done' and new.status_detail in ('dd_perdido', 'dd_cliente') then return new; end if;
  if not exists (select 1 from operation_encargos e where e.operation_id = new.id and e.modo = 'delivery') then return new; end if;
  m := encargo_motivo_salida(new.id);
  if m is not null then raise exception 'encargo con entrega: todavía no sale (%)', m using hint = 'encargo_' || m; end if;
  if new.status = 'done' and not exists (select 1 from delivery_proofs p where p.operation_id = new.id) then
    raise exception 'encargo con entrega sin prueba' using hint = 'sin_prueba';
  end if;
  return new;
end $$;
select tolatino_privilegios();
commit;
