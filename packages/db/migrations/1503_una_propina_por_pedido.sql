-- migrar: sin transaccion, indice concurrente
-- 1503 · 30 dic 2026 · C-7a (docs/diseno/plan/comida-parte-4.md, regla P2) · Una sola propina viva por pedido (payments.kind 'tip'), aunque dos toques lleguen a la vez.
-- compatible: hoy nadie escribe esa clase de cobro (comida.propina_despues nace apagado); la app anterior lee y escribe igual.
-- Vuelta atrás: drop index concurrently if exists payments_una_propina (en su propio archivo). Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create unique index concurrently if not exists payments_una_propina on payments (operation_id) where kind = 'tip' and status not in ('released', 'failed');
