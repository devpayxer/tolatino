-- 1379 · 25 dic · La misma regla de licencias, más rápida: con 2,000 negocios con control, la lista pasa de 2.1 s a 0.6 s (y de 3.3 a 0.7 si la mitad tiene su licencia).
--   · Lo que pesaba no era buscar en las tablas (cada negocio se encuentra por su índice): una función «language sql» con consultas dentro prepara su plan otra vez en cada llamada, y
--     permiso_de_persona, licencia_vale y estado_negocio se llaman una o varias veces por negocio. Como plpgsql, el plan se guarda la primera vez y vale para todos los demás.
--   · permiso_de_persona: el cuerpo de la 1260, letra por letra. licencia_vale: el de la 1239. estado_negocio: el de la 1341. Solo cambia el envoltorio: «begin return (…); end».
--   · Antes de tocar nada comprueba que las tres tienen ese cuerpo: si otra migración les cambió la regla, se para y lo dice, en vez de deshacerla.
--   · permiso_vigente se queda como está: llama a la primera, y guardarla también no ganaba nada.
--   · Que el cuerpo es el mismo y que las tres guardan su plan lo mira el guardián licenciaVigente; el tiempo, la prueba especialidades-a-la-vista.
-- compatible: mismas firmas y mismas respuestas; ni tablas ni columnas; el dueño y los permisos de ejecución se quedan. Repetible.
-- Vuelta atrás: las tres con el cuerpo que ya traían la 1260, la 1239 y la 1341.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- El cuerpo de partida, sin mirar espacios, con el envoltorio de antes o con el de aquí (repetible).
do $$ declare x record; hay text; begin
  for x in select * from (values
      ('estado_negocio(text)', 'bf71a63d3f89afdb806ac031c00321fd', '1341'),
      ('licencia_vale(bigint,timestamptz)', '641f82bd4d50aee608d854d3642202b0', '1239'),
      ('permiso_de_persona(text,text,uuid,timestamptz,text)', '25323b537384baacebe3fc452384c68b', '1260')) v(f, huella, de) loop
    select regexp_replace(btrim(regexp_replace(p.prosrc, '\s+', ' ', 'g')), '^begin return \( (.*) \); end$', '\1') into hay from pg_proc p where p.oid = to_regprocedure(x.f);
    if md5(coalesce(hay, '')) <> x.huella then raise exception '1379: % no tiene el cuerpo de la % (otra migración le cambió la regla): esta la desharía. Rehazla con el cuerpo de ahora', x.f, x.de; end if;
  end loop;
end $$;

-- compatible: la misma firma y el mismo cuerpo.
create or replace function estado_negocio(p_business text) returns text language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as $$
begin return (
  select coalesce(b.state, c.state) from businesses b join cities c on c.id = b.city_id where b.id = p_business
); end $$;

-- compatible: la misma firma y el mismo cuerpo.
create or replace function licencia_vale(p_licencia bigint, p_at timestamptz default now()) returns boolean language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as $$
begin return (
  select exists (
    select 1 from licenses l left join license_kinds k on k.key = l.kind left join alcohol_licenses al on al.license_id = l.id
     where l.id = p_licencia and l.status = 'valid'
       and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at))
       and (l.expires_on is not null or al.license_id is not null or k.no_vence or l.sin_fecha_hasta >= fecha_en_ciudad(l.city_id, p_at))
       and (al.license_id is null or (al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at)))
       and (k.alcohol is not true or al.license_id is not null)
       and (k.local_issuer is not true or k.alcohol or l.expires_on is not null))
); end $$;

-- compatible: la misma firma y el mismo cuerpo.
create or replace function permiso_de_persona(p_business text, p_class text, p_member uuid, p_at timestamptz default now(), p_state text default null) returns boolean language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_generic_plan as $$
begin return (
  select exists (select 1 from businesses b where b.id = p_business)
     and not exists (
       select 1 from unnest(array[estado_negocio(p_business), coalesce(p_state, estado_negocio(p_business))]) s(state)
        where not exists (
          select 1
            from license_rules r
            join licenses l on l.business_id = p_business and l.kind = r.kind and l.status = 'valid'
             and (l.member_id is null
                  or (l.member_id = p_member and exists (select 1 from business_members m where m.id = l.member_id and m.business_id = p_business and m.status = 'active')))
            join cities lc on lc.id = l.city_id
            join license_kinds k on k.key = l.kind
           where r.license_class = p_class and r.status = 'on'
             and r.scope = case when exists (select 1 from license_rules x where x.license_class = p_class and x.scope = s.state) then s.state else 'US' end
             and ((r.scope = 'US' and not k.local_issuer) or coalesce(l.state, lc.state) = s.state)
             and (p_class <> 'licor' or k.alcohol)
             and (not k.alcohol or l.id = alcohol_licencia_vigente(p_business, p_at))
             and licencia_vale(l.id, p_at)))
); end $$;

commit;
