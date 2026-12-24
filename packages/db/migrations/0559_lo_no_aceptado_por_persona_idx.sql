-- migrar: sin transaccion, indice concurrente
-- 0559 · 23 dic · «Lo vivo», subida 2 (decisión DE): cada minuto el barrido (lib/partes-cierre.ts) busca lo que nadie aceptó todavía de una persona que ya no sigue. Parcial y chico:
-- solo lo que espera respuesta. Lo del negocio sale de operations_biz_idx y operations_pend_idx. Concurrente, en su propio archivo (migrar.sh). Idempotente.
-- compatible: solo un índice (no único): la app anterior lee y escribe operations igual.
-- Vuelta atrás: la app anterior no depende de su forma; puede quedarse. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_sin_aceptar_persona_idx on operations (user_id) where status in ('pending', 'change_proposed') and confirmed_at is null;
