-- migrar: sin transaccion, indice concurrente
-- 0542 · 22 dic · Productos P-1: cada minuto el barrido central (lib/barrido.ts negociosConRetenido) busca lo pagado en línea ya entregado que se quedó
-- sin cobrar. Parcial y chico: solo esos apartados. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_pagado_recogido_idx on operations (done_at) where kind = 'hold' and status = 'done' and pay_mode = 'app' and details->>'como' = 'pagado';
