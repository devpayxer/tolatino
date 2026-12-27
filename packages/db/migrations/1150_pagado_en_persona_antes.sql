-- 1150 · 24 dic · Lo que el cliente ya pagó en persona antes de cerrar la cita (S-108; Auto y Hogar).
--   · operations.counter_cents: cuánto anotó el negocio que ya le pagaron en persona con la cita abierta. La app no lo vuelve a cobrar (lib/estimados.ts › dineroDe).
--   · operations.counter_how: cómo le pagaron (la última vez que lo anotó). Quién y cuándo quedan en operation_events ('counter_paid', 'counter_undone').
--   Es un dato que pone el negocio, no un cobro: no crea pagos ni comisión. local_paid (0582) sigue diciendo cómo se pagó la cita ya cerrada.
-- compatible: dos columnas que la app anterior no lee; con 0 la cuenta es la de antes. Repetible.
-- Vuelta atrás: las columnas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table operations add column if not exists counter_cents integer not null default 0;
alter table operations add column if not exists counter_how text;
alter table operations drop constraint if exists operations_counter_check;
alter table operations add constraint operations_counter_check check (
  counter_cents >= 0 and (counter_cents = 0) = (counter_how is null)
  and (counter_how is null or (counter_how in ('cash', 'card', 'other') and kind = 'appointment'))) not valid;
commit;
