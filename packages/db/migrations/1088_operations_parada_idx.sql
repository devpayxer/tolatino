-- migrar: sin transaccion, indice concurrente
-- 1088 · 24 dic · Doctores (DO-3): las citas canceladas por la suspensión de su consultorio (lib/salud-parada.ts). Son muy pocas, y el barrido las mira en cada vuelta.
-- compatible: solo un índice; la app anterior no lo necesita. Vuelta atrás: drop index concurrently operations_parada_idx.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_parada_idx on operations (cancelled_at) where cancel_reason = 'consultorio_parado';
