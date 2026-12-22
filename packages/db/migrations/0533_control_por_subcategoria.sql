-- 0533 · 22 dic · CA-7a, porción P (docs/diseno/plan/ca7a.md, P1, P3 y P6; decisión DH; permisos). Con permiso_vigente (0532) ya hay quien compruebe la licencia:
--   · service_templates: lo que pide permiso se puede encender SOLO si su clase tiene una regla encendida (license_rules), y sale solo del negocio que lo tiene vigente
--     (articulo_permitido, abajo). Lo de abogado entra apagado y solo lo enciende una persona del equipo (updated_by: cat:encender, motivo y auditoría en plantillaEstado y
--     plantillaControl); una carga, no. Lo hace cumplir un disparador, que sustituye al check de la 0528 (cerraba todo mientras no existía el motor) y falla con su mismo nombre.
--   · subcategory_profiles.control ('normal', 'permiso') con su license_need: una subcategoría entera que pide permiso, también para lo escrito a mano. Lo que ya estaba
--     publicado cuando se puso el control NO se oculta (P3): sigue hasta control_grace_until; sin fecha (el fundador no ha dicho el plazo) sigue sin límite. Lo creado
--     después sí lo pide. Ninguna subcategoría queda en permiso aquí: lo pone cada carga.
--     Solo actúa con su categoría encendida (categories.catalog_on): UNA definición, la vista subcategorias_piden_permiso, que leen la regla, el panel y el Super Admin. control_at
--     es cuándo empezó a actuar y lo pone la base: al ponerlo con la categoría encendida o, si estaba apagada, al encenderla. Apagar y volver a encender no lo mueve.
--   · articulo_permitido(negocio, plantilla, subcategoría, creado [, estado del cliente]): la regla entera de un artículo con control. articulo_en_estado la pregunta para la
--     dirección del cliente en lo que se hace a domicilio (P4).
--   · perfil_fuerza cuenta lo mismo que SERVICIOS_CONTADOS también con el control puesto.
--   · Dos índices parciales, del tamaño de lo que tiene control: lo normal ni siquiera lee la fila de su plantilla.
--
-- compatible: columnas con valor de fábrica y un check cambiado por un disparador que cierra lo mismo mientras una clase no tenga regla. La app anterior no enciende lo que tiene control (plantillaEstado lo rechaza) y no
--   lee las columnas nuevas: mientras el servidor cambia de versión nada con control está encendido ni hay subcategorías en permiso.
-- Vuelta atrás: perfil_fuerza con el cuerpo de la 0531; apagar lo que tenga control (update service_templates set status = 'off' where control <> 'normal'), quitar el disparador service_templates_encender y volver a
--   poner service_templates_control_apagado (0528). Las columnas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table subcategory_profiles add column if not exists control text not null default 'normal';
alter table subcategory_profiles add column if not exists license_need text;
alter table subcategory_profiles add column if not exists control_at timestamptz;
alter table subcategory_profiles add column if not exists control_grace_until timestamptz;

do $$
declare x record;
begin
  for x in select * from (values
    ('subcategory_profiles', 'subcategory_profiles_control_ok', $c$control in ('normal', 'permiso')$c$),
    ('subcategory_profiles', 'subcategory_profiles_control_clase', $c$(control = 'permiso') = (license_need is not null) and (control = 'permiso' or control_at is null)
      and (license_need is null or license_need ~ '^[a-z0-9_]{2,40}$') and (control = 'permiso' or control_grace_until is null)$c$)
  ) v(tabla, nombre, regla) loop
    if not exists (select 1 from pg_constraint where conrelid = x.tabla::regclass and conname = x.nombre) then
      execute format('alter table %I add constraint %I check (%s) not valid', x.tabla, x.nombre, x.regla);
      execute format('alter table %I validate constraint %I', x.tabla, x.nombre);
    end if;
  end loop;
end $$;

-- Encender lo que tiene control: permiso, solo con una regla encendida para su clase; abogado, solo una persona del equipo.
create or replace function service_templates_encender() returns trigger language plpgsql as $$
begin
  if (new.control = 'permiso' and not exists (select 1 from license_rules r where r.license_class = new.license_need and r.status = 'on')) or (new.control = 'abogado' and new.updated_by is null) then
    raise exception 'Un sugerido de permiso se enciende con una regla para su clase, y uno de abogado, por una persona del equipo.' using errcode = 'check_violation', constraint = 'service_templates_control_apagado';
  end if;
  return new;
