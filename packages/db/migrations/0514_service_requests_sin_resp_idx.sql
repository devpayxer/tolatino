-- migrar: sin transaccion, indice concurrente
-- 0514 · 21 dic · Auto, mandato E (E-2, cambio 13): la vista «Sin respuesta» de Colas › Cotizaciones y piezas: lo que sigue esperando, lo que más lleva
-- esperando primero, por cursor (created_at asc, id asc) y no por una expresión con now(). Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe service_requests igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists service_requests_sin_resp_idx on service_requests (created_at, id) where mode in ('pq', 'pz', 'tr') and status = 'sent';
