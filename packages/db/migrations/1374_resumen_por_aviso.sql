-- migrar: sin transaccion, indice concurrente
-- 1374 · 25 dic · S-121 · Los resúmenes, por el aviso que los contó. Sin este índice, borrar un aviso viejo (1358, y los turnos de la 1026) recorre la tabla entera.
-- compatible: solo un índice (no único): la app anterior lee y escribe igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists notif_digests_aviso_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists notif_digests_aviso_idx on notif_digests (notification_id) where notification_id is not null;
