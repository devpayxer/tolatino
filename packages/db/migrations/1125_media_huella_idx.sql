-- migrar: sin transaccion, indice concurrente
-- 1125 · 23 dic · Buscar las fotos que tienen el mismo contenido (media.sha256) sin recorrer la tabla. Parcial: solo las que tienen huella.
-- Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe media igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists media_sha_idx on media (sha256) where sha256 is not null;
