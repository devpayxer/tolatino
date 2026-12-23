-- migrar: sin transaccion, indice concurrente
-- 0504 · 21 dic · Auto, mandato D (D-1, cambio 13 de la revisión) · El historial por vehículo (/cuenta/vehiculos/[id], cursor por scheduled_at e id) lee
-- las citas de un vehículo por operations.vehicle_id (0503). operations es tabla grande: el índice va concurrente, en su propio archivo sin
-- transacción (migrar.sh lo aplica fuera de begin/commit, quita lo que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice (no único) parcial sobre una columna que la app anterior no lee ni escribe.
-- Vuelta atrás: la app anterior no depende de él; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_vehiculo_idx on operations (vehicle_id, scheduled_at desc, id desc) where vehicle_id is not null;
