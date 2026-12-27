-- migrar: sin transaccion, indice concurrente
-- 0874 · 23 dic · Transporte TR-1 (docs/diseno/plan/transporte-tr1-dinero-salidas.md). El barrido de cada minuto busca los viajes recién cancelados a los que les falta su devolución (lib/viajes-salidas.ts).
-- Parcial y chico. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_viaje_cancelado_idx on operations (cancelled_at, id) where kind = 'trip' and status = 'cancelled';
