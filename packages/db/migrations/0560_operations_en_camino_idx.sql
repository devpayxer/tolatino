-- migrar: sin transaccion, indice concurrente
-- 0560 · 22 dic (A-1, Pedidos sin callejón): los pedidos que siguen «En camino», por su propio índice. La alarma de A-1 (docs/diseno/plan/a1-pedidos-sin-callejon.md,
-- regla 14) los busca en cada barrido, los más viejos primero, en todos los negocios. Hoy ninguno sirve: operations_cambio_idx (updated_at) no distingue el
-- estado (con años de historial, lo viejo son casi todos pedidos ya cerrados) y operations_pedidos_vivos_idx empieza por el negocio y es solo de Comida.
-- Parcial: solo lo que está en camino ahora, así que se queda pequeño.
-- operations es una tabla grande (migracionGrandeSinBloqueo): el índice va concurrente, en su propio archivo sin transacción (migrar.sh lo aplica fuera de
-- begin/commit, quita lo que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe operations exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_en_camino_idx on operations (updated_at, id) where status = 'confirmed' and stage = 'on_the_way';
