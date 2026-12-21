-- 0509 · 21 dic · Auto, mandato E (E-1, cambios 5 y 18 de la revisión de docs/diseno/plan/auto-e.md): la fuerza del perfil cuenta los servicios
-- REALES de un taller de Auto. El alta de Auto ya no escribe category_attrs.items: crea filas en items (sin precio y sin vender hasta que el dueño
-- pone el precio). Regla, igual que apps/web/lib/visible-publico.ts SERVICIOS_CONTADOS (si cambia una, cambia la otra):
--   · Auto con al menos una fila de servicio (quitada o no): cuenta los servicios con precio que se ven en su página (SERVICIO_VIVO). El filtro va
--     envuelto en coalesce(…, false) como AUTO_CON_PRECIO: un servicio propio sin subcategoría (subcategory_id nulo) sí cuenta (revisión E).
--   · Todo lo demás (las otras 16 categorías y los talleres viejos que solo tienen el JSON): sigue contando category_attrs.items (respaldo).
-- compatible: solo cambia la función (misma firma). Vuelta atrás: la definición de 0016. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when b.category_id = 'NEG-AUTO' and exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
                              and not coalesce(i.subcategory_id like 'NEG-AUTO-%' and i.price_cents <= 0 and not (i.svc_kind = 'diag' and coalesce((i.svc_attrs->>'alt')::int, 0) > 0), false))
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
