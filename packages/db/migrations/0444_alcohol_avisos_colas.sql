-- 0444 · 9al-7 (decisión BQ; plan docs/diseno/plan/alcohol.md §3.6, §4.1, §4.5, §7.1, §7.2) · Alcohol: la cola «alc», sus casos, lo que el equipo pausa,
-- la confirmación de una segunda persona, la revisión en el mostrador y la sección «Alcohol» de Configuración. Migración de permisos: la escribe un
-- modelo y la revisa otro (regla 14).
-- (1) queue_items acepta la cola «alc» (lo que el sistema marca solo: un menor que vuelve a declarar, revisiones de identificación fallidas repetidas de una
--     misma persona, una identificación de menor o de alguien tomado en la puerta). Quién la ve (queue_roles) y su plazo (cola_sla_alc, Configuración ›
--     Colas). Sujeto «user» (caso_partes ya tiene su rama: quien es esa persona no lo decide).
-- (2) alcohol_casos: el porqué de cada caso de la cola (solo inserción; sin fechas de nacimiento ni datos de la identificación: solo el resultado).
--     Cada fila abre o se suma al caso por su disparador (alcohol_casos_cola). Las escriben SOLO disparadores: age_attestations (una declaración DESPUÉS de una de menos de 21: lo mismo que alcohol_edad_declarar devuelve como
--     despues_de_menor) y alcohol_id_checks (menor o tomado en la mano; o tres pedidos distintos de la persona sin una revisión en regla en 90 días).
--     Un caso abierto por persona (el índice único de queue_items); cada motivo nuevo suma su fila al mismo caso.
-- (3) alcohol_bloqueos: lo que el EQUIPO pausa (el alcohol de un negocio, un artículo, o una cuenta que ya no puede pedir alcohol), con motivo, quién y
--     cuándo; levantarlo es otra fila (nada se borra). alcohol_bloqueado(tipo, id) = la última fila. La decisión de venta (alcohol_puede_vender, 0442,
--     9al-5) la lee; mientras 0442 no exista, la pantalla la muestra y la acción la respeta.
-- (4) alcohol_confirmaciones: la segunda persona (paso doble) para verificar una licencia de licor, una versión nueva de una regla y agregar o retirar una
--     zona sin entrega. La base exige que confirme OTRA persona (check), que lo propuesto no cambie y que no pase de 72 h; nada se borra.
-- (5) operations_alcohol_mostrador: un pedido CON ALCOHOL para recoger no pasa a «Lo recogió» sin una revisión de identificación en regla
--     (alcohol_revision_ok, 0440). La pantalla lo apaga; la base es la que no deja pasar.
-- (6) Configuración › Alcohol: la sección nueva; ahí se mueven alcohol_edad_recordar_dias, alcohol_edad_espera_horas, alcohol_edad_intentos_dia y
--     alcohol_id_intentos (sus valores no cambian), y nacen alcohol_comision_pct y alcohol_servicio (pregunta F4: 100 % = igual que hoy; fijas hasta la
--     respuesta del abogado, solo una migración las cambia).
-- (7) Las plantillas de aviso del alcohol (texto; §3.6).
-- (8) RLS forzada en alcohol_casos, alcohol_bloqueos y alcohol_confirmaciones (política «sistema»: solo el equipo y el sistema, declarados; la lectura
--     y el monitor no ven ninguna fila). El panel lee lo suyo por funciones que devuelven solo eso (alcohol_bloqueado, alcohol_pausa_de) y la lista de
--     Colas por alcohol_caso_resumen. La app no borra propuestas (revoke delete). Un envío nuevo de la licencia cancela su paso 1 abierto.
-- compatible: tablas, funciones, plantillas y claves nuevas; los checks de queue_items y de config_keys solo SUMAN valores; el disparador de operations
-- solo actúa sobre operations.alcohol = true, que la app anterior nunca escribe (lo escribe 9al-5). Las claves movidas conservan nombre y valor.
-- Volver atrás: drop trigger operations_alcohol_mostrador on operations; drop trigger age_attestations_caso on age_attestations; drop trigger
-- alcohol_id_checks_caso on alcohol_id_checks; las tablas quedan (nadie de la app anterior las lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function pg_temp.ampliar_check(t regclass, nombre text, valores text[]) returns void language plpgsql as $$
declare d text; v text; nuevo text := '';
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = nombre and conrelid = t;
  if d is null then raise exception 'ampliar_check: no existe el check % de %', nombre, t; end if;
  foreach v in array valores loop
    if position(quote_literal(v) in d) = 0 then nuevo := nuevo || quote_literal(v) || '::text, '; end if;
  end loop;
  if nuevo = '' then return; end if;
  execute format('alter table %s drop constraint %I', t, nombre);
  execute format('alter table %s add constraint %I %s', t, nombre, replace(d, 'ARRAY[', 'ARRAY[' || nuevo));
end $$;

-- ════════════════════ (1) La cola «alc» ════════════════════
do $$ begin
  perform pg_temp.ampliar_check('queue_items', 'queue_items_queue_check', array['alc']);
  perform pg_temp.ampliar_check('config_keys', 'config_keys_section_check', array['alcohol']);
end $$;

with def(queue, roles) as (values ('alc', '{admin,ciudad,verificador,soporte,lectura}'::text[]))
insert into queue_roles (queue, role, allowed)
select d.queue, r.key, r.key = any (d.roles) from def d, staff_roles r
on conflict (queue, role) do nothing;

-- ════════════════════ (2) El porqué de cada caso ════════════════════
create table if not exists alcohol_casos (
  id            bigint generated always as identity primary key,
  queue_item_id bigint not null references queue_items (id), -- lo pone alcohol_casos_cola
  kind          text not null check (kind in ('menor_reintenta', 'id_menor', 'id_tomado', 'id_repetido')),
  user_id       uuid not null references users (id),
  city_id       text not null references cities (id),
  business_id   text references businesses (id),
  operation_id  bigint references operations (id),
  -- Solo conteos y resultados (sin fecha de nacimiento ni datos de la identificación).
  detail        jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object'),
  at            timestamptz not null default now()
);
create index if not exists alcohol_casos_caso on alcohol_casos (queue_item_id, id desc);
create index if not exists alcohol_casos_persona on alcohol_casos (user_id, id desc);
drop trigger if exists alcohol_casos_inmutable on alcohol_casos;
create trigger alcohol_casos_inmutable before update or delete on alcohol_casos for each row execute function reparto_solo_insercion();
drop trigger if exists alcohol_casos_sin_truncate on alcohol_casos;
create trigger alcohol_casos_sin_truncate before truncate on alcohol_casos for each statement execute function reparto_solo_insercion();

-- El caso de la cola: una fila nueva de alcohol_casos lo abre (o se suma al abierto de esa persona) ANTES de guardarse; nadie lo elige a mano.
-- Un disparador (no una función suelta: la base no tiene una que alguien pueda llamar para abrir casos). Si dos revisiones llegan a la vez, el índice único
-- de queue_items deja una sola abierta (on conflict do nothing) y la otra la vuelve a leer; si en medio alguien cierra el caso, se reintenta. Si aun así
-- no hay caso (tres intentos), la fila no se guarda y queda un aviso en el registro: la revisión o la declaración que lo disparó SIEMPRE se guarda.
create or replace function alcohol_casos_cola() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare q bigint; alta boolean := new.kind = 'id_menor' or (new.kind = 'menor_reintenta' and new.detail->>'resultado' = 'ok');
begin
  for i in 1..3 loop
    select x.id into q from queue_items x where x.queue = 'alc' and x.subject_kind = 'user' and x.subject_id = new.user_id::text and x.status = 'open'
     order by x.id desc limit 1 for update;
    exit when q is not null;
    insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('alc', 'user', new.user_id::text, new.city_id, case when alta then 'alta' else 'normal' end)
    on conflict do nothing returning id into q;
    exit when q is not null;
  end loop;
  if q is null then
    raise warning 'alcohol_casos: no se pudo abrir el caso de % (%): la revisión sigue guardada', new.user_id, new.kind;
    return null;
  end if;
  if alta then update queue_items set priority = 'alta' where id = q and priority <> 'alta'; end if;
  new.queue_item_id := q;
  new.at := now();
  return new;
end $$;
drop trigger if exists alcohol_casos_cola on alcohol_casos;
create trigger alcohol_casos_cola before insert on alcohol_casos for each row execute function alcohol_casos_cola();

-- La lista de Colas: el último motivo de un caso y cuántos lleva (sin abrir la tabla: tiene RLS).
create or replace function alcohol_caso_resumen(p_q bigint) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select a.kind || '|' || (select count(*) from alcohol_casos z where z.queue_item_id = p_q) from alcohol_casos a where a.queue_item_id = p_q order by a.id desc limit 1
$$;
revoke execute on function alcohol_caso_resumen(bigint) from public;
grant execute on function alcohol_caso_resumen(bigint) to tolatino_app;

-- Una declaración DESPUÉS de una de menos de 21 (la misma regla que alcohol_edad_declarar › despues_de_menor).
create or replace function age_attestations_caso() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from age_attestations a where a.user_id = new.user_id and a.result = 'menor' and a.id < new.id) then
    insert into alcohol_casos (kind, user_id, city_id, operation_id, detail) values ('menor_reintenta', new.user_id, new.city_id, new.operation_id,
      jsonb_build_object('resultado', new.result, 'menores', (select count(*) from age_attestations a where a.user_id = new.user_id and a.result = 'menor')));
  end if;
  return null;
