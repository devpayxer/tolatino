-- 0549 · 22 dic (Productos P-2, pieza 4) · El código de recogida de un encargo de Tiendas. Plan: docs/diseno/plan/productos-p2.md.
--   · operations_codigos (última versión en 0540): un apartado con details.como = 'encargo', pagado en línea y confirmado, también recibe su código de 4
--     cifras (delivery_codes), igual que el pagado en línea de P-1. Lo demás de la función queda igual.
-- compatible: la app anterior no crea operaciones con como = 'encargo'; para todo lo demás el disparador hace lo mismo que antes.
-- Vuelta atrás: aplicar otra vez la función y el disparador de la 0540. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function operations_codigos() returns trigger language plpgsql as $$
begin
  if new.kind in ('order', 'market_order') and coalesce(new.mode, 'pickup') = 'delivery' and new.status = 'confirmed' then
    insert into delivery_codes (operation_id, city_id, cliente, recogida) values (new.id, new.city_id, codigo4(), codigo4()) on conflict (operation_id) do nothing;
  elsif new.kind = 'hold' and new.details->>'como' = 'pagado' and new.pay_mode = 'app' and new.status = 'confirmed' then
    insert into delivery_codes (operation_id, city_id, cliente, recogida) values (new.id, new.city_id, codigo4(), codigo4()) on conflict (operation_id) do nothing;
  elsif new.kind = 'hold' and new.details->>'como' = 'encargo' and new.pay_mode = 'app' and new.status = 'confirmed' then
    insert into delivery_codes (operation_id, city_id, cliente, recogida) values (new.id, new.city_id, codigo4(), codigo4()) on conflict (operation_id) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists operations_codigos on operations;
create trigger operations_codigos after insert or update of status on operations for each row
  when (new.kind in ('order', 'market_order') and new.status = 'confirmed' or new.kind = 'hold' and new.status = 'confirmed' and new.details->>'como' in ('pagado', 'encargo')) execute function operations_codigos();

select tolatino_privilegios();

commit;
