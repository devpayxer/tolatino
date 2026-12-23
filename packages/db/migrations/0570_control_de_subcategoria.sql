-- 0570 · 22 dic · CA-7a, porción C, pieza C-0a (docs/diseno/plan/ca7a-c.md, regla 1; P2 y P3 de ca7a.md; permisos). El control de una subcategoría entera, en su tabla.
--   · subcategory_controls (una fila = la subcategoría tiene control; sin fila = normal): 'permiso' con su clase, o 'abogado' con su motivo ES/EN. Es la ÚNICA fuente: vivía en
--     subcategory_profiles (0533) y muchas subcategorías no tienen perfil. Lo que había allí se copia con su fecha y su plazo; esas columnas quedan como estaban, nadie las lee y
--     la base rechaza escribirlas (la app anterior las lee mientras cambia la versión).
--   · Abogado: nadie la agrega ni agrega sus sugeridos (el alta, el panel y el equipo leen subcategorias_controladas) y lo suyo no sale ni se reserva, tenga la licencia que tenga.
--     Lo publicado ANTES de que el control empezara sigue, igual que en permiso (P3): control_at se pone también para abogado, la primera vez que actúa, y no se mueve al cambiar
--     de permiso a abogado o al revés; control_grace_until es su plazo (nulo = sin plazo).
--   · Una definición, la vista subcategorias_controladas (con su categoría encendida); subcategorias_piden_permiso es su parte de permiso (licencias y panel).
--     subcategorias_en_permiso(), y con ella negocio_en_permiso y negocios_en_permiso, son ahora las que tienen CUALQUIER control: conservan el nombre porque CONTROL_OK
--     (apps/web/lib/visible-publico.ts) las lee en cada consulta, también en la app anterior.
--   · articulo_permitido: abogado no lo cumple ninguna licencia. subcategory_merges_control: fusionar o separar tampoco quita el de abogado.
--   · Belleza: 22, 31, 33, 36 y 40 en abogado y 35 en permiso, solo si existen. La categoría sigue apagada: nada cambia hasta encenderla.
--   · Una clase más: autoridad_corredor_fmcsa, con su licencia (el número MC de corredor, que no es el de transportista fmcsa_mc) y su regla federal. No queda en ninguna categoría
--     (license_kind_categories): solo se ofrece a quien tenga algo que la pida.
--
-- compatible: una tabla y una vista nuevas; las funciones y la otra vista conservan firma y columnas. La app anterior sigue ocultando lo que tiene control. Si en esos minutos alguien
--   cambia ahí el control de una subcategoría, la base lo rechaza en vez de perderlo.
-- Vuelta atrás: articulo_permitido, control_empieza, subcategory_profiles_control, subcategorias_en_permiso y la vista subcategorias_piden_permiso con el cuerpo de la 0533, y
--   subcategory_merges_control con el de la 0537 (las columnas de subcategory_profiles siguen con lo que tenían). La tabla puede quedarse. Con algo en abogado, no se vuelve atrás sin
--   apagar antes su categoría: la 0533 no lo conoce.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists subcategory_controls (
  subcategory_id      text primary key references subcategories (id),
  control             text not null check (control in ('permiso', 'abogado')),
  license_need        text,
  reason              jsonb,
  control_at          timestamptz,
  updated_at          timestamptz not null default now(),
  control_grace_until timestamptz,
  constraint subcategory_controls_clase check ((control = 'permiso') = (license_need is not null) and (license_need is null or license_need ~ '^[a-z0-9_]{2,40}$')),
  constraint subcategory_controls_motivo check ((control <> 'abogado' or reason is not null)
    and (reason is null or (jsonb_typeof(reason) = 'object' and coalesce(btrim(reason->>'es'), '') <> '' and coalesce(btrim(reason->>'en'), '') <> '')))
);

-- Lo que ya tenía control, con su fecha y su plazo (antes del disparador, que pone la fecha él).
insert into subcategory_controls (subcategory_id, control, license_need, control_at, control_grace_until)
select p.subcategory_id, 'permiso', p.license_need, p.control_at, p.control_grace_until from subcategory_profiles p where p.control = 'permiso'
on conflict (subcategory_id) do nothing;

-- Desde cuándo actúa: la primera vez que tiene control con su categoría encendida. La pone la base (nadie la escribe) y ya no se mueve: ni al cambiar de permiso a abogado (lo publicado
-- sin permiso no queda dado por bueno) ni al apagar y encender la categoría. Quitar el control borra la fila; ponerlo otra vez empieza de nuevo.
create or replace function subcategory_controls_fecha() returns trigger language plpgsql as $$
begin
  new.control_at := coalesce(case when tg_op = 'UPDATE' then old.control_at end,
    (select now() from subcategories s join categories c on c.id = s.category_id where s.id = new.subcategory_id and c.catalog_on));
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists subcategory_controls_fecha on subcategory_controls;
create trigger subcategory_controls_fecha before insert or update on subcategory_controls for each row execute function subcategory_controls_fecha();

