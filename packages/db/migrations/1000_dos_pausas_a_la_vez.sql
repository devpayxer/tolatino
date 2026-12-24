-- 1000 · 24 dic · Seguridad · S-46 · Dos pausas a la vez sobre un artículo.
--   · items.hidden_prev: lo que lo tenía fuera cuando llegó una revisión de «Posible estafa» (motivo, quién y con qué criterio), o lo que el equipo decidió mientras la
--     revisión estaba abierta. Al levantar la revisión, eso sigue. Nulo: no hay otra debajo. Lo escribe solo lib/pausas.ts.
--   · Al volver a verse, se vacía sola.
--   · Los módulos del negocio no necesitan columna: la de debajo va dentro de la propia pausa (modules_off.<módulo>.antes).
-- compatible: columna nueva y vacía que la app anterior no lee ni escribe. Repetible.
-- Vuelta atrás: quitar el disparador items_prev_vacia; la columna puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table items add column if not exists hidden_prev jsonb;
create or replace function items_prev_vacia() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.status <> 'hidden' then new.hidden_prev := null; end if;
  return new;
end $$;
drop trigger if exists items_prev_vacia on items;
create trigger items_prev_vacia before insert or update on items for each row when (new.hidden_prev is not null) execute function items_prev_vacia();
select tolatino_privilegios();
commit;
