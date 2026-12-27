-- migrar: sin transaccion, indice concurrente
-- 1103 · Vida Nocturna (No-1): el barrido busca las mesas con depósito que nadie marcó: las que están por aclarar las que falta terminar de devolver y las que decide el equipo
-- (lib/noche-reservas.ts cerrarDudas). Parcial y chico. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de él; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_noche_duda_idx on operations (id) where kind = 'night' and status = 'done' and status_detail in ('por_aclarar', 'nadie_dijo', 'en_ayuda');
