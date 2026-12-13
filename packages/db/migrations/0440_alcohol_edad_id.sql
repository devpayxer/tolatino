-- 0440 · 9al-2 (decisión BQ, 13 dic; plan docs/diseno/plan/alcohol.md §3.3, §3.7, §4.2, §4.3, §4.7). Edad e identificación del bloque alcohol: datos y servidor,
-- sin pantallas. Todo detrás de la bandera del bloque (alcohol.venta, apagada; F1): nada de esto vende por sí solo, lo pregunta la decisión (0442, 9al-5).
-- Lo escribe un modelo y lo revisa otro (regla 14: datos personales, permisos, migración).
--
-- Principio (F3 del fundador, 13 dic): se guarda lo mínimo que prueba que se preguntó, el RESULTADO, nunca el documento. La fecha de nacimiento se pide y se
-- calcula en el servidor de la app (lib/alcohol-edad.ts, lib/alcohol-id.ts) y NO llega a la base: aquí solo entran «ok» o «menor» con su fecha de
-- declaración, y en la revisión de la identificación solo los sí/no (edad, vencimiento, nombre, foto, sobriedad). Ni fecha, ni número, ni imagen de ningún
-- ID, en ninguna columna (guardianes sinFechaDeNacimiento y sinImagenDeID, sin tocarlos).
--
-- (1) age_attestations (solo inserción): la declaración de 21+ de la persona, con su contexto (checkout · cuenta), la versión del texto que aceptó y, cuando
--     hay pedido, su operación (se pone una sola vez, de vacía a la operación de la MISMA persona). La escribe solo alcohol_edad_declarar (exige quién pide,
--     la espera tras un «menor» y el tope del día, todo en Configuración). edad_21_vigente(persona): hay un «ok» dentro de alcohol_edad_recordar_dias y
--     ningún «menor» posterior (por id: se escriben en fila, tras el candado por persona).
-- (2) alcohol_id_checks (solo inserción): la constancia de que quien entrega (repartidor del negocio, en la puerta) o el equipo (en el mostrador) revisó la
--     identificación en la mano, con su resultado. La escribe solo alcohol_id_registrar (exige quién pide; repartidor = el asignado a ESE pedido, en camino;
--     equipo = dueño o miembro activo, pedido para recoger y listo; nunca la persona del pedido; tope de intentos por pedido). La base repite que «ok»
--     exige los cinco sí y que cada resultado negativo dice qué falló. Un «no» se registra SIEMPRE (también después de un «ok»: lo deja sin valor) y tras
--     «menor», «tomado» o «no_coincide» el pedido ya no admite «ok» (vuelve a la tienda, plan §4.4). alcohol_revision_ok(op, quien) = la última «ok» sin
--     ningún «no» posterior, de nadie (lo que exigirán «Entregado» y «Lo recogió», 9al-6/9al-7); alcohol_revision_de(op) = lo que ve quien pide (la persona
--     del pedido, sin la ubicación ni quién revisó; quien revisó y el negocio, sin la ubicación; el equipo y el sistema, todo).
-- (3) operations.alcohol: el pedido lleva alcohol (lo pone la venta, 9al-5). Una vez verdadero no se quita (un pedido con alcohol no deja de pedir la ID).
--     customer_user_id = la persona del pedido (copiada del pedido por el disparador): el archivo de «Tus datos» de quien pidió trae sus revisiones; el de
--     quien revisó no (by_user_id no exporta, como delivery_proofs.actor_id).
-- (4) RLS forzada en las dos tablas (packages/db/rls.json): age_attestations, «persona»; alcohol_id_checks, «sistema» (la persona y el negocio leen por
--     alcohol_revision_de, que filtra y quita la ubicación). Las dos se escriben SOLO por sus funciones: la app no tiene insert, update ni delete en ellas.
-- (5) Configuración: alcohol_edad_recordar_dias (180), alcohol_edad_espera_horas (24), alcohol_edad_intentos_dia (5), alcohol_id_intentos (5).
--
-- compatible: dos tablas, cuatro claves y una columna nuevas (con su valor de fábrica, false); la app anterior no las usa. El disparador de operations solo
-- mira la columna nueva. Volver atrás: la app anterior no las lee; nada se borra (se contrae con su motivo en una migración propia si hiciera falta).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── (5) Configuración ──
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('alcohol_edad_recordar_dias', 30, 365, 180, '{"es":"días","en":"days"}', 'negocios', '{"es":"Alcohol · cuánto vale la declaración de 21 o más","en":"Alcohol · how long the 21+ statement lasts"}',
    '{"es":"Pasado este plazo, al pagar un pedido con alcohol se vuelve a pedir la fecha de nacimiento. La fecha no se guarda: solo el resultado.","en":"After this, paying for an order with alcohol asks for the date of birth again. The date is not kept: only the result."}', true, null, null, 2401),
  ('alcohol_edad_espera_horas', 1, 168, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Alcohol · espera tras declarar menos de 21","en":"Alcohol · wait after stating under 21"}',
    '{"es":"Quien declara menos de 21 años no puede volver a declarar durante este tiempo.","en":"Someone who states they are under 21 cannot state again during this time."}', true, null, null, 2402),
  ('alcohol_edad_intentos_dia', 2, 20, 5, '{"es":"intentos","en":"tries"}', 'negocios', '{"es":"Alcohol · declaraciones de edad al día","en":"Alcohol · age statements per day"}',
    '{"es":"Cuántas veces una cuenta puede declarar su edad en 24 horas.","en":"How many times an account can state its age in 24 hours."}', true, null, null, 2403),
  ('alcohol_id_intentos', 2, 10, 5, '{"es":"intentos","en":"tries"}', 'repartidor', '{"es":"Alcohol · revisiones de identificación por pedido","en":"Alcohol · ID checks per order"}',
    '{"es":"Después, el pedido no admite otra revisión: vuelve a la tienda y lo ve el equipo.","en":"After that, the order takes no more checks: it goes back to the store and the team reviews it."}', true, null, null, 2404)