-- Al encender la categoría (o al mover la subcategoría a una encendida) empieza lo que todavía no había empezado. Los disparadores son los de la 0533.
create or replace function control_empieza() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'categories' then
    update subcategory_controls k set control_at = now() from subcategories s where s.id = k.subcategory_id and s.category_id = new.id and k.control_at is null;
  else
    update subcategory_controls k set control_at = now() where k.subcategory_id = new.id and k.control_at is null;
  end if;
  return null;
end $$;

-- Las columnas de la 0533 ya no son el control: quedan como estaban y no se escriben.
create or replace function subcategory_profiles_control() returns trigger language plpgsql as $$
begin
  if (tg_op = 'INSERT' and (new.control <> 'normal' or new.license_need is not null))
     or (tg_op = 'UPDATE' and (new.control, new.license_need, new.control_at, new.control_grace_until) is distinct from (old.control, old.license_need, old.control_at, old.control_grace_until)) then
    raise exception 'El control de una subcategoría vive en subcategory_controls.' using errcode = 'check_violation', constraint = 'subcategory_profiles_sin_control';
  end if;
  return new;
end $$;

-- LA definición de «subcategoría con control»: tiene su fila y su categoría está encendida. Nadie más mira subcategory_controls para decidir (guardián controlEnTodoLector).
create or replace view subcategorias_controladas as
  select k.subcategory_id, k.control, k.license_need, k.reason, k.control_at, k.control_grace_until
    from subcategory_controls k join subcategories s on s.id = k.subcategory_id join categories c on c.id = s.category_id
   where c.catalog_on;
create or replace view subcategorias_piden_permiso as
  select k.subcategory_id, k.license_need, k.control_at, k.control_grace_until from subcategorias_controladas k where k.control = 'permiso';

-- Las que tienen cualquier control (permiso o abogado), para el cortocircuito de CONTROL_OK: una lectura por consulta.
create or replace function subcategorias_en_permiso() returns text[] language plpgsql stable as $$
begin return coalesce((select array_agg(k.subcategory_id) from subcategorias_controladas k), '{}'); end $$;

-- LA regla de un artículo con control (P1, P3 y P6). El cuerpo es el de la 0533; cambia la subcategoría: abogado no lo cumple ninguna licencia.
create or replace function articulo_permitido(p_business text, p_template bigint, p_subcategory text, p_created timestamptz, p_state text default null) returns boolean language plpgsql stable as $$
begin
  return
    -- La plantilla: permiso = la licencia vigente del negocio; abogado = encendida (un apagado normal no oculta lo que un negocio ya creó).
    not exists (select 1 from service_templates t where t.id = p_template
                   and case t.control when 'permiso' then not permiso_vigente(p_business, t.license_need, now(), p_state) when 'abogado' then t.status = 'off' else false end)
    -- La subcategoría: la suya o, sin subcategoría y con TODAS las del negocio con control, las del negocio. Lo publicado antes del control sigue mientras dure su plazo.
    and not exists (select 1 from subcategorias_controladas p
                     where case when p_subcategory is not null then p.subcategory_id = p_subcategory
                                else exists (select 1 from businesses b where b.id = p_business and p.subcategory_id = any(b.subcategory_ids)
                                                and not exists (select 1 from unnest(b.subcategory_ids) u(id) where not exists (select 1 from subcategorias_controladas q where q.subcategory_id = u.id))) end
                       and not (p_state is null and coalesce(p_created < p.control_at, false) and (p.control_grace_until is null or now() < p.control_grace_until))
                       and (p.control = 'abogado' or not permiso_vigente(p_business, p.license_need, now(), p_state)));
end $$;

