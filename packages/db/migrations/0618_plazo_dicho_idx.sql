-- migrar: sin transaccion, indice concurrente
-- 0618 · CIT-3 (24 dic): el barrido (lib/cierre-citas.ts › avisarPlazos) busca cada minuto las solicitudes cuyo plazo se alargó. Parcial y casi siempre vacío. Concurrente, en su propio archivo.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_plazo_dicho_idx on operations (respond_by) where kind = 'appointment' and status = 'pending' and details ? 'plazoAntes';
