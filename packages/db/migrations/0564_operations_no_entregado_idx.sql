-- migrar: sin transaccion, indice concurrente
-- 0564 · 23 dic (A-1, Pedidos sin callejón, pieza 4): los pedidos con envío que salieron y se cerraron sin entregarse. El barrido (lib/encargo-no-entregado.ts ›
-- barrerNoEntregados) busca cada minuto, en todos los negocios, el que quedó sin su aviso o sin su devolución porque el proceso murió al cerrarlo. Sin este
-- índice leería todos los pedidos cancelados de 60 días. Parcial: solo esos dos motivos, así que se queda pequeño.
-- operations es una tabla grande (migracionGrandeSinBloqueo): el índice va concurrente, en su propio archivo sin transacción (migrar.sh lo aplica fuera de
-- begin/commit, quita lo que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe operations exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_no_entregado_idx on operations (cancelled_at, id) where status = 'cancelled' and cancel_reason in ('enc_nadie', 'enc_no_llevado');
