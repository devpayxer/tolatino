-- Semilla de pruebas · Productos P-2 · SOLO SANDBOX (regla 13). Enciende productos.encargos en una base de pruebas (como la 0071) y pone productos por
-- encargo en negocios de ejemplo que ya existen: Arte Dulce (pastel con texto y foto, cupcakes y tamales por docena) y Joyería Oro Fino (una placa grabada).
-- Sin personas. Idempotente (cada producto, una vez, por su nombre). Nada se borra. Si la base no dice que es de pruebas, no hace nada.
begin;
do $$
declare b text := 'pasteles-arte-dulce'; j text := 'joyeria-oro-fino'; ciudad text; s bigint; g bigint; r record; it bigint;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  update feature_flags set enabled = true, updated_at = now() where key = 'productos.encargos' and not enabled and updated_by is null;

  select city_id into ciudad from businesses where id = b;
  if ciudad is not null then
    update businesses set modules_on = (select array(select distinct unnest(modules_on || array['menu', 'pedidos']::text[]))) where id = b;
    insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_pickup) values (b, true, false, true, true) on conflict (business_id) do nothing;
    insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, bank_last4, simulated)
      values (b, 'acct_sim_' || b, 'enabled', true, true, '6789', true) on conflict (business_id) do nothing;
    insert into encargo_settings (business_id, city_id, cap_dia) values (b, ciudad, 8) on conflict (business_id) do nothing;
    select id into s from item_sections where business_id = b and module = 'menu' and name->>'es' = 'Por encargo' and removed_at is null order by id limit 1;
    if s is null then
      insert into item_sections (business_id, module, name, sort) values (b, 'menu', '{"es":"Por encargo","en":"Made to order"}', 0) returning id into s;
    end if;
    select id into g from option_groups where business_id = b and name->>'es' = 'Sabor' and removed_at is null order by id limit 1;
    if g is null then
      insert into option_groups (business_id, name, required, max_pick, options) values (b, '{"es":"Sabor","en":"Flavor"}', true, 1,
        '[{"es":"Vainilla","en":"Vanilla","cents":0,"on":true},{"es":"Chocolate","en":"Chocolate","cents":0,"on":true},{"es":"Tres leches","en":"Tres leches","cents":600,"on":true}]') returning id into g;
    end if;
    for r in select * from (values
      ('{"es":"Pastel decorado de 10 pulgadas","en":"10-inch decorated cake"}'::jsonb, '{"es":"Para 20 a 25 personas. Dinos qué escribimos y manda una foto de referencia.","en":"Serves 20 to 25. Tell us what to write and send a reference photo."}'::jsonb, 5500, 2, 1, 1, true,
        '[{"k":"mensaje","tipo":"texto","es":"Qué escribimos","en":"What to write","req":true,"tope":50},{"k":"referencia","tipo":"foto","es":"Foto de referencia","en":"Reference photo","req":false}]'::jsonb),
      ('{"es":"Cupcakes por docena","en":"Cupcakes by the dozen"}'::jsonb, '{"es":"Decorados con el color que pidas.","en":"Decorated in the color you ask for."}'::jsonb, 3000, 2, 12, 1, true,
        '[{"k":"color","tipo":"texto","es":"Color","en":"Color","req":false,"tope":30}]'::jsonb),
      ('{"es":"Tamales de pollo por docena","en":"Chicken tamales by the dozen"}'::jsonb, '{"es":"Envueltos en hoja de maíz. Desde dos docenas.","en":"Wrapped in corn husk. Two dozen minimum."}'::jsonb, 2400, 3, 12, 2, false, '[]'::jsonb)
    ) v (nombre, descr, cents, lead, pack, minimo, sabor, campos)
    loop
      if exists (select 1 from items where business_id = b and module = 'menu' and name->>'es' = r.nombre->>'es') then continue; end if;
      insert into items (business_id, module, section_id, name, descr, price_cents, channels, group_ids, sort)
        values (b, 'menu', s, r.nombre, r.descr, r.cents, '{pick}', case when r.sabor then array[g] else '{}'::bigint[] end, 0) returning id into it;
      insert into item_encargo (item_id, business_id, city_id, enabled, lead_days, pack, min_packs, campos) values (it, b, ciudad, true, r.lead, r.pack, r.minimo, r.campos);
    end loop;
  end if;

  select city_id into ciudad from businesses where id = j;
  select id into s from item_sections where business_id = j and module = 'shop' and removed_at is null order by id limit 1;
  if ciudad is not null and s is not null and not exists (select 1 from items where business_id = j and name->>'es' = 'Placa grabada con tu nombre') then
    insert into encargo_settings (business_id, city_id, cap_dia) values (j, ciudad, 5) on conflict (business_id) do nothing;
    insert into items (business_id, module, section_id, name, descr, price_cents, shop_kind, sort)
      values (j, 'shop', s, '{"es":"Placa grabada con tu nombre","en":"Name plate, engraved"}', '{"es":"Acero inoxidable con cadena. El grabado va incluido.","en":"Stainless steel with chain. Engraving included."}', 4500, 'unid', 9) returning id into it;
    insert into item_encargo (item_id, business_id, city_id, enabled, lead_days, pack, min_packs, campos) values (it, j, ciudad, true, 5, 1, 1,
      '[{"k":"grabado","tipo":"texto","es":"Qué grabamos","en":"What to engrave","req":true,"tope":20}]');
  end if;
end $$;
commit;
