-- 0836 · 23 dic · Hogar: VALIDATE de la regla que la 0835 agregó NOT VALID sobre operations. En su propia transacción: no frena lecturas ni escrituras.
-- compatible: solo valida una regla que ya se cumple (la app anterior no escribe esa columna).
-- Vuelta atrás: nada que deshacer. Repetible: validar una regla ya validada no hace nada. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';
alter table operations validate constraint operations_deposit_max_check;
commit;
