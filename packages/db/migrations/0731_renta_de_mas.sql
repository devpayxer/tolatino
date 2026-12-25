-- migrar: sin transaccion, indice concurrente
-- 0731 · 24 dic · Seguridad · S-82 (rentas): cada minuto el barrido (lib/cobros.ts › repararRentasDeMas) mira los cobros de renta y sus depósitos de los últimos días, sin recorrer todos
-- los cobros de la app. Parcial y chico: solo los de rentas. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe payments igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists payments_renta_captura_idx on payments (captured_at) where kind in ('rental', 'security') and captured_at is not null;
