-- migrar: sin transaccion, indice concurrente
-- 0996 · 24 dic · S-46: cada minuto el barrido busca lo cancelado por seguridad que aún no terminó (su devolución y su aviso). Parcial y chico: solo eso.
-- Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_seguridad_idx on operations (id) where cancel_reason = 'seguridad_oculto' and not (details ? 'segAt');
