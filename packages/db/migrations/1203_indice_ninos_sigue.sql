-- migrar: sin transaccion, indice concurrente
-- 1203 · 24 dic (Niños y Deporte · Ni-1) · «¿Sigue viniendo?»: las inscripciones de un niño sin fecha de fin (lib/ninos-sigue.ts › SIGUEN, la misma condición).
-- compatible: solo un índice (no único): la app anterior lee y escribe igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists operations_nino_sigue_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_nino_sigue_idx on operations (id) where kind = 'enrollment' and status = 'confirmed' and details->>'for' = 'hijo' and (details->>'k' = 'mes' or (details->>'k' = 'semana' and details->>'ends_on' is null));