on conflict (key) do nothing;

-- ── (3) El pedido lleva alcohol ──
alter table operations add column if not exists alcohol boolean not null default false;
create or replace function operations_alcohol_no_se_quita() returns trigger language plpgsql as $$
begin
  if old.alcohol and not new.alcohol then
    raise exception 'alcohol: un pedido con alcohol no deja de tenerlo / an order with alcohol keeps it' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists operations_alcohol_no_se_quita on operations;
create trigger operations_alcohol_no_se_quita before update of alcohol on operations for each row
  when (old.alcohol is distinct from new.alcohol) execute function operations_alcohol_no_se_quita();

-- ── Solo inserción (las dos tablas) ──
create or replace function alcohol_solo_insercion() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  raise exception 'alcohol: % es de solo inserción / insert only', tg_table_name using errcode = 'check_violation';
end $$;

-- ── (1) La declaración de 21+ ──
create table if not exists age_attestations (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references users (id),
  city_id       text not null references cities (id),
  min_age       smallint not null default 21 check (min_age = 21),
  result        text not null check (result in ('ok', 'menor')),
  context       text not null check (context in ('checkout', 'cuenta')),
  operation_id  bigint references operations (id),
  terms_version text not null check (terms_version ~ '^[a-z0-9][a-z0-9._-]{2,39}$'),
  declared_at   timestamptz not null default now()
);
create index if not exists age_attestations_persona on age_attestations (user_id, declared_at desc);
create index if not exists age_attestations_ciudad on age_attestations (city_id, declared_at desc);
create index if not exists age_attestations_op on age_attestations (operation_id) where operation_id is not null;

-- Solo por alcohol_edad_declarar (marca local a su transacción) o por el dueño (migraciones, semilla, pruebas). La hora la pone la base.
create or replace function age_attestations_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (acceso_es_dueno() or coalesce(current_setting('tl.alc_edad', true), '') = '1') then
    raise exception 'alcohol: la declaración de edad se escribe solo con alcohol_edad_declarar / only through alcohol_edad_declarar' using errcode = '42501';
  end if;
  -- La hora del reloj (no la del inicio de la transacción): se escribe tras el candado por persona, así el orden del id y el de la hora coinciden.
  new.declared_at := clock_timestamp(); new.min_age := 21;
  if new.operation_id is not null then
    -- La ciudad, la del pedido (de la MISMA persona).
    select o.city_id into new.city_id from operations o where o.id = new.operation_id and o.user_id = new.user_id;
    if not found then
      raise exception 'alcohol: la declaración es de la persona del pedido / the statement belongs to the person who ordered' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists age_attestations_antes on age_attestations;
create trigger age_attestations_antes before insert on age_attestations for each row execute function age_attestations_antes();

