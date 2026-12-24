-- migrar: sin transaccion, indice concurrente
-- 0991 · 23 dic · S-40: cada minuto el barrido de visitas (lib/visitas-inm.ts avisarPausas) busca las que quedaron en espera o siguen en pie y aún no se avisaron.
-- Parcial y chico: solo esos dos eventos. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operation_events igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operation_events_pausa_idx on operation_events (at) where kind in ('vis_pausa', 'vis_sigue');
