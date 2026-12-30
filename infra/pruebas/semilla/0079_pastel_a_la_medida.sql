-- Semilla de pruebas · Comida, C-7c · SOLO SANDBOX (regla 13). Enciende en una base de pruebas el pastel a la medida (comida.pastel_medida) y pone uno en Sabor Dominicano, para que el
-- fundador lo pida y le ponga precio. En producción nace apagado y se enciende por ciudad desde el Super Admin. Sale en su página cuando el negocio tiene encendida «Tarjeta en la app».
-- Si alguien del equipo ya tocó el interruptor (updated_by) o el negocio ya tiene o tuvo un pastel, no se mueve nada. Idempotente. Si la base no dice que es de pruebas, no hace nada.
begin;
do $$
declare b text := 'sabor-dominicano'; ciudad text; p bigint; f uuid := md5('semilla:pastel-medida:sabor-dominicano')::uuid;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  update feature_flags set enabled = true, scope = 'all', cities = '{}', updated_at = now() where key = 'comida.pastel_medida' and not enabled and updated_by is null;
  select city_id into ciudad from businesses where id = b;
  if ciudad is null or exists (select 1 from medida_pasteles where business_id = b) then return; end if;
  insert into medida_pasteles (business_id, city_id, nombre, desde_cents, tax_class, sabores, rellenos, porc_min, porc_max, lead_days, cap_dia)
    values (b, ciudad, '{"es":"Bizcocho dominicano","en":"Dominican cake"}', 4500, 'comida_preparada',
      '[{"es":"Vainilla","en":"Vanilla"},{"es":"Chocolate","en":"Chocolate"},{"es":"Tres leches","en":"Tres leches"}]', '[{"es":"Piña","en":"Pineapple"},{"es":"Guayaba","en":"Guava"},{"es":"Dulce de leche","en":"Dulce de leche"}]', 10, 60, 3, 2)
    returning id into p;
  insert into media (id, owner_kind, owner_id, url) values (f, 'item', 'pastel:' || p, '/paginas/food-dulces-decoracion-de-pasteles.9ab30599.webp') on conflict (id) do nothing;
  insert into medida_pastel_fotos (pastel_id, media_id) values (p, f) on conflict do nothing;
end $$;
commit;
