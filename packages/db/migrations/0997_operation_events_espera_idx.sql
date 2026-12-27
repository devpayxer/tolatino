-- migrar: sin transaccion, indice concurrente
-- 0997 · 24 dic · S-46: cada minuto el barrido de inscripciones (lib/inscripciones.ts esperarRevision) busca a quién se le pidió esperar y ya puede ir.
-- Parcial y chico: solo ese evento. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operation_events igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operation_events_espera_idx on operation_events (at) where kind = 'insc_espera';
