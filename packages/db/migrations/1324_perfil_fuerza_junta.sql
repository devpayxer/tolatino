-- 1324 · 24 dic · perfil_fuerza la definían dos carriles: las cocinas de casa (0859) y «Pregunta el precio» de Doctores (1079). Al aplicarse por número, la 1079 contaba para la fuerza
--   del perfil los platos de una cocina de casa sin su permiso, que su página no saca. Aquí van las dos condiciones; quien la cambie, parte de aquí.
-- compatible: misma firma y misma forma de respuesta. Vuelta atrás: la función de la 1079. Repetible.
begin;
set local lock_timeout = '5s';

create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null))
                        or (exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                            and exists (select 1 from categories k where k.id = b.category_id and k.counts_loose_rows))
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
                              and ((coalesce(i.svc_kind, '') <> 'plan' or (coalesce(i.svc_attrs->>'fr', 'mes') = 'mes' and not exists (select 1 from service_templates tp where tp.id = i.template_id and tp.plan_cada <> 'mes'))) or i.svc_attrs->>'fr' = 'temp')
                              and (((i.template_id is null or i.template_id <> all ((select plantillas_con_control())::bigint[])) and case when i.subcategory_id is not null then i.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or not (select negocio_en_permiso(b.id)) end and i.business_id <> all ((select cocinas_de_casa())::text[])) or articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at))
                              and not (i.price_cents <= 0 and (i.subcategory_id is not null or i.template_id is not null) and not (coalesce(i.svc_kind, '') = 'diag' and coalesce((i.svc_attrs->>'alt')::int, 0) > 0) and not i.is_free and not ((coalesce(i.svc_kind, '') = 'cotiza' or (coalesce(i.svc_kind, '') = 'free' and (i.svc_attrs->'seg'->>0) is not null)) and exists (select 1 from businesses bk where bk.id = i.business_id and bk.category_id = 'NEG-SALUD'))))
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
