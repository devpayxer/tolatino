-- 1206 · 24 dic (Niños y Deporte · Ni-1) · Comprueba lo que ya hay contra el tope de la 1205, sin frenar a quien escribe.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';
alter table op_private validate constraint op_private_note_enc_check;
commit;
