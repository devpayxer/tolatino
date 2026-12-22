-- 0552 · 22 dic (Productos P-2b) · La entrega de los encargos con fecha (Comida): lo que la base exige. Plan: docs/diseno/plan/productos-p2b.md («Los
-- cambios de la revisión» mandan). El motor es apps/web/lib/encargos.ts; las puertas, lib/encargos-ciclo.ts › motivoSalida.
--   · encargo_motivo_salida: por qué un encargo con entrega todavía no sale ni se entrega: 'dia' (no es su fecha, con el reloj del negocio), 'listo' (nadie lo
--     marcó) o 'cobro' (la tarjeta no está cobrada). null = puede, o no es un encargo con entrega. Es la misma respuesta para el panel, el repartidor y la base.
--   · operations_encargo_entrega: «En camino» y «Entregado» la exigen; «Entregado», además, una prueba (foto, código o la del negocio con su nombre).
--   · operation_encargos_entrega: un encargo con entrega es un pedido de comida pagado con tarjeta, con su dirección y en la mano.
--   · operations_encargo_purga: con la cuenta borrada, la dirección de un encargo vivo espera a que termine (como la 0493 y la 0543): la fila no cambia, la
--     purga queda incompleta y el barrido la repite.
-- compatible: la app anterior no guarda encargos con entrega; estos disparadores solo miran esos y dejan pasar todo lo demás. No toca filas.
-- Vuelta atrás: la app anterior NO puede terminar un encargo con entrega (no pone la prueba ni sabe cobrarlo antes de salir). ANTES de volver: apagar
--   productos.encargos en Sistema › Interruptores y terminar o cancelar los que sigan vivos, que son:
--     select o.number, o.business_id, e.fecha, o.status, o.stage from operation_encargos e join operations o on o.id = e.operation_id
--      where e.modo = 'delivery' and o.status in ('pending', 'confirmed') order by e.fecha, o.id;
--   Con la lista vacía se vuelve. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function encargo_motivo_salida(p_op bigint) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case when (clock_timestamp() at time zone c.timezone)::date < e.fecha then 'dia'
              when coalesce(o.stage, '') not in ('ready', 'on_the_way') then 'listo'
              when not exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded'))
                or exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status = 'held') then 'cobro' end
    from operation_encargos e join operations o on o.id = e.operation_id join cities c on c.id = e.city_id
   where e.operation_id = p_op and e.modo = 'delivery' $$;
revoke execute on function encargo_motivo_salida(bigint) from public;
grant execute on function encargo_motivo_salida(bigint) to tolatino_app;

create or replace function operations_encargo_entrega() returns trigger language plpgsql as $$
declare m text;
begin
  if not exists (select 1 from operation_encargos e where e.operation_id = new.id and e.modo = 'delivery') then return new; end if;
  m := encargo_motivo_salida(new.id);
  if m is not null then raise exception 'encargo con entrega: todavía no sale (%)', m using hint = 'encargo_' || m; end if;
  if new.status = 'done' and not exists (select 1 from delivery_proofs p where p.operation_id = new.id) then
    raise exception 'encargo con entrega sin prueba' using hint = 'sin_prueba';
  end if;
  return new;
end $$;
drop trigger if exists operations_encargo_entrega on operations;
create trigger operations_encargo_entrega before update of status, stage on operations for each row
  when (new.kind = 'order' and new.mode = 'delivery' and (new.stage = 'on_the_way' and old.stage is distinct from 'on_the_way' or new.status = 'done' and old.status is distinct from 'done'))
  execute function operations_encargo_entrega();

create or replace function operation_encargos_entrega() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from operations o where o.id = new.operation_id and o.kind = 'order' and o.pay_mode = 'app' and coalesce(o.details->'to'->>'street', '') <> ''
                    and coalesce(o.details->'drop'->>'drop', '') = 'mano') then
    raise exception 'operation_encargos: un encargo con entrega va con tarjeta, con su dirección y en la mano' using hint = 'encargo_entrega';
  end if;
  return new;
end $$;
drop trigger if exists operation_encargos_entrega on operation_encargos;
create trigger operation_encargos_entrega before insert on operation_encargos for each row when (new.modo = 'delivery') execute function operation_encargos_entrega();

create or replace function operations_encargo_purga() returns trigger language plpgsql as $$
begin
  if current_setting('tl.purga', true) = 'si' and encargo_vivo(old.id) then return null; end if;
  return new;
end $$;
drop trigger if exists operations_encargo_purga on operations;
create trigger operations_encargo_purga before update of details on operations for each row
  when (old.kind = 'order' and old.mode = 'delivery' and old.details is distinct from new.details) execute function operations_encargo_purga();

select tolatino_privilegios();
commit;
