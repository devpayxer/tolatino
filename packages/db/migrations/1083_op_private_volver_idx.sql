-- migrar: sin transaccion, indice concurrente
-- 1083 · 24 dic · Doctores (DO-3): el índice de las próximas citas por avisar o por borrar (lib/salud-proxima.ts). Solo, fuera de una transacción y sin parar las escrituras de op_private.
-- compatible: solo un índice (no único): la app anterior lee y escribe op_private igual. Vuelta atrás: puede quedarse.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists op_private_follow_idx on op_private (follow_on) where follow_on is not null;
