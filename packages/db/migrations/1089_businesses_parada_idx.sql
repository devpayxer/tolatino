-- migrar: sin transaccion, indice concurrente
-- 1089 · 24 dic · Doctores (DO-3): los consultorios suspendidos por licencia o seguridad (lib/salud-parada.ts), para que el barrido los encuentre sin recorrer los demás.
-- compatible: solo un índice; la app anterior no lo necesita. Vuelta atrás: drop index concurrently businesses_parada_idx.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists businesses_parada_idx on businesses (id) where safety_stop_at is not null;
