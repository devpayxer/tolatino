-- 0515 · 21 dic · Auto, mandato E (E-3, cambios 8, 20 y C-2a (2) de docs/diseno/plan/auto-e.md): «Tu actividad por servicio» del panel y el nombre de la pieza.
--   · svc_resp_ciudad (city_id, subcategory_id, negocios, mediana_min, calculada_en): lo que el panel compara con «tu tiempo de respuesta». DERIVADO y
--     CACHEADO, nadie lo edita: lo rehace svc_resp_ciudad_rehacer() (barrido de 90 días; el panel lo pide solo si pasaron más de 6 horas, con un candado: una
--     sola corrida a la vez). La mediana es la de las medianas de cada negocio; entra un negocio solo con act_mediana_resp respuestas o más y que no sea de
--     ejemplo (is_demo, el mismo corte de Analítica); una fila se guarda solo con act_mediana_n negocios o más. El panel además exige ese mínimo SIN contar al
--     propio negocio (con 2 talleres en la ciudad no se puede despejar el tiempo del otro). Sin subcategoría no se compara.
--   · act_mediana_n y act_mediana_resp (Configuración › Hogar y Auto): los dos mínimos.
--   · linea_nombre(item, nombre, operación): el nombre de una línea de apartado de pieza es la pieza que preguntó la persona (details.pieza, la misma regla
--     de apartados.ts NOMBRE_LINEA), no la palabra fija «Pieza»; lo usan recibos, disputas, reseñas, ayuda y Mi cuenta.
-- compatible: tabla, función y claves nuevas que la app anterior no lee. Vuelta atrás: la app anterior las ignora. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

create table if not exists svc_resp_ciudad (
  city_id        text not null references cities (id),
  subcategory_id text not null references subcategories (id),
  negocios       int  not null check (negocios >= 2),
  mediana_min    int  not null check (mediana_min >= 0),
  calculada_en   timestamptz not null default now(),
  primary key (city_id, subcategory_id)
);

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('act_mediana_n', 3, 50, 5, '{"es":"negocios","en":"businesses"}', 'hogar_auto', '{"es":"Tu actividad · negocios para comparar la ciudad","en":"Your activity · businesses to compare the city"}',
    '{"es":"El panel muestra la mediana de la ciudad solo con este número de negocios, sin contar al que mira.","en":"The panel shows the city median only with this many businesses, not counting the one looking."}', true, null, null, 52),
  ('act_mediana_resp', 2, 50, 3, '{"es":"respuestas","en":"replies"}', 'hogar_auto', '{"es":"Tu actividad · respuestas de un negocio para contar","en":"Your activity · replies a business needs to count"}',
    '{"es":"Un negocio entra en la mediana de la ciudad solo con estas respuestas o más en los últimos 90 días.","en":"A business enters the city median only with this many replies or more in the last 90 days."}', true, null, null, 53)
on conflict (key) do nothing;

create table if not exists svc_resp_ciudad_meta (id smallint primary key check (id = 1), corrida_en timestamptz not null default now());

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

create or replace function linea_nombre(item bigint, nombre jsonb, op bigint) returns jsonb language sql stable as $$
  select case when item is null and exists (select 1 from operations o where o.id = op and o.details ? 'pz' and nullif(o.details->>'pieza', '') is not null)
              then (select jsonb_build_object('es', o.details->>'pieza', 'en', o.details->>'pieza') from operations o where o.id = op)
              else nombre end
$$;

select tolatino_privilegios();
commit;
