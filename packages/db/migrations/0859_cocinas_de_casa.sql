-- 24 dic (docs/diseno/plan/comida-en-casa.md; permisos) · El permiso de comida casera lo pide también lo que DECLARA el negocio («Cocino en mi casa», businesses.works_from_home), no solo su
-- especialidad (subcategory_controls, 0570). Lo decide articulo_permitido, el mismo sitio de siempre: ficha, Buscar, pedido, combos y novedades dicen lo mismo.
-- La fecha es la de la especialidad: control_at se pone al encender Comida (0570), y en producción eso pasa después de esta regla; nadie pierde lo que ya vendía.
-- compatible: la app anterior llama a las mismas dos funciones, con la misma firma y la misma respuesta (sí o no); solo dicen que no a más artículos. Vuelta atrás: los cuerpos de la 0570 y la 0592.
-- Se puede correr dos veces. Guardián controlEnTodoLector; prueba c6-casa-base.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- Desde cuándo se pide y hasta cuándo sigue lo ya publicado: lo de las especialidades que ya piden este permiso. Con la lista de Comida apagada, o si el equipo se lo quita a todas, no hay fila.
create or replace function cocina_de_casa_control() returns table (desde timestamptz, plazo timestamptz) language sql stable as $$
  select min(p.control_at), min(coalesce(p.control_grace_until, 'infinity')) from subcategorias_piden_permiso p
   join subcategories s on s.id = p.subcategory_id
   where p.license_need = 'licencia_alimentos_casa' and s.category_id = 'NEG-FOOD' having count(*) > 0
$$;
-- Los negocios de Comida que declaran que cocinan en su casa, leídos una vez por consulta (CONTROL_OK). En plpgsql, como las otras listas, para que cada conexión guarde su plan.
create or replace function cocinas_de_casa() returns text[] language plpgsql stable as $$
begin
  if not exists (select 1 from cocina_de_casa_control()) then return '{}'; end if;
  return coalesce((select array_agg(b.id) from businesses b where b.category_id = 'NEG-FOOD' and b.works_from_home), '{}');
end $$;

-- El cuerpo es el de la 0570 con la última condición.
create or replace function articulo_permitido(p_business text, p_template bigint, p_subcategory text, p_created timestamptz, p_state text default null) returns boolean language plpgsql stable as $$
begin
  return
    -- La plantilla: permiso = la licencia vigente del negocio; abogado = encendida (un apagado normal no oculta lo que un negocio ya creó).
    not exists (select 1 from service_templates t where t.id = p_template
                   and case t.control when 'permiso' then not permiso_vigente(p_business, t.license_need, now(), p_state) when 'abogado' then t.status = 'off' else false end)
    -- La subcategoría: la suya o, sin subcategoría y con TODAS las del negocio con control, las del negocio. Lo publicado antes del control sigue mientras dure su plazo.
    and not exists (select 1 from subcategorias_controladas p
                     where case when p_subcategory is not null then p.subcategory_id = p_subcategory
                                else exists (select 1 from businesses b where b.id = p_business and p.subcategory_id = any(b.subcategory_ids)
                                                and not exists (select 1 from unnest(b.subcategory_ids) u(id) where not exists (select 1 from subcategorias_controladas q where q.subcategory_id = u.id))) end
                       and not (p_state is null and coalesce(p_created < p.control_at, false) and (p.control_grace_until is null or now() < p.control_grace_until))
                       and (p.control = 'abogado' or not permiso_vigente(p_business, p.license_need, now(), p_state)))
    -- 24 dic · La cocina: quien declara que cocina en su casa necesita el permiso de comida casera para todo lo que vende, además de lo de arriba. La misma fecha y el mismo plazo que la
    -- especialidad que ya lo pide (la primera que lo pidió y el plazo más corto).
    and not exists (select 1 from businesses b cross join lateral cocina_de_casa_control() k
                     where b.id = p_business and b.category_id = 'NEG-FOOD' and b.works_from_home
                       and not (p_state is null and coalesce(p_created < k.desde, false) and now() < k.plazo)
                       and not permiso_vigente(p_business, 'licencia_alimentos_casa', now(), p_state));
end $$;

-- La fuerza del perfil cuenta lo mismo que se ve. El cuerpo es el de la 0592 con esa condición.
create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null))
                        or (exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                            and exists (select 1 from categories k where k.id = b.category_id and k.counts_loose_rows))
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
                              and ((coalesce(i.svc_kind, '') <> 'plan' or (coalesce(i.svc_attrs->>'fr', 'mes') = 'mes' and not exists (select 1 from service_templates tp where tp.id = i.template_id and tp.plan_cada <> 'mes'))) or i.svc_attrs->>'fr' = 'temp')
                              and (((i.template_id is null or i.template_id <> all ((select plantillas_con_control())::bigint[])) and case when i.subcategory_id is not null then i.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or not (select negocio_en_permiso(b.id)) end and i.business_id <> all ((select cocinas_de_casa())::text[])) or articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at))
                              and not (i.price_cents <= 0 and (i.subcategory_id is not null or i.template_id is not null) and not (coalesce(i.svc_kind, '') = 'diag' and coalesce((i.svc_attrs->>'alt')::int, 0) > 0) and not i.is_free))
                      else jsonb_array_length(coalesce(case when jsonb_typeof(b.category_attrs->'items') = 'array' then b.category_attrs->'items' end, '[]'::jsonb)) end) >= 3 then 12 else 0 end
    + case when (select count(*) from media m where m.owner_kind = 'business' and m.owner_id = b.id and m.status = 'visible') >= 5 then 10 else 0 end
    + case when coalesce(b.about->>'es', '') <> '' then 8 else 0 end
    + case when b.logo_url is not null then 4 else 0 end
    + case when coalesce(s.verified, false) then 6 else 0 end
    + case when coalesce(u.email_verified, false) then 4 else 0 end
    + case when coalesce(s.plan, 'free') <> 'pro' or exists (select 1 from faqs f where f.business_id = b.id) then 4 else 0 end
    + 6  -- reseñas críticas respondidas (no hay reseñas todavía: se cumple)
    + case when b.operation = 'casa' or exists (select 1 from business_members m where m.business_id = b.id and m.status = 'active' and m.kind <> 'owner') then 4 else 0 end
    + case when exists (select 1 from business_hours h where h.business_id = b.id and h.module = '' and h.open and jsonb_array_length(h.ranges) > 0) then 8 else 0 end
    + case when coalesce(b.about->>'es', '') <> '' and cardinality(b.amenities) > 0 then 4 else 0 end)::smallint
  from businesses b left join business_stats_cache s on s.business_id = b.id left join users u on u.id = b.owner_user_id
  where b.id = bid
$$;

commit;
