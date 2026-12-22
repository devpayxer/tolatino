-- 0521 · 21 dic · Catálogo abierto, pieza CA-2a (cambios 1 y 2 de la revisión de docs/diseno/plan/catalogo-abierto.md; dinero): «sin precio no se
-- vende» deja de ser solo de Auto.
--   · catalogo_encendido(sub, tpl): ¿la categoría de la subcategoría de un artículo (o, sin subcategoría, la de su plantilla) tiene la experiencia por
--     subcategoría encendida (categories.catalog_on, 0519)? Verdadero, falso o nulo (sin subcategoría ni plantilla). UNA definición que leen
--     apps/web/lib/visible-publico.ts CON_PRECIO_CATALOGO (fichas, Buscar, reserva), el panel (servicioGuardar, servicioVisible, oficioGuardar,
--     oficiosPanel) y perfil_fuerza. Por llave primaria (subcategories.id → categories.id; service_templates.id solo si no hay subcategoría): no
--     recorre nada. Lee la tabla subcategories y no la vista subcategorias_vivas: una subcategoría apagada no deja salir lo suyo a $0. Security
--     invoker (la app ya lee las tres tablas), stable. En plpgsql y no en sql: guarda su plan en la sesión (una función sql que no se puede
--     desplegar en la consulta se vuelve a preparar en cada consulta: medido, ~80 µs por fila sin precio frente a ~10 µs).
--   · perfil_fuerza (0509) cuenta los servicios REALES de un negocio de una categoría con catalog_on (no solo NEG-AUTO) con la regla de precio
--     general. Igual que SERVICIOS_CONTADOS y CON_PRECIO_CATALOGO (si cambia una, cambia la otra; el guardián servicioSinPrecioOculto exige que el
--     texto de aquí sea el de CON_PRECIO_CATALOGO con `i`):
--       - categoría con catalog_on y al menos una fila de servicio (quitada o no): cuenta los servicios que se ven en su página (SERVICIO_VIVO). No
--         cuenta uno a $0 (salvo el diagnóstico con su precio aparte) ligado a una subcategoría (o plantilla) de una categoría con catalog_on; uno
--         propio sin subcategoría ni plantilla sí cuenta (coalesce(…, false), como en la 0509).
--       - todo lo demás (categorías sin catalog_on y los negocios viejos que solo tienen el JSON): sigue contando category_attrs.items.
-- Con catalog_on solo en NEG-AUTO (0519) el resultado de hoy no cambia (subcategory_id like 'NEG-AUTO-%' ⇔ subcategoría de NEG-AUTO; comprobado en la
-- base de pruebas: 0 negocios con otra fuerza, y pruebas/e2e/cat-abierto-precio.cjs). Diferencia a propósito: un servicio con plantilla y sin
-- subcategoría a $0 en Auto ya no cuenta (hoy no hay ninguno).
-- compatible: agrega una función y perfil_fuerza conserva su firma y su tipo; la app anterior no llama a catalogo_encendido y llama a perfil_fuerza igual.
-- Vuelta atrás: perfil_fuerza con el cuerpo de la 0509 (create or replace); catalogo_encendido puede quedarse (la app anterior no la lee). Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function catalogo_encendido(sub text, tpl bigint) returns boolean language plpgsql stable parallel safe as $$
begin
  return (select c.catalog_on from subcategories s join categories c on c.id = s.category_id
           where s.id = coalesce(sub, (select t.subcategory_id from service_templates t where t.id = tpl)));
end $$;

create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when coalesce((select ct.catalog_on from categories ct where ct.id = b.category_id), false) and exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
                              and not coalesce(i.price_cents <= 0 and not (coalesce(i.svc_kind, '') = 'diag' and coalesce((i.svc_attrs->>'alt')::int, 0) > 0) and catalogo_encendido(i.subcategory_id, i.template_id), false))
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

-- Se crean o reemplazan funciones: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
