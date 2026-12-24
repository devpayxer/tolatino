-- migrar: sin transaccion, indice concurrente
-- 0999 · 24 dic · S-46: lo que se cancela cuando el equipo frena un negocio lleva un motivo neutro ('cierre_equipo'), que es lo que lee la pantalla de quien lo pidió. Este
-- índice es el de la tarea del barrido que termina lo que falte; el de 0996 (con el nombre de antes) se queda sin filas. Parcial y chico.
-- Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_cierre_equipo_idx on operations (id) where cancel_reason = 'cierre_equipo' and not (details ? 'segAt');
