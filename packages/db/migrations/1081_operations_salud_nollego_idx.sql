-- migrar: sin transaccion, indice concurrente
-- 1081 · 24 dic · Doctores (DO-3): el índice de los «No llegó» que hay que borrar (lib/citas-flujo.ts, olvidarNoLlego). Solo, fuera de una transacción y sin parar las escrituras de operations.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual. Vuelta atrás: puede quedarse.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_salud_nollego_idx on operations (done_at) where kind = 'appointment' and status_detail = 'noshow' and details->>'rubro' = 'salud';
