-- migrar: sin transaccion, indice concurrente
-- 1202 · 24 dic (Niños y Deporte · Ni-1) · El barrido busca las citas de un niño por pasar a su sitio (lib/ninos-privado.ts › CITA_EN_CLARO, la misma condición). Parcial: se vacía solo.
-- compatible: solo un índice (no único): la app anterior lee y escribe igual.
-- Vuelta atrás: puede quedarse; si hiciera falta, drop index concurrently if exists operations_cita_nino_en_claro_idx. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_cita_nino_en_claro_idx on operations (id) where kind = 'appointment' and details->>'para' = 'kid' and (details->>'nombre' is not null or details->>'edad' is not null or customer_answers is not null);