end $$;
drop trigger if exists age_attestations_caso on age_attestations;
create trigger age_attestations_caso after insert on age_attestations for each row execute function age_attestations_caso();

-- En la mano: menor o tomado abre caso al instante; sin una revisión en regla en tres pedidos distintos de la persona en 90 días, también.
create or replace function alcohol_id_checks_caso() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if new.result = 'menor' then
    insert into alcohol_casos (kind, user_id, city_id, business_id, operation_id, detail) values ('id_menor', new.customer_user_id, new.city_id, new.business_id, new.operation_id, jsonb_build_object('donde', new.where_at));
  elsif new.result = 'tomado' then
    insert into alcohol_casos (kind, user_id, city_id, business_id, operation_id, detail) values ('id_tomado', new.customer_user_id, new.city_id, new.business_id, new.operation_id, jsonb_build_object('donde', new.where_at));
  elsif new.result in ('sin_id', 'se_nego', 'no_esta', 'no_coincide', 'id_vencida') then
    -- Cuenta los pedidos cuya ÚLTIMA revisión no salió en regla (uno que falló y después se revisó bien no cuenta).
    select count(*) into n from (select distinct on (c.operation_id) c.result from alcohol_id_checks c
                                  where c.customer_user_id = new.customer_user_id and c.checked_at > now() - interval '90 days'
                                  order by c.operation_id, c.id desc) u
     where u.result in ('sin_id', 'se_nego', 'no_esta', 'no_coincide', 'id_vencida');
    -- Solo al llegar a 3 (y en cada múltiplo), con la primera revisión fallida de este pedido: no un caso por cada revisión.
    if n >= 3 and not exists (select 1 from alcohol_id_checks c where c.operation_id = new.operation_id and c.id < new.id
                                and c.result in ('sin_id', 'se_nego', 'no_esta', 'no_coincide', 'id_vencida')) and n % 3 = 0 then
      insert into alcohol_casos (kind, user_id, city_id, business_id, operation_id, detail) values ('id_repetido', new.customer_user_id, new.city_id, new.business_id, new.operation_id, jsonb_build_object('pedidos', n, 'dias', 90));
    end if;
  end if;
  return null;
