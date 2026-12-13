-- migrar: sin transaccion, indice concurrente
-- 0445 · 9al-6 (revisión de Fable) · El barrido de la vuelta sin ID (lib/alcohol-entrega.ts › barrerVueltasAlcohol) busca los pedidos con alcohol cerrados
-- como devueltos, por fecha de cierre, cada vuelta del barrido: índice parcial (solo esos; hoy ninguno: la venta está apagada, F1). operations es una tabla
-- grande (migracionGrandeSinBloqueo): va concurrente, en su propio archivo sin transacción (migrar.sh lo aplica fuera de begin/commit, quita lo que quede a
-- medias y comprueba que quedó válido). Idempotente («if not exists»). Va después de 0444 (otro encargo del bloque de alcohol); si el número choca al
-- integrar, se renumera sin cambiar nada más.
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe operations exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_alcohol_devueltos on operations (done_at) where alcohol and status = 'done' and status_detail = 'devuelto';
