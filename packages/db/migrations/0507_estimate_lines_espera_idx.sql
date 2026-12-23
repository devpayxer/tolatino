-- migrar: sin transaccion, indice concurrente
-- 0507 · 21 dic · Auto, mandato D (D-3, cambio 24b) · «Te espera tu OK» también cubre «algo más» (xtra): la línea extra sin decisión. Índice parcial
-- de solo las que esperan (una o ninguna por cita). Concurrente, en su propio archivo sin transacción. Idempotente («if not exists»).
-- compatible: solo un índice (no único): la app anterior lee y escribe estimate_lines igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists estimate_lines_espera_idx on estimate_lines (created_at) where is_extra and decision is null;
