-- 1178 · 23 dic · ADM-8. Transacciones del equipo enseña el código que rebajó una orden de boletos: el apartado se busca por su orden, sin recorrer la tabla.
--
-- compatible: solo añade un índice; la app anterior no lo nota. Vuelta atrás: puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

create index if not exists ticket_holds_orden on ticket_holds (operation_id) where operation_id is not null;

commit;
