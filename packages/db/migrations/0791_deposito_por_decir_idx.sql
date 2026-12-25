-- migrar: sin transaccion, indice concurrente
-- 0791 · 24 dic · Las citas confirmadas cuyo depósito falta por decir (0790): son pocas y el barrido las mira cada minuto.
-- compatible: un índice más. Vuelta atrás: drop index concurrently operations_dep_por_decir.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_dep_por_decir on operations (id) where details ? 'depPorDecir';
