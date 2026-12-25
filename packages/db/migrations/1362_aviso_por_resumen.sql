-- migrar: sin transaccion, indice concurrente
-- 1362 · 24 dic · S-121 · Los avisos que entraron en un resumen, por ese resumen. Sin este índice, borrar un aviso viejo (1358, y los turnos de la 1026) recorre la tabla entera.
-- compatible: solo un índice (no único): la app anterior lee y escribe igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists notifications_digest_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists notifications_digest_idx on notifications (digest_id) where digest_id is not null;
