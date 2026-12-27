-- migrar: sin transaccion, indice concurrente
-- 0931 · 24 dic · S8: cada minuto el barrido (lib/sin-recoger.ts) mira los apartados y encargos confirmados que siguen en pie, sin recorrer los ya cerrados.
-- Parcial y chico: solo los vivos. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_hold_vivos_idx on operations (id) where kind = 'hold' and status = 'confirmed';
