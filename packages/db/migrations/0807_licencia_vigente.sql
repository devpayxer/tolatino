-- Seguridad · S-36 · Pieza C (23 dic): UNA sola cuenta de «licencia vigente». Hasta hoy cada lector miraba solo status = 'valid', y ese sello no cambia solo al vencer
-- (lo decide una persona): una licencia con la fecha pasada seguía abriendo la puerta. Desde aquí:
--   · licencia_vale(licencia, momento): una licencia concreta, en un momento (el de la cita, no el de hoy, cuando se reserva para otro día).
--   · permiso_vigente(negocio, clase, momento, estado): el permiso del NEGOCIO para una clase de trámite. Misma firma y mismo sentido; por dentro, la misma cuenta.
--   · permiso_de_persona(negocio, clase, persona, momento, estado): el del negocio O el de esa persona concreta del equipo (quien firma el anuncio, quien atiende la cita).
--     Nunca «alguien del equipo»: sin persona, cuenta solo el del negocio.
-- La cuenta: sello 'valid' puesto por el equipo y fecha sin pasar en la ciudad de la licencia; el día del vencimiento todavía vale. Sin fecha vale; para un PERMISO, no si lo da una
-- autoridad local (license_kinds.local_issuer), que siempre la lleva. El licor pide para vender su ficha (alcohol_licencia_vigente, 0438). next_review no cuenta: es cuándo la mira el equipo.
-- Lo ya reservado o pagado no se toca aquí: esto solo contesta sí o no. Solo funciones y un índice pequeño en licenses. Vuelta atrás: los cuerpos de la 0690 y la 0438.
-- compatible: mismas firmas y mismos tipos de respuesta; la app anterior solo las lee (no escribe nada distinto) y como mucho deja de ofrecer lo que pide una licencia que no vale
begin;
set local lock_timeout = '5s';

-- El estado donde está el negocio, en un solo sitio. Se crea solo si no existe: la 0782 la define con el estado de su propia dirección, y vale en cualquier orden (si ya está, esta no la
-- pisa; si llega después, la reemplaza con la misma firma).
do $x$ begin
  if to_regprocedure('estado_negocio(text)') is null then
    execute $f$create function estado_negocio(p_business text) returns text language sql stable as $$
      select c.state from businesses b join cities c on c.id = b.city_id where b.id = p_business
    $$ $f$;
    execute $f$comment on function estado_negocio(text) is 'El estado (PA, NJ…) donde está el negocio: el que cuenta para sus licencias.'$f$;
  end if;
end $x$;

-- Si una licencia vale: la única cuenta es la de la 1234 (Confianza), con su cuerpo tal cual. Se crea solo si no existe; si la 1234 llega después, la reemplaza con la misma firma.
do $x$ begin
  if to_regprocedure('licencia_vale(bigint, timestamptz)') is null then
    execute $f$create or replace function licencia_vale(p_licencia bigint, p_at timestamptz default now()) returns boolean language sql stable as $$
  select exists (
    select 1 from licenses l left join alcohol_licenses al on al.license_id = l.id
     where l.id = p_licencia and l.status = 'valid'
       and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(l.city_id, p_at))
       and (al.license_id is null or (al.verified_at is not null and al.expires_on >= fecha_en_ciudad(al.city_id, p_at))))
$$ $f$;
  end if;
end $x$;

-- Un permiso pide además lo que esa cuenta no mira: el de una autoridad local no vale sin su fecha, y el de licor es el de su ficha verificada (alcohol_licencia_vigente).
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
             and (k.alcohol or l.expires_on is not null or not k.local_issuer)
             and (not k.alcohol or l.id = alcohol_licencia_vigente(p_business, p_at))
             and licencia_vale(l.id, p_at)))
$$;
comment on function permiso_de_persona(text, text, uuid, timestamptz, text) is 'Si el negocio, o esa persona concreta de su equipo, tiene vigente el permiso de una clase de trámite en ese momento. Sin persona: solo el del negocio.';

create or replace function permiso_vigente(p_business text, p_class text, p_at timestamptz default now(), p_state text default null) returns boolean language sql stable as $$
  select permiso_de_persona(p_business, p_class, null::uuid, p_at, p_state)
$$;

