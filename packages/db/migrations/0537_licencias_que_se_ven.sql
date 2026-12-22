-- 0537 · 22 dic · CA-7a, porción P (docs/diseno/plan/ca7a.md, P5 y P6; permisos). Las licencias que se ven y se gestionan (panel del negocio y Super Admin).
--   · licenses.biz_reason: por qué no se pudo verificar, en una lista cerrada que el NEGOCIO ve en su idioma (LIC_MOTIVO, lib/licencias-comun.ts). status_reason sigue siendo la nota
--     interna del equipo y no sale nunca del Super Admin.
--   · Seis avisos al dueño: verificada, no verificada, y vence en 30 días, en 7, mañana y vencida (el mismo ritmo que la licencia de licor, 0438). Los manda lib/licencias.ts una vez por
--     vencimiento y cuenta (notif_once). Sin grupo que los apague: perder un permiso oculta sus servicios.
--   · Fusionar y Separar una subcategoría no quitan el permiso de lo que mueven (subcategory_merges_control).
--   · negocios_en_permiso(): la lista que CONTROL_OK lee una vez por consulta.
--
-- compatible: dos columnas (una nula, otra con valor de fábrica) y plantillas nuevas; la app anterior no las lee. Una fusión que quitaría el permiso se rechaza también con ella (con su texto genérico).
-- Vuelta atrás: drop trigger subcategory_merges_control on subcategory_merges; perfil_fuerza con el cuerpo de la 0533. Las columnas, las plantillas y negocios_en_permiso() pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table licenses add column if not exists biz_reason text check (biz_reason is null or biz_reason in ('no_aparece', 'numero', 'nombre', 'otro_estado', 'vencida'));

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('biz_licencia_ok', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia está verificada","en":"Your license is verified"}',
    '{"es":"«{licencia}» de {negocio} coincide con el registro oficial.","en":"“{licencia}” for {negocio} matches the official registry."}'),
  ('biz_licencia_no', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"No pudimos verificar tu licencia","en":"We couldn’t verify your license"}',
    '{"es":"«{licencia}» de {negocio}: {motivo} Corrígela en Tu página › Tus licencias.","en":"“{licencia}” for {negocio}: {motivo} Fix it in Your page › Your licenses."}'),
  ('biz_licencia_30', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia vence el {fecha}","en":"Your license expires on {fecha}"}',
    '{"es":"«{licencia}» de {negocio} vence el {fecha}. Renuévala y avísanos en Tu página › Tus licencias.","en":"“{licencia}” for {negocio} expires on {fecha}. Renew it and let us know in Your page › Your licenses."}'),
  ('biz_licencia_7', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Renueva tu licencia antes del {fecha}","en":"Renew your license before {fecha}"}',
    '{"es":"«{licencia}» de {negocio} vence el {fecha}. Después de ese día, los servicios que la piden dejan de salir.","en":"“{licencia}” for {negocio} expires on {fecha}. After that day, the services that need it stop showing."}'),
  ('biz_licencia_1', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia está por vencer","en":"Your license is about to expire"}',
    '{"es":"«{licencia}» de {negocio} vence el {fecha}. Al terminar ese día, los servicios que la piden dejan de salir hasta que se verifique la renovada.","en":"“{licencia}” for {negocio} expires on {fecha}. When that day ends, the services that need it stop showing until the renewal is verified."}'),
  ('biz_licencia_vencida', 'biz', null, false, 'nunca', true, false, null, 'negocio', '{"es":"Tu licencia venció","en":"Your license expired"}',
    '{"es":"«{licencia}» de {negocio} venció el {fecha}. Los servicios que la piden ya no salen en tu página. Manda la renovada en Tu página › Tus licencias.","en":"“{licencia}” for {negocio} expired on {fecha}. The services that need it no longer show on your page. Send the renewal in Your page › Your licenses."}')
on conflict (key) do nothing;

-- Fusionar no quita el permiso (P2): lo que cuelga de una subcategoría que pide permiso solo pasa a otra que pida el mismo, desde la misma fecha o antes y sin más plazo. Separar tampoco: si a la
-- que lo recibió se le puso el permiso después de fusionar, lo que vuelve tiene que pedirlo también. Lo decide la base, por el registro que las dos escriben (subcategory_merges); la que
-- lo recibe ya lo pedía al fusionar (into_control): separar solo deshace. Mover de categoría una subcategoría con perfil ya lo rechaza la 0519. Los textos ES/EN: lib/catalogo-errores.ts.
alter table subcategory_merges add column if not exists into_control text not null default 'normal';
create or replace function subcategory_merges_control() returns trigger language plpgsql as $$
declare a record; b record;
begin
  select s.name->>'es' as es, coalesce('permiso:' || p.license_need, 'normal') as ctl, coalesce(p.control_at, 'infinity') as desde, coalesce(p.control_grace_until, 'infinity') as gracia into a
    from subcategories s left join subcategory_profiles p on p.subcategory_id = s.id and p.control <> 'normal' where s.id = new.from_id;
  select s.name->>'es' as es, coalesce('permiso:' || p.license_need, 'normal') as ctl, coalesce(p.control_at, 'infinity') as desde, coalesce(p.control_grace_until, 'infinity') as gracia into b
    from subcategories s left join subcategory_profiles p on p.subcategory_id = s.id and p.control <> 'normal' where s.id = new.into_id;
  if tg_op = 'INSERT' then
    new.into_control := b.ctl;
    if a.ctl <> 'normal' and a.ctl <> b.ctl then
      raise exception 'Fusionar quitaría el permiso: «%» lo pide y «%» no pide el mismo.', a.es, b.es using errcode = 'check_violation', constraint = 'subcategory_merges_control';
    elsif a.ctl <> 'normal' and (b.desde > a.desde or b.gracia > a.gracia) then
      raise exception 'Fusionar daría más plazo: «%» pide el permiso desde antes o con menos plazo que «%».', a.es, b.es using errcode = 'check_violation', constraint = 'subcategory_merges_control';
    end if;
  elsif old.undone_at is null and new.undone_at is not null and b.ctl <> 'normal' and b.ctl <> old.into_control and a.ctl <> b.ctl then
    raise exception 'Separar quitaría el permiso: «%» lo pide desde que se fusionaron y «%» no pide el mismo.', b.es, a.es using errcode = 'check_violation', constraint = 'subcategory_merges_control';
  end if;
  return new;
end $$;
drop trigger if exists subcategory_merges_control on subcategory_merges;
create trigger subcategory_merges_control before insert or update of undone_at, into_control on subcategory_merges for each row execute function subcategory_merges_control();

-- Los negocios con TODAS sus subcategorías en permiso, leídos una vez por consulta (CONTROL_OK): negocio_en_permiso corría en cada artículo sin subcategoría de cualquier negocio. La misma
-- regla, por el índice de businesses.subcategory_ids. En plpgsql, como las otras dos listas, para que cada conexión guarde su plan.
create or replace function negocios_en_permiso() returns text[] language plpgsql stable as $$
declare s text[] := subcategorias_en_permiso();
begin
  if s = '{}' then return '{}'; end if;
  return coalesce((select array_agg(b.id) from businesses b where b.subcategory_ids && s and b.subcategory_ids <@ s), '{}');
end $$;

-- perfil_fuerza mira un solo negocio: lo pregunta una vez, no por artículo. El cuerpo es el de la 0533 con esa línea.
create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null))
                        or (exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                            and exists (select 1 from categories k where k.id = b.category_id and k.counts_loose_rows))
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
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

select tolatino_privilegios();

commit;
