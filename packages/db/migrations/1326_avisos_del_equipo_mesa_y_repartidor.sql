-- 1326 · 25 dic · Seis avisos del negocio (la garantía de una mesa y el pedido que pasa a otro repartidor) también llegan a quien lleva «Hoy y pedidos». La 1242 reparte los avisos por su parte, pero en
--   una base nueva corre antes de que existan estos (1281 y 1282) y quedaban solo para el dueño; en la que ya los tenía, no. Con esto las dos bases quedan iguales.
-- compatible: solo pone la parte donde falta. Vuelta atrás: biz_parte = null en estas seis. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

update notif_templates set biz_parte = 'ord' where key in ('biz_mesa_gar_disputa', 'biz_mesa_gar_cobrada', 'biz_mesa_gar_nopaso', 'biz_mesa_gar_libre', 'biz_pasar_ok', 'biz_pasar_no') and biz_parte is null;

commit;
