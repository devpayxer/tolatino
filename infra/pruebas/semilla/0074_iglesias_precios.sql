-- Semilla de pruebas · Iglesias, Ig-2 · SOLO SANDBOX (regla 13). Funeraria La Paz pone su lista de precios con fecha, dos piezas sueltas y sus países de repatriación;
-- Cremación y Memorial del Valle queda SIN lista a propósito: su página dice «Pregunta el precio». Sin personas. Idempotente. Si la base no dice que es de
-- pruebas, no hace nada.
begin;
do $$
declare b text := 'funeraria-la-paz'; s bigint;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  if not exists (select 1 from businesses where id = b and is_demo and category_id = 'NEG-FE') then return; end if;
  select id into s from item_sections where business_id = b and module = 'svc' and removed_at is null order by sort, id limit 1;
  if s is null then return; end if;
  insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, svc_kind, svc_attrs, deposit_cents, sort)
    select b, 'svc', s, v.n::jsonb, v.d::jsonb, v.c, 30, 'fijo', '{"fe":"pieza"}'::jsonb, 0, v.o from (values
      ('{"es":"Urna de madera","en":"Wooden urn"}', '{"es":"También puedes traer una comprada en otro lugar.","en":"You may also bring one bought elsewhere."}', 18000, 20),
      ('{"es":"Copia del certificado de defunción","en":"Death certificate copy"}', '{"es":"Cada copia certificada.","en":"Each certified copy."}', 2000, 21)) v (n, d, c, o)
     where not exists (select 1 from items i where i.business_id = b and i.name->>'es' = v.n::jsonb->>'es');
  update fe_settings set prices_on = (now() at time zone 'America/New_York')::date where business_id = b and prices_on is null;
  update fe_settings set rep_countries = '[{"p":"DO","a":5,"b":7},{"p":"PR","a":3,"b":5}]'::jsonb, derived_on = null where business_id = b and rep_countries = '[]'::jsonb;
end $$;
commit;
