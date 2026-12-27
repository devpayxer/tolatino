-- migrar: sin transaccion, indice concurrente
-- 0766 · 24 dic · La foto del lugar de una visita en la que el negocio no pudo entrar (operations.details.ausencia.foto): el permiso de esa foto (lib/fotos-privadas.ts) llega a su cita por
--   aquí. Parcial: solo las citas que la tienen.
-- compatible: un índice nuevo; la app anterior no lo usa. Repetible. CONCURRENTLY: fuera de transacción y sin frenar escrituras.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_ausencia_foto_idx on operations ((details #>> '{ausencia,foto}')) where details ? 'ausencia';
