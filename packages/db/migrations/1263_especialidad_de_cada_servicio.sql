-- 1263 · 24 dic · Seguridad · S-91 · La especialidad de cada servicio. En un negocio con al menos una especialidad que pide permiso o que está en revisión (subcategorias_controladas), cada
-- servicio dice de cuál es, entre las suyas, antes de salir en su página. Lo decide la base; las pantallas solo preguntan.
--   · servicio_sin_especialidad: LA definición. Sin especialidad = no tiene, o la que tiene ya no es del negocio (no se le borra: su control sigue contando, 0534).
--   · items_especialidad (disparador): al publicar (nuevo, vuelto a mostrar o recuperado) sin especialidad, queda guardado sin salir. La de su plantilla vale; con una sola en el negocio, se pone sola.
--   · Lo ya publicado: falta_especialidad_at dice desde cuándo le falta. Se escribe una vez y no se mueve: quitar y volver a poner una especialidad no reinicia el plazo. Al pasar
--     especialidad_plazo_dias (Configuración) deja de salir hasta escogerla (especialidad_a_tiempo, que lee CONTROL_OK solo para lo que tiene falta_especialidad). Donde lo escrito a mano ya pide el permiso del negocio
--     (negocio_en_permiso: todas las suyas; en Profesionales, con una) no hay plazo nuevo: sigue articulo_permitido, también para el que tenía una que el negocio dejó.
--   · items_origen_fijo (0534): sigue sin dejar quitar ni cambiar la especialidad; solo deja escoger otra cuando la que tenía ya no es del negocio y especialidad_se_cambia dice que sí. Lo que se pone solo
--     sigue la misma regla.
--   · Solo servicios: lo que es un anuncio (renta, venta, auto), platos, productos y rentas siguen igual. articulo_permitido y permiso_vigente no cambian (1330 y 1260).
-- compatible: tres columnas que nacen vacías o en falso y funciones nuevas; la app anterior escribe igual y, si publica un servicio sin especialidad en uno de esos negocios, le queda guardado sin salir.
-- Vuelta atrás: drop trigger items_especialidad on items; drop trigger businesses_especialidad on businesses; perfil_fuerza (0859), novedad_permitida (0533) y el disparador items_origen_fijo (0534)
--   con su texto de antes. Las columnas pueden quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table items add column if not exists falta_especialidad_at timestamptz;
alter table items add column if not exists falta_especialidad_aviso_at timestamptz;
alter table items add column if not exists falta_especialidad boolean not null default false;
create index if not exists items_falta_especialidad_idx on items (business_id) where falta_especialidad;
comment on column items.falta_especialidad is 'Si a un servicio publicado le falta hoy escoger su especialidad: lo que la lista mira antes de preguntar por el plazo. La ponen y la quitan los disparadores y el barrido.';
comment on column items.falta_especialidad_at is 'Desde cuándo a un servicio publicado le falta escoger su especialidad. Se escribe una vez: escogerla no la borra.';
comment on column items.falta_especialidad_aviso_at is 'Cuándo se avisó al negocio de que a este servicio le falta su especialidad.';

insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('especialidad_plazo_dias', 7, 180, 30, '{"es":"días","en":"days"}', 'negocios', '{"es":"Plazo para escoger la especialidad de un servicio publicado","en":"Time to pick the specialty of a published service"}',
   '{"es":"En los negocios con una especialidad que pide permiso. Al pasar, el servicio deja de salir hasta que la escojan. Cambiarlo mueve también los plazos que ya corren.","en":"For businesses with a specialty that needs a permit. After it, the service stops showing until they pick one. Changing it also moves the deadlines already running."}',
   true, null, null, 1263)
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, title, body) values
  ('biz_especialidad', 'biz', null, false, 'nunca', true, false, '{"es":"Escoge la especialidad de tus servicios","en":"Pick the specialty of your services"}',
   '{"es":"En {negocio} falta escoger la especialidad de {cuantos}. Sin ella, en tu página solo hasta el {fecha}. Lo ya reservado sigue.","en":"At {negocio}, {cuantos} still need a specialty. Without it, on your page only until {fecha}. Existing bookings stay."}'),
  ('biz_especialidad_fuera', 'biz', null, false, 'nunca', true, false, '{"es":"Servicios que ya no salen en tu página","en":"Services no longer on your page"}',
   '{"es":"En {negocio} falta escoger la especialidad de {cuantos}. Fuera de tu página hasta que la escojas. Lo ya reservado sigue.","en":"At {negocio}, {cuantos} still need a specialty. Off your page until you pick it. Existing bookings stay."}')
on conflict (key) do nothing;

create or replace function especialidad_falta_en(p_module text, p_kind text, p_subcategory text, p_subs text[]) returns boolean language sql immutable as $$
  select p_module = 'svc' and coalesce(p_kind, '') not in ('renta', 'venta', 'auto') and (p_subcategory is null or p_subcategory <> all (p_subs))
