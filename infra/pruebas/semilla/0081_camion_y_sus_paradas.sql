-- Semilla de pruebas · Comida, C-9 · SOLO SANDBOX (regla 13). Enciende en una base de pruebas el camión (comida.camion) y deja a Chimi El Primo listo para probarlo: su dueño de ejemplo, su permiso de comida móvil al día,
-- cuatro platos, su cuenta de cobro simulada y una parada cada día de la semana, de 11 AM a 9 PM, que se repite sola. Así el fundador puede publicar, pedir y tocar «Estoy aquí» cualquier día.
-- En producción nace apagado y se enciende por ciudad desde el Super Admin. Si alguien del equipo ya tocó el interruptor (updated_by), no se mueve; si el negocio ya tiene o tuvo paradas, no se le ponen otras. Idempotente.
-- Si la base no dice que es de pruebas, no hace nada.
begin;
do $$
declare b text := 'chimi-el-primo'; ciudad text; u uuid; s bigint; hoy date; d date; n int; serie uuid; r record;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  update feature_flags set enabled = true, scope = 'all', cities = '{}', updated_at = now() where key = 'comida.camion' and not enabled and updated_by is null;
  select city_id into ciudad from businesses where id = b and is_demo and status = 'active';
  if ciudad is null then return; end if;

  -- Su dueño: teléfono de ficción 555, como los demás de ejemplo.
  if not exists (select 1 from business_members where business_id = b and kind = 'owner' and status = 'active' and user_id is not null) then
    insert into users (phone, phone_verified_at, first_name, last_name, lang, home_city_id) values ('+15705550281', now(), 'Primo', 'Ejemplo', 'es', 'hzl') on conflict (phone) do nothing;
    select id into u from users where phone = '+15705550281';
    insert into business_members (business_id, user_id, kind, display_name, phone, panel_access, status) values (b, u, 'owner', 'Primo Ejemplo', '+15705550281', '{all}', 'active');
    update businesses set owner_user_id = u, updated_at = now() where id = b and owner_user_id is null;
  end if;
  if exists (select 1 from camion_paradas where business_id = b) or exists (select 1 from camion_series where business_id = b) then return; end if;

  update businesses set modules_on = (select array(select distinct unnest(modules_on || array['menu', 'pedidos']::text[]))) where id = b;
  insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_pickup) values (b, true, false, true, true) on conflict (business_id) do nothing;
  insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated)
    values (b, 'acct_sim_' || b, 'enabled', true, true, '[]'::jsonb, '6789', true) on conflict (business_id) do nothing;
  insert into licenses (business_id, city_id, kind, title, can, cannot, issuer, registry_url, status, source, sort, checked_at, next_review, expires_on)
    select b, ciudad, k.key, k.title, k.can, coalesce(k.cannot, '[]'::jsonb), k.issuer->>'es', k.registry_url, 'valid', 'semilla', 1, now(), (now() + interval '3 months')::date, (now() + interval '1 year')::date
      from license_kinds k where k.key = 'comida_movil' and not exists (select 1 from licenses l where l.business_id = b and l.kind = 'comida_movil');

  if not exists (select 1 from items where business_id = b and module = 'menu') then
    insert into item_sections (business_id, module, name, sort) values (b, 'menu', '{"es":"Del camión","en":"From the truck"}', 1) returning id into s;
    insert into items (business_id, module, section_id, name, descr, price_cents, channels, sort) values
      (b, 'menu', s, '{"es":"Chimi de res","en":"Beef chimi"}', '{"es":"Con repollo, tomate y salsa rosada","en":"With cabbage, tomato and pink sauce"}', 850, '{pick}', 1),
      (b, 'menu', s, '{"es":"Chimi de pollo","en":"Chicken chimi"}', '{"es":"Con repollo, tomate y salsa rosada","en":"With cabbage, tomato and pink sauce"}', 800, '{pick}', 2),
      (b, 'menu', s, '{"es":"Hot dog dominicano","en":"Dominican hot dog"}', '{"es":"Con repollo, maíz y papitas","en":"With cabbage, corn and potato sticks"}', 600, '{pick}', 3),
      (b, 'menu', s, '{"es":"Papas locas","en":"Loaded fries"}', '{"es":"Con queso, salchicha y maíz","en":"With cheese, sausage and corn"}', 900, '{pick}', 4);
  end if;

  -- Una parada cada día, en tres sitios. La de hoy solo si queda más de una hora.
  hoy := (now() at time zone zona_ciudad(ciudad))::date;
  for n in 0..6 loop
    d := hoy + n;
    select * into r from (values (0, 'Estacionamiento del parque', -75.9746, 40.9584), (1, 'Frente a la biblioteca', -75.9757, 40.9562), (2, 'Esquina de la plaza', -75.9713, 40.9541)) v(k, lugar, lng, lat) where k = n % 3;
    insert into camion_series (business_id, city_id, lugar, punto, dow, desde_min, hasta_min, cupo) values (b, ciudad, r.lugar, st_setsrid(st_makepoint(r.lng, r.lat), 4326)::geography, extract(dow from d)::int, 660, 1260, 4) returning id into serie;
    if (d + interval '1260 minutes') at time zone zona_ciudad(ciudad) > now() + interval '2 hours' then perform camion_repetir(serie, d); end if;
  end loop;
end $$;
commit;
