-- migrar: sin transaccion, indice concurrente
-- 0857 · 23 dic · «Vendido hoy» (revisión de Comida) pasa a contar lo que se cerró hoy, pedidos y citas (lib/cobros.ts › vendidoHoy): Hoy lo lee en cada visita.
-- compatible: un índice más. Vuelta atrás: drop index concurrently operations_cerradas_idx.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_cerradas_idx on operations (business_id, done_at desc) where status = 'done';
