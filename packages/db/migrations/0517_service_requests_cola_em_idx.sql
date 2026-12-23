-- migrar: sin transaccion, indice concurrente
-- 0517 · 21 dic · Auto, mandato E (revisión, regla 12): Colas › Urgencias de Auto del equipo (lib/admin-urgencias.ts urgenciasAdmin) filtra
-- mode = 'em' and rubro = 'auto' de los últimos 7 días y pagina por cursor (created_at desc, id desc). Ningún índice de service_requests la sostenía
-- sin ciudad ni subcategoría (con todas las ciudades recorría la tabla entera en cada carga y en cada «Ver más»). Parcial y chico: solo las urgencias
-- de Auto. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe service_requests igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists service_requests_cola_em_idx on service_requests (created_at desc, id desc) where mode = 'em' and rubro = 'auto';