-- Solo inserción, con UNA salvedad: la operación se pone una vez (de vacía a un pedido de la misma persona). Nada más cambia; nada se borra.
create or replace function age_attestations_inmutable() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and old.operation_id is null and new.operation_id is not null
     and (to_jsonb(new) - 'operation_id') = (to_jsonb(old) - 'operation_id')
     and exists (select 1 from operations o where o.id = new.operation_id and o.user_id = new.user_id) then
    return new;
  end if;
  raise exception 'alcohol: la declaración de edad es de solo inserción / the age statement is insert only' using errcode = 'check_violation';
end $$;
drop trigger if exists age_attestations_inmutable on age_attestations;
create trigger age_attestations_inmutable before update or delete on age_attestations for each row execute function age_attestations_inmutable();
drop trigger if exists age_attestations_sin_vaciar on age_attestations;
create trigger age_attestations_sin_vaciar before truncate on age_attestations for each statement execute function alcohol_solo_insercion();

-- La vigente: un «ok» dentro del plazo y ningún «menor» posterior (por id).
create or replace function edad_21_vigente(p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from age_attestations a
     where a.user_id = p_user and a.result = 'ok'
       and a.declared_at > now() - make_interval(days => cfg_int('alcohol_edad_recordar_dias'))
       and not exists (select 1 from age_attestations m where m.user_id = p_user and m.result = 'menor' and m.id > a.id))
$$;

-- Declarar: exige que la pida la MISMA persona (ni el equipo ni el sistema declaran por nadie; el dueño, en pruebas), la espera tras un «menor» y el tope
-- del día; inserta el resultado. La fecha NUNCA llega aquí.
create or replace function alcohol_edad_declarar(p_user uuid, p_city text, p_result text, p_context text, p_terms text, p_op bigint) returns jsonb
  language plpgsql security definer set search_path = public, pg_temp as $$
declare ult age_attestations; n integer; nid bigint;
begin
  perform acceso_exigir_persona(p_user, 'alcohol_edad_declarar');
  if not (acceso_es_dueno() or (p_user is not null and acceso_usuario() is not distinct from p_user)) then
    raise exception 'alcohol: la edad la declara solo la persona / only the person states their age' using errcode = '42501';
  end if;
  if p_result not in ('ok', 'menor') then raise exception 'alcohol: resultado inválido (%)', p_result; end if;
  if not exists (select 1 from cities c where c.id = p_city) then raise exception 'alcohol: ciudad inválida'; end if;
  perform pg_advisory_xact_lock(hashtextextended('alcohol_edad:' || p_user::text, 0));
  select * into ult from age_attestations a where a.user_id = p_user and a.result = 'menor' order by a.id desc limit 1;
  if ult.id is not null and ult.declared_at > now() - make_interval(hours => cfg_int('alcohol_edad_espera_horas')) then
    return jsonb_build_object('ok', false, 'motivo', 'espera', 'hasta', ult.declared_at + make_interval(hours => cfg_int('alcohol_edad_espera_horas')));
  end if;
  select count(*) into n from age_attestations a where a.user_id = p_user and a.declared_at > now() - interval '24 hours';
  if n >= cfg_int('alcohol_edad_intentos_dia') then
    return jsonb_build_object('ok', false, 'motivo', 'intentos');
  end if;
  perform set_config('tl.alc_edad', '1', true);
  insert into age_attestations (user_id, city_id, result, context, operation_id, terms_version)
    values (p_user, p_city, p_result, p_context, p_op, p_terms) returning id into nid;
  perform set_config('tl.alc_edad', '0', true);
  return jsonb_build_object('ok', true, 'id', nid, 'resultado', p_result, 'despues_de_menor', ult.id is not null);
end $$;

