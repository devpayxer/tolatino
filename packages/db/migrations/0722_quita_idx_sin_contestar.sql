-- migrar: sin transaccion, indice concurrente
-- 0722 · 24 dic (C-4a, K1b) · Una base de pruebas que corrió la primera versión de 0706 tiene operations_sin_contestar_idx sobre sent_at; el que se usa es operations_por_contestar_idx (0706).
-- Concurrente, en su propio archivo (migrar.sh). Idempotente: donde no existe, no hace nada.
-- compatible: ninguna consulta depende de ese índice. Vuelta atrás: nada que deshacer.
set lock_timeout = '5s';
set statement_timeout = '5min';
drop index concurrently if exists operations_sin_contestar_idx;
