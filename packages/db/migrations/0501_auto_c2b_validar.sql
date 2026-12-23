-- 0501 · 21 dic · C-2b de Auto, segunda parte (revisión, hallazgo 5): VALIDATE de los CHECK que la 0498 y la 0499 agregaron NOT VALID sobre
-- operations (tabla grande) y service_requests. En su propia transacción: VALIDATE toma SHARE UPDATE EXCLUSIVE (no frena lecturas ni escrituras);
-- dentro de la transacción del ADD correría bajo su candado exclusivo y el NOT VALID no serviría de nada (guardián migracionGrandeSinBloqueo).
-- compatible: solo valida reglas que ya se cumplen (la app anterior y la nueva las cumplen; desde el ADD ya valen para cada fila nueva o cambiada).
-- Vuelta atrás: nada que deshacer (una regla validada se puede quedar). Repetible: validar una regla ya validada no hace nada. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

alter table operations validate constraint operations_cita_cantidad_chk;
alter table service_requests validate constraint service_requests_mode_check;
alter table service_requests validate constraint service_requests_dest_par_chk;
alter table operations validate constraint operations_dest_par_chk;
alter table service_requests validate constraint service_requests_tow_dest_chk;
alter table operations validate constraint operations_tow_dest_chk;
alter table service_requests validate constraint service_requests_tr_chk;

select tolatino_privilegios();
commit;
