-- migrar: sin transaccion, indice concurrente
-- 0906 · 24 dic · Fiestas FI-1a, P4: cada minuto el barrido (0905, fiestas_retener) busca las fiestas pasadas a las que todavía no se les borró lo personal. Parcial y chico: solo esas y las
-- que vienen. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_fiesta_datos_idx on operations (scheduled_at) where kind = 'party' and not (details ? 'datosFuera');
