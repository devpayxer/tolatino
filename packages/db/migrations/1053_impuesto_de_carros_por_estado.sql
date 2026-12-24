-- 1053 · 24 dic · Venta de Autos, Va-1h (docs/diseno/plan/venta-autos-completa.md §5; D2 y D3) · El impuesto de un carro donde lo registra quien compra, y si el carro a cambio lo baja.
--   dealer_rules gana el tema 'car_tax': num = la tasa del estado en milésimas de punto (6.625 % = 6625); alt = 1 si el valor del carro a cambio se resta antes del impuesto, 0 si no. mode 'none' = no cobra impuesto.
--   Solo sirve para un ESTIMADO aparte: el total en la puerta del anuncio no cambia. Sin regla de ese estado no se calcula, y se dice.
--   Ningún dato entra por migración: lo pone el equipo con su fuente. La cuenta: apps/web/lib/autos-para-ti.ts.
--
-- compatible: dos restricciones que admiten un tema más; la app anterior no lo escribe ni lo lee.
-- Vuelta atrás: las filas de 'car_tax' pueden quedarse. Repetible; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table dealer_rules drop constraint if exists dealer_rules_topic_check;
alter table dealer_rules add constraint dealer_rules_topic_check check (topic in ('doc_fee', 'max_rate', 'car_tax'));
alter table dealer_rules drop constraint if exists dealer_rules_forma;
alter table dealer_rules add constraint dealer_rules_forma check (coalesce(case
  when mode = 'none' then num is null and alt is null and years is null
  when topic = 'doc_fee' then num between 0 and 200000 and alt between 0 and 200000 and num % 100 = 0 and alt % 100 = 0 and years is null
  when topic = 'max_rate' then num between 100 and 10000 and alt between 100 and 10000 and years between 0 and 30
  when topic = 'car_tax' then num between 1 and 20000 and alt in (0, 1) and years is null end, false));
commit;
