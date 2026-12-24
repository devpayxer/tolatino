-- migrar: sin transaccion, indice concurrente
-- 0739 · 24 dic · Urgencias: cada minuto el barrido (lib/urgencia-otra.ts) busca las que llegaron a su hora prometida sin «Llegué». Parcial y chico: solo las urgencias confirmadas.
-- Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_prometida_idx on operations (promised_at) where promised_at is not null and status = 'confirmed';
