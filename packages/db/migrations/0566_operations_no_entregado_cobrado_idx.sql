-- migrar: sin transaccion, indice concurrente
-- 0566 · 23 dic (A-1, Pedidos sin callejón, pieza 4): de los que no se pudieron llevar, solo los que tienen algo cobrado o retenido por resolver. El barrido
-- (lib/encargo-no-entregado.ts › barrerNoEntregados) mira cada minuto los de 60 días; con 0564 releía también los que ya no deben nada, que son casi todos.
-- operations es una tabla grande (migracionGrandeSinBloqueo): el índice va concurrente, en su propio archivo sin transacción (migrar.sh lo aplica fuera de
-- begin/commit, quita lo que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe operations exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_no_entregado_cobrado_idx on operations (cancelled_at, id) where status = 'cancelled' and cancel_reason = 'enc_no_llevado' and pay_status in ('held', 'captured', 'partially_refunded');
