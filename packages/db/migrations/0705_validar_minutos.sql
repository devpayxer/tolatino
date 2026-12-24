-- 0705 · 24 dic (C-4a, K1): valida las dos reglas de 0704 fuera de su transacción (validar no frena lecturas ni escrituras). Idempotente.
-- compatible: las filas ya cumplen (nacen con el valor de fábrica). Vuelta atrás: nada que deshacer.
-- Antes, en su propia transacción corta, los dos disparadores de la primera promesa (fuera de 0704 para no alargar su candado sobre operations). Los pedidos que
-- entren entre 0704 y esto quedan sin primera promesa, como los de antes.
begin;
set local lock_timeout = '2s';
create or replace trigger operations_promesa_nace before insert on operations for each row execute function operations_promesa();
create or replace trigger operations_promesa_fija before update of promised_at on operations for each row execute function operations_promesa();
select tolatino_privilegios();
commit;

begin;
set local lock_timeout = '2s';
set local statement_timeout = '5min';
alter table operations validate constraint operations_extra_min_chk;
commit;

begin;
set local lock_timeout = '2s';
set local statement_timeout = '5min';
alter table delivery_settings validate constraint delivery_settings_auto_max_chk;
commit;
