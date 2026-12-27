-- migrar: sin transaccion, indice concurrente
-- 1243 · Equipo E-3: los avisos que llegaron por una persona del equipo (al quitarla o al borrar su fila se buscan por ella). Parcial: solo los de un negocio.
-- Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe notifications igual.
-- Vuelta atrás: la app anterior no depende de él; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists notifications_member_idx on notifications (member_id) where member_id is not null;
