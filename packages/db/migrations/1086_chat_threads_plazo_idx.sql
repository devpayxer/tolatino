-- migrar: sin transaccion, indice concurrente
-- 1086 · 24 dic · Doctores (DO-3): las conversaciones con el aviso del plazo ya mandado (lib/salud-mensajes.ts): son muy pocas, y el barrido las mira en cada vuelta.
-- compatible: solo un índice; la app anterior no lo necesita. Vuelta atrás: drop index concurrently chat_threads_plazo_idx.
set lock_timeout = '5s';
set statement_timeout = '15min';
create index concurrently if not exists chat_threads_plazo_idx on chat_threads (purge_notice_at) where purge_notice_at is not null;
