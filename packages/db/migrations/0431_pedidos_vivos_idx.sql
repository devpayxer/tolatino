-- migrar: sin transaccion, indice concurrente
-- 0431 · Panel › Hoy (11 dic): los pedidos vivos de Comida de un negocio, por su propio índice. pedidosHoy (lib/pedidos.ts) cuenta las pestañas en UNA
-- consulta agrupada sobre la ventana «status in ('pending', 'confirmed') or sent_at > now() - 36 h», sin límite. La mitad «últimas 36 h» va por
-- operations_biz_idx (business_id, sent_at desc); la mitad «por aceptar o aceptado» no tenía índice (operations_pend_idx solo cubre los pendientes):
-- con años de historial, el conteo recorría todos los pedidos del negocio. Con este índice el plan puede unir los dos (BitmapOr) y leer solo lo vivo
-- más lo de 36 h. Lleva respond_by y scheduled_at, las dos primeras claves del orden por urgencia de «En cocina», «Listos» y «En camino».
-- operations es una tabla grande (migracionGrandeSinBloqueo): el índice va concurrente, en su propio archivo sin transacción (migrar.sh lo aplica fuera de
-- begin/commit, quita lo que quede a medias y comprueba que quedó válido). Idempotente («if not exists»).
-- compatible: solo un índice nuevo (no único y sin condición que valide nada): la app anterior lee y escribe operations exactamente igual.
-- Nada se borra.
set lock_timeout = '5s';
set statement_timeout = '5min';
create index concurrently if not exists operations_pedidos_vivos_idx on operations (business_id, respond_by, scheduled_at) where kind = 'order' and status in ('pending', 'confirmed');
