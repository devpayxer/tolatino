-- migrar: sin transaccion, indice concurrente
-- 0871 · 23 dic · Seguridad · S-38 (mandato TR-0 de Transporte, decisión GN; datos personales). El barrido (lib/viaje-purga.ts) busca los viajes cuya fecha ya cumplió los días de
-- Configuración (sp_notas_purga_dias) y que todavía guardan details.pickup. Parcial y chico: un viaje sale de él en cuanto se limpia.
-- Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_viaje_privado_idx on operations (scheduled_at, id) where kind = 'trip' and details ? 'pickup';
