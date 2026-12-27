-- 1052 · 24 dic · Venta de Autos, Va-1g (docs/diseno/plan/venta-autos-completa.md §5 «Por estado, siempre dato»; S12) · Una ciudad sin impuesto cargado no deja al dealer sin inventario.
--   Antes: sin la regla de impuesto de su ciudad no se podía guardar NINGÚN carro. Ahora se guarda como borrador: no sale en ningún lado y se publica solo cuando el equipo pone el impuesto.
--   · vehicle_listings.waits_tax: espera el impuesto de su ciudad. Mientras espera está oculto y sin impuesto en su total, y la base no deja enseñarlo.
--
-- compatible: una columna nueva con valor por defecto que la app anterior no lee; ninguna fila la trae encendida.
-- Vuelta atrás: la app anterior ve esos carros como ocultos. Repetible; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table vehicle_listings add column if not exists waits_tax boolean not null default false;
alter table vehicle_listings drop constraint if exists vehicle_listings_espera_check;
alter table vehicle_listings add constraint vehicle_listings_espera_check check (not waits_tax or status = 'hidden') not valid;
create index if not exists vehicle_listings_espera_idx on vehicle_listings (business_id) where waits_tax;
commit;
