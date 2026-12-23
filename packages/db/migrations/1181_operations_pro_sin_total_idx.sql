-- migrar: sin transaccion, indice concurrente
-- 1181 · 23 dic · Profesionales (PR-1): cada minuto el barrido (lib/total-escrito.ts › barrerPro) y «Hoy» del panel buscan las consultas hechas que esperan su total por escrito.
-- Parcial y chico: una cita sale de él en cuanto recibe su total o se cierra. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_pro_sin_total_idx on operations (id) where kind = 'appointment' and status = 'confirmed' and status_detail = 'consulted';
