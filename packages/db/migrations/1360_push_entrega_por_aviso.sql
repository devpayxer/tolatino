-- migrar: sin transaccion, indice concurrente
-- 1360 · 24 dic · S-121 · Las entregas de push, por su aviso. Sin este índice, borrar un aviso viejo (1358, y los turnos de la 1026) recorre la tabla entera.
-- compatible: solo un índice (no único): la app anterior lee y escribe igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists push_deliveries_aviso_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists push_deliveries_aviso_idx on push_deliveries (notification_id);
