-- 0336 · E7 · LAUNCH «Índice money_alerts_del_repartidor de 0300 sin uso (9w-12n2)». 0303 lo reemplazó por money_alerts_del_repartidor_12n2, con la
-- expresión nueva (también la gateway_review de un pago al repartidor), que contiene a la vieja: la consulta de la app anterior (la de 0300, solo
-- transfer_stuck) también sale del índice nuevo. Un índice que nadie usa solo cuesta escrituras en cada alerta de dinero. «Nada se borra» es de los
-- datos; un índice es un derivado.
-- money_alerts no es tabla grande (una fila por alerta de dinero), así que va dentro de la transacción, con tope: «drop index» toma el candado
-- exclusivo de la tabla un instante; si choca con la app, falla en segundos sin aplicar nada y migrar.sh reintenta.
-- compatible: ninguna versión de la app nombra este índice; el planificador usa el de 0303.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
drop index if exists money_alerts_del_repartidor;
commit;
