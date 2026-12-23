-- migrar: sin transaccion, indice concurrente
-- 0588 · 23 dic · Hogar H-1a: cada minuto el barrido (lib/deposito-sobra.ts) busca las citas cerradas a las que les falta devolver lo que sobró del depósito. Parcial y chico: solo las que
-- cerraron con sobra. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_sobra_idx on operations (done_at) where surplus_cents > 0;
