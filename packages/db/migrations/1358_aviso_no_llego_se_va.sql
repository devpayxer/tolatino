-- 1358 · 24 dic · S-121 · Doctores: cuando la marca de «No llegó» cumple su plazo (sp_nollego_meses, 0606 y 1081), se va también el aviso que la contaba.
--   · salud_avisos_nollego_fuera: vacía y borra los avisos que lo cuentan (el de la marca, el de «se corrigió» y los dos de «Sí fui») cuando cumplieron ese plazo, con su push, por tandas; el que se está enviando espera a la vuelta siguiente.
--   · push_deliveries sigue siendo solo de inserción; a la excepción de los avisos de turno (1027) se suma la de estos, solo dentro de esa función.
-- compatible: una función nueva (su índice, en la 1359); el disparador rechaza lo mismo que antes. Vuelta atrás: push_deliveries_antes como en 1027 y drop de la función. Repetible.
begin;
set local lock_timeout = '5s';

create or replace function push_deliveries_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.tpl in ('turno_hora', 'turno_cambio') and current_setting('tl.turno', true) = 'si' and current_user <> 'tolatino_app' then return old; end if;
    if old.tpl in ('sal_cita_noshow', 'sal_cita_noshow_fix', 'sal_sifui_ok', 'biz_sal_sifui_ok') and current_setting('tl.nollego', true) = 'si' and current_user <> 'tolatino_app' then return old; end if;
  end if;
  if tg_op <> 'INSERT' then raise exception 'push_deliveries es solo de inserción'; end if;
  new.at := now();
  return new;
end $$;

create or replace function salud_avisos_nollego_fuera() returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare v bigint[]; n integer;
begin
  perform acceso_exigir_sistema('salud_avisos_nollego_fuera');
  select array_agg(x.id) into v from (select n0.id from notifications n0 where n0.tpl in ('sal_cita_noshow', 'sal_cita_noshow_fix', 'sal_sifui_ok', 'biz_sal_sifui_ok') and n0.created_at < now() - make_interval(months => cfg_int('sp_nollego_meses'))
     order by n0.created_at limit 500 for update skip locked) x;
  if v is null then return 0; end if;
  update notifications set title = '', body = '', href = null where id = any (v) and (title <> '' or body <> '');
  select array_agg(x) into v from unnest(v) x where not exists (select 1 from push_outbox o where o.notification_id = x and o.status = 'enviando');
  if v is null then return 0; end if;
  perform set_config('tl.nollego', 'si', true);
  delete from push_deliveries where notification_id = any (v);
  delete from push_outbox where notification_id = any (v);
  with x as (delete from notifications where id = any (v) returning 1) select count(*) into n from x;
  perform set_config('tl.nollego', '', true);
  return n;
end $$;
revoke execute on function salud_avisos_nollego_fuera() from public;
grant execute on function salud_avisos_nollego_fuera() to tolatino_app;

select tolatino_privilegios();
commit;
