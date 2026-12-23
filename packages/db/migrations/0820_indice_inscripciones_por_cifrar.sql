-- migrar: sin transaccion, indice concurrente
-- 0820 · Seguridad · S-36 · El barrido de inscripciones (lib/ninos-privado.ts, cifrarNotasViejas) busca cada minuto lo que falta por cifrar. Parcial, con la misma condición
-- que POR_CIFRAR, y se vacía solo: una inscripción sale de él en cuanto se cifra. operations es una tabla grande: concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists operations_insc_por_cifrar_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_insc_por_cifrar_idx on operations (id) where kind = 'enrollment' and ((customer_note is not null and (details->>'rubro' = 'fe' or details->>'for' = 'otro')) or (details->>'rubro' = 'fe' and coalesce(details->>'neutro', '') <> 'true'));