end $$;
drop trigger if exists alcohol_id_checks_caso on alcohol_id_checks;
create trigger alcohol_id_checks_caso after insert on alcohol_id_checks for each row execute function alcohol_id_checks_caso();

-- ════════════════════ (3) Lo que el equipo pausa ════════════════════
create table if not exists alcohol_bloqueos (
  id           bigint generated always as identity primary key,
  subject_kind text not null check (subject_kind in ('business', 'item', 'user')),
  subject_id   text not null check (subject_id ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$'),
  business_id  text references businesses (id),
  city_id      text references cities (id),
  paused       boolean not null,
  motive       text not null check (motive ~ '^[a-z][a-z0-9_]{1,39}$'),
  reason       text not null check (char_length(btrim(reason)) between 3 and 300),
  appealable   boolean not null default true,
  by_staff     uuid not null references users (id),
  at           timestamptz not null default now(),
  -- Una cuenta no es de un negocio; un artículo y un negocio sí.
  constraint alcohol_bloqueos_negocio check ((subject_kind = 'user') = (business_id is null)),
  constraint alcohol_bloqueos_negocio_es check (subject_kind <> 'business' or subject_id = business_id)
);
create index if not exists alcohol_bloqueos_sujeto on alcohol_bloqueos (subject_kind, subject_id, id desc);
create index if not exists alcohol_bloqueos_negocio_idx on alcohol_bloqueos (business_id, id desc) where business_id is not null;
drop trigger if exists alcohol_bloqueos_inmutable on alcohol_bloqueos;
create trigger alcohol_bloqueos_inmutable before update or delete on alcohol_bloqueos for each row execute function reparto_solo_insercion();
drop trigger if exists alcohol_bloqueos_sin_truncate on alcohol_bloqueos;
create trigger alcohol_bloqueos_sin_truncate before truncate on alcohol_bloqueos for each statement execute function reparto_solo_insercion();

-- Un artículo es del negocio que se nombra; quien pausa es del equipo y no es su negocio ni su cuenta (es_su_negocio, 0260).
create or replace function alcohol_bloqueos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from staff_members m where m.user_id = new.by_staff and m.status = 'active') then
    raise exception 'alcohol_bloqueos: solo una persona del equipo activa pausa el alcohol' using errcode = '23514';
  end if;
  if new.subject_kind = 'item' and not exists (select 1 from items i where i.id = entero_o_nulo(new.subject_id) and i.business_id = new.business_id) then
    raise exception 'alcohol_bloqueos: ese artículo no es de ese negocio' using errcode = '23514';
  end if;
  if new.subject_kind = 'user' and cuenta_que_queda(uuid_o_nulo(new.subject_id)) = cuenta_que_queda(new.by_staff) then
    raise exception 'alcohol_bloqueos: nadie se quita o se devuelve el alcohol a sí mismo' using errcode = '23514';
  end if;
  if new.business_id is not null and es_su_negocio(new.by_staff, array[new.business_id]) then
    raise exception 'alcohol_bloqueos: ese negocio es tuyo; lo decide otra persona del equipo' using errcode = '23514';
  end if;
  if new.business_id is not null then select b.city_id into new.city_id from businesses b where b.id = new.business_id; end if;
  new.at := now();
  return new;
