-- migrar: sin transaccion, indice concurrente
-- 0500 · 21 dic · C-2b segunda parte (cambio 11 de la revisión) · La cola del equipo (Super Admin › Colas › Cotizaciones y piezas, cursor por
-- created_at, id; lib/admin-cotizaciones.ts) cuenta también los traslados («tr»). La 0499 quitó la versión de antes (pq, pz) y aquí vuelve con el
-- mismo nombre y «tr»: se reemplaza, no se suma otro índice. Concurrente, en su propio archivo sin transacción (migrar.sh lo aplica fuera de
-- begin/commit, quita lo que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice (no único): la app anterior lee y escribe service_requests igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists service_requests_cola_cot_idx on service_requests (created_at desc, id desc) where mode in ('pq', 'pz', 'tr');