$$;
create or replace function servicio_sin_especialidad(p_business text, p_module text, p_kind text, p_subcategory text) returns boolean language plpgsql stable as $$
begin
  return exists (select 1 from businesses b where b.id = p_business and b.subcategory_ids && subcategorias_en_permiso() and especialidad_falta_en(p_module, p_kind, p_subcategory, b.subcategory_ids));
end $$;

-- Si la especialidad que un servicio tenía se puede cambiar por otra: no tenía, la suya no pide nada, o hoy cumple lo que pide. Si no, se queda con ella.
create or replace function especialidad_se_cambia(p_business text, p_template bigint, p_antes text, p_creado timestamptz) returns boolean language plpgsql stable as $$
begin
  return p_antes is null or p_antes <> all (subcategorias_en_permiso()) or articulo_permitido(p_business, p_template, p_antes, p_creado);
end $$;

create or replace function especialidad_vence(p_desde timestamptz) returns timestamptz language sql stable as $$
  select p_desde + make_interval(days => cfg_int('especialidad_plazo_dias'))
$$;

-- Si un servicio puede salir hoy por su especialidad: la tiene, le queda plazo o, donde no hay plazo nuevo, cumple lo que articulo_permitido pide a lo que no dice de cuál es.
create or replace function especialidad_a_tiempo(p_item bigint) returns boolean language plpgsql stable as $$
begin
  return not exists (select 1 from items i where i.id = p_item and servicio_sin_especialidad(i.business_id, i.module, i.svc_kind, i.subcategory_id)
                        and case when negocio_en_permiso(i.business_id) then i.subcategory_id is not null and not articulo_permitido(i.business_id, null, null, i.created_at)
                                 else coalesce(now() >= especialidad_vence(i.falta_especialidad_at), false) end);
end $$;

-- Al publicar. Quien es dueño de la tabla (migraciones, semilla) puede corregir un dato, como en items_origen_fijo.
create or replace function items_especialidad() returns trigger language plpgsql as $$
declare subs text[]; suya text;
begin
  if pg_has_role(current_user, (select c.relowner from pg_class c where c.oid = 'items'::regclass), 'member') then return new; end if;
  if not servicio_sin_especialidad(new.business_id, new.module, new.svc_kind, new.subcategory_id) then new.falta_especialidad := false; return new; end if;
  -- Solo se pone sola a lo que no trae un cambio de especialidad: a quien la está moviendo (fusionar y separar) no se le cambia el destino.
  if (tg_op = 'INSERT' or new.subcategory_id is null or new.subcategory_id is not distinct from old.subcategory_id) and especialidad_se_cambia(new.business_id, new.template_id, new.subcategory_id, new.created_at) then
    select b.subcategory_ids into subs from businesses b where b.id = new.business_id;
    select x.id into suya from service_templates t cross join lateral (select t.subcategory_id as id union all select m.into_id from subcategory_merges m where m.from_id = t.subcategory_id and m.undone_at is null) x
     where t.id = new.template_id and x.id = any (subs) limit 1;
    if suya is null and cardinality(subs) = 1 then suya := subs[1]; end if;
  end if;
  if suya is not null then new.subcategory_id := suya; new.falta_especialidad := false;
  elsif new.sell and new.removed_at is null and (tg_op = 'INSERT' or not old.sell or old.removed_at is not null) then new.sell := false; end if;
  return new;
end $$;
drop trigger if exists items_especialidad on items;
create trigger items_especialidad before insert or update of sell, removed_at, subcategory_id, template_id, svc_kind on items for each row when (new.module = 'svc') execute function items_especialidad();

create or replace function especialidad_por_escoger(p_business text, p_template bigint, p_antes text, p_ahora text, p_creado timestamptz) returns boolean language sql stable as $$
  select coalesce((select p_ahora = any (b.subcategory_ids) and p_antes <> all (b.subcategory_ids) and b.subcategory_ids && subcategorias_en_permiso() from businesses b where b.id = p_business), false)
     and especialidad_se_cambia(p_business, p_template, p_antes, p_creado)
$$;
drop trigger if exists items_origen_fijo on items;
create trigger items_origen_fijo before update of template_id, subcategory_id on items for each row
  when ((old.template_id is not null and new.template_id is distinct from old.template_id)
     or (old.subcategory_id is not null and new.subcategory_id is distinct from old.subcategory_id and not especialidad_por_escoger(old.business_id, old.template_id, old.subcategory_id, new.subcategory_id, old.created_at)))
  execute function items_origen_fijo();

