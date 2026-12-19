-- migrar: sin transaccion, indice concurrente
-- 0492 · 19 dic · El índice del punto público del negocio (businesses.geo_publico, 0491). Las listas, el mapa, la búsqueda y la zona de servicio
-- filtran y ordenan por distancia sobre geo_publico (st_dwithin, <->): este GIST es el que usan, como businesses_geo_gix para geo (que se queda
-- para el panel y el reparto). Concurrente, en su propio archivo sin transacción (migrar.sh lo aplica fuera de begin/commit, quita lo que quede a
-- medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe businesses exactamente igual.
-- Vuelta atrás: la app anterior no lo usa; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists businesses_geo_publico_gix on businesses using gist (geo_publico);
