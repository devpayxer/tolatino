-- 23 dic (Confianza · pieza 5) · En comentarios y respuestas solo hay voto a favor: la base rechaza el voto en contra (com_votar y cualquier otra escritura).
-- Los que hubiera se quitan como se quita hoy un voto (com_votes_despues resta su cifra de down_n y score). Los de las publicaciones no cambian.
-- compatible: la app anterior no ofrece voto en contra en comentarios; solo una llamada armada a mano mandaría -1 y ahora la base la rechaza entera.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
-- Primero se quitan los que había y la regla va al final (su candado de tabla, lo último antes del commit).
delete from com_votes where target_kind = 'comment' and v = -1;
alter table com_votes drop constraint if exists com_votes_comentario_a_favor;
alter table com_votes add constraint com_votes_comentario_a_favor check (target_kind <> 'comment' or v = 1) not valid;
commit;