-- Pone al día lo publicado de un negocio: qué está pendiente hoy y desde cuándo (la fecha, una sola vez). La llaman el disparador de abajo y el barrido (cuando cambió el control de una especialidad).
create or replace function especialidad_marcar(p_business text) returns integer language plpgsql as $$
declare n integer; s text[] := subcategorias_en_permiso(); todas boolean := negocio_en_permiso(p_business);
begin
  with f as (select i.id, b.subcategory_ids && s and especialidad_falta_en(i.module, i.svc_kind, i.subcategory_id, b.subcategory_ids) and (i.subcategory_id is not null or not todas) as falta
               from items i join businesses b on b.id = i.business_id where i.business_id = p_business and i.module = 'svc' and i.sell and i.removed_at is null),
       u as (update items i set falta_especialidad = f.falta, falta_especialidad_at = case when f.falta then coalesce(i.falta_especialidad_at, now()) else i.falta_especialidad_at end
               from f where i.id = f.id and i.falta_especialidad is distinct from f.falta returning f.falta)
  select count(*) into n from u where falta;
  return n;
end $$;
-- Los negocios que el barrido tiene que mirar, por conjunto: lo que pasó a estar pendiente, lo que dejó de estarlo y lo que falta avisar (si tiene dueño a quien avisar).
create or replace function especialidades_pendientes(p_tope integer) returns setof text language sql stable as $$
  with s as materialized (select subcategorias_en_permiso() as v),
       n as materialized (select b.id, b.subcategory_ids as subs from businesses b where b.status = 'active' and b.subcategory_ids && (select v from s)),
       m as materialized (select n.id, bool_or(not i.falta_especialidad and i.subcategory_id is not null) as dejada, bool_or(not i.falta_especialidad) as nueva,
                                 bool_or(i.falta_especialidad_aviso_at is null and especialidad_se_cambia(i.business_id, i.template_id, i.subcategory_id, i.created_at)) as aviso,
                                 -- donde no hay plazo (negocio_en_permiso), lo que tenía una que el negocio dejó y ya no sale: también se avisa
                                 bool_or(i.falta_especialidad_aviso_at is null and i.subcategory_id is not null and especialidad_se_cambia(i.business_id, i.template_id, i.subcategory_id, i.created_at) and not especialidad_a_tiempo(i.id)) as fuera
                            from n join items i on i.business_id = n.id where i.sell and i.removed_at is null and especialidad_falta_en(i.module, i.svc_kind, i.subcategory_id, n.subs) group by n.id)
  select x.id from (
    select m.id from m where m.dejada or (m.nueva and not negocio_en_permiso(m.id))
        or ((m.fuera or (m.aviso and not negocio_en_permiso(m.id))) and exists (select 1 from business_members d where d.business_id = m.id and d.status = 'active' and d.kind = 'owner'))
    union
    select i.business_id from items i join businesses b on b.id = i.business_id
     where i.falta_especialidad and i.sell and i.removed_at is null and not (b.subcategory_ids && (select v from s) and especialidad_falta_en(i.module, i.svc_kind, i.subcategory_id, b.subcategory_ids))) x
   order by x.id limit p_tope
$$;
create or replace function businesses_especialidad() returns trigger language plpgsql as $$
begin
  -- Fusionar y separar mueven a la vez el negocio y sus servicios (0484): a mitad de camino no se marca nada.
  if coalesce(current_setting('tolatino.solo_doc', true), '') <> 'on' then perform especialidad_marcar(new.id); end if;
  return null;
end $$;
drop trigger if exists businesses_especialidad on businesses;
create trigger businesses_especialidad after update of subcategory_ids on businesses for each row when (new.subcategory_ids is distinct from old.subcategory_ids) execute function businesses_especialidad();

-- La oferta ligada a un servicio, igual que el servicio. El cuerpo es el de la 0533 con esa condición.
create or replace function novedad_permitida(p_item bigint) returns boolean language plpgsql stable as $$
begin
  return not exists (select 1 from items i where i.id = p_item
                        and (i.template_id = any (plantillas_con_control()) or cardinality(subcategorias_en_permiso()) > 0)
                        and not articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at))
     and especialidad_a_tiempo(p_item);
end $$;

-- La fuerza del perfil cuenta lo mismo que se ve. El cuerpo es el de la 0859 con esa condición.
create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null))
                        or (exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                            and exists (select 1 from categories k where k.id = b.category_id and k.counts_loose_rows))
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
                              and ((coalesce(i.svc_kind, '') <> 'plan' or (coalesce(i.svc_attrs->>'fr', 'mes') = 'mes' and not exists (select 1 from service_templates tp where tp.id = i.template_id and tp.plan_cada <> 'mes'))) or i.svc_attrs->>'fr' = 'temp')
                              and (not i.falta_especialidad or especialidad_a_tiempo(i.id)) and (((i.template_id is null or i.template_id <> all ((select plantillas_con_control())::bigint[])) and case when i.subcategory_id is not null then i.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or not (select negocio_en_permiso(b.id)) end and i.business_id <> all ((select cocinas_de_casa())::text[])) or articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at))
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
