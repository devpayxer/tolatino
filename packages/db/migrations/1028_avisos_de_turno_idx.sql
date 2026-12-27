-- migrar: sin transaccion, indice concurrente
-- 1028 · 23 dic · Iglesias, Ig-6 · El barrido borra a los 7 días los avisos de un turno (aid_avisos_fuera, 1027). notifications es una tabla grande: índice parcial, solo de esas
-- dos plantillas, concurrente y en su propio archivo (migrar.sh). Se vacía solo. Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe notifications igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists notifications_turno_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists notifications_turno_idx on notifications (created_at) where tpl in ('turno_hora', 'turno_cambio');
