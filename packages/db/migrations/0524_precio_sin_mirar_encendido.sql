-- 0524 · 22 dic · Catálogo abierto, arreglos de la revisión (hallazgos D y E; dinero y permisos).
--   · E · «Sin precio no se vende» deja de depender de que la categoría esté encendida (categories.catalog_on). Apagar la experiencia de una categoría
--     (Auto incluida) quitaba la regla de los servicios: los que el alta creó a $0 volvían a salir y a poderse reservar. Desde aquí vale para TODO servicio
--     con subcategory_id o template_id (esas columnas solo las pone el catálogo), como ya hacía la 0522 con platos y productos. La regla vive en
--     apps/web/lib/visible-publico.ts CON_PRECIO_CATALOGO y perfil_fuerza la repite tal cual con `i` (guardián servicioSinPrecioOculto). La excepción de
--     siempre se queda: el diagnóstico con su precio aparte (alt). catalogo_encendido (0521) ya no la lee nadie de la app nueva: se queda por la anterior.
--     A PROPÓSITO no hay un disparador que rechace servicios a $0: la reserva con una cotización, presupuesto o garantía confirmada los usa (visitas.ts).
--   · E · perfil_fuerza cuenta las filas reales de servicio cuando el negocio tiene alguna del catálogo, o cuando su categoría tiene familias cargadas (catalog_families; hoy solo Auto,
--     cuyos talleres de antes tienen filas sin ligar): el mismo resultado de hoy, sin mirar catalog_on. Lo demás sigue con category_attrs.items.
--   · D · subcategories.business_type_prev: el tipo de negocio (y su rango) que la subcategoría tenía en cada categoría de la que salió. Moverla la dejaba
--     con el tipo por defecto de la nueva y, al volver, con el por defecto de la suya: el tipo anterior se perdía en silencio. El disparador
--     subcategories_tipo lo recuerda al salir y lo repone al volver si sigue encendido (si no, el por defecto; el Super Admin lo dice y lo audita).
-- compatible: agrega una columna con valor de fábrica y reemplaza dos funciones con su misma firma; la app anterior no lee la columna y sigue moviendo
--   subcategorías igual (recuperan su tipo). La vista subcategorias_vivas agrega la columna al final.
-- Vuelta atrás: perfil_fuerza con el cuerpo de la 0521 y subcategories_tipo_ok con el de la 0520 (create or replace). La columna puede quedarse (nadie más la
--   lee). Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null))
                        or (exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                            and exists (select 1 from catalog_families cf where cf.category_id = b.category_id))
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

-- ── El tipo que la subcategoría tenía en cada categoría de la que salió: {"NEG-NOCHE": {"tipo": "karaoke", "rango": 0}} ──
alter table subcategories add column if not exists business_type_prev jsonb not null default '{}'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'subcategories_business_type_prev_ok') then
    alter table subcategories add constraint subcategories_business_type_prev_ok check (jsonb_typeof(business_type_prev) = 'object');
  end if;
end $$;

-- La de la 0520 más la memoria: al cambiar de categoría guarda el tipo que deja y, si vuelve sin que nadie elija otro, repone el que tenía allí.
create or replace function subcategories_tipo_ok() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.business_type is not distinct from old.business_type and new.category_id is not distinct from old.category_id then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.category_id is distinct from old.category_id and new.business_type is not distinct from old.business_type then
    new.business_type := null;
    select t.key, coalesce((old.business_type_prev->new.category_id->>'rango')::int, 1000) into new.business_type, new.business_type_rank
      from catalog_business_types t where t.category_id = new.category_id and t.key = old.business_type_prev->new.category_id->>'tipo' and t.status = 'on';
    if new.business_type is null then new.business_type_rank := 1000; end if;
  end if;
  if tg_op = 'UPDATE' and new.category_id is distinct from old.category_id and old.business_type is not null then
    new.business_type_prev := old.business_type_prev || jsonb_build_object(old.category_id, jsonb_build_object('tipo', old.business_type, 'rango', old.business_type_rank));
  end if;
  if new.business_type is null and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id) then
    select t.key into new.business_type from catalog_business_types t where t.category_id = new.category_id and t.is_default and t.status = 'on';
    if new.business_type is not null then new.business_type_rank := 1000; end if;
  end if;
  if new.business_type is null then
    if exists (select 1 from catalog_business_types t where t.category_id = new.category_id) then
      raise exception using errcode = '23514', message = format('subcategoría %s: %s tiene tipos de negocio, el tipo no puede quedar vacío', new.id, new.category_id);
    end if;
    return new;
  end if;
  perform 1 from catalog_business_types t where t.category_id = new.category_id and t.key = new.business_type and t.status = 'on' for share;
  if not found then
    raise exception using errcode = '23514', message = format('subcategoría %s: «%s» no es un tipo de negocio encendido de %s', new.id, new.business_type, new.category_id);
  end if;
  return new;
end $$;

create or replace view subcategorias_vivas as
  select s.* from subcategories s join categories c on c.id = s.category_id and c.status = 'on' where s.status = 'on';

-- Se reemplazan funciones y la vista: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
