-- migrar: sin transaccion, indice concurrente
-- 0706 · 24 dic (C-4a, K1) · Super Admin › Transacciones › «Sin contestar ahora»: los pedidos de Comida y Mercados que esperan respuesta, del más viejo al más
-- nuevo, contando desde que el negocio puede contestar (answer_from; sin él, desde que se envió). Parcial y chico: un pedido sale de él en cuanto se contesta o vence.
-- Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_sin_contestar_idx on operations ((coalesce(answer_from, sent_at)), id) where status = 'pending' and kind in ('order', 'market_order') and not mayoreo;
