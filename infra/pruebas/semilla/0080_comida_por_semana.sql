-- Semilla de pruebas · Comida, C-10 · SOLO SANDBOX (regla 13). Enciende en una base de pruebas la comida por semana (comida.semana) y deja a Meal Prep by Yuli listo para probarla: su dueña de ejemplo, su cuenta de cobro
-- simulada y una oferta con el menú de sus dos primeras semanas, para que el fundador se apunte. (Negocio propio: Sabor Dominicano no cobra con tarjeta en la semilla y muchas pruebas cuentan con eso.)
-- El primer cobro cae pasado mañana a las 8 PM: es lo más pronto que deja la regla de avisar 24 horas antes. En producción nace apagado y se enciende por ciudad desde el Super Admin.
-- Si alguien del equipo ya tocó el interruptor (updated_by) o el negocio ya tiene o tuvo una oferta, no se mueve nada; cada vez que corre pone el menú de las dos semanas que siguen si nadie lo ha puesto. Idempotente.
-- Si la base no dice que es de pruebas, no hace nada.
begin;
do $$
declare b text := 'meal-prep-yuli'; u uuid; ciudad text; dueno uuid; p bigint; hoy date; s record;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  update feature_flags set enabled = true, scope = 'all', cities = '{}', updated_at = now() where key = 'comida.semana' and not enabled and updated_by is null;
  select city_id into ciudad from businesses where id = b and is_demo and status = 'active';
  if ciudad is null then return; end if;
  -- Su dueña: teléfono de ficción 555, como los demás de ejemplo.
  if not exists (select 1 from business_members where business_id = b and kind = 'owner' and status = 'active' and user_id is not null) then
    insert into users (phone, phone_verified_at, first_name, last_name, lang, home_city_id) values ('+15705550282', now(), 'Yuli', 'Ejemplo', 'es', 'hzl') on conflict (phone) do nothing;
    select id into u from users where phone = '+15705550282';
    insert into business_members (business_id, user_id, kind, display_name, phone, panel_access, status) values (b, u, 'owner', 'Yuli Ejemplo', '+15705550282', '{all}', 'active');
    update businesses set owner_user_id = u, updated_at = now() where id = b and owner_user_id is null;
  end if;
  select user_id into dueno from business_members where business_id = b and kind = 'owner' and status = 'active' order by id limit 1;
  if dueno is null then return; end if;
  if not exists (select 1 from semana_planes where business_id = b) then
    update businesses set modules_on = (select array(select distinct unnest(modules_on || array['menu', 'pedidos']::text[]))) where id = b;
    insert into delivery_settings (business_id, pickup, delivery, pay_card, pay_cash_pickup) values (b, true, false, true, true) on conflict (business_id) do nothing;
    insert into stripe_accounts (business_id, stripe_account_id, status, charges_enabled, payouts_enabled, requirements, bank_last4, simulated)
      values (b, 'acct_sim_' || b, 'enabled', true, true, '[]'::jsonb, '6789', true) on conflict (business_id) do nothing;
    hoy := (now() at time zone zona_ciudad(ciudad))::date;
    insert into semana_planes (business_id, city_id, tax_class, dias3_cents, dias5_cents, dias7_cents, recoge_dow, recoge_desde, recoge_hasta, corte_min, antes_dias, cupo)
      values (b, ciudad, 'comida_preparada', 3900, 6000, 7700, extract(dow from hoy + 3)::int, 720, 1020, 1200, 1, 25);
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
