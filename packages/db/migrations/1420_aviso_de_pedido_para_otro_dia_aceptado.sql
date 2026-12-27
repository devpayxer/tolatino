-- 1420 · El aviso de un pedido para otro día aceptado se llamaba igual que el de un pedido de hoy («Pedido aceptado», 1391): en Notificaciones del Super Admin salían dos tarjetas
-- iguales y no se sabía cuál se editaba o se probaba. Si el equipo ya lo editó, se queda como lo dejó.
begin;
set local lock_timeout = '5s';
update notif_templates set title = '{"es":"Pedido para otro día aceptado","en":"Order for another day accepted"}' where key = 'ape_ok' and edited_by is null;
commit;