end $$;
drop trigger if exists service_templates_encender on service_templates;
create trigger service_templates_encender before insert or update of status, control, license_need, updated_by on service_templates for each row
  when (new.status = 'on' and new.control <> 'normal') execute function service_templates_encender();
alter table service_templates drop constraint if exists service_templates_control_apagado;

-- Desde cuándo pide permiso: la primera vez que actúa (en permiso y con su categoría encendida). Lo pone la base (nadie lo escribe) y ya no se mueve: ni al cambiar otra cosa del
-- perfil ni al apagar y encender la categoría, que si no daría por bueno lo publicado sin permiso.
create or replace function subcategory_profiles_control() returns trigger language plpgsql as $$
begin
  if new.control = 'permiso' then
    new.control_at := coalesce(case when tg_op = 'UPDATE' and old.control = 'permiso' then old.control_at end,
      (select now() from subcategories s join categories c on c.id = s.category_id where s.id = new.subcategory_id and c.catalog_on));
  else
    new.control_at := null; new.control_grace_until := null; new.license_need := null;
  end if;
  return new;
end $$;
drop trigger if exists subcategory_profiles_control on subcategory_profiles;
create trigger subcategory_profiles_control before insert or update of control, license_need, control_at, control_grace_until on subcategory_profiles
  for each row execute function subcategory_profiles_control();

-- Al encender la categoría (o al mover la subcategoría a una encendida) empieza lo que todavía no había empezado: la fecha la pone el disparador de arriba.
create or replace function control_empieza() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'categories' then
    update subcategory_profiles p set control_at = now() from subcategories s where s.id = p.subcategory_id and s.category_id = new.id and p.control = 'permiso' and p.control_at is null;
  else
    update subcategory_profiles p set control_at = now() where p.subcategory_id = new.id and p.control = 'permiso' and p.control_at is null;
  end if;
  return null;
end $$;
drop trigger if exists categories_control_empieza on categories;
create trigger categories_control_empieza after update of catalog_on on categories for each row when (new.catalog_on and not old.catalog_on) execute function control_empieza();
drop trigger if exists subcategories_control_empieza on subcategories;
create trigger subcategories_control_empieza after update of category_id on subcategories for each row when (new.category_id is distinct from old.category_id) execute function control_empieza();

create index if not exists service_templates_control_idx on service_templates (id) where control <> 'normal';
create index if not exists subcategory_profiles_permiso_idx on subcategory_profiles (subcategory_id) where control = 'permiso';

-- LA definición de «subcategoría que pide permiso»: en permiso y con su categoría encendida. Nadie más mira subcategory_profiles.control para decidir (guardián controlEnTodoLector).
create or replace view subcategorias_piden_permiso as
  select p.subcategory_id, p.license_need, p.control_at, p.control_grace_until
    from subcategory_profiles p join subcategories s on s.id = p.subcategory_id join categories c on c.id = s.category_id
   where p.control = 'permiso' and c.catalog_on;

-- Lo que puede tener control, para el cortocircuito de CONTROL_OK: una lectura por consulta. En plpgsql para que cada conexión guarde su plan y la lista de una
-- categoría no cargue con planear estas dos tablas en cada sitio que lee artículos.
create or replace function plantillas_con_control() returns bigint[] language plpgsql stable as $$
begin return coalesce((select array_agg(t.id) from service_templates t where t.control <> 'normal'), '{}'); end $$;
create or replace function subcategorias_en_permiso() returns text[] language plpgsql stable as $$
begin return coalesce((select array_agg(p.subcategory_id) from subcategorias_piden_permiso p), '{}'); end $$;

-- Un negocio con TODAS sus subcategorías en permiso (P3): solo se pregunta por lo que no tiene subcategoría, y solo si alguna está en permiso.
create or replace function negocio_en_permiso(p_business text) returns boolean language plpgsql stable as $$
begin return exists (select 1 from businesses b where b.id = p_business and cardinality(b.subcategory_ids) > 0 and b.subcategory_ids <@ subcategorias_en_permiso()); end $$;

