-- 1163 · 23 dic · Moderación · Las apelaciones que quedaron abiertas de cuentas que ya se borraron (o de una que se fusionó en ellas) se cierran sin decidir, con su caso de la cola, igual que
-- lo hace desde hoy la purga (appeals_cerrar_de_cuenta, 1160). Lee solo las abiertas (appeals_abiertas_idx).
--
-- compatible: la app anterior las muestra como un estado más. Vuelta atrás: ninguna (una apelación cerrada no cambia; su dueño ya no existe). Repetible: la segunda vez no encuentra ninguna.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
select appeals_cerrar_de_cuenta(x.user_id)
  from (select distinct a.user_id from appeals a join users u on u.id = cuenta_que_queda(a.user_id) where a.status = 'open' and u.status = 'deleted') x;
commit;
