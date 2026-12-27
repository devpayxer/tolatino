-- migrar: sin transaccion, indice concurrente
-- 1380 · 25 dic (dinero) · Los cobros que faltan por decir, para el barrido (lib/cobro-dicho.ts › barrerCobrosPorDecir). Sin este índice, cada vuelta recorre la tabla de operaciones.
-- compatible: solo un índice (no único): la app anterior lee y escribe igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists operations_cobro_por_decir_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_cobro_por_decir_idx on operations (updated_at) where details ? 'cobroPorDecir';
