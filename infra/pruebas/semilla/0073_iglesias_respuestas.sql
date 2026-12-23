-- Semilla de pruebas · Iglesias, Ig-1 e Ig-4 · SOLO SANDBOX (regla 13). Las iglesias de ejemplo contestan «Lo que la gente pregunta», ponen sus días de ayuda y una
-- pone Nochebuena y Navidad. Iglesia Metodista Esperanza queda SIN contestar a propósito: su página dice «Pregúntales». Sin personas. Idempotente (solo donde no
-- hay nada puesto). Nada se borra. Si la base no dice que es de pruebas, no hace nada.
begin;
do $$
declare r record; y int;
begin
  if not exists (select 1 from platform_config where key = 'entorno' and value = '"pruebas"'::jsonb) then return; end if;
  -- Lo que ya decían en su página de ejemplo.
  update fe_settings s set answers = s.answers || '{"papeles":"no"}'::jsonb from businesses b where b.id = s.business_id and b.is_demo and s.sinid and not s.answers ? 'papeles';
  update fe_settings s set answers = v.a || s.answers from businesses b, (values
      ('parroquia-santa-maria', '{"papeles":"no","freq":"semana","miembro":"no","registro":"si","charla":"si","estatus":"no"}'::jsonb),
      ('iglesia-fuente-de-vida', '{"papeles":"id","freq":"mes","miembro":"no","ninos":"si","estatus":"no"}'::jsonb),
      ('despensa-manos-unidas', '{"papeles":"no","freq":"semana","miembro":"no","voluntarios":"si","estatus":"no"}'::jsonb),
      ('consejeria-familiar-shalom', '{"privado":"si","miembro":"no"}'::jsonb), ('linea-oracion-luz-del-valle', '{"visitas":"si"}'::jsonb), ('parroquia-san-gabriel', '{"charla":"si"}'::jsonb)) v (id, a)
    where b.id = v.id and s.business_id = b.id and b.is_demo;
  update fe_settings s set sched_checked_on = (now() at time zone 'America/New_York')::date from businesses b
    where b.id = s.business_id and b.is_demo and s.sched_checked_on is null and s.business_id <> 'iglesia-metodista-esperanza' and exists (select 1 from worship_times w where w.business_id = s.business_id and w.removed_at is null);
  insert into aid_times (business_id, city_id, what, dow, start_min, end_min)
    select b.id, b.city_id, 'despensa', v.dow, v.a, v.z from businesses b join (values ('parroquia-santa-maria', 6, 540, 720), ('iglesia-fuente-de-vida', 3, 960, 1080), ('iglesia-fuente-de-vida', 6, 540, 660)) v (id, dow, a, z) on v.id = b.id
     where b.is_demo on conflict do nothing;
  -- Nochebuena y Navidad que vienen, en Fuente de Vida: el 24 se suma un culto; el 25 no hay.
  y := extract(year from (now() at time zone 'America/New_York')::date)::int + case when to_char(now() at time zone 'America/New_York', 'MMDD') > '1224' then 1 else 0 end;
  insert into worship_dates (business_id, city_id, on_date, mode, start_min, end_min, label, lang, kind)
    select b.id, b.city_id, make_date(y, 12, v.d), v.m, v.a, v.z, v.l::jsonb, 'es', 'culto' from businesses b, (values (24, 'suma', 1200, 1290, '{"es":"Culto de Nochebuena","en":"Christmas Eve service"}'), (25, 'sin', null::int, null::int, '{"es":"Navidad","en":"Christmas"}')) v (d, m, a, z, l)
     where b.id = 'iglesia-fuente-de-vida' and b.is_demo on conflict do nothing;
  update fe_settings s set derived_on = null from businesses b where b.id = s.business_id and b.is_demo;
end $$;
commit;
