-- 0533 · 22 dic · CA-7a, porción P (docs/diseno/plan/ca7a.md, P1, P3 y P6; decisión DH; permisos). Con permiso_vigente (0532) ya hay quien compruebe la licencia:
--   · service_templates: lo que pide permiso se puede encender SOLO si su clase tiene una regla encendida (license_rules), y sale solo del negocio que lo tiene vigente
--     (articulo_permitido, abajo). Lo de abogado entra apagado y solo lo enciende una persona del equipo (updated_by: cat:encender, motivo y auditoría en plantillaEstado y
--     plantillaControl); una carga, no. Lo hace cumplir un disparador, que sustituye al check de la 0528 (cerraba todo mientras no existía el motor) y falla con su mismo nombre.
--   · subcategory_profiles.control ('normal', 'permiso') con su license_need: una subcategoría entera que pide permiso, también para lo escrito a mano. Lo que ya estaba
--     publicado cuando se puso el control NO se oculta (P3): sigue hasta control_grace_until; sin fecha (el fundador no ha dicho el plazo) sigue sin límite. Lo creado
--     después sí lo pide. control_at lo pone la base. Ninguna subcategoría queda en permiso aquí: lo pone cada carga.
--   · articulo_permitido(negocio, plantilla, subcategoría, creado): la regla entera de un artículo con control.
--   · Dos índices parciales, del tamaño de lo que tiene control: lo normal ni siquiera lee la fila de su plantilla.
--
-- compatible: columnas con valor de fábrica y un check cambiado por un disparador que cierra lo mismo mientras una clase no tenga regla. La app anterior no enciende lo que tiene control (plantillaEstado lo rechaza) y no
--   lee las columnas nuevas: mientras el servidor cambia de versión nada con control está encendido ni hay subcategorías en permiso.
-- Vuelta atrás: apagar lo que tenga control (update service_templates set status = 'off' where control <> 'normal'), quitar el disparador service_templates_encender y volver a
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
    ('subcategory_profiles', 'subcategory_profiles_control_clase', $c$(control = 'permiso') = (license_need is not null) and (control = 'permiso') = (control_at is not null)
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

-- Desde cuándo pide permiso: lo pone la base al pasar a permiso (nadie lo escribe) y no se mueve al cambiar otra cosa del perfil.
create or replace function subcategory_profiles_control() returns trigger language plpgsql as $$
begin
  if new.control = 'permiso' then
    new.control_at := case when tg_op = 'UPDATE' and old.control = 'permiso' then old.control_at else now() end;
  else
    new.control_at := null; new.control_grace_until := null; new.license_need := null;
  end if;
  return new;
end $$;
drop trigger if exists subcategory_profiles_control on subcategory_profiles;
create trigger subcategory_profiles_control before insert or update of control, license_need, control_at, control_grace_until on subcategory_profiles
  for each row execute function subcategory_profiles_control();

create index if not exists service_templates_control_idx on service_templates (id) where control <> 'normal';
create index if not exists subcategory_profiles_permiso_idx on subcategory_profiles (subcategory_id) where control = 'permiso';

-- Lo que puede tener control, para el cortocircuito de CONTROL_OK: una lectura por consulta. En plpgsql para que cada conexión guarde su plan y la lista de una
-- categoría no cargue con planear estas dos tablas en cada sitio que lee artículos.
create or replace function plantillas_con_control() returns bigint[] language plpgsql stable as $$
begin return coalesce((select array_agg(t.id) from service_templates t where t.control <> 'normal'), '{}'); end $$;
create or replace function subcategorias_en_permiso() returns text[] language plpgsql stable as $$
begin return coalesce((select array_agg(p.subcategory_id) from subcategory_profiles p where p.control = 'permiso'), '{}'); end $$;

-- Un negocio con TODAS sus subcategorías en permiso (P3): solo se pregunta por lo que no tiene subcategoría, y solo si alguna está en permiso.
create or replace function negocio_en_permiso(p_business text) returns boolean language plpgsql stable as $$
begin return exists (select 1 from businesses b where b.id = p_business and cardinality(b.subcategory_ids) > 0 and b.subcategory_ids <@ subcategorias_en_permiso()); end $$;

-- LA regla de un artículo con control (P1, P3 y P6), en un solo sitio: la llaman CONTROL_OK (apps/web/lib/visible-publico.ts), solo para lo que tiene control.
create or replace function articulo_permitido(p_business text, p_template bigint, p_subcategory text, p_created timestamptz) returns boolean language plpgsql stable as $$
begin
  return
    -- La plantilla: permiso = la licencia vigente del negocio; abogado = encendida (un apagado normal no oculta lo que un negocio ya creó).
    not exists (select 1 from service_templates t where t.id = p_template
                   and case t.control when 'permiso' then not permiso_vigente(p_business, t.license_need) when 'abogado' then t.status = 'off' else false end)
    -- La subcategoría: la suya o, sin subcategoría y con TODAS las del negocio en permiso, las del negocio. Lo publicado antes del control sigue mientras dure su plazo.
    and not exists (select 1 from subcategory_profiles p
                     where p.control = 'permiso'
                       and case when p_subcategory is not null then p.subcategory_id = p_subcategory
                                else exists (select 1 from businesses b where b.id = p_business and p.subcategory_id = any(b.subcategory_ids)
                                                and not exists (select 1 from unnest(b.subcategory_ids) u(id) where not exists (select 1 from subcategory_profiles q where q.subcategory_id = u.id and q.control = 'permiso'))) end
                       and not (p_created < p.control_at and (p.control_grace_until is null or now() < p.control_grace_until))
                       and not permiso_vigente(p_business, p.license_need));
end $$;

-- La novedad u oferta ligada a un artículo: sale si el artículo puede salir (NOVEDAD_CONTROL_OK). Lo que no tiene control no llama a la regla.
create or replace function novedad_permitida(p_item bigint) returns boolean language plpgsql stable as $$
begin
  return not exists (select 1 from items i where i.id = p_item
                        and (i.template_id = any (plantillas_con_control()) or cardinality(subcategorias_en_permiso()) > 0)
                        and not articulo_permitido(i.business_id, i.template_id, i.subcategory_id, i.created_at));
end $$;

-- Funciones nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
