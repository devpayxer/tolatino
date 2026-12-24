-- migrar: sin transaccion, indice concurrente
-- 0865 · 24 dic (S-89): los pedidos aceptados que siguen vivos, de todos los negocios. El barrido (lib/pedido-tarde.ts) los mira cada minuto; los demás índices piden el negocio.
-- operations es una tabla grande (migracionGrandeSinBloqueo): el índice va concurrente, en su propio archivo sin transacción. Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe operations exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_pedidos_aceptados_idx on operations (id) where kind in ('order', 'market_order') and status = 'confirmed';
