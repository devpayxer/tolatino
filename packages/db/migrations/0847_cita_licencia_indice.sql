-- migrar: sin transaccion, indice concurrente
-- 0847 · 24 dic · Hogar: cada minuto el barrido (lib/cita-licencia.ts) busca las citas marcadas porque venció la licencia de su servicio, o recién desmarcadas. Parcial y chico: solo esas.
-- Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_licencia_idx on operations (id) where kind = 'appointment' and (details ? 'lic_vencida' or details ? 'lic_renovada');
