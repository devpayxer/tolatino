-- Semilla de pruebas · Comida, C-10 · SOLO SANDBOX (regla 13). Enciende en una base de pruebas la comida por semana (comida.semana) y pone una oferta en Sabor Dominicano con el menú de sus dos primeras semanas, para que el
-- fundador se apunte. El primer cobro cae pasado mañana a las 8 PM: es lo más pronto que deja la regla de avisar 24 horas antes. En producción nace apagado y se enciende por ciudad desde el Super Admin.
-- Si alguien del equipo ya tocó el interruptor (updated_by) o el negocio ya tiene o tuvo una oferta, no se mueve nada; cada vez que corre pone el menú de las dos semanas que siguen si nadie lo ha puesto. Idempotente.
-- Si la base no dice que es de pruebas, no hace nada.
begin;
do $$
declare b text := 'sabor-dominicano'; ciudad text; dueno uuid; p bigint; hoy date; s record;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  update feature_flags set enabled = true, scope = 'all', cities = '{}', updated_at = now() where key = 'comida.semana' and not enabled and updated_by is null;
  select city_id into ciudad from businesses where id = b;
  select user_id into dueno from business_members where business_id = b and kind = 'owner' and status = 'active' order by id limit 1;
  if ciudad is null or dueno is null then return; end if;
  if not exists (select 1 from semana_planes where business_id = b) then
    hoy := (now() at time zone zona_ciudad(ciudad))::date;
    insert into semana_planes (business_id, city_id, tax_class, dias3_cents, dias5_cents, dias7_cents, recoge_dow, recoge_desde, recoge_hasta, corte_min, antes_dias, cupo)
      values (b, ciudad, 'comida_preparada', 3900, 6000, 7700, extract(dow from hoy + 3)::int, 720, 1020, 1200, 1, 25);
    -- Se cobra con tarjeta: sin esto la oferta no sale en su página. Ya tiene su cuenta de cobro simulada. Solo al ponerla: si después el fundador lo apaga, queda apagado.
    update delivery_settings set pay_card = true where business_id = b and not pay_card;
  end if;
  select id into p from semana_planes where business_id = b and retirado_at is null;
  if p is null then return; end if;
  perform semana_abrir(p);
  for s in select w.id from (select q.id, q.estado, q.recoge_on from semanas q where q.plan_id = p and q.estado in ('borrador', 'publicada') and q.corte > now() + interval '25 hours' order by q.recoge_on limit 2) w where w.estado = 'borrador' and not exists (select 1 from semana_platos x where x.semana_id = w.id) order by w.recoge_on loop
    insert into media (id, owner_kind, owner_id, url)
      select md5('semilla:semana:' || s.id || ':' || f.n)::uuid, 'item', 'semana:' || b, f.u from (values (1, '/paginas/food-pais-dominicana.2f81ffe8.webp'), (2, '/paginas/food-platos-pollo-asado.25f34c61.webp'), (3, '/paginas/food-platos-mariscos.19aacf89.webp'), (4, '/paginas/food-platos-vegetariana-y-vegana.1998dbc7.webp')) f(n, u) on conflict (id) do nothing;
    insert into semana_platos (semana_id, city_id, nombre, descr, foto, alergenos, coc, sort) values
      (s.id, ciudad, '{"es":"Res guisada con moro","en":"Beef stew with moro rice"}', '{"es":"Con ensalada","en":"With salad"}', md5('semilla:semana:' || s.id || ':1')::uuid, null, 2, 1),
      (s.id, ciudad, '{"es":"Pollo al horno","en":"Baked chicken"}', '{"es":"Con arroz blanco y habichuelas","en":"With white rice and beans"}', md5('semilla:semana:' || s.id || ':2')::uuid, null, 2, 2),
      (s.id, ciudad, '{"es":"Pescado al coco","en":"Coconut fish"}', '{"es":"Con tostones","en":"With tostones"}', md5('semilla:semana:' || s.id || ':3')::uuid, array['pescado'], 1, 3),
      (s.id, ciudad, '{"es":"Bowl de vegetales","en":"Veggie bowl"}', '{"es":"Quinoa, aguacate y maíz","en":"Quinoa, avocado and corn"}', md5('semilla:semana:' || s.id || ':4')::uuid, null, 2, 4);
    update semanas set estado = 'publicada', publicada_por = dueno where id = s.id;
  end loop;
end $$;
commit;
