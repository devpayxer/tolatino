-- Semilla de pruebas · Iglesias, Ig-7 · SOLO SANDBOX (regla 13). Personas inventadas: un aviso publicado de Funeraria La Paz (con velorio, misa y entierro), uno de una menor
-- (solo su nombre) y un borrador. Funeraria La Paz recibe una licencia de funeraria de ejemplo si no tiene. NO enciende el interruptor iglesias_velorio: hasta que se encienda,
-- nada de esto se ve. Los avisos se cierran solos 30 días después. Idempotente: si ya hubo uno de la semilla, no vuelve a crear. Si la base no es de pruebas, no hace nada.
begin;
do $$
declare b text := 'funeraria-la-paz'; ciu text; hoy date; quien uuid; a uuid; z text;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  select city_id, owner_user_id into ciu, quien from businesses where id = b and is_demo and category_id = 'NEG-FE';
  if ciu is null then return; end if;
  if not exists (select 1 from licenses where business_id = b and kind = 'pa_funeraria' and status <> 'withdrawn') then
    insert into licenses (business_id, city_id, kind, title, number, status, state, source, checked_at, expires_on)
      values (b, ciu, 'pa_funeraria', '{"es":"Licencia de funeraria","en":"Funeral home license"}', 'FD-DEMO-01', 'valid', 'PA', 'semilla', now(), current_date + 365);
  end if;
  if exists (select 1 from wake_notices where business_id = b) then return; end if;
  quien := coalesce(quien, (select user_id from business_members where business_id = b and user_id is not null and status = 'active' order by id limit 1), (select user_id from staff_members where status = 'active' order by user_id limit 1));
  if quien is null then return; end if;
  hoy := fecha_en_ciudad(ciu, now());
  select id into z from zones where city_id = ciu order by sort, id limit 1;
  perform set_config('tl.velorio', '1', true); -- la semilla escribe con el interruptor apagado
  insert into wake_notices (business_id, city_id, first_name, last_name, closes_on) values (b, ciu, 'Amparo', 'Ejemplo Rosales', hoy) returning id into a;
  insert into wake_consents (notice_id, business_id, relative_name, relation, given_on, noted_by) values (a, b, 'Julia Ejemplo Rosales', 'hijo', hoy, quien);
  insert into wake_services (notice_id, business_id, city_id, kind, day, at, place, public_kind, address) values
    (a, b, ciu, 'velatorio', hoy + 6, '17:00', 'negocio', null, null), (a, b, ciu, 'misa', hoy + 7, '10:00', 'publico', 'iglesia', '100 Example St, Hazleton'), (a, b, ciu, 'entierro', hoy + 7, '12:00', 'publico', 'cementerio', '200 Example Rd, Hazleton');
  update wake_notices set status = 'published' where id = a;
  insert into wake_notices (business_id, city_id, is_minor, first_name, closes_on) values (b, ciu, true, 'Lucerito', hoy) returning id into a;
  insert into wake_consents (notice_id, business_id, relative_name, relation, given_on, noted_by) values (a, b, 'Pedro Ejemplo', 'padre', hoy, quien);
  insert into wake_services (notice_id, business_id, city_id, kind, day, at, place, zone_id) select a, b, ciu, 'rosario', hoy + 5, '19:00', 'casa', z where z is not null;
  if z is not null then update wake_notices set status = 'published' where id = a; end if;
  insert into wake_notices (business_id, city_id, first_name, last_name, closes_on) values (b, ciu, 'Ernesto', 'Ejemplo Duarte', hoy);
  perform set_config('tl.velorio', '', true);
end $$;
commit;
