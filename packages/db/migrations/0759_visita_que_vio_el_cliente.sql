-- 0759 · 24 dic · Hogar H-2 · La visita que vio la persona en la lista «¿A quién se lo mandas?» queda con su solicitud (un número por negocio elegido).
--   El negocio puede bajarla al contestar, nunca subirla, y cambiar el precio de su servicio después no la mueve. La reserva cobra ese mismo número.
--   Vacía (null) en Auto, en pre-estimados, urgencias y en lo pedido antes: siguen como estaban. No es un dato personal.
-- compatible: una columna nueva sin valor de fábrica (no reescribe la tabla) que la app anterior no lee. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table request_targets add column if not exists shown_visit_cents int;
comment on column request_targets.shown_visit_cents is 'Hogar, presupuesto a hasta 3: lo que cobraba por la visita, en centavos, cuando la persona mandó la solicitud. null = sin ese dato (como antes)';
alter table request_targets drop constraint if exists request_targets_shown_visit_check;
alter table request_targets add constraint request_targets_shown_visit_check check (shown_visit_cents >= 0) not valid;
alter table request_targets validate constraint request_targets_shown_visit_check;
select tolatino_privilegios();
commit;