-- ── (2) La revisión de la identificación en la mano ──
create table if not exists alcohol_id_checks (
  id            bigint generated always as identity primary key,
  operation_id  bigint not null references operations (id),
  city_id       text not null references cities (id),
  business_id   text not null references businesses (id),
  where_at      text not null check (where_at in ('puerta', 'mostrador', 'mesa')),
  by_kind       text not null check (by_kind in ('repartidor', 'equipo', 'drive', 'uber')),
  by_user_id    uuid references users (id),
  -- La persona del pedido (la pone el disparador desde operations.user_id; nunca se escribe a mano): por ella sale en «Tus datos» de quien pidió.
  customer_user_id uuid not null references users (id),
  ext_ref       text check (ext_ref ~ '^[A-Za-z0-9_-]{3,80}$'),
  result        text not null check (result in ('ok', 'sin_id', 'menor', 'id_vencida', 'no_coincide', 'tomado', 'se_nego', 'no_esta')),
  id_kind       text check (id_kind in ('licencia', 'id_estatal', 'pasaporte', 'militar', 'otro')),
  id_state      text check (id_state ~ '^[A-Z]{2}$'),
  id_expiry_ok  boolean,
  age_ok        boolean,
  name_ok       boolean,
  photo_ok      boolean,
  sober_ok      boolean,
  geo           geography(Point, 4326),
  checked_at    timestamptz not null default now(),
  constraint alcohol_id_checks_quien check ((by_kind in ('repartidor', 'equipo') and by_user_id is not null) or (by_kind in ('drive', 'uber') and ext_ref is not null)),
  -- «ok» solo con la identificación vista y los cinco sí; sin identificación a la vista, ningún sí/no; cada «no» dice qué falló.
  constraint alcohol_id_checks_ok check (result <> 'ok' or (id_kind is not null and id_expiry_ok and age_ok and name_ok and photo_ok and sober_ok)),
  constraint alcohol_id_checks_sin_id check (result not in ('sin_id', 'se_nego', 'no_esta')
    or (id_kind is null and id_expiry_ok is null and age_ok is null and name_ok is null and photo_ok is null and sober_ok is null)),
  constraint alcohol_id_checks_motivo check (
    (result <> 'menor' or (id_kind is not null and age_ok = false))
    and (result <> 'id_vencida' or (id_kind is not null and id_expiry_ok = false))
    and (result <> 'no_coincide' or (id_kind is not null and (name_ok = false or photo_ok = false)))
    and (result <> 'tomado' or sober_ok = false))
);
create index if not exists alcohol_id_checks_op on alcohol_id_checks (operation_id, id desc);
create index if not exists alcohol_id_checks_ciudad on alcohol_id_checks (city_id, checked_at desc);
create index if not exists alcohol_id_checks_quien on alcohol_id_checks (by_user_id, checked_at desc) where by_user_id is not null;
create index if not exists alcohol_id_checks_negocio on alcohol_id_checks (business_id, checked_at desc);
create index if not exists alcohol_id_checks_cliente on alcohol_id_checks (customer_user_id, checked_at desc);

-- Solo por alcohol_id_registrar (o el dueño). La ciudad y el negocio salen del pedido, que tiene que llevar alcohol; la hora la pone la base.
create or replace function alcohol_id_checks_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o record;
begin
  if not (acceso_es_dueno() or coalesce(current_setting('tl.alc_id', true), '') = '1') then
    raise exception 'alcohol: la revisión de la identificación se escribe solo con alcohol_id_registrar / only through alcohol_id_registrar' using errcode = '42501';
  end if;
  select op.city_id, op.business_id, op.alcohol, op.user_id into o from operations op where op.id = new.operation_id;
  if not coalesce(o.alcohol, false) then raise exception 'alcohol: el pedido no lleva alcohol / the order has no alcohol' using errcode = 'check_violation'; end if;
  if new.by_user_id is not null and new.by_user_id = o.user_id then
    raise exception 'alcohol: nadie revisa la identificación de su propio pedido / nobody checks the ID on their own order' using errcode = 'check_violation';
  end if;
  new.city_id := o.city_id; new.business_id := o.business_id; new.customer_user_id := o.user_id; new.checked_at := now();
  return new;
end $$;
drop trigger if exists alcohol_id_checks_antes on alcohol_id_checks;
create trigger alcohol_id_checks_antes before insert on alcohol_id_checks for each row execute function alcohol_id_checks_antes();
drop trigger if exists alcohol_id_checks_inmutable on alcohol_id_checks;
create trigger alcohol_id_checks_inmutable before update or delete on alcohol_id_checks for each row execute function alcohol_solo_insercion();
drop trigger if exists alcohol_id_checks_sin_vaciar on alcohol_id_checks;
create trigger alcohol_id_checks_sin_vaciar before truncate on alcohol_id_checks for each statement execute function alcohol_solo_insercion();

