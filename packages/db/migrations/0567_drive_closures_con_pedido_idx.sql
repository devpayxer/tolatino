-- migrar: sin transaccion, indice concurrente
-- 0567 · 23 dic (A-1, Pedidos sin callejón): los cierres de DoorDash hechos «con el pedido», por su hora. El barrido (lib/pedido-cancelar.ts ›
-- avisarCierreSinCancelar) mira cada minuto los recientes, por si el pedido siguió vivo. Parcial: solo esos cierres. Concurrente, en su propio archivo sin
-- transacción. Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior no lo nota. Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists drive_closures_con_pedido_idx on drive_closures (created_at) where order_cancelled;
