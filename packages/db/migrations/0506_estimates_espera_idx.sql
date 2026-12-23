-- migrar: sin transaccion, indice concurrente
-- 0506 · 21 dic · Auto, mandato D (D-3, cambio 24b) · «Te espera tu OK»: el barrido (lib/estimados.ts › avisarEsperaEstimado) busca los estimados mandados
-- que llevan 4 h sin respuesta, desde el created_at de la versión «sent» vigente. Un índice parcial de solo lo que espera: la tabla crece, lo que
-- espera es poco. Concurrente, en su propio archivo sin transacción. Idempotente («if not exists»).
-- compatible: solo un índice (no único): la app anterior lee y escribe estimates igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists estimates_espera_idx on estimates (created_at) where status = 'sent';
