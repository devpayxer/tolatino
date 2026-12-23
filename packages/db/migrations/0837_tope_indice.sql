-- migrar: sin transaccion, indice concurrente
-- 0837 · 23 dic · Hogar: cada minuto el barrido (lib/deposito-tope.ts) busca las citas abiertas con depósito por encima de lo permitido. Parcial y chico: solo las abiertas que ya pasaron por
-- la regla. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_tope_idx on operations (id) where deposit_max_cents is not null and status = 'confirmed';
