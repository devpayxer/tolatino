-- 1244 · Equipo E-3: VALIDATE de las reglas que la 1242 agregó NOT VALID sobre notifications. En su propia transacción: no frena lecturas ni escrituras.
-- compatible: solo valida reglas que ya se cumplen (la app anterior y la nueva las cumplen).
-- Vuelta atrás: nada que deshacer. Repetible: validar una regla ya validada no hace nada. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';
alter table notifications validate constraint notifications_member_id_fkey;
alter table notifications validate constraint notifications_push_status_check;
alter table notifications validate constraint notifications_sms_status_check;
commit;
