-- 0505 · 21 dic · Auto, mandato D (D-1, cambio 14 de la revisión): VALIDATE de lo que la 0503 agregó NOT VALID (la FK de operations.vehicle_id y los
-- dos checks de user_vehicles con casa rodante y tráiler). En su propia transacción: VALIDATE toma SHARE UPDATE EXCLUSIVE (no frena lecturas ni
-- escrituras). El relleno de operations.vehicle_id de las citas de antes NO va aquí: una migración es una transacción y recorrería la tabla grande
-- bajo su statement_timeout; lo hace el barrido central por tandas (lib/vehiculos.ts rellenarVehiculoCitas, se apaga solo al terminar).
-- compatible: solo valida reglas que ya se cumplen (la columna nace nula; los checks solo se amplían).
-- Vuelta atrás: nada que deshacer (una regla validada se puede quedar). Repetible: validar una regla ya validada no hace nada. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

alter table operations validate constraint operations_vehicle_fk;
alter table user_vehicles validate constraint user_vehicles_size_check;
alter table user_vehicles validate constraint user_vehicles_veh_type_check;

select tolatino_privilegios();
commit;
