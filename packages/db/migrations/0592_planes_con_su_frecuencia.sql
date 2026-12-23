-- 0592 · 23 dic · Hogar H-1b, pieza 3 (docs/diseno/plan/hogar-1b.md, P3) · Cada cuánto va el plan de una plantilla.
-- El motor de planes (lib/planes.ts) solo hace una visita y un cobro al mes. Un plan de cada semana, cada dos semanas, varias veces por semana, cada tres meses, dos veces
-- al año, por temporada o por nevada no se ofrece ni se contrata hasta H-5. La lista vive aquí, no en el código: lo lee PLAN_MENSUAL (lib/visible-publico.ts).
-- plan_cada nulo = no lo dice = una vez al mes, como hasta hoy. Los planes ya contratados no se tocan: ni sus visitas ni sus cobros.
--
-- El filtro «Planes» de Hogar y Auto (businesses.filter_values) solo se rehace al guardar un servicio (lib/oficios.ts › recalcularFiltros): aquí se le quita una vez a quien
-- no tiene ningún plan de cada mes a la venta. Las demás etiquetas no se tocan.
--
-- compatible: añade una columna que la app anterior no lee, quita una etiqueta que esa app también sabe quitar y rehace perfil_fuerza (el cuerpo de la 0537 con una línea más). Vuelta atrás: perfil_fuerza con el cuerpo de la
-- 0537; la columna puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table service_templates add column if not exists plan_cada text;
alter table service_templates drop constraint if exists service_templates_plan_cada_check;
alter table service_templates add constraint service_templates_plan_cada_check
  check (plan_cada is null or plan_cada in ('mes', 'quincena', 'semana', 'veces_semana', 'trimestre', 'semestre', 'temporada', 'nevada'));

update service_templates t set plan_cada = v.cada
  from (values
    ('NEG-HOGAR-01', 'mantenimiento_de_la_casa', 'mes'),
    ('NEG-HOGAR-06', 'plan_de_mantenimiento_anual', 'semestre'),
    ('NEG-HOGAR-24', 'plan_de_canaletas_de_primavera_y_otono', 'semestre'),
    ('NEG-HOGAR-34', 'mantenimiento_mensual_del_jardin', 'mes'),
    ('NEG-HOGAR-35', 'corte_semanal_de_temporada', 'semana'),
    ('NEG-HOGAR-35', 'corte_cada_dos_semanas', 'quincena'),
    ('NEG-HOGAR-37', 'temporada_completa_de_nieve', 'nevada'),
    ('NEG-HOGAR-39', 'mantenimiento_semanal_de_piscina', 'semana'),
    ('NEG-HOGAR-40', 'plan_trimestral_de_control', 'trimestre'),
    ('NEG-HOGAR-41', 'limpieza_cada_semana', 'semana'),
    ('NEG-HOGAR-41', 'limpieza_cada_dos_semanas', 'quincena'),
    ('NEG-HOGAR-41', 'limpieza_mensual', 'mes'),
    ('NEG-HOGAR-43', 'limpieza_de_oficina', 'veces_semana'),
    ('NEG-HOGAR-43', 'limpieza_de_tienda_o_local', 'veces_semana'),
    ('NEG-HOGAR-43', 'limpieza_de_restaurante_y_cocina_comerci', 'veces_semana'),
    ('NEG-HOGAR-43', 'limpieza_de_consultorio_y_clinica', 'veces_semana'),
    ('NEG-HOGAR-43', 'limpieza_de_areas_comunes_de_edificio', 'veces_semana'),
    ('NEG-HOGAR-43', 'limpieza_de_gimnasio', 'veces_semana'),
    ('NEG-HOGAR-44', 'limpieza_de_ventanas_cada_temporada', 'trimestre')
  ) as v(sub, key, cada)
 where t.subcategory_id = v.sub and t.key = v.key and t.svc_kind = 'plan' and t.plan_cada is distinct from v.cada;

update businesses b set filter_values = array_remove(b.filter_values, 'plan')
 where b.category_id in ('NEG-HOGAR', 'NEG-AUTO') and b.filter_values @> '{plan}'::text[]
   and not exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and i.svc_kind = 'plan' and i.removed_at is null and i.sell and i.status = 'live'
                     and coalesce(i.svc_attrs->>'fr', 'mes') = 'mes' and not exists (select 1 from service_templates tp where tp.id = i.template_id and tp.plan_cada <> 'mes'));

-- La fuerza del perfil cuenta lo mismo que la página: el cuerpo es el de la 0537 con la línea del plan (PLAN_OFRECIDO de lib/visible-publico.ts).
create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null))
                        or (exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                            and exists (select 1 from categories k where k.id = b.category_id and k.counts_loose_rows))
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
                              and ((coalesce(i.svc_kind, '') <> 'plan' or (coalesce(i.svc_attrs->>'fr', 'mes') = 'mes' and not exists (select 1 from service_templates tp where tp.id = i.template_id and tp.plan_cada <> 'mes'))) or i.svc_attrs->>'fr' = 'temp')
                              and (((i.template_id is null or i.template_id <> all ((select plantillas_con_control())::bigint[])) and case when i.subcategory_id is not null then i.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or not (select negocio_en_permiso(b.id)) end) or articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at))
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
