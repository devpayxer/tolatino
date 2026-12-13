-- migrar: sin transaccion, indice concurrente
-- 0447 · 9al-7 · Los pedidos con alcohol (operations.alcohol, 0441) por ciudad y fecha: Transacciones › Alcohol y Analítica › Alcohol filtran por
-- «o.alcohol and city_id … sent_at > …»; sin este índice recorrerían operations. Solo los pedidos con alcohol (pocos): índice parcial, chico. operations es
-- una tabla grande (migracionGrandeSinBloqueo): va concurrente, en su propio archivo sin transacción (migrar.sh lo aplica fuera de begin/commit, quita lo
-- que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe operations exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_alcohol_ciudad_idx on operations (city_id, sent_at desc) where alcohol;