-- El derivado (sello y filtro «con licencia») cuenta lo mismo. El barrido (lib/licencias.ts, barrerLicencias) lo pone al día cuando una vence.
create or replace function licencias_refrescar(bid text) returns void language sql as $$
  update business_stats_cache s set lic_valid = coalesce((select array_agg(l.kind order by l.sort) from licenses l where l.business_id = bid and l.status = 'valid' and licencia_vale(l.id)), '{}'), updated_at = now()
   where s.business_id = bid;
  update businesses b set filter_values = case
      when exists (select 1 from licenses l where l.business_id = bid and l.status = 'valid' and licencia_vale(l.id) and (b.category_id = 'NEG-PRO' or l.kind = 'pa_dhs_childcare'))
        then (case when 'lic' = any(b.filter_values) then b.filter_values else b.filter_values || 'lic'::text end)
      else array_remove(b.filter_values, 'lic') end
   where b.id = bid and b.category_id in ('NEG-PRO', 'NEG-NINOS');
  select alcohol_ok_refrescar(bid);
$$;

-- Profesionales: un servicio escrito a mano sin decir de qué subcategoría es pide la licencia en cuanto ALGUNA de las subcategorías del negocio la pide (en las demás categorías, cuando
-- la piden todas, como hasta hoy). Con su subcategoría puesta manda la suya. Cuerpos de la 0533, la 0537 y la 0570; cambia solo esa condición. Lo publicado antes conserva su plazo (control_grace_until).
create or replace function negocios_en_permiso() returns text[] language plpgsql stable as $$
declare s text[] := subcategorias_en_permiso();
begin
  if s = '{}' then return '{}'; end if;
  return coalesce((select array_agg(b.id) from businesses b where b.subcategory_ids && s and (b.category_id = 'NEG-PRO' or b.subcategory_ids <@ s)), '{}');
end $$;

-- La de un solo negocio (perfil_fuerza y el panel) dice lo mismo que la lista.
create or replace function negocio_en_permiso(p_business text) returns boolean language plpgsql stable as $$
declare s text[] := subcategorias_en_permiso();
begin return exists (select 1 from businesses b where b.id = p_business and b.subcategory_ids && s and (b.category_id = 'NEG-PRO' or b.subcategory_ids <@ s)); end $$;

create or replace function articulo_permitido(p_business text, p_template bigint, p_subcategory text, p_created timestamptz, p_state text default null) returns boolean language plpgsql stable as $$
begin
  return
    not exists (select 1 from service_templates t where t.id = p_template
                   and case t.control when 'permiso' then not permiso_vigente(p_business, t.license_need, now(), p_state) when 'abogado' then t.status = 'off' else false end)
    and not exists (select 1 from subcategorias_controladas p
                     where case when p_subcategory is not null then p.subcategory_id = p_subcategory
                                else exists (select 1 from businesses b where b.id = p_business and p.subcategory_id = any(b.subcategory_ids)
                                                and (b.category_id = 'NEG-PRO'
                                                     or not exists (select 1 from unnest(b.subcategory_ids) u(id) where not exists (select 1 from subcategorias_controladas q where q.subcategory_id = u.id)))) end
                       and not (p_state is null and coalesce(p_created < p.control_at, false) and (p.control_grace_until is null or now() < p.control_grace_until))
                       and (p.control = 'abogado' or not permiso_vigente(p_business, p.license_need, now(), p_state)));
end $$;

-- Lo que va a la dirección del cliente: «en otro estado» se mide contra el estado del negocio, no el de su ciudad. El cuerpo de la 0533 con ese solo cambio.
create or replace function articulo_en_estado(p_item bigint, p_state text) returns boolean language plpgsql stable as $$
begin
  return not exists (select 1 from items i join businesses b on b.id = i.business_id join cities c on c.id = b.city_id
                      where i.id = p_item and estado_negocio(b.id) is distinct from p_state
                        and (i.template_id = any (plantillas_con_control()) or cardinality(subcategorias_en_permiso()) > 0)
                        and not articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at, coalesce(p_state, '--')));
end $$;

-- Analítica cuenta las vigentes con licencia_vale(): de la constancia de alcohol, el rol de lectura ve solo las columnas que esa cuenta usa (nada de una persona).
grant select (license_id, city_id, verified_at, expires_on) on alcohol_licenses to tolatino_lectura;

-- Las que vencen, para el barrido (sin leer la tabla entera).
create index if not exists licenses_expira_idx on licenses (expires_on) where status = 'valid' and expires_on is not null;

commit;
