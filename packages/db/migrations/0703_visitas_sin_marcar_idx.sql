-- migrar: sin transaccion, indice concurrente
-- 0703 · 24 dic · «Lo vivo», subida 2: las visitas de un plan con su plazo corriendo o ya decididas (details.sinMarcar, sinMarcarFin), por negocio: si el negocio vuelve a dar servicio, se
-- limpian (lib/planes.ts › barrerVisitasSinDar). Parcial: solo esas.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_sin_marcar_idx on operations (business_id) where kind = 'appointment' and status = 'confirmed' and (details ? 'sinMarcar' or details ? 'sinMarcarFin');
