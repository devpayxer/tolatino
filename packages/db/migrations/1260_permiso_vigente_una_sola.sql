-- 1260 · 24 dic · Junta de dos carriles (Pendientes y Confianza): lo que los dos definen queda en una sola versión, la última.
--   · permiso_vigente: el cuerpo de la 0821, letra por letra (la licencia del negocio o, solo en las clases con persona_basta, la de una persona activa de su equipo). La 1235 traía el de antes.
--   · permiso_de_persona: el de la 0807 sin una condición que licencia_vale ya mira desde la 1239 (la de una autoridad local, con su fecha). La de licor se queda: aquí se pide que sea la
--     licencia vigente del negocio (alcohol_licencia_vigente, 0438), que dice más que «tiene su ficha».
--   · businesses_compa_mensajes_desde (1225): lo escrito antes tampoco pasa a El Compa cuando el negocio deja una subcategoría donde él no puede leer (0805), en cualquier categoría.
--   · licencia_para (0849): la verificada sin fecha a la que se le pasó su plazo (1235) tampoco está al día; antes esa cita se quedaba sin su aviso. Lo demás, letra por letra.
--   · Configuración › El Compa: la ayuda de compa_aviso_fijo_dias dice todos los negocios que reciben el aviso.
-- compatible: mismas firmas, mismas respuestas para la app anterior y ninguna columna nueva. Repetible.
-- Vuelta atrás: permiso_vigente con el cuerpo de la 1235, permiso_de_persona con el de la 0807 licencia_para con el de la 0849 y businesses_compa_mensajes_desde con el de la 1225.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- compatible: la misma firma; quita solo lo que licencia_vale ya contesta igual.
create or replace function permiso_de_persona(p_business text, p_class text, p_member uuid, p_at timestamptz default now(), p_state text default null) returns boolean language sql stable as $$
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
$$;

-- compatible: la misma firma y el cuerpo de la 0821.
create or replace function permiso_vigente(p_business text, p_class text, p_at timestamptz default now(), p_state text default null) returns boolean language sql stable as $$
  select permiso_de_persona(p_business, p_class, null::uuid, p_at, p_state)
      or (exists (select 1 from license_rules r where r.license_class = p_class and r.status = 'on' and r.persona_basta)
          and exists (select 1 from business_members m where m.business_id = p_business and m.status = 'active'
                         and exists (select 1 from licenses l where l.business_id = p_business and l.member_id = m.id and l.status = 'valid' and licencia_vale(l.id, p_at))
                         and permiso_de_persona(p_business, p_class, m.id, p_at, p_state)))
$$;

-- compatible: el mismo disparador; anota el momento en un caso más.
create or replace function businesses_compa_mensajes_desde() returns trigger language plpgsql as $$
begin
  if new.category_id is distinct from old.category_id
     or (old.category_id = 'NEG-PRO' and (cardinality(old.subcategory_ids) = 0 or not old.subcategory_ids <@ new.subcategory_ids) and new.subcategory_ids is distinct from old.subcategory_ids)
     or exists (select 1 from unnest(old.subcategory_ids) x (id) where x.id <> all (new.subcategory_ids) and not subcategoria_compa_lee(x.id)) then
    new.compa_mensajes_desde := now();
  end if;
  return new;
end $$;

-- compatible: misma firma y mismas respuestas posibles.
create or replace function licencia_para(p_business text, p_item bigint) returns text language sql stable as $$
  with n as (
    select t.license_need as clase from items i join service_templates t on t.id = i.template_id where i.id = p_item and i.business_id = p_business and t.control = 'permiso' and t.license_need is not null
    union
    select p.license_need from items i join subcategorias_piden_permiso p on p.subcategory_id = i.subcategory_id where i.id = p_item and i.business_id = p_business
       and not (i.created_at < p.control_at and (p.control_grace_until is null or now() < p.control_grace_until))),
  e as (select case when permiso_vigente(p_business, n.clase) then 'vale'
                    when exists (select 1 from licenses l join license_rules r on r.kind = l.kind and r.license_class = n.clase
                                  where l.business_id = p_business and l.member_id is null
                                    and (l.status = 'expired' or (l.status = 'valid' and not licencia_vale(l.id) and coalesce(l.expires_on, l.sin_fecha_hasta) < fecha_en_ciudad(l.city_id, now()))
                                         or (l.verified_at is not null and (l.status in ('revoked', 'not_found', 'withdrawn') or (l.status = 'review' and l.updated_at < now() - interval '3 days'))))) then 'vencida'
                    else 'falta' end as v from n)
  select case when bool_or(v = 'vencida') then 'vencida' when bool_or(v = 'falta') then 'falta' when bool_and(v = 'vale') then 'vale' end from e
$$;

update config_keys set help = '{"es":"En Doctores, Iglesias, Profesionales y los negocios con un servicio delicado, el primer mensaje de una persona a un negocio recibe un texto fijo con el 911 y el 988. Se manda otra vez si pasa estos días sin escribirle. El texto se cambia en Notificaciones › Plantillas.","en":"In Doctors, Churches, Professionals and businesses with a sensitive service, a person''s first message to a business gets a fixed text with 911 and 988. It goes out again if they go this many days without writing. The text is edited in Notifications › Templates."}'::jsonb
 where key = 'compa_aviso_fijo_dias';
commit;
