-- 0600 · 22 dic · Carril Servicios, S-1 (Belleza entra al catálogo por subcategoría con su motor de citas; docs/diseno/plan/carril-servicios.md).
--   · charge_kinds «extra»: lo que se suma a otro servicio (items.is_extra). Las otras tres formas de Belleza (fijo, desde, cons) ya existen (0525).
--   · subcategory_profiles.min_age: la edad mínima de quien recibe el servicio, como dato de la subcategoría (tatuajes y perforaciones: 18). 0 = cualquiera. La lee la
--     reserva (lib/catalogo-sub.ts edadMinima): el servidor rechaza una cita para un niño y pide confirmar la edad.
--
-- compatible: una fila nueva y una columna con valor de fábrica. La app anterior no lee ninguna de las dos.
-- Vuelta atrás: la app anterior funciona con las dos puestas. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into charge_kinds (key, name) values ('extra', '{"es": "Extra", "en": "Add-on"}') on conflict (key) do nothing;

alter table subcategory_profiles add column if not exists min_age smallint not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'subcategory_profiles'::regclass and conname = 'subcategory_profiles_min_age_ok') then
    alter table subcategory_profiles add constraint subcategory_profiles_min_age_ok check (min_age in (0, 18, 21));
  end if;
end $$;

commit;
