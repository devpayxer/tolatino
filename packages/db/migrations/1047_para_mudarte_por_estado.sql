-- 1047 · 23 dic · Bienes Raíces, Br-1 (docs/diseno/plan/bienes-raices-completa.md, D5 y D6; DG) · «Para mudarte» según lo que pide cada estado.
--   Antes: el depósito no pasaba de 2 meses en ningún estado (tampoco un local o una bodega, que no son vivienda), la solicitud no pasaba de $100 y cabía un solo pago más.
--   · El tope del depósito y de la solicitud de una vivienda es el de su estado o ciudad (housing_rules, 1042) y lo hace cumplir el servidor al guardar (lib/inmuebles.ts, guardián
--     topesDeViviendaPorEstado). La base conserva un límite de cordura: 12 meses de renta y $500.
--   · fees admite hasta 4 pagos obligatorios (último mes, depósito de mascota…). Los que son depósito cuentan para el tope junto con el depósito.
--
-- compatible: la app anterior sigue guardando dentro de estos límites, que son más anchos que los suyos.
-- Vuelta atrás: la app anterior funciona igual; nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table property_listings drop constraint if exists property_listings_app_fee_cents_check;
alter table property_listings drop constraint if exists property_listings_check1;
alter table property_listings drop constraint if exists property_listings_fees_check;
alter table property_listings drop constraint if exists property_listings_solicitud;
alter table property_listings drop constraint if exists property_listings_deposito;
alter table property_listings drop constraint if exists property_listings_pagos;
alter table property_listings
  add constraint property_listings_solicitud check (app_fee_cents between 0 and 50000),
  add constraint property_listings_deposito check (rent_cents is null or deposit_cents <= 12::bigint * rent_cents),
  add constraint property_listings_pagos check (jsonb_typeof(fees) = 'array' and jsonb_array_length(fees) <= 4);

-- Las cuotas guardadas salieron de la fórmula anterior: el próximo barrido las rehace con la referencia de hoy, para que el
-- panel y la tarjeta digan lo mismo que la hoja. Si ese barrido lo corre todavía la app anterior (sigue viva unos segundos tras migrar), las rehace el del día siguiente.
update inm_settings set derived_on = null where derived_on is not null;

commit;
