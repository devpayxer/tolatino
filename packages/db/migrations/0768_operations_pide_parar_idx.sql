-- migrar: sin transaccion, indice concurrente
-- 0768 · 24 dic · Las citas en las que el negocio pidió parar (operations.details.sm.pide) y siguen abiertas: el barrido las lleva al equipo y las cierra cuando el equipo decide, tengan la fecha que
--   tengan (lib/cita-silencio.ts, lib/citas-salidas.ts). Parcial: solo ellas.
-- compatible: un índice nuevo; la app anterior no lo usa. Repetible. CONCURRENTLY: fuera de transacción y sin frenar escrituras.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_pide_parar_idx on operations (id) where kind = 'appointment' and status = 'confirmed' and details #>> '{sm,pide}' is not null;
