-- 1326 · 25 dic · Siete avisos del negocio (la garantía de una mesa, la mesa que canceló el cliente y el pedido que pasa a otro repartidor) también llegan a quien lleva «Hoy y pedidos». La 1242 reparte los avisos por su parte, pero en
--   una base nueva corre antes de que existan estos (1281, 1282 y 1286) y quedaban solo para el dueño; en la que ya los tenía, no. Con esto las dos bases quedan iguales.
-- compatible: solo pone la parte donde falta. Vuelta atrás: biz_parte = null en estas siete. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

update notif_templates set biz_parte = 'ord' where key in ('biz_mesa_gar_disputa', 'biz_mesa_gar_cobrada', 'biz_mesa_gar_nopaso', 'biz_mesa_gar_libre', 'biz_pasar_ok', 'biz_pasar_no', 'biz_rsv_cx') and biz_parte is null;

commit;
