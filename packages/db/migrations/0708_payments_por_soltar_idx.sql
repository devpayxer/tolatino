-- migrar: sin transaccion, indice concurrente
-- 0708 · 24 dic (MER-0a): lo retenido de más de un pedido del mercado que la base ya dio por soltado y la pasarela todavía no contestó (failure_code «soltar»). El
-- barrido (lib/barrido.ts › negociosConRetenido, lib/mercado.ts › repararMercado) lo busca cada minuto en todos los negocios; sin este índice leería todos los
-- cobros soltados. Parcial: casi siempre vacío.
-- payments es una tabla grande (migracionGrandeSinBloqueo): el índice va concurrente, en su propio archivo sin transacción (migrar.sh lo aplica fuera de
-- begin/commit, quita lo que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe payments exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists payments_por_soltar_idx on payments (business_id, updated_at) where status = 'released' and failure_code = 'soltar';
