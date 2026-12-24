-- migrar: sin transaccion, indice concurrente
-- 0702 · 23 dic · «Lo vivo», subida 2: lo que se cerró solo hace poco, para mandar el aviso que no llegó a salir (lib/partes-cierre.ts y lib/planes.ts). Parcial: solo esos cierres.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_cierre_solo_idx on operations (cancelled_at) where cancel_reason in ('ya_no_disponible', 'plan_no_dada');
