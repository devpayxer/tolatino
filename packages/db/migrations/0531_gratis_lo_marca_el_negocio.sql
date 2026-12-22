-- 0531 · 22 dic · CA-7a, porción H (decisión CZ; adelanta de la porción P, regla P7, solo lo que Hogar necesita para encenderse): «Gratis» es un dato que marca el negocio.
-- «Sin precio no se vende» (0524) vale para todo servicio ligado al catálogo, y con Hogar encendida todo servicio nuevo nace ligado a una especialidad: el
-- presupuesto en casa y la visita sin costo (204 y 43 de los 586 sugeridos) no se podían publicar. items.is_free es la única excepción nueva: la escribe
-- oficioGuardar de lo que el dueño toca (nunca el alta, una plantilla ni un $0 a secas), y un precio mayor que $0 (del servicio, de una opción o de un extra) la apaga
-- en la misma escritura, venga de donde venga; también cambiar a una forma que no puede ser gratis.
-- La regla vive en apps/web/lib/visible-publico.ts CON_PRECIO_CATALOGO y perfil_fuerza la repite tal cual con `i` (guardián servicioSinPrecioOculto).
--
-- compatible: agrega una columna con valor de fábrica, un disparador que solo corre en lo marcado y reemplaza una función con su misma firma y el mismo resultado de
--   hoy (nada nace marcado). La app anterior no lee la columna: lo marcado se le queda sin salir, y si le pone precio la marca se apaga.
-- Vuelta atrás: perfil_fuerza con el cuerpo de la 0529 y drop trigger items_gratis_sin_precio on items. La columna puede quedarse. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table items add column if not exists is_free boolean not null default false;

create or replace function items_gratis_sin_precio() returns trigger language plpgsql as $$
begin
  new.is_free := false;
  return new;
end $$;
drop trigger if exists items_gratis_sin_precio on items;
create trigger items_gratis_sin_precio before insert or update of is_free, price_cents, module, is_extra, svc_kind, svc_opts, svc_attrs on items for each row
  when (new.is_free and (new.price_cents > 0 or new.module <> 'svc' or new.is_extra or coalesce(new.svc_kind, '') not in ('visita', 'pres')
    or coalesce(jsonb_path_exists(new.svc_opts, '$[*].o[*].p ? (@ > 0)'), false) or coalesce(jsonb_path_exists(new.svc_attrs, '$.x[*].p ? (@ > 0)'), false))) execute function items_gratis_sin_precio();

create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null))
                        or (exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                            and exists (select 1 from categories k where k.id = b.category_id and k.counts_loose_rows))
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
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

-- Columna y funciones nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
