-- migrar: sin transaccion, indice concurrente
-- 0620 · 24 dic · Cierre de Belleza, pieza A (regla 6): el panel pregunta en cada carga si al negocio le queda algo vivo (lib/lo-vivo.ts), aunque el módulo esté apagado. Parcial: solo lo que no terminó.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_vivas_idx on operations (business_id, kind) where status in ('pending', 'change_proposed', 'confirmed');
