-- Semilla de pruebas · Auto C1 · Urgencias de auto con despacho. SOLO SANDBOX (regla 13: nunca corre contra producción).
-- Negocios de grúa en Hazleton (la ciudad de demo-auto) para probar el despacho y «gana el primero»:
--   · gruas-el-primo: Pro, 24/7, con ubicación y un servicio de grúa que marca u:grua y u:ponch; dueño Rafael (+15705550234). Con demo-auto son
--     los dos que reciben un remolque cerca del centro.
--   · gruas-don-pepe: Pro con ubicación y grúa, pero SIN 24/7 (caso negativo).
--   · auxilio-movil-rivera: Pro con 24/7 y grúa, pero SIN ubicación (caso negativo: no se sabe si llega).
--   (gruas-hazleton-24, de la semilla 0001, es el Free con 24/7: tampoco recibe.)
-- Idempotente: on conflict / where not exists; si el negocio ya tiene servicios, no se le agregan otros.
begin;

insert into businesses (id, city_id, category_id, subcategory_ids, name, status, origin, address, geo, phone, filter_values, category_attrs, service_radius_mi, works_from_home, is_demo)
values
  ('gruas-el-primo', 'hzl', 'NEG-AUTO', array['NEG-AUTO-34','NEG-AUTO-35']::text[], 'Grúas El Primo 24/7', 'active', 'self', '455 S Wyoming St, Hazleton PA',
   st_geogfromtext('POINT(-75.9771 40.9479)'), '+15705550237', array['h24','grua']::text[], '{"m":"solo","veh":["c","s"]}'::jsonb, 15, false, false),
  ('gruas-don-pepe', 'hzl', 'NEG-AUTO', array['NEG-AUTO-34']::text[], 'Grúas Don Pepe', 'active', 'self', '30 E Broad St, Hazleton PA',
   st_geogfromtext('POINT(-75.9738 40.9563)'), '+15705550238', array['grua']::text[], '{"m":"solo","veh":["c","s"]}'::jsonb, 15, false, false),
  ('auxilio-movil-rivera', 'hzl', 'NEG-AUTO', array['NEG-AUTO-34','NEG-AUTO-35']::text[], 'Auxilio Móvil Rivera 24/7', 'active', 'self', null,
   null, '+15705550239', array['h24','grua']::text[], '{"m":"solo","veh":["c","s"]}'::jsonb, 20, true, false)
on conflict (id) do nothing;

insert into business_stats_cache (business_id, plan, verified, photo_count)
values ('gruas-el-primo', 'pro', true, 0), ('gruas-don-pepe', 'pro', true, 0), ('auxilio-movil-rivera', 'pro', true, 0)
on conflict (business_id) do nothing;

insert into trade_settings (business_id, labor_rate_cents, h24, emergency_eta_min)
values ('gruas-el-primo', 9500, true, 30), ('gruas-don-pepe', 9500, false, 45), ('auxilio-movil-rivera', 9500, true, 30)
on conflict (business_id) do nothing;

do $$
declare b text; s bigint;
begin
  foreach b in array array['gruas-el-primo', 'gruas-don-pepe', 'auxilio-movil-rivera'] loop
    if exists (select 1 from items where business_id = b and module = 'svc') then continue; end if;
    update businesses set modules_on = (select array(select distinct unnest(coalesce(modules_on, '{}') || array['svc','citas']::text[]))) where id = b;
    insert into item_sections (business_id, module, name, sort) values (b, 'svc', '{"es":"Grúa y auxilio","en":"Towing and roadside"}'::jsonb, 0) returning id into s;
    insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, price_from, svc_opts, photos, svc_kind, svc_attrs, sort)
    values (b, 'svc', s, '{"es":"Remolque local","en":"Local tow"}'::jsonb, '{"es":"Hasta 10 millas dentro de Hazleton.","en":"Up to 10 miles within Hazleton."}'::jsonb,
            case b when 'gruas-el-primo' then 9500 else 11000 end, 60, false, '[]'::jsonb, '{}', 'grua',
            case b when 'gruas-el-primo' then '{"w":"dom","sym":["u:grua","u:ponch"]}'::jsonb else '{"w":"dom"}'::jsonb end, 0);
  end loop;
end $$;

-- El dueño de Grúas El Primo (para aceptar desde su panel).
insert into users (phone, first_name, last_name, lang, home_city_id) values ('+15705550234', 'Rafael', 'Primo', 'es', 'hzl') on conflict (phone) do nothing;
insert into business_members (business_id, user_id, kind, display_name, status, panel_access, sort)
select 'gruas-el-primo', u.id, 'owner', 'Rafael Primo', 'active', array['all']::text[], 0 from users u
 where u.phone = '+15705550234' and not exists (select 1 from business_members m where m.business_id = 'gruas-el-primo' and m.kind = 'owner');

commit;
