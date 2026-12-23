-- 0518 · 21 dic · Auto, mandato E (al mirar las capturas): la mediana de la ciudad de «Tu actividad por servicio» (derivado svc_resp_ciudad, 0515)
-- nunca cuenta un tiempo de respuesta negativo: un destino con answered_at anterior a la solicitud (datos incoherentes) cuenta 0 minutos, como el
-- tiempo propio del panel (lib/panel-actividad.ts). Solo reemplaza la función que rehace el derivado; la tabla y sus filas no cambian.
-- compatible: misma firma y mismo resultado salvo ese caso; la app anterior la llama igual.
-- Vuelta atrás: la función anterior (0515) contaba el negativo; no hace falta volver. Nada se borra.
begin;
set lock_timeout = '5s';
create or replace function svc_resp_ciudad_rehacer() returns int language plpgsql as $$
declare n int;
begin
  if not pg_try_advisory_xact_lock(hashtext('svc_resp_ciudad')) then return -1; end if; -- otra corrida ya la está haciendo
  delete from svc_resp_ciudad;
  insert into svc_resp_ciudad (city_id, subcategory_id, negocios, mediana_min, calculada_en)
  select x.city_id, x.sub, count(*)::int, round(percentile_cont(0.5) within group (order by x.m))::int, now()
    from (select r.city_id, r.subcategory_id as sub, t.business_id, percentile_cont(0.5) within group (order by greatest(0, extract(epoch from t.answered_at - r.created_at)) / 60) as m, count(*) as k
            from service_requests r join request_targets t on t.request_id = r.id join businesses b on b.id = t.business_id
           where r.rubro = 'auto' and r.subcategory_id is not null and t.answered_at is not null and r.created_at > now() - interval '90 days' and not b.is_demo
           group by r.city_id, r.subcategory_id, t.business_id) x
   where x.k >= cfg_int('act_mediana_resp')
   group by x.city_id, x.sub having count(*) >= cfg_int('act_mediana_n');
  select count(*)::int into n from svc_resp_ciudad;
  insert into svc_resp_ciudad_meta (id, corrida_en) values (1, now()) on conflict (id) do update set corrida_en = now();
  return n;
end $$;
commit;
