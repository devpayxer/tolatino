-- migrar: sin transaccion, indice concurrente
-- 0581 · 22 dic · Hogar: cada minuto el barrido de citas (lib/citas-flujo.ts borrarEntradas) busca las citas terminadas que todavía guardan cómo entrar a la casa
-- (details.accesoNota) y cumplieron los días de Configuración (sp_notas_purga_dias). Parcial y chico: una cita sale de él en cuanto se borra su nota.
-- Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_entrada_idx on operations ((coalesce(done_at, cancelled_at, updated_at))) where details->>'accesoNota' is not null and status in ('done', 'cancelled', 'expired', 'declined');
