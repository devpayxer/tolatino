-- 1491 · C-11b · Comprueba el tipo «dine_in» en las operaciones de antes (la 1490 lo dejó «not valid»). No frena escrituras. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table operations validate constraint operations_kind_check;
commit;
