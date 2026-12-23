-- Semilla de pruebas · Productos P-3 · SOLO SANDBOX (regla 13). Enciende mercados.puestos en una base de pruebas (como la 0073) y pone tres puestos con su lista en el
-- mercado de agricultores de ejemplo que ya existe. Sin personas: los lleva el mercado. Idempotente (cada puesto, una vez, por su nombre). Nada se borra. Si la base
-- no dice que es de pruebas, no hace nada.
begin;
do $$
declare b text := 'mercado-agricultores-hzl'; ciudad text; r record; x record; p bigint;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  update feature_flags set enabled = true, updated_at = now() where key = 'mercados.puestos' and not enabled and updated_by is null;
  select city_id into ciudad from businesses where id = b;
  if ciudad is null or not es_mercado_agricultores(b) then return; end if;
  insert into puestos_ajustes (business_id, city_id, pagos, snap, programas_at) values (b, ciudad, '{efectivo}', true, current_date) on conflict (business_id) do nothing;
  for r in select * from (values
    ('Finca Los Pinos', 'Puesto 4', '{"es":"Verduras y hierbas de temporada","en":"Seasonal vegetables and herbs"}'::jsonb, '{efectivo,zelle}'::text[],
      '[{"es":"Tomate de la finca","en":"Farm tomatoes","des":"unas 2 lb","den":"about 2 lb","por":"canasta","c":600,"t":20},{"es":"Cilantro","en":"Cilantro","des":"","den":"","por":"manojo","c":150,"t":null},{"es":"Maíz dulce","en":"Sweet corn","des":"","den":"","por":"docena","c":700,"t":12}]'::jsonb),
    ('Miel de la Montaña', 'Puesto 7', '{"es":"Miel cruda y cera","en":"Raw honey and beeswax"}'::jsonb, '{efectivo,tarjeta}'::text[],
      '[{"es":"Miel cruda","en":"Raw honey","des":"frasco de 1 lb","den":"1 lb jar","por":"frasco","c":1200,"t":15}]'::jsonb),
    ('Huevos y Quesos Rivera', 'Puesto 11', '{"es":"Huevos de campo y queso fresco","en":"Farm eggs and fresh cheese"}'::jsonb, '{efectivo}'::text[],
      '[{"es":"Huevos de campo","en":"Farm eggs","des":"","den":"","por":"docena","c":550,"t":30},{"es":"Queso fresco","en":"Fresh cheese","des":"unas 0.5 lb","den":"about 0.5 lb","por":"unidad","c":800,"t":10}]'::jsonb)
  ) v (nombre, lugar, vende, pagos, lista)
  loop
    if exists (select 1 from mercado_puestos where business_id = b and nombre = r.nombre) then continue; end if;
    insert into mercado_puestos (business_id, city_id, nombre, lugar, vende, pagos) values (b, ciudad, r.nombre, r.lugar, r.vende, r.pagos) returning id into p;
    for x in select e, i from jsonb_array_elements(r.lista) with ordinality t(e, i) loop
      insert into puesto_productos (puesto_id, business_id, city_id, nombre, detalle, por, price_cents, tope, hasta, sort)
        values (p, b, ciudad, jsonb_build_object('es', x.e->>'es', 'en', x.e->>'en'), jsonb_build_object('es', x.e->>'des', 'en', x.e->>'den'), x.e->>'por', (x.e->>'c')::int, (x.e->>'t')::smallint, current_date + 7, x.i);
    end loop;
  end loop;
end $$;
commit;