-- Registrar: exige que la pida la MISMA persona que revisa (ni el equipo ni el sistema registran por nadie); comprueba que ESA persona puede revisar ESE
-- pedido y el tope de intentos. Un «no» se inserta siempre (deja sin valor cualquier «ok» anterior); un «ok» repetido de la misma persona, sin «no» en
-- medio, se devuelve tal cual (doble toque); tras «menor», «tomado» o «no_coincide» no hay «ok». Los sí/no los calcula el servidor; las fechas no llegan.
create or replace function alcohol_id_registrar(p_op bigint, p_by uuid, p_kind text, p_where text, p_result text, p_id_kind text, p_id_state text,
    p_exp boolean, p_age boolean, p_name boolean, p_photo boolean, p_sober boolean, p_lng double precision, p_lat double precision) returns jsonb
  language plpgsql security definer set search_path = public, pg_temp as $$
declare o record; ult record; n integer; nid bigint;
begin
  perform acceso_exigir_persona(p_by, 'alcohol_id_registrar');
  if not (acceso_es_dueno() or (p_by is not null and acceso_usuario() is not distinct from p_by)) then
    raise exception 'alcohol_id: la revisión la registra solo quien la hizo' using errcode = '42501';
  end if;
  select op.id, op.user_id, op.city_id, op.business_id, op.status, op.stage, op.mode, op.driver_id, op.alcohol into o from operations op where op.id = p_op for update;
  if o.id is null then raise exception 'alcohol_id: el pedido no existe'; end if;
  if not o.alcohol then raise exception 'alcohol_id: el pedido no lleva alcohol'; end if;
  if p_by = o.user_id then raise exception 'alcohol_id: nadie revisa su propio pedido'; end if;
  if o.status <> 'confirmed' then raise exception 'alcohol_id: el pedido ya no está activo'; end if;
  if p_kind = 'repartidor' then
    if p_where <> 'puerta' or o.mode is distinct from 'delivery' then raise exception 'alcohol_id: el repartidor revisa en la puerta de un pedido a domicilio'; end if;
    -- Solo el repartidor DEL NEGOCIO (business_id del pedido): el independiente (9w) nunca lleva alcohol.
    if not exists (select 1 from delivery_drivers d where d.id = o.driver_id and d.business_id = o.business_id and d.user_id = p_by and d.status = 'active') then raise exception 'alcohol_id: el pedido no es de este repartidor'; end if;
    if o.stage is distinct from 'on_the_way' then raise exception 'alcohol_id: el pedido todavía no va en camino'; end if;
  elsif p_kind = 'equipo' then
    if p_where <> 'mostrador' or o.mode is distinct from 'pickup' then raise exception 'alcohol_id: el negocio revisa en el mostrador de un pedido para recoger'; end if;
    if o.stage is distinct from 'ready' then raise exception 'alcohol_id: el pedido todavía no está listo'; end if;
    if not (exists (select 1 from businesses b where b.id = o.business_id and b.owner_user_id = p_by)
            or exists (select 1 from business_members m where m.business_id = o.business_id and m.user_id = p_by and m.status = 'active')) then
      raise exception 'alcohol_id: esta persona no es del negocio';
    end if;
  else
    raise exception 'alcohol_id: quien revisa no es válido (%)', p_kind;
  end if;
  -- En fila por pedido (el for update de arriba): el id dice el orden.
  select c.id, c.result, c.by_user_id into ult from alcohol_id_checks c where c.operation_id = p_op order by c.id desc limit 1;
  if p_result = 'ok' then
    if exists (select 1 from alcohol_id_checks c where c.operation_id = p_op and c.result in ('menor', 'tomado', 'no_coincide')) then
      return jsonb_build_object('ok', false, 'motivo', 'cerrado');
    end if;
    if ult.result = 'ok' and ult.by_user_id = p_by then return jsonb_build_object('ok', true, 'id', ult.id, 'resultado', 'ok', 'repetida', true); end if;
  end if;
  select count(*) into n from alcohol_id_checks c where c.operation_id = p_op;
  -- Pasado el tope, ya no entra nada… salvo el «no» que deja sin valor un «ok» (un «no» nunca se pierde).
  if n >= cfg_int('alcohol_id_intentos') and (p_result = 'ok' or ult.result is distinct from 'ok') then
    return jsonb_build_object('ok', false, 'motivo', 'intentos');
  end if;
  perform set_config('tl.alc_id', '1', true);
  insert into alcohol_id_checks (operation_id, city_id, business_id, where_at, by_kind, by_user_id, result, id_kind, id_state, id_expiry_ok, age_ok, name_ok, photo_ok, sober_ok, geo)
    values (p_op, o.city_id, o.business_id, p_where, p_kind, p_by, p_result, p_id_kind, p_id_state, p_exp, p_age, p_name, p_photo, p_sober,
            case when p_lng is not null and p_lat is not null then st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography end)
    returning id into nid;
  perform set_config('tl.alc_id', '0', true);
  return jsonb_build_object('ok', true, 'id', nid, 'resultado', p_result, 'repetida', false);
