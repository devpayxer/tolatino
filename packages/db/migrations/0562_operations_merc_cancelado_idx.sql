-- migrar: sin transaccion, indice concurrente
-- 0562 · 23 dic (A-1, Pedidos sin callejón, pieza 3): los pedidos del mercado cancelados hace poco. El barrido (lib/barrido.ts › negociosConRetenido, con la
-- condición de lib/mercado.ts › CANCELADO_COBRADO_SQL) busca cada minuto, en todos los negocios, uno cancelado y cobrado que no tenga su devolución. Sin este
-- índice leería todos los pedidos de mercado (operations_market_idx empieza por el negocio) o todo lo que cambió en 60 días (operations_cambio_idx).
-- Parcial: solo los cancelados, así que se queda pequeño.
-- operations es una tabla grande (migracionGrandeSinBloqueo): el índice va concurrente, en su propio archivo sin transacción (migrar.sh lo aplica fuera de
-- begin/commit, quita lo que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe operations exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_merc_cancelado_idx on operations (updated_at, business_id) where kind = 'market_order' and status = 'cancelled';