end $$;
drop trigger if exists alcohol_bloqueos_antes on alcohol_bloqueos;
create trigger alcohol_bloqueos_antes before insert on alcohol_bloqueos for each row execute function alcohol_bloqueos_antes();

create or replace function alcohol_bloqueado(p_kind text, p_id text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select b.paused from alcohol_bloqueos b where b.subject_kind = p_kind and b.subject_id = p_id order by b.id desc limit 1), false)
$$;
-- Como su dueño (lee alcohol_bloqueos sin RLS): solo la app la ejecuta.
revoke execute on function alcohol_bloqueado(text, text) from public;
grant execute on function alcohol_bloqueado(text, text) to tolatino_app;
-- La última pausa de un negocio o de un artículo, para su propio panel (el motivo y la explicación que ya recibió en su aviso; sin quién del equipo).
create or replace function alcohol_pausa_de(p_kind text, p_id text) returns table (paused boolean, motive text, reason text, at timestamptz)
  language sql stable security definer set search_path = public, pg_temp as $$
  select b.paused, b.motive, b.reason, b.at from alcohol_bloqueos b where p_kind in ('business', 'item') and b.subject_kind = p_kind and b.subject_id = p_id order by b.id desc limit 1
$$;
revoke execute on function alcohol_pausa_de(text, text) from public;
grant execute on function alcohol_pausa_de(text, text) to tolatino_app;

