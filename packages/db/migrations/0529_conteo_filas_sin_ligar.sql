-- 0529 · 22 dic · CA-7a, porción H (docs/diseno/plan/ca7a.md, H2 y comprobación 6): cargar el catálogo de una categoría no cambia nada de sus negocios.
-- La cuenta de servicios de un negocio (perfil_fuerza, 0524, y SERVICIOS_CONTADOS en apps/web/lib/visible-publico.ts) miraba «¿su categoría tiene familias cargadas?»
-- para contar las filas de servicio sin ligar a una subcategoría. Eso quería decir «es Auto» mientras solo Auto tenía familias: con las familias de Hogar
-- cargadas (0530), los negocios de Hogar pasarían de contar su lista de siempre (category_attrs.items) a contar sus filas, y cambiaría su número de servicios y la
-- fuerza de su perfil sin que nadie encendiera nada. Ahora lo dice la categoría: categories.counts_loose_rows (verdadero solo en Auto, cuyos talleres
-- de antes tienen filas sin ligar). El resultado de hoy es el mismo para todos; en cuanto un negocio tiene una fila del catálogo, se cuentan sus filas, como antes.
--
-- compatible: agrega una columna con valor de fábrica y reemplaza una función con su misma firma y el mismo resultado de hoy. La app anterior no lee la columna y sigue
--   mirando catalog_families: mientras el servidor cambia de versión, el número de servicios de un negocio de Hogar puede salir de sus filas (solo se muestra).
-- Vuelta atrás: perfil_fuerza con el cuerpo de la 0524 (create or replace). La columna puede quedarse. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table categories add column if not exists counts_loose_rows boolean not null default false;
update categories set counts_loose_rows = true where id = 'NEG-AUTO' and not counts_loose_rows;

create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null))
                        or (exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                            and exists (select 1 from categories k where k.id = b.category_id and k.counts_loose_rows))
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
                              and not (i.price_cents <= 0 and (i.subcategory_id is not null or i.template_id is not null) and not (coalesce(i.svc_kind, '') = 'diag' and coalesce((i.svc_attrs->>'alt')::int, 0) > 0)))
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

-- Se reemplaza una función: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
