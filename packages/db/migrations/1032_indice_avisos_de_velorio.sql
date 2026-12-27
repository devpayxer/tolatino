-- migrar: sin transaccion, indice concurrente
-- 1032 · Iglesias · Ig-7 · Al cerrar un aviso de velorio se vacían los avisos enviados (velorio_cerrar, 1030): se buscan por su aviso. Parcial: solo los de velorio.
-- notifications es una tabla grande: concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe notifications igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists notifications_velorio_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists notifications_velorio_idx on notifications (ref_id) where ref_kind = 'wake_notice';
