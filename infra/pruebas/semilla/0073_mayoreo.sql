-- Semilla de pruebas · Productos P-3 · SOLO SANDBOX (regla 13). Enciende mercados.mayoreo en una base de pruebas (como la 0072) y pone tres productos por caja
-- en un mayorista de ejemplo que ya existe (Mayorista Caribe). Sin personas. Idempotente (cada producto, una vez, por su nombre). Nada se borra. Si la base no
-- dice que es de pruebas, no hace nada.
begin;
do $$
declare b text := 'mayorista-caribe'; ciudad text; s bigint; r record; it bigint;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  update feature_flags set enabled = true, updated_at = now() where key = 'mercados.mayoreo' and not enabled and updated_by is null;
  select city_id into ciudad from businesses where id = b;
  if ciudad is null or not es_mayorista(b) then return; end if;
  update businesses set modules_on = (select array(select distinct unnest(modules_on || array['pedidos']::text[]))) where id = b;
  insert into delivery_settings (business_id, pickup, delivery, pay_card, zone_mi, fee_cents) values (b, true, true, true, 10, 1500) on conflict (business_id) do nothing;
  insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, bank_last4, simulated)
    values (b, 'acct_sim_' || b, 'enabled', true, true, '6789', true) on conflict (business_id) do nothing;
  insert into mayoreo_settings (business_id, city_id, enabled, min_cents) values (b, ciudad, true, 10000) on conflict (business_id) do nothing;
  select id into s from item_sections where business_id = b and module = 'shop' and removed_at is null order by id limit 1;
  for r in select * from (values
    ('{"es":"Refresco de cola en lata","en":"Canned cola"}'::jsonb, 1800, 'caja', 24, '{"es":"latas","en":"cans"}'::jsonb, true, 1, '[{"n":5,"c":1700},{"n":10,"c":1600}]'::jsonb),
    ('{"es":"Arroz de grano largo","en":"Long grain rice"}'::jsonb, 3200, 'saco', 50, '{"es":"lb","en":"lb"}'::jsonb, false, 1, '[{"n":4,"c":3000}]'::jsonb),
    ('{"es":"Agua de 16.9 oz","en":"16.9 oz water"}'::jsonb, 550, 'bulto', 40, '{"es":"botellas","en":"bottles"}'::jsonb, false, 2, '[{"n":10,"c":500},{"n":30,"c":450}]'::jsonb)
  ) v (nombre, cents, empaque, trae, unidad, sueltas, minimo, escalones)
  loop
    if exists (select 1 from items where business_id = b and module = 'shop' and name->>'es' = r.nombre->>'es') then continue; end if;
    insert into items (business_id, module, section_id, name, price_cents, shop_kind, stock_mode, stock_left, sort) values (b, 'shop', s, r.nombre, r.cents, 'unid', 'qty', 400, 0) returning id into it;
    insert into item_mayoreo (item_id, business_id, city_id, enabled, empaque, trae, unidad, sueltas, min_cajas, escalones) values (it, b, ciudad, true, r.empaque, r.trae, r.unidad, r.sueltas, r.minimo, r.escalones);
  end loop;
end $$;
commit;