-- LA regla de un artículo con control (P1, P3 y P6), en un solo sitio: la llaman CONTROL_OK (apps/web/lib/visible-publico.ts), solo para lo que tiene control.
create or replace function articulo_permitido(p_business text, p_template bigint, p_subcategory text, p_created timestamptz, p_state text default null) returns boolean language plpgsql stable as $$
begin
  return
    -- La plantilla: permiso = la licencia vigente del negocio; abogado = encendida (un apagado normal no oculta lo que un negocio ya creó).
    not exists (select 1 from service_templates t where t.id = p_template
                   and case t.control when 'permiso' then not permiso_vigente(p_business, t.license_need, now(), p_state) when 'abogado' then t.status = 'off' else false end)
    -- La subcategoría: la suya o, sin subcategoría y con TODAS las del negocio en permiso, las del negocio. Lo publicado antes del control sigue mientras dure su plazo.
    and not exists (select 1 from subcategorias_piden_permiso p
                     where case when p_subcategory is not null then p.subcategory_id = p_subcategory
                                else exists (select 1 from businesses b where b.id = p_business and p.subcategory_id = any(b.subcategory_ids)
                                                and not exists (select 1 from unnest(b.subcategory_ids) u(id) where not exists (select 1 from subcategorias_piden_permiso q where q.subcategory_id = u.id))) end
                       and not (p_state is null and coalesce(p_created < p.control_at, false) and (p.control_grace_until is null or now() < p.control_grace_until))
                       and not permiso_vigente(p_business, p.license_need, now(), p_state));
end $$;

-- El servicio va a la dirección del cliente (P4): en otro estado, lo que pide permiso lo pide también allí, y sin regla allí no se reserva. El plazo de lo ya publicado (P3)
-- es del estado del negocio y no cuenta fuera. En su mismo estado ya decidió CONTROL_OK. Sin saber el estado de la dirección, lo que tiene control solo pasa con una regla federal.
create or replace function articulo_en_estado(p_item bigint, p_state text) returns boolean language plpgsql stable as $$
begin
  return not exists (select 1 from items i join businesses b on b.id = i.business_id join cities c on c.id = b.city_id
                      where i.id = p_item and c.state is distinct from p_state
                        and (i.template_id = any (plantillas_con_control()) or cardinality(subcategorias_en_permiso()) > 0)
                        and not articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at, coalesce(p_state, '--')));
end $$;

-- La novedad u oferta ligada a un artículo: sale si el artículo puede salir (NOVEDAD_CONTROL_OK). Lo que no tiene control no llama a la regla.
create or replace function novedad_permitida(p_item bigint) returns boolean language plpgsql stable as $$
begin
  return not exists (select 1 from items i where i.id = p_item
                        and (i.template_id = any (plantillas_con_control()) or cardinality(subcategorias_en_permiso()) > 0)
                        and not articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at));
end $$;

-- La fuerza del perfil cuenta los servicios que se ven, los mismos que SERVICIOS_CONTADOS (lib/visible-publico.ts): lo que su control no deja salir no suma.
-- El cuerpo es el de la 0531 con esa línea.
create or replace function perfil_fuerza(bid text) returns smallint language sql stable as $$
  select (30
    + case when (case when exists (select 1 from items i where i.business_id = b.id and i.module = 'svc' and (i.subcategory_id is not null or i.template_id is not null))
                        or (exists (select 1 from items i where i.business_id = b.id and i.module = 'svc')
                            and exists (select 1 from categories k where k.id = b.category_id and k.counts_loose_rows))
                      then (select count(*) from items i where i.business_id = b.id and i.module = 'svc' and i.removed_at is null and i.sell and i.status = 'live' and not i.is_extra
                              and (((i.template_id is null or i.template_id <> all ((select plantillas_con_control())::bigint[])) and case when i.subcategory_id is not null then i.subcategory_id <> all ((select subcategorias_en_permiso())::text[]) else (select subcategorias_en_permiso()) = '{}' or not negocio_en_permiso(i.business_id) end) or articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at))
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

-- Funciones nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
