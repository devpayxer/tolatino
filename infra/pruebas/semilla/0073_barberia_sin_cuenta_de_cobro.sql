-- Semilla de pruebas · Cobros para todos (decisión IV) · SOLO SANDBOX (regla 13). Belleza era la única familia que cobra en la app sin un negocio de ejemplo
-- con citas y SIN cuenta de cobro: por eso no se vio que no podía conectarla. Fade Factory queda con citas, dos servicios y un depósito de $10 en espera.
-- Las demás familias ya tienen el suyo (Ramón mecánico, Santana Calentadores, Sonido Pérez, Taxi Latino, Club Caliente, Código Latino, Natación Delfines,
-- Softbol Dominicano, Joyería Oro Fino, Frutas El Conuco): la prueba cobros-para-todos comprueba que sigan sin cuenta. Sin personas con sesión. Idempotente.
begin;
do $$
declare b text := 'fade-factory'; s bigint; m uuid; i1 bigint; i2 bigint;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  if not exists (select 1 from businesses where id = b and is_demo) or exists (select 1 from items where business_id = b and module = 'svc') then return; end if;
  update businesses set modules_on = array['svc', 'citas', 'staff']::text[], svc_model = 'emp' where id = b;
  insert into business_members (business_id, kind, display_name, role, status, show_on_page, since_year, sort, same_as_business_hours)
    values (b, 'staff', 'Rubén Castillo', '{"es":"Barbero","en":"Barber"}'::jsonb, 'active', true, 2020, 0, true) returning id into m;
  insert into booking_policies (business_id, deposit_cents, cancel_free_h) values (b, 1000, 4) on conflict (business_id) do update set deposit_cents = 1000;
  insert into item_sections (business_id, module, name, sort) values (b, 'svc', '{"es":"Cortes","en":"Cuts"}', 0) returning id into s;
  insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, buffer_min, sort)
    values (b, 'svc', s, '{"es":"Fade","en":"Fade"}', '{"es":"Low, mid o high, con navaja","en":"Low, mid or high, with razor"}', 2500, 40, 5, 0) returning id into i1;
  insert into items (business_id, module, section_id, name, descr, price_cents, duration_min, buffer_min, sort)
    values (b, 'svc', s, '{"es":"Corte + barba","en":"Cut + beard"}', '{"es":"Con toalla caliente","en":"With a hot towel"}', 3500, 55, 5, 1) returning id into i2;
  insert into staff_services (member_id, item_id, price_cents) values (m, i1, null), (m, i2, null);
end $$;
commit;