end $$;

-- La última «ok» de un pedido (de esa persona, si se dice) sin ningún «no» posterior de nadie: lo que exigen «Entregado» y «Lo recogió».
create or replace function alcohol_revision_ok(p_op bigint, p_by uuid) returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from alcohol_id_checks c
   where c.operation_id = p_op and c.result = 'ok' and (p_by is null or c.by_user_id = p_by)
     and not exists (select 1 from alcohol_id_checks x where x.operation_id = p_op and x.result <> 'ok' and x.id > c.id)
   order by c.id desc limit 1
$$;

-- Lo que ve quien pide: la persona del pedido (sin la ubicación ni quién revisó), quien revisó (lo suyo) y el negocio (sus pedidos), sin la ubicación;
-- el equipo y el sistema, todo. Sin declaración, nada (falla cerrada).
create or replace function alcohol_revision_de(p_op bigint) returns table (id bigint, result text, where_at text, by_kind text, by_user_id uuid, id_kind text,
    id_expiry_ok boolean, age_ok boolean, name_ok boolean, photo_ok boolean, sober_ok boolean, checked_at timestamptz, lat double precision, lng double precision)
  language sql stable security definer set search_path = public, pg_temp as $$
  select c.id, c.result, c.where_at, c.by_kind,
         case when acceso_ve_todo() or o.business_id = acceso_negocio() or c.by_user_id = acceso_usuario() then c.by_user_id end, c.id_kind, c.id_expiry_ok, c.age_ok, c.name_ok, c.photo_ok, c.sober_ok, c.checked_at,
         case when acceso_ve_todo() then st_y(c.geo::geometry) end, case when acceso_ve_todo() then st_x(c.geo::geometry) end
    from alcohol_id_checks c join operations o on o.id = c.operation_id
   where c.operation_id = p_op
     and (acceso_ve_todo() or o.user_id = acceso_usuario() or c.by_user_id = acceso_usuario() or o.business_id = acceso_negocio())
   order by c.id desc
$$;

-- ── (4) RLS forzada (packages/db/rls.json) ──
alter table age_attestations enable row level security;
alter table age_attestations force row level security;
drop policy if exists acceso on age_attestations;
create policy acceso on age_attestations to tolatino_app
  using (acceso_ve_todo() or user_id = acceso_usuario()) with check (acceso_ve_todo() or user_id = acceso_usuario());

alter table alcohol_id_checks enable row level security;
alter table alcohol_id_checks force row level security;
drop policy if exists acceso on alcohol_id_checks;
create policy acceso on alcohol_id_checks to tolatino_app
  using (acceso_ve_todo()) with check (acceso_ve_todo());

-- Los disparadores (como su dueño) no los ejecuta nadie a mano: PUBLIC tampoco (guardián rolesMinimoPrivilegio). Las que llama la app: solo la app (y el dueño).
revoke execute on function alcohol_solo_insercion(), age_attestations_antes(), age_attestations_inmutable(), alcohol_id_checks_antes() from public;
revoke execute on function edad_21_vigente(uuid), alcohol_edad_declarar(uuid, text, text, text, text, bigint),
  alcohol_id_registrar(bigint, uuid, text, text, text, text, text, boolean, boolean, boolean, boolean, boolean, double precision, double precision),
  alcohol_revision_ok(bigint, uuid), alcohol_revision_de(bigint) from public;
grant execute on function edad_21_vigente(uuid), alcohol_edad_declarar(uuid, text, text, text, text, bigint),
  alcohol_id_registrar(bigint, uuid, text, text, text, text, text, boolean, boolean, boolean, boolean, boolean, double precision, double precision),
  alcohol_revision_ok(bigint, uuid), alcohol_revision_de(bigint) to tolatino_app;

-- Las dos tablas se escriben solo por sus funciones (corren como el dueño): la app no inserta, ni cambia, ni borra.
revoke insert, update, delete on age_attestations, alcohol_id_checks from tolatino_app;

select tolatino_privilegios();

commit;
