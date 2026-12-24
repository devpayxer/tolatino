-- 1040 · 23 dic · Bienes Raíces, Br-1 (docs/diseno/plan/bienes-raices-completa.md, D1 a D4) · De dónde sale la cuota estimada de una casa.
--   Antes: 6.75 % a 30 años y 2.5 % al año de impuesto y seguro, escritos en el código, para todo el país y para todo tipo de vivienda.
--   · mortgage_references: la tasa y el plazo de referencia por tipo de préstamo ('casa', 'movil', 'multi'), con su fecha, su fuente y hasta cuándo vale. mi_bp es el seguro
--     hipotecario al año, que se suma con menos del 20 % de enganche. Manda la más reciente que no haya vencido. VENCIDA O SIN FILA, NO HAY CUOTA: nunca un valor por defecto.
--   · home_cost_references: impuesto a la propiedad y seguro de la casa al año, en puntos base del precio, por estado (DG). Sin fila para el estado, no hay cuota.
--   · property_listings.hoa_cents: lo que cobra al mes la asociación de vecinos. Nulo = el dueño no lo ha dicho, y la pantalla lo dice; 0 = no tiene.
--   Sin datos: ningún número entra por migración. Los pone el equipo con su fuente. La cuenta: apps/web/lib/cuota-casa.ts.
--
-- compatible: dos tablas y una columna nula nuevas, que la app anterior no lee.
-- Vuelta atrás: la app anterior sigue con su cuenta; las tablas y la columna pueden quedarse. Repetible; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists mortgage_references (
  id           bigint generated always as identity primary key,
  loan         text not null check (loan in ('casa', 'movil', 'multi')),
  rate_bp      integer not null check (rate_bp between 50 and 3000),
  months       smallint not null check (months between 60 and 480),
  mi_bp        integer not null check (mi_bp between 0 and 500),
  as_of        date not null,
  expires_on   date not null,
  source       text not null check (char_length(source) between 3 and 120),
  source_url   text check (source_url is null or (source_url ~ '^https://' and char_length(source_url) <= 300)),
  created_by   uuid references users (id),
  created_at   timestamptz not null default now(),
  constraint mortgage_references_vigencia check (expires_on > as_of and expires_on <= as_of + 60)
);
create index if not exists mortgage_references_vigente_idx on mortgage_references (loan, as_of desc, id desc);

create table if not exists home_cost_references (
  id           bigint generated always as identity primary key,
  scope        text not null check (scope ~ '^[A-Z]{2}$'),
  tax_bp       integer not null check (tax_bp between 0 and 600),
  insurance_bp integer not null check (insurance_bp between 0 and 600),
  as_of        date not null,
  expires_on   date not null,
  source       text not null check (char_length(source) between 3 and 120),
  source_url   text check (source_url is null or (source_url ~ '^https://' and char_length(source_url) <= 300)),
  created_by   uuid references users (id),
  created_at   timestamptz not null default now(),
  constraint home_cost_references_vigencia check (expires_on > as_of and expires_on <= as_of + 550)
);
create index if not exists home_cost_references_vigente_idx on home_cost_references (scope, as_of desc, id desc);
-- Se corrige con una fila nueva: la que vio la gente queda como estaba.
revoke update, delete on mortgage_references, home_cost_references from tolatino_app;

alter table property_listings add column if not exists hoa_cents integer;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'property_listings_hoa' and conrelid = 'property_listings'::regclass) then
    alter table property_listings add constraint property_listings_hoa check (hoa_cents is null or (price_cents is not null and hoa_cents between 0 and 500000));
  end if;
end $$;

select tolatino_privilegios();
commit;
