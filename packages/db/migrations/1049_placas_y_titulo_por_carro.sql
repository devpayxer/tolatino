-- 1049 · 24 dic · Venta de Autos, Va-1 (docs/diseno/plan/venta-autos-completa.md D1; decisión GU). Placas y título las dice el dealer: un valor general para lo que va por la calle, o el de cada carro.
--   Hasta hoy eran $150 en todos los vehículos (el valor de fábrica de la 0093), sin que nadie los pusiera ni pudiera cambiarlos. Sin dato, el carro dice que se cotizan aparte y no entran en el total.
--   · dealer_settings.tags_cents: el general, sin valor de fábrica; vacío = no lo ha dicho. Los $150 que nadie escogió se quitan aquí.
--   · vehicle_listings.tags_own_cents: el del carro (0 = no cobra). tags_cents sigue siendo lo que entró en su total: vacío = aparte.
--   · La suma se comprueba igual, contando un «aparte» como nada.
-- Los totales y los pagos de ejemplo los rehace la app por lotes en su primera vuelta (recalcularTodosPorLotes): aquí no se repite la fórmula.
-- compatible: la app anterior siempre escribe un número en tags_cents y su suma cumple el candado nuevo; donde lea vacío suma 0 (mientras dura el
--   despliegue enseña «$0» en esa línea; el total es correcto). Un dealer sin fila que guarde algo en esos minutos nace otra vez con $150: los puede quitar en Tu herramienta.
-- Vuelta atrás: puede quedarse. Repetible (el paso de los $150 corre una sola vez: mientras la columna nueva no existe).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table dealer_settings alter column tags_cents drop default, alter column tags_cents drop not null;
alter table vehicle_listings alter column tags_cents drop default, alter column tags_cents drop not null;

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'vehicle_listings' and column_name = 'tags_own_cents') then
    alter table vehicle_listings add column tags_own_cents integer;
    update dealer_settings set tags_cents = null, updated_at = now() where tags_cents = 15000;
  end if;
end $$;
alter table vehicle_listings drop constraint if exists vehicle_listings_tags_own_check;
alter table vehicle_listings add constraint vehicle_listings_tags_own_check check (tags_own_cents is null or tags_own_cents between 0 and 100000) not valid;

alter table vehicle_listings drop constraint if exists vehicle_listings_check1;
alter table vehicle_listings drop constraint if exists vehicle_listings_en_la_puerta_check;
alter table vehicle_listings add constraint vehicle_listings_en_la_puerta_check check (otd_cents = price_cents + tax_cents + coalesce(tags_cents, 0) + doc_fee_cents) not valid;

comment on column dealer_settings.tags_cents is 'Placas y título de los vehículos que van por la calle, en centavos, como los dijo el dealer. Vacío: no los ha dicho.';
comment on column vehicle_listings.tags_own_cents is 'Placas y título de ESTE vehículo, si no son los generales. Vacío: usa los generales si va por la calle.';
comment on column vehicle_listings.tags_cents is 'Placas y título que entraron en su total en la puerta. Vacío: se cotizan aparte y no entran.';
commit;
