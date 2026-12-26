-- 1368 · 25 dic · Dos funciones que dos trabajos cambiaron a la vez, en una sola versión que vale corra lo que corra antes: la última que se aplica es esta.
-- (1) topes_purgar con las dos listas: las cuentas diarias de las bajas por mensaje (S-78, 0826) y las de los avisos de derechos de autor (1229).
-- Es el cuerpo entero de la 1305 (también com_editar). La 0826 y la 1229 la redefinían cada una con lo suyo: la que corriera última quitaba lo de la otra y esas cuentas se borraban a los 10 minutos, así que un tope diario no contaba el día.
-- (2) perfil_fuerza: lo que cuenta en Salud sin precio (1324) y lo que espera su especialidad y no sale (1263).
-- compatible: mismas firmas; topes_purgar solo guarda más tiempo unas cuentas que ya existen. Repetible.
-- Vuelta atrás: volver a crear topes_purgar como en la 1305 y perfil_fuerza como en la 1324.
begin;
set local lock_timeout = '5s';
create or replace function topes_purgar() returns integer language plpgsql as $$
declare n integer;
begin
  with x as (delete from rate_counters where scope not in ('corte', 'corte_fallas')
                and window_start < clock_timestamp() - case when scope in ('errores_descartados', 'baja_tel', 'baja_mandao', 'codigo_baja', 'codigo_baja_total', 'dmca_ip_dia', 'dmca_dia') then interval '25 hours'
                                                            when scope = 'ramp_subir' then interval '70 minutes'
                                                            when scope in ('com_editar', 'dmca_ip_hora', 'dmca_intentos') then interval '70 minutes' else interval '10 minutes' end returning 1)
  select count(*) into n from x;
  return n;
end $$;

create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null))
                        or (exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                            and exists (select 1 from categories k where k.id = b.category_id and k.counts_loose_rows))
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
                              and ((coalesce(i.svc_kind, '') <> 'plan' or (coalesce(i.svc_attrs->>'fr', 'mes') = 'mes' and not exists (select 1 from service_templates tp where tp.id = i.template_id and tp.plan_cada <> 'mes'))) or i.svc_attrs->>'fr' = 'temp')
                              and (not i.falta_especialidad or especialidad_a_tiempo(i.id))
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

select tolatino_privilegios();
commit;
