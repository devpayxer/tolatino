-- migrar: sin transaccion, indice concurrente
-- 0435 · 9dd-10 (LAUNCH «Cargo de servicio (SF, 11 dic)») · operations.margin_rule_id (0415) apunta a margin_rules con su llave foránea, sin índice:
-- buscar los pedidos de una regla (el Super Admin › Márgenes, la conciliación de lo cobrado por regla) recorría operations. Solo los pedidos con tarjeta
-- llevan regla (el resto es null): índice parcial, chico. operations es una tabla grande (migracionGrandeSinBloqueo): va concurrente, en su propio archivo
-- sin transacción (migrar.sh lo aplica fuera de begin/commit, quita lo que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe operations exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_margin_rule_idx on operations (margin_rule_id) where margin_rule_id is not null;