-- ════════════════════ (4) La confirmación de una segunda persona ════════════════════
create table if not exists alcohol_confirmaciones (
  id           bigint generated always as identity primary key,
  kind         text not null check (kind in ('licencia_verificar', 'regla_version', 'zona_agregar', 'zona_retirar')),
  subject      text not null check (subject ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$'),
  city_id      text references cities (id),
  payload      jsonb not null check (jsonb_typeof(payload) = 'object'),
  reason       text check (reason is null or char_length(btrim(reason)) between 3 and 300),
  proposed_by  uuid not null references users (id),
  proposed_at  timestamptz not null default now(),
  status       text not null default 'open' check (status in ('open', 'confirmed', 'cancelled')),
  decided_by   uuid references users (id),
  decided_at   timestamptz,
  constraint alcohol_confirmaciones_otra check (decided_by is null or decided_by <> proposed_by or status = 'cancelled'),
  constraint alcohol_confirmaciones_decidida check ((status = 'open') = (decided_by is null and decided_at is null))
);
create unique index if not exists alcohol_confirmaciones_una on alcohol_confirmaciones (kind, subject) where status = 'open';
create index if not exists alcohol_confirmaciones_ciudad on alcohol_confirmaciones (city_id, proposed_at desc) where status = 'open';

create or replace function alcohol_confirmaciones_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'alcohol_confirmaciones: nada se borra'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'open' then raise exception 'alcohol_confirmaciones: nace abierta' using errcode = '23514'; end if;
    if not exists (select 1 from staff_members m where m.user_id = new.proposed_by and m.status = 'active') then
      raise exception 'alcohol_confirmaciones: lo propone una persona del equipo activa' using errcode = '23514';
    end if;
    new.proposed_at := now();
    return new;
  end if;
  -- Lo propuesto no cambia; solo se decide una vez (open → confirmed o cancelled).
  if old.status <> 'open' then raise exception 'alcohol_confirmaciones: ya se decidió' using errcode = '23514'; end if;
  if new.kind <> old.kind or new.subject <> old.subject or new.payload <> old.payload or new.proposed_by <> old.proposed_by or new.proposed_at <> old.proposed_at
     or new.city_id is distinct from old.city_id or new.reason is distinct from old.reason then
    raise exception 'alcohol_confirmaciones: lo propuesto no cambia' using errcode = '23514';
  end if;
  -- Cancelar también es del equipo activo. La única excepción es la base misma: un envío nuevo de la licencia (alcohol_license_events_reenvio, más abajo)
  -- cancela el paso 1 que verificaba lo de antes, a nombre de quien la envió. Eso solo pasa desde ese disparador (pg_trigger_depth() > 1).
  if new.status = 'cancelled' and pg_trigger_depth() < 2 and not exists (select 1 from staff_members m where m.user_id = new.decided_by and m.status = 'active') then
    raise exception 'alcohol_confirmaciones: la cancela una persona del equipo activa' using errcode = '23514';
  end if;
  if new.status = 'confirmed' then
    if cuenta_que_queda(new.decided_by) = cuenta_que_queda(old.proposed_by) then raise exception 'alcohol_confirmaciones: la confirma otra persona del equipo' using errcode = '23514'; end if;
    if old.proposed_at < now() - interval '72 hours' then raise exception 'alcohol_confirmaciones: pasó de 72 horas; se propone otra vez' using errcode = '23514'; end if;
    if not exists (select 1 from staff_members m where m.user_id = new.decided_by and m.status = 'active') then
      raise exception 'alcohol_confirmaciones: la confirma una persona del equipo activa' using errcode = '23514';
    end if;
  end if;
  new.decided_at := now();
  return new;
end $$;
drop trigger if exists alcohol_confirmaciones_antes on alcohol_confirmaciones;
create trigger alcohol_confirmaciones_antes before insert or update or delete on alcohol_confirmaciones for each row execute function alcohol_confirmaciones_antes();
drop trigger if exists alcohol_confirmaciones_sin_truncate on alcohol_confirmaciones;
create trigger alcohol_confirmaciones_sin_truncate before truncate on alcohol_confirmaciones for each statement execute function reparto_solo_insercion();

-- La licencia se envió otra vez (o se corrigió, o se mandó la renovada): el paso 1 que comparó lo de antes ya no vale. Se cancela en la misma transacción.
create or replace function alcohol_license_events_reenvio() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update alcohol_confirmaciones set status = 'cancelled', decided_by = new.actor_id
   where kind = 'licencia_verificar' and subject = new.license_id::text and status = 'open';
  return null;
end $$;
drop trigger if exists alcohol_license_events_reenvio on alcohol_license_events;
create trigger alcohol_license_events_reenvio after insert on alcohol_license_events for each row when (new.kind = 'enviada' and new.actor_id is not null)
  execute function alcohol_license_events_reenvio();

-- ════════════════════ (5) La revisión en el mostrador ════════════════════
create or replace function operations_alcohol_mostrador() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- Sin modo cuenta como para recoger (lo mismo que el panel): solo «delivery» lo revisa quien entrega (9al-8).
  if new.alcohol and new.mode is distinct from 'delivery' and new.stage in ('picked_up', 'delivered') and new.stage is distinct from old.stage
     and alcohol_revision_ok(new.id, null) is null then
    raise exception 'operations_alcohol_mostrador: el pedido % lleva alcohol y no tiene una revisión de identificación en regla', new.id using errcode = '23514', hint = 'sin_revision';
  end if;
  return new;
end $$;
drop trigger if exists operations_alcohol_mostrador on operations;
create trigger operations_alcohol_mostrador before update of stage on operations for each row execute function operations_alcohol_mostrador();

-- Solo las disparan sus tablas: nadie las ejecuta suelto (security definer).
revoke execute on function alcohol_casos_cola(), age_attestations_caso(), alcohol_id_checks_caso(),
  alcohol_bloqueos_antes(), alcohol_confirmaciones_antes(), alcohol_license_events_reenvio(), operations_alcohol_mostrador() from public;

-- ════════════════════ (6) Configuración › Alcohol ════════════════════
update config_keys set section = 'alcohol'
 where key in ('alcohol_edad_recordar_dias', 'alcohol_edad_espera_horas', 'alcohol_edad_intentos_dia', 'alcohol_id_intentos') and section <> 'alcohol';
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('cola_sla_alc', 1, 72, 24, '{"es":"horas","en":"hours"}', 'colas', '{"es":"Plazo · Alcohol (alc)","en":"Deadline · Alcohol (alc)"}', null, true, null, null, 1135),
  ('alcohol_comision_pct', 0, 100, 100, '{"es":"% de la comisión de la ciudad","en":"% of the city commission"}', 'alcohol',
    '{"es":"Alcohol · comisión sobre las líneas con alcohol","en":"Alcohol · commission on alcohol lines"}',
    '{"es":"100 = la misma comisión que el resto del pedido (la regla de la ciudad).","en":"100 = the same commission as the rest of the order (the city rule)."}',
    false, '{"es":"Pregunta F4 abierta: queda igual que hoy hasta la respuesta del abogado. Solo una migración aprobada por el fundador la cambia.","en":"Open question F4: it stays as today until the lawyer answers. Only a migration approved by the founder changes it."}', null, 2405),
  ('alcohol_servicio', 0, 100, 100, '{"es":"% de las líneas con alcohol","en":"% of the alcohol lines"}', 'alcohol',
    '{"es":"Alcohol · cargo de servicio sobre las líneas con alcohol","en":"Alcohol · service fee on alcohol lines"}',
    '{"es":"100 = el cargo de servicio se calcula igual que hoy; 0 = se calcula sin las líneas con alcohol.","en":"100 = the service fee is calculated as today; 0 = it is calculated without the alcohol lines."}',
    false, '{"es":"Pregunta F4 abierta: queda igual que hoy hasta la respuesta del abogado. Solo una migración aprobada por el fundador la cambia.","en":"Open question F4: it stays as today until the lawyer answers. Only a migration approved by the founder changes it."}', null, 2406)
on conflict (key) do nothing;

-- ════════════════════ (7) Los avisos ════════════════════
insert into notif_templates (key, grp, pref, sms, title, body, app) values
  ('alc_edad_no', 'tx', null, false, '{"es":"No pudimos incluir el alcohol","en":"We couldn’t include the alcohol"}', '{"es":"Para pedir alcohol hay que tener 21 años o más. Tu pedido sigue sin esos artículos.","en":"You must be 21 or older to order alcohol. Your order continues without those items."}', 'cliente'),
  ('alc_id_recordatorio', 'tx', null, false, '{"es":"Ten tu identificación a mano","en":"Have your ID ready"}', '{"es":"Tu pedido lleva alcohol: se entrega en mano a una persona de 21 años o más que muestre su identificación.","en":"Your order has alcohol: it is handed to a person aged 21 or older who shows ID."}', 'cliente'),
  ('alc_devuelto', 'tx', null, false, '{"es":"El alcohol volvió a la tienda","en":"The alcohol went back to the store"}', '{"es":"No se pudo revisar la identificación. {detalle}","en":"The ID could not be checked. {detalle}"}', 'cliente'),
  ('alc_cuenta_sin', 'mod', null, false, '{"es":"Tu cuenta ya no puede pedir alcohol","en":"Your account can no longer order alcohol"}', '{"es":"Motivo: {motivo} Lo demás de tu cuenta sigue igual. {apelar}","en":"Reason: {motivo} Everything else on your account stays the same. {apelar}"}', 'cliente'),
  ('alc_cuenta_con', 'mod', null, false, '{"es":"Tu cuenta puede pedir alcohol otra vez","en":"Your account can order alcohol again"}', '{"es":"Una persona del equipo lo revisó. {motivo}","en":"A team member reviewed it. {motivo}"}', 'cliente'),
  ('biz_alc_devuelto', 'biz', null, false, '{"es":"Un pedido con alcohol vuelve a tu tienda","en":"An alcohol order is coming back to your store"}', '{"es":"{detalle}","en":"{detalle}"}', 'negocio'),
  ('biz_alc_licencia_30', 'biz', null, false, '{"es":"Tu licencia de licor vence en 30 días","en":"Your liquor license expires in 30 days"}', '{"es":"Súbela renovada antes del {fecha}: después, el alcohol se pausa solo.","en":"Upload the renewal before {fecha}: after that, alcohol pauses on its own."}', 'negocio'),
  ('biz_alc_licencia_7', 'biz', null, false, '{"es":"Tu licencia de licor vence en 7 días","en":"Your liquor license expires in 7 days"}', '{"es":"Súbela renovada antes del {fecha}: después, el alcohol se pausa solo.","en":"Upload the renewal before {fecha}: after that, alcohol pauses on its own."}', 'negocio'),
  ('biz_alc_licencia_1', 'biz', null, false, '{"es":"Tu licencia de licor vence mañana","en":"Your liquor license expires tomorrow"}', '{"es":"Súbela renovada hoy: mañana el alcohol se pausa solo.","en":"Upload the renewal today: tomorrow alcohol pauses on its own."}', 'negocio'),
  ('biz_alc_licencia_vencida', 'biz', null, false, '{"es":"Tu licencia de licor venció","en":"Your liquor license expired"}', '{"es":"El alcohol está pausado. Súbela renovada en Tu página › Licencias.","en":"Alcohol is paused. Upload the renewal in Your page › Licenses."}', 'negocio'),
  ('biz_alc_licencia_ok', 'biz', null, false, '{"es":"Tu licencia de licor está verificada","en":"Your liquor license is verified"}', '{"es":"Coincide con el registro del PLCB. Vence el {fecha}.","en":"It matches the PLCB registry. It expires {fecha}."}', 'negocio'),
  ('biz_alc_licencia_no', 'biz', null, false, '{"es":"No pudimos verificar tu licencia de licor","en":"We couldn’t verify your liquor license"}', '{"es":"{motivo}","en":"{motivo}"}', 'negocio'),
  ('biz_alc_licencia_revocada', 'biz', null, false, '{"es":"Tu licencia de licor ya no vale en To’Latino","en":"Your liquor license no longer counts on To’Latino"}', '{"es":"{motivo} El alcohol está pausado.","en":"{motivo} Alcohol is paused."}', 'negocio'),
  ('biz_alc_pausa', 'biz', null, false, '{"es":"To’Latino pausó tu alcohol","en":"To’Latino paused your alcohol"}', '{"es":"{que} Motivo: {motivo}","en":"{que} Reason: {motivo}"}', 'negocio'),
  ('biz_alc_reanuda', 'biz', null, false, '{"es":"Tu alcohol vuelve a venderse","en":"Your alcohol is back on sale"}', '{"es":"{que} {motivo}","en":"{que} {motivo}"}', 'negocio'),
  ('biz_alc_ramp_vence', 'biz', null, false, '{"es":"Una constancia RAMP de tu equipo vence pronto","en":"A RAMP certificate on your team expires soon"}', '{"es":"{persona}: vence el {fecha}.","en":"{persona}: it expires {fecha}."}', 'negocio'),
  ('rep_alc_ramp_vence', 'tx', null, false, '{"es":"Tu constancia RAMP vence pronto","en":"Your RAMP certificate expires soon"}', '{"es":"Vence el {fecha}. Sin ella no recibes pedidos con alcohol.","en":"It expires {fecha}. Without it you get no alcohol orders."}', 'delivery')
on conflict (key) do nothing;

-- ════════════════════ (8) RLS: solo el equipo y el sistema ven estas tablas (packages/db/rls.json, política «sistema») ════════════════════
-- El panel del negocio lee su pausa con alcohol_pausa_de y alcohol_bloqueado; la lista de Colas, con alcohol_caso_resumen. La lectura y el monitor, nada.
alter table alcohol_casos enable row level security;
alter table alcohol_casos force row level security;
drop policy if exists acceso on alcohol_casos;
create policy acceso on alcohol_casos to tolatino_app
  using (acceso_ve_todo()) with check (acceso_ve_todo());

alter table alcohol_bloqueos enable row level security;
alter table alcohol_bloqueos force row level security;
drop policy if exists acceso on alcohol_bloqueos;
create policy acceso on alcohol_bloqueos to tolatino_app
  using (acceso_ve_todo()) with check (acceso_ve_todo());

alter table alcohol_confirmaciones enable row level security;
alter table alcohol_confirmaciones force row level security;
drop policy if exists acceso on alcohol_confirmaciones;
create policy acceso on alcohol_confirmaciones to tolatino_app
  using (acceso_ve_todo()) with check (acceso_ve_todo());

select tolatino_privilegios();
-- Nada se borra: la app no tiene delete en las propuestas (su disparador también lo niega). Casos y pausas: tolatino_privilegios ya quita update y delete.
revoke delete on alcohol_confirmaciones from tolatino_app;
-- Los casos los escriben solo los disparadores (como su dueño): la app solo los lee.
revoke insert on alcohol_casos from tolatino_app;

commit;
