-- migrar: sin transaccion, indice concurrente
-- 0851 · 23 dic · C-6, pieza 1 · «Sin maní», «vegano»: items.dietary @> '{"mani":"no"}', solo entre lo que dice algo (0850).
-- compatible: un índice más. Vuelta atrás: drop index concurrently items_dietary_gin.
set lock_timeout = '5s';
set statement_timeout = '10min';
create index concurrently if not exists items_dietary_gin on items using gin (dietary jsonb_path_ops) where removed_at is null and dietary <> '{}'::jsonb;
