-- migrar: sin transaccion, indice concurrente
-- 0513 · 21 dic · Auto, mandato E (E-2, cambios 12 y 13): la cola del equipo (Colas › Cotizaciones y piezas) filtrada por subcategoría o familia, por cursor
-- (created_at, id), sobre la columna que llena la base (0512). Concurrente, en su propio archivo (migrar.sh). Idempotente («if not exists»).
-- compatible: solo un índice (no único): la app anterior lee y escribe service_requests igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists service_requests_sub_idx on service_requests (subcategory_id, created_at desc, id desc) where subcategory_id is not null;
