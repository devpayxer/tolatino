-- 1161 · 23 dic · VALIDATE de las dos reglas que la 1160 agregó NOT VALID sobre appeals. En su propia transacción: no frena lecturas ni escrituras.
-- compatible: las filas de antes ya la cumplen (la regla anterior pedía más). Vuelta atrás: nada que deshacer. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';
alter table appeals validate constraint appeals_decidor_chk;
alter table appeals validate constraint appeals_status_check;
commit;