-- Fusionar y separar no quitan el control (P2). La regla es la de la 0537, leída de la tabla nueva y también para abogado. Los textos ES/EN: lib/catalogo-errores.ts.
create or replace function subcategory_merges_control() returns trigger language plpgsql as $$
declare a record; b record;
begin
  select s.name->>'es' as es, case k.control when 'permiso' then 'permiso:' || k.license_need when 'abogado' then 'abogado' else 'normal' end as ctl, coalesce(k.control_at, 'infinity') as desde, coalesce(k.control_grace_until, 'infinity') as gracia into a
    from subcategories s left join subcategory_controls k on k.subcategory_id = s.id where s.id = new.from_id;
  select s.name->>'es' as es, case k.control when 'permiso' then 'permiso:' || k.license_need when 'abogado' then 'abogado' else 'normal' end as ctl, coalesce(k.control_at, 'infinity') as desde, coalesce(k.control_grace_until, 'infinity') as gracia into b
    from subcategories s left join subcategory_controls k on k.subcategory_id = s.id where s.id = new.into_id;
  if tg_op = 'INSERT' then
    new.into_control := b.ctl;
    if a.ctl <> 'normal' and a.ctl <> b.ctl then
      raise exception '%', case when a.ctl = 'abogado' then format('Fusionar quitaría el control: «%s» la revisa un abogado y «%s» no.', a.es, b.es) else format('Fusionar quitaría el permiso: «%s» lo pide y «%s» no pide el mismo.', a.es, b.es) end
        using errcode = 'check_violation', constraint = 'subcategory_merges_control';
    elsif a.ctl <> 'normal' and (b.desde > a.desde or b.gracia > a.gracia) then
      raise exception '%', case when a.ctl = 'abogado' then format('Fusionar daría más plazo: «%s» la revisa un abogado desde antes o con menos plazo que «%s».', a.es, b.es) else format('Fusionar daría más plazo: «%s» pide el permiso desde antes o con menos plazo que «%s».', a.es, b.es) end
        using errcode = 'check_violation', constraint = 'subcategory_merges_control';
    end if;
  elsif old.undone_at is null and new.undone_at is not null and b.ctl <> 'normal' and b.ctl <> old.into_control and a.ctl <> b.ctl then
    raise exception '%', case when b.ctl = 'abogado' then format('Separar quitaría el control: «%s» la revisa un abogado desde que se fusionaron y «%s» no.', b.es, a.es) else format('Separar quitaría el permiso: «%s» lo pide desde que se fusionaron y «%s» no pide el mismo.', b.es, a.es) end
      using errcode = 'check_violation', constraint = 'subcategory_merges_control';
  end if;
  return new;
end $$;

-- Belleza: las cinco que revisa un abogado (los motivos de su lista aprobada) y la 35, que pide su permiso entera.
insert into subcategory_controls (subcategory_id, control, license_need, reason)
select v.sub, v.control, v.need, v.motivo::jsonb from (values
  ('NEG-BELL-22', 'abogado', null, '{"es":"Quién puede usar láser (esteticista, técnico con supervisión médica o solo clínica) cambia por estado y puede ser práctica médica; es salud y hay que interpretar la ley.","en":"Who may use a laser (esthetician, technician under medical supervision or clinic only) varies by state and it can be medical practice; it is a health matter and the law has to be interpreted."}'),
  ('NEG-BELL-31', 'abogado', null, '{"es":"Blanquear dientes fuera de un consultorio puede ser práctica dental no autorizada; es salud y hay que interpretar la ley.","en":"Whitening teeth outside a dental office can be unauthorized dental practice; it is a health matter and the law has to be interpreted."}'),
  ('NEG-BELL-33', 'abogado', null, '{"es":"El láser para borrar tatuajes puede exigir supervisión médica según el estado; es salud y hay que interpretar la ley.","en":"Laser tattoo removal may require medical supervision depending on the state; it is a health matter and the law has to be interpreted."}'),
  ('NEG-BELL-36', 'abogado', null, '{"es":"Los títulos de dietista y nutricionista están protegidos en muchos estados; si un coach puede ofrecer esto y cómo nombrarlo es interpretar la ley y es salud.","en":"The titles dietitian and nutritionist are protected in many states; whether a coach may offer this and what to call it means interpreting the law, and it is a health matter."}'),
  ('NEG-BELL-40', 'abogado', null, '{"es":"En varios estados la cosmetología fuera de un salón con licencia solo se permite en casos puntuales; no basta mostrar una licencia, hay que interpretar la ley.","en":"In several states cosmetology outside a licensed salon is only allowed in specific cases; showing a license is not enough, the law has to be interpreted."}'),
  ('NEG-BELL-35', 'permiso', 'permiso_arte_corporal', null)
) v(sub, control, need, motivo) join subcategories s on s.id = v.sub
on conflict (subcategory_id) do nothing;

-- El corredor de carga: la licencia federal que cumple su clase, igual en todos los estados. NEG-PRO es donde se sembró (la columna es obligatoria); en qué categorías se ofrece
-- lo dice license_kind_categories, y ahí no queda: solo la ve quien tiene algo que la pide.
insert into license_kinds (key, category_id, title, can, cannot, issuer, registry_site, registry_url, number_label, sort) values
  ('fmcsa_corredor', 'NEG-PRO', '{"es":"Autoridad de corredor de carga (FMCSA)","en":"Freight broker authority (FMCSA)"}', '{"es":"Buscar y contratar carga para camiones de otros.","en":"Find and arrange freight for other people''s trucks."}', null,
   '{"es":"Departamento de Transporte de EE. UU. (FMCSA)","en":"U.S. Department of Transportation (FMCSA)"}', 'safer.fmcsa.dot.gov', 'https://safer.fmcsa.dot.gov/CompanySnapshot.aspx', 'MC #', 11)
on conflict (key) do nothing;
delete from license_kind_categories where kind = 'fmcsa_corredor';
insert into license_rules (license_class, scope, kind) values ('autoridad_corredor_fmcsa', 'US', 'fmcsa_corredor') on conflict do nothing;

-- Tabla, vista y función nuevas: los privilegios mínimos de la app al día (guardián rolesMinimoPrivilegio).
select tolatino_privilegios();

commit;
