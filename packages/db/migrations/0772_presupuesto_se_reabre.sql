-- 0772 · 24 dic · Presupuestos a hasta 3 (Q-…, Hogar y Auto): si el negocio elegido dice «No puedo», la persona elige a otro de los que le contestaron.
--   request_targets.closed_from: con qué estado se cerró cada negocio al elegir a uno (vuelve a él si el elegido no puede), o «used» en el elegido que no pudo (no vuelve a ser opción).
--   Vacía (null) en todo lo demás y en lo cerrado antes. No es un dato personal.
-- compatible: una columna nueva sin valor de fábrica (no reescribe la tabla) que la app anterior no lee. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table request_targets add column if not exists closed_from text;
comment on column request_targets.closed_from is 'Presupuestos: el estado que tenía al cerrarse porque eligieron a otro (sent, rng, see), o «used» si lo eligieron y dijo que no podía. null = no aplica';
alter table request_targets drop constraint if exists request_targets_closed_from_check;
alter table request_targets add constraint request_targets_closed_from_check check (closed_from in ('sent', 'rng', 'see', 'used')) not valid;
alter table request_targets validate constraint request_targets_closed_from_check;
select tolatino_privilegios();
commit;
