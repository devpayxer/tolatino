-- migrar: sin transaccion, indice concurrente
-- 0613 · Seguridad · S-95 (24 dic): el barrido (lib/deposito-sobra.ts) busca cada minuto las citas cerradas cuya sobra espera. Parcial y casi siempre vacío. Concurrente, en su propio archivo.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_sobra_espera_idx on operations (done_at) where details ? 'sobraEspera';
