-- 0589 · 23 dic · Hogar H-1a: VALIDATE de las dos reglas que la 0587 agregó NOT VALID sobre operations. En su propia transacción: no frena lecturas ni escrituras.
-- compatible: solo valida reglas que ya se cumplen (la app anterior y la nueva las cumplen).
-- Vuelta atrás: nada que deshacer. Repetible: validar una regla ya validada no hace nada. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';
alter table operations validate constraint operations_cita_cantidad_chk;
alter table operations validate constraint operations_surplus_check;
commit;
