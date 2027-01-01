-- 1504 · 31 dic 2026 · C-7a (docs/diseno/plan/comida-parte-4.md, reglas Z1 y Z2). El envío por distancia: hasta 5 tramos de millas, cada uno con lo que cuesta y su pedido mínimo.
--   · delivery_settings.tramos: [{"mi": 2, "fee": 199, "min": 1000}, …] de menor a mayor. Vacío = un solo precio para toda la zona, como siempre. «Gratis desde» sigue valiendo en todos.
--   · Con tramos, la zona llega hasta el último. La distancia es la de siempre: en línea recta, medida por el servidor.
--   · Solo Comida, y solo donde comida.tramos_envio esté encendido: apagarlo vuelve al precio único que el negocio ya tenía puesto (no se toca al guardar tramos).
-- compatible: columna nueva vacía, con su regla sin validar filas viejas (todas están vacías).
-- Vuelta atrás: apagar el interruptor. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function tramos_envio_ok(t jsonb) returns boolean language plpgsql immutable set search_path = public, pg_temp as $$
declare x jsonb; antes numeric := 0;
begin
  if t is null then return true; end if;
  if jsonb_typeof(t) <> 'array' or jsonb_array_length(t) not between 1 and 5 then return false; end if;
  for x in select * from jsonb_array_elements(t) loop
    if jsonb_typeof(x) <> 'object' or (select count(*) from jsonb_object_keys(x)) <> 3 or jsonb_typeof(x -> 'mi') is distinct from 'number' or jsonb_typeof(x -> 'fee') is distinct from 'number' or jsonb_typeof(x -> 'min') is distinct from 'number' then return false; end if;
    if (x ->> 'mi')::numeric <= antes or (x ->> 'mi')::numeric > 10 or (x ->> 'mi')::numeric * 10 <> trunc((x ->> 'mi')::numeric * 10) then return false; end if;
    if (x ->> 'fee')::numeric not between 0 and 1500 or (x ->> 'min')::numeric not between 0 and 50000 or (x ->> 'fee')::numeric <> trunc((x ->> 'fee')::numeric) or (x ->> 'min')::numeric <> trunc((x ->> 'min')::numeric) then return false; end if;
    antes := (x ->> 'mi')::numeric;
  end loop;
  return true;
end $$;
alter table delivery_settings add column if not exists tramos jsonb;
alter table delivery_settings drop constraint if exists delivery_settings_tramos_ok;
alter table delivery_settings add constraint delivery_settings_tramos_ok check (tramos_envio_ok(tramos)) not valid;
alter table delivery_settings validate constraint delivery_settings_tramos_ok;

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.tramos_envio', false, true, 'C-7a · El envío por distancia en Comida: hasta 5 tramos, cada uno con su precio y su mínimo. Por ciudad. Apagado, vale el precio único del negocio.')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
