-- 1490 · 31 dic (C-11b, orden MH) · El QR de la mesa: la base. Plan: docs/diseno/plan/comida-parte-3.md (Q1 a Q10). Motor: apps/web/lib/mesa-qr.ts.
--   · mesa_ajustes y salon_mesas: el negocio lo enciende (solo Pro) y pone sus mesas, cada una con su código, que se cambia en un toque.
--   · mesa_cuentas: una sola abierta por mesa. mesa_personas: quién está en ella. mesa_rondas y mesa_lineas: lo que se pide. mesa_datos: la nota y las alergias de una ronda; se vacían.
--   · mesa_pagos: lo que paga cada quien. La base pone el impuesto y la comisión de cada pago y nunca deja cobrar más que la cuenta. Cada pago cobrado es una operación «dine_in» (MQ-…) de quien pagó.
-- compatible: tablas, funciones, claves y un interruptor nuevos, apagado. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.mesa_qr', false, true, 'C-11b · Ver la carta, pedir y pagar con el QR de la mesa. Por ciudad. Apagarlo deja de abrir cuentas y de recibir rondas; las cuentas abiertas se pagan.')
on conflict (key) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('mesa_comision_min_cents', 0, 500, 100, '{"es":"centavos","en":"cents"}', 'dinero', '{"es":"QR de la mesa: comisión mínima por cuenta","en":"Table QR: minimum fee per check"}',
    '{"es":"Una vez por cuenta, aunque paguen varios. La paga el negocio.","en":"Once per check, even if several people pay. The business pays it."}', true, null, null, 2440),
  ('mesa_ronda_min', 5, 60, 15, '{"es":"minutos","en":"minutes"}', 'negocios', '{"es":"QR de la mesa: plazo para aceptar una ronda","en":"Table QR: time to accept a round"}',
    '{"es":"Si el personal no la acepta en este plazo, la ronda se cierra y se le avisa a la persona.","en":"If the staff does not accept it in this time, the round closes and the customer is told."}', true, null, null, 2441),
  ('mesa_olvidada_h', 2, 24, 6, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"QR de la mesa: cuenta olvidada","en":"Table QR: forgotten check"}',
    '{"es":"Horas sin movimiento para cerrar una cuenta que nadie terminó de pagar. No se cobra nada: el negocio dice qué pasó.","en":"Hours without activity before closing a check nobody finished paying. Nothing is charged: the business says what happened."}', true, null, null, 2442)
on conflict (key) do nothing;

do $$
declare de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'offsession_charges'::regclass and conname = 'offsession_charges_kind_check';
  if position('''mesa_qr''' in coalesce(de_hoy, '')) = 0 then
    ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ''mesa_qr''::text]');
    if ampliada is null or position('''mesa_qr''' in ampliada) = 0 then raise exception 'offsession_charges_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
    alter table offsession_charges drop constraint offsession_charges_kind_check;
    execute format('alter table offsession_charges add constraint %I %s not valid', 'offsession_charges_kind_check', ampliada);
    alter table offsession_charges validate constraint offsession_charges_kind_check;
  end if;
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'fee_rules'::regclass and conname = 'fee_rules_kind_check';
  if position('''mesa''' in coalesce(de_hoy, '')) = 0 then
    ampliada := regexp_replace(de_hoy, '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ''mesa''::text]');
    if ampliada is null or position('''mesa''' in ampliada) = 0 then raise exception 'fee_rules_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
    alter table fee_rules drop constraint fee_rules_kind_check;
    execute 'alter table fee_rules add constraint fee_rules_kind_check ' || ampliada;
  end if;
end $$;
insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, reason)
select 'mesa', 500, 0, '2026-01-01', 'Comisión inicial del QR de la mesa: 5 %, con un mínimo por cuenta en Configuración (Super Admin › Planes)' where not exists (select 1 from fee_rules where kind = 'mesa');
create sequence if not exists mesa_qr_seq start 1001;

-- ── Las mesas del negocio ──
create table if not exists mesa_ajustes (
  business_id  text primary key references businesses(id),
  city_id      text not null references cities(id),
  activo       boolean not null default false,
  pausa_equipo text check (char_length(pausa_equipo) between 3 and 300), -- lo pausó To'Latino, y por qué: el negocio no lo quita
  updated_by   uuid references users(id),
  updated_at   timestamptz not null default now()
);
-- Doce letras al azar (sin las que se confunden): los bytes del uuid que son todos azar.
create or replace function mesa_codigo() returns text language sql volatile as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(b, i) % 31, 1), '') from (select uuid_send(gen_random_uuid()) as b) z, unnest(array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14]) i $$;
create table if not exists salon_mesas (
  id           bigint generated always as identity primary key,
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  nombre       text not null check (char_length(btrim(nombre)) between 1 and 20),
  codigo       text not null unique check (codigo ~ '^[A-Z2-9]{12}$'),
  codigo_at    timestamptz not null default now(),
  activa       boolean not null default true,
  updated_by   uuid references users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index if not exists salon_mesas_nombre_uq on salon_mesas (business_id, lower(btrim(nombre))) where activa;
create or replace function salon_mesas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'mesa: nada se borra'; end if;
  if tg_op = 'UPDATE' and new.business_id is distinct from old.business_id then raise exception 'mesa: no cambia de negocio'; end if;
  select city_id into new.city_id from businesses where id = new.business_id;
  if tg_table_name = 'mesa_ajustes' then
    if to_jsonb(new)->'pausa_equipo' is distinct from (case when tg_op = 'UPDATE' then to_jsonb(old)->'pausa_equipo' else 'null'::jsonb end) and not coalesce((select acceso_texto()) like 'equipo:%', false) then
      raise exception 'mesa: la pausa es del equipo' using hint = 'mesa_pausa'; end if;
  elsif tg_op = 'INSERT' and (select count(*) from salon_mesas m where m.business_id = new.business_id and m.activa) >= 200 then raise exception 'mesa: demasiadas' using hint = 'mesa_tope';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists mesa_ajustes_antes on mesa_ajustes; create trigger mesa_ajustes_antes before insert or update or delete on mesa_ajustes for each row execute function salon_mesas_antes();
drop trigger if exists salon_mesas_antes on salon_mesas; create trigger salon_mesas_antes before insert or update or delete on salon_mesas for each row execute function salon_mesas_antes();

-- Q10 · Abrir una cuenta o pedir exige todo esto; pagar lo que ya se debe, no.
create or replace function mesa_recibe(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from mesa_ajustes a join businesses b on b.id = a.business_id where a.business_id = p_negocio and a.activo and a.pausa_equipo is null and flag_en_ciudad('comida.mesa_qr', a.city_id)
     and b.category_id = 'NEG-FOOD' and coalesce((select s.plan from business_stats_cache s where s.business_id = b.id), 'free') = 'pro') and negocio_recibe(p_negocio) $$;

-- ── La cuenta ──
create table if not exists mesa_cuentas (
  id           bigint generated always as identity primary key,
  mesa_id      bigint not null references salon_mesas(id),
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  estado       text not null default 'abierta' check (estado in ('abierta', 'pagada', 'en_persona', 'sin_pagar', 'perdonada', 'vacia')),
  motivo       text check (char_length(motivo) between 1 and 300),
  cerrada_por  uuid references users(id),
  cerrada_at   timestamptz,
  movida_at    timestamptz not null default now(),
  created_at   timestamptz not null default now()
);
create unique index if not exists mesa_cuentas_abierta_uq on mesa_cuentas (mesa_id) where estado = 'abierta';
create index if not exists mesa_cuentas_negocio_idx on mesa_cuentas (business_id, created_at desc);
create index if not exists mesa_cuentas_vivas_idx on mesa_cuentas (movida_at) where estado = 'abierta';
create table if not exists mesa_personas (
  cuenta_id    bigint not null references mesa_cuentas(id),
  user_id      uuid not null references users(id),
  city_id      text not null references cities(id),
  created_at   timestamptz not null default now(),
  primary key (cuenta_id, user_id)
);
create index if not exists mesa_personas_user_idx on mesa_personas (user_id, cuenta_id desc);
create table if not exists mesa_rondas (
  id           bigint generated always as identity primary key,
  cuenta_id    bigint not null references mesa_cuentas(id),
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  user_id      uuid not null references users(id),
  n            integer not null,
  estado       text not null default 'nueva' check (estado in ('nueva', 'aceptada', 'preparando', 'servida', 'rechazada', 'cancelada', 'vencida')),
  motivo       text check (char_length(motivo) between 1 and 300),
  clave        uuid not null,
  dicha_at     timestamptz, -- la persona ya supo cómo terminó
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (cuenta_id, n), unique (user_id, clave)
);
create index if not exists mesa_rondas_nuevas_idx on mesa_rondas (created_at) where estado = 'nueva';
create table if not exists mesa_datos (
  ronda_id     bigint primary key references mesa_rondas(id),
  alergenos    text[] check (alergenos <@ array['leche', 'huevo', 'pescado', 'mariscos', 'nueces', 'mani', 'trigo', 'soya', 'sesamo']::text[]),
  alergia_nota text check (char_length(alergia_nota) between 1 and 200),
  vaciado_at   timestamptz
);
create table if not exists mesa_lineas (
  id           bigint generated always as identity primary key,
  ronda_id     bigint not null references mesa_rondas(id),
  cuenta_id    bigint not null references mesa_cuentas(id),
  item_id      bigint not null references items(id),
  nombre       jsonb not null,
  opciones     jsonb not null default '[]'::jsonb check (jsonb_typeof(opciones) = 'array'),
  nota         text check (char_length(nota) between 1 and 200),
  qty          integer not null check (qty between 1 and 50),
  unit_cents   integer not null check (unit_cents between 0 and 1000000),
  total_cents  integer not null,
  tax_pct      numeric(6,3) not null check (tax_pct between 0 and 20),
  quitada_at   timestamptz,
  quitada_por  uuid references users(id),
  quitada_porque text check (char_length(quitada_porque) between 1 and 300),
  constraint mesa_lineas_total check (total_cents = qty * unit_cents)
);
create index if not exists mesa_lineas_ronda_idx on mesa_lineas (ronda_id);
create index if not exists mesa_lineas_cuenta_idx on mesa_lineas (cuenta_id);
create table if not exists mesa_pagos (
  id           bigint generated always as identity primary key,
  cuenta_id    bigint not null references mesa_cuentas(id),
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  user_id      uuid not null references users(id),
  modo         text not null check (modo in ('todo', 'mio', 'partes')),
  monto_cents  integer not null check (monto_cents > 0),          -- lo que baja de la cuenta: comida e impuesto
  sub_cents    integer not null default 0,
  tax_cents    integer not null default 0,
  tip_cents    integer not null default 0 check (tip_cents between 0 and 100000),
  fee_cents    integer not null default 0,
  pm           text not null check (pm ~ '^pm_[A-Za-z0-9_]{3,200}$'),
  estado       text not null default 'en_camino' check (estado in ('en_camino', 'pagado', 'fallo')),
  clave        uuid not null,
  operation_id bigint unique references operations(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, clave),
  constraint mesa_pagos_suma check (monto_cents = sub_cents + tax_cents and sub_cents >= 0 and tax_cents >= 0 and fee_cents between 0 and monto_cents),
  constraint mesa_pagos_operacion check ((estado = 'pagado') = (operation_id is not null))
);
create index if not exists mesa_pagos_cuenta_idx on mesa_pagos (cuenta_id);

-- La cuenta de hoy: solo lo aceptado y no quitado. Un impuesto por línea, redondeado una vez.
create or replace function mesa_suma(p_cuenta bigint, p_persona uuid default null) returns table (sub integer, tax integer, total integer, pagado integer, falta integer) language sql stable security definer set search_path = public, pg_temp as $$
  select z.s, z.t, z.s + z.t, z.p, z.s + z.t - z.p from (
    select coalesce(sum(l.total_cents), 0)::int as s, round(coalesce(sum(l.total_cents * l.tax_pct), 0) / 100)::int as t,
           (select coalesce(sum(g.monto_cents), 0)::int from mesa_pagos g where g.cuenta_id = p_cuenta and g.estado in ('en_camino', 'pagado') and (p_persona is null or g.user_id = p_persona)) as p
      from mesa_lineas l join mesa_rondas r on r.id = l.ronda_id where l.cuenta_id = p_cuenta and l.quitada_at is null and r.estado in ('aceptada', 'preparando', 'servida') and (p_persona is null or r.user_id = p_persona)) z $$;
-- Q6 · La cuenta que se quedó sin pagar es de quien pidió y no pagó lo suyo.
create or replace function mesa_debe(p_persona uuid, p_negocio text) returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select c.id from mesa_cuentas c join mesa_personas p on p.cuenta_id = c.id and p.user_id = p_persona cross join lateral mesa_suma(c.id, p_persona) s cross join lateral mesa_suma(c.id) t
   where c.business_id = p_negocio and c.estado = 'sin_pagar' and s.falta > 0 and t.falta > 0 order by c.id limit 1 $$;
create or replace function mesa_soy(p_cuenta bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from mesa_personas p where p.cuenta_id = p_cuenta and p.user_id = (select acceso_usuario())) $$;

-- El nombre de la mesa y cuántos hay, para quien ya ve esa cuenta: el código no sale de aquí.
create or replace function mesa_nombre(p_mesa bigint) returns text language sql stable security definer set search_path = public, pg_temp as $$ select nombre from salon_mesas where id = p_mesa $$;
create or replace function mesa_cuantos(p_cuenta bigint) returns table (personas integer, esperando integer, camino integer) language sql stable security definer set search_path = public, pg_temp as $$
  select (select count(*)::int from mesa_personas p where p.cuenta_id = p_cuenta), (select count(*)::int from mesa_rondas r where r.cuenta_id = p_cuenta and r.estado = 'nueva'), (select count(*)::int from mesa_pagos g where g.cuenta_id = p_cuenta and g.estado = 'en_camino') $$;

create or replace function mesa_cuentas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare s record;
begin
  if tg_op = 'DELETE' then raise exception 'mesa: nada se borra'; end if;
  if tg_op = 'INSERT' then
    select m.business_id, m.city_id into new.business_id, new.city_id from salon_mesas m where m.id = new.mesa_id and m.activa;
    if not found or not mesa_recibe(new.business_id) then raise exception 'mesa: no recibe' using hint = 'mesa_cerrada'; end if;
    new.estado := 'abierta'; new.created_at := now(); new.movida_at := now(); new.cerrada_at := null; new.cerrada_por := null; new.motivo := null;
    return new;
  end if;
  if (new.mesa_id, new.business_id, new.city_id, new.created_at) is distinct from (old.mesa_id, old.business_id, old.city_id, old.created_at) then raise exception 'mesa: la cuenta no cambia de lugar'; end if;
  if new.estado is distinct from old.estado then
    if (select acceso_usuario()) is not null and new.estado <> 'pagada' then raise exception 'mesa: la cuenta la cierra el negocio'; end if;
    if not (old.estado = 'abierta' or old.estado = 'sin_pagar' and new.estado in ('pagada', 'en_persona', 'perdonada')) then raise exception 'mesa: esa cuenta ya se cerró' using hint = 'mesa_cambio'; end if;
    select * into s from mesa_suma(new.id);
    if exists (select 1 from mesa_pagos g where g.cuenta_id = new.id and g.estado = 'en_camino') then raise exception 'mesa: hay un pago en camino' using hint = 'mesa_camino'; end if;
    if new.estado = 'pagada' and not (s.total > 0 and (s.falta = 0 or s.pagado > 0 and s.falta < 50)) then raise exception 'mesa: todavía falta' using hint = 'mesa_monto'; end if;
    if new.estado = 'vacia' and s.total > 0 then raise exception 'mesa: esa cuenta tiene platos' using hint = 'mesa_cambio'; end if;
    if new.estado in ('en_persona', 'sin_pagar', 'perdonada') and s.falta <= 0 then raise exception 'mesa: no falta nada' using hint = 'mesa_cambio'; end if;
    if exists (select 1 from mesa_rondas r where r.cuenta_id = new.id and r.estado = 'nueva') then raise exception 'mesa: hay una ronda sin contestar' using hint = 'mesa_ronda'; end if;
    new.cerrada_at := now();
  end if;
  return new;
end $$;
drop trigger if exists mesa_cuentas_antes on mesa_cuentas; create trigger mesa_cuentas_antes before insert or update or delete on mesa_cuentas for each row execute function mesa_cuentas_antes();

-- Q2 y Q7 · Entrar con el código de hoy. Sin cuenta abierta, solo la abre quien va a pedir. Quien dejó una sin pagar ahí, primero la arregla.
create or replace function mesa_entrar(p_persona uuid, p_codigo text, p_abrir boolean) returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare m salon_mesas; id0 bigint;
begin
  perform acceso_exigir_persona(p_persona, 'mesa_entrar');
  select * into m from salon_mesas where codigo = p_codigo and activa for update;
  if m.id is null then raise exception 'mesa: ese código ya no vale' using hint = 'mesa_codigo'; end if;
  if not persona_recibe(p_persona) then raise exception 'parte_fuera:persona' using hint = 'parte_fuera'; end if;
  if mesa_debe(p_persona, m.business_id) is not null then raise exception 'mesa: tiene una cuenta sin pagar' using hint = 'mesa_debe'; end if;
  select c.id into id0 from mesa_cuentas c where c.mesa_id = m.id and c.estado = 'abierta';
  if id0 is null then
    if not p_abrir then return null; end if;
    insert into mesa_cuentas (mesa_id, business_id, city_id) values (m.id, m.business_id, m.city_id) returning id into id0;
  end if;
  insert into mesa_personas (cuenta_id, user_id, city_id) values (id0, p_persona, m.city_id) on conflict do nothing;
  return id0;
end $$;

-- Q7 · La primera ronda de cada persona la acepta el personal; las demás entran solas a la cocina. Q5 · Quien pidió la quita solo antes de que la cocina empiece.
create or replace function mesa_rondas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare c mesa_cuentas; s record;
begin
  if tg_op = 'DELETE' then raise exception 'mesa: nada se borra'; end if;
  select * into c from mesa_cuentas where id = new.cuenta_id for update;
  if tg_op = 'INSERT' then
    if c.estado is distinct from 'abierta' or not mesa_recibe(c.business_id) then raise exception 'mesa: no recibe' using hint = 'mesa_cerrada'; end if;
    if new.user_id is distinct from (select acceso_usuario()) or not exists (select 1 from mesa_personas p where p.cuenta_id = c.id and p.user_id = new.user_id) then raise exception 'mesa: pide quien está en la mesa'; end if;
    if (select count(*) from mesa_rondas r where r.cuenta_id = c.id and r.user_id = new.user_id and r.estado = 'nueva') >= 1 then raise exception 'mesa: ya tiene una ronda esperando' using hint = 'mesa_espera'; end if;
    select coalesce(max(r.n), 0) + 1 into new.n from mesa_rondas r where r.cuenta_id = c.id;
    if new.n > 60 then raise exception 'mesa: demasiadas rondas' using hint = 'mesa_tope'; end if;
    new.business_id := c.business_id; new.city_id := c.city_id; new.motivo := null; new.dicha_at := null; new.created_at := now(); new.updated_at := now();
    new.estado := case when exists (select 1 from mesa_rondas r where r.cuenta_id = c.id and r.user_id = new.user_id and r.estado in ('aceptada', 'preparando', 'servida')) then 'aceptada' else 'nueva' end;
    update mesa_cuentas set movida_at = now() where id = c.id;
    return new;
  end if;
  if new.user_id is distinct from old.user_id and not fusion_en_curso(old.user_id, new.user_id) then raise exception 'mesa: la ronda no cambia de persona'; end if;
  if (new.cuenta_id, new.business_id, new.city_id, new.n, new.clave, new.created_at) is distinct from (old.cuenta_id, old.business_id, old.city_id, old.n, old.clave, old.created_at) then raise exception 'mesa: la ronda no se reescribe'; end if;
  if new.estado is distinct from old.estado then
    if (select acceso_usuario()) is not null and (new.user_id is distinct from (select acceso_usuario()) or new.estado <> 'cancelada') then raise exception 'mesa: esa ronda la contesta el negocio'; end if;
    if c.estado <> 'abierta' or not (old.estado = 'nueva' and new.estado in ('aceptada', 'rechazada', 'cancelada', 'vencida') or old.estado = 'aceptada' and new.estado in ('preparando', 'servida', 'cancelada') or old.estado = 'preparando' and new.estado = 'servida') then
      raise exception 'mesa: la ronda ya cambió' using hint = 'mesa_cambio'; end if;
    if old.estado = 'aceptada' and new.estado = 'cancelada' then
      select * into s from mesa_suma(c.id);
      if s.total - (select x.total from (select coalesce(sum(l.total_cents), 0) + ceil(coalesce(sum(l.total_cents * l.tax_pct), 0) / 100) as total from mesa_lineas l where l.ronda_id = new.id and l.quitada_at is null) x) < s.pagado then raise exception 'mesa: eso ya se pagó' using hint = 'mesa_pagado'; end if;
    end if;
    -- Lo que no se va a hacer vuelve al inventario: lo del día, solo si es el mismo día.
    if new.estado in ('rechazada', 'cancelada', 'vencida') then
      update items i set stock_left = least(9999, i.stock_left + z.q), updated_at = now() from (select l.item_id, sum(l.qty)::int as q from mesa_lineas l where l.ronda_id = new.id and l.quitada_at is null group by 1) z, cities ci
       where i.id = z.item_id and ci.id = new.city_id and (i.stock_mode = 'qty' or i.stock_mode = 'day' and i.stock_day = (new.created_at at time zone ci.timezone - interval '6 hours')::date);
    end if;
    new.updated_at := now();
    update mesa_cuentas set movida_at = now() where id = c.id;
  end if;
  return new;
end $$;
drop trigger if exists mesa_rondas_antes on mesa_rondas; create trigger mesa_rondas_antes before insert or update or delete on mesa_rondas for each row execute function mesa_rondas_antes();

-- Las líneas nacen con su ronda. La tasa la pone la base. Q9 · Sin alcohol, sin nada de 21+. Quitar un plato lo hace el negocio, con su motivo, y nunca deja la cuenta por debajo de lo pagado.
create or replace function mesa_lineas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare r mesa_rondas; i items; s record; t numeric; hoy date; hay integer;
begin
  if tg_op = 'DELETE' then raise exception 'mesa: nada se borra'; end if;
  select * into r from mesa_rondas where id = new.ronda_id;
  perform 1 from mesa_cuentas where id = r.cuenta_id for update;
  if tg_op = 'INSERT' then
    if r.created_at <> now() or r.user_id is distinct from (select acceso_usuario()) then raise exception 'mesa: las líneas nacen con su ronda'; end if;
    select * into i from items where id = new.item_id for update;
    if i.business_id is distinct from r.business_id or i.status <> 'live' or not i.sell or i.removed_at is not null then raise exception 'mesa: ese plato ya no está' using hint = 'mesa_plato'; end if;
    if coalesce(i.age_min > 0 or i.alcohol_class is not null or i.restricted = 'alcohol', false) then raise exception 'mesa: el alcohol no se pide desde la mesa' using hint = 'mesa_alcohol'; end if;
    t := tasa_articulo_o_nula(i.id, r.city_id);
    if t is null then raise exception 'mesa: ese plato no tiene su impuesto' using hint = 'mesa_plato'; end if;
    if i.stock_mode <> 'none' then
      select (now() at time zone ci.timezone - interval '6 hours')::date into hoy from cities ci where ci.id = r.city_id;
      hay := case when i.stock_mode = 'day' and (i.stock_day is null or i.stock_day < hoy) then greatest(0, i.stock_par - apartado_del_dia(i.id, hoy)) else i.stock_left end;
      if coalesce(hay, 0) < new.qty then raise exception 'mesa: no queda bastante' using hint = 'mesa_agotado', detail = coalesce(hay, 0)::text; end if;
      update items set stock_left = hay - new.qty, stock_day = case when stock_mode = 'day' then hoy else stock_day end, updated_at = now() where id = i.id;
    end if;
    new.cuenta_id := r.cuenta_id; new.nombre := i.name; new.tax_pct := t; new.quitada_at := null; new.quitada_por := null; new.quitada_porque := null;
    return new;
  end if;
  -- La nota del plato es de la persona: se vacía al día siguiente de cerrar o al borrar su cuenta.
  if old.nota is not null and new.nota is null and (to_jsonb(new) - 'nota') = (to_jsonb(old) - 'nota') and coalesce((select acceso_texto()) like 'sistema:%', false) then return new; end if;
  if (to_jsonb(new) - array['quitada_at', 'quitada_por', 'quitada_porque']) is distinct from (to_jsonb(old) - array['quitada_at', 'quitada_por', 'quitada_porque']) or old.quitada_at is not null then raise exception 'mesa: la línea no se reescribe' using hint = 'mesa_cambio'; end if;
  if new.quitada_at is not null then
    if (select acceso_usuario()) is not null then raise exception 'mesa: un plato lo quita el negocio'; end if;
    if new.quitada_porque is null or (select estado from mesa_cuentas where id = r.cuenta_id) <> 'abierta' then raise exception 'mesa: quitar un plato lleva su motivo y una cuenta abierta' using hint = 'mesa_cambio'; end if;
    select * into s from mesa_suma(r.cuenta_id);
    if r.estado in ('aceptada', 'preparando', 'servida') and s.total - old.total_cents - ceil(old.total_cents * old.tax_pct / 100) < s.pagado then raise exception 'mesa: eso ya se pagó' using hint = 'mesa_pagado'; end if;
    -- Lo que esa persona ya pagó no pasa a los demás: ese plato se queda en la cuenta y se devuelve su pago.
    select * into s from mesa_suma(r.cuenta_id, r.user_id);
    if r.estado in ('aceptada', 'preparando', 'servida') and s.pagado > 0 and s.total - old.total_cents - ceil(old.total_cents * old.tax_pct / 100) < s.pagado then raise exception 'mesa: esa persona ya lo pagó' using hint = 'mesa_pagado'; end if;
    update mesa_cuentas set movida_at = now() where id = r.cuenta_id;
  end if;
  return new;
end $$;
drop trigger if exists mesa_lineas_antes on mesa_lineas; create trigger mesa_lineas_antes before insert or update or delete on mesa_lineas for each row execute function mesa_lineas_antes();

-- Q1 y Q4 · Un pago: con la cuenta tomada, nunca más de lo que falta. El impuesto y la comisión van por lo acumulado: al terminar suman lo justo, y el mínimo se cobra una vez aunque paguen cuatro.
create or replace function mesa_pagos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare c mesa_cuentas; s record; hasta integer; ya_tax integer; ya_fee integer; bp integer; fijo integer;
begin
  if tg_op = 'DELETE' then raise exception 'mesa: nada se borra'; end if;
  if tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id and fusion_en_curso(old.user_id, new.user_id) and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') then return new; end if;
    if (to_jsonb(new) - array['estado', 'operation_id', 'updated_at']) is distinct from (to_jsonb(old) - array['estado', 'operation_id', 'updated_at']) or new.estado is distinct from old.estado and old.estado <> 'en_camino'
       or new.operation_id is distinct from old.operation_id and old.operation_id is not null then raise exception 'mesa: un pago no se reescribe'; end if;
    if new.estado is distinct from old.estado and (select acceso_usuario()) is not null then raise exception 'mesa: cómo salió un pago lo dice el sistema'; end if;
    if new.estado = 'pagado' and not exists (select 1 from payments p join operations o on o.id = p.operation_id where p.operation_id = new.operation_id and o.kind = 'dine_in' and o.user_id = new.user_id and o.business_id = new.business_id and p.status = 'captured' and p.amount_cents = new.monto_cents + new.tip_cents) then raise exception 'mesa: ese pago no está cobrado'; end if;
    new.updated_at := now();
    return new;
  end if;
  select * into c from mesa_cuentas where id = new.cuenta_id for update;
  if c.estado is null or c.estado not in ('abierta', 'sin_pagar') then raise exception 'mesa: esa cuenta ya se cerró' using hint = 'mesa_cambio'; end if;
  if new.user_id is distinct from (select acceso_usuario()) or not mesa_soy(c.id) then raise exception 'mesa: paga quien está en la mesa'; end if;
  if exists (select 1 from mesa_pagos g where g.cuenta_id = c.id and g.user_id = new.user_id and g.estado = 'en_camino') then raise exception 'mesa: ya tienes un pago en camino' using hint = 'mesa_camino'; end if;
  select * into s from mesa_suma(c.id);
  if new.monto_cents > s.falta then raise exception 'mesa: eso es más de lo que falta' using hint = 'mesa_monto'; end if;
  if s.falta - new.monto_cents between 1 and 49 then raise exception 'mesa: quedaría un resto que no se puede cobrar' using hint = 'mesa_resto'; end if;
  hasta := s.pagado + new.monto_cents;
  select coalesce(sum(g.tax_cents), 0), coalesce(sum(g.fee_cents), 0) into ya_tax, ya_fee from mesa_pagos g where g.cuenta_id = c.id and g.estado in ('en_camino', 'pagado');
  new.tax_cents := least(new.monto_cents, greatest(0, round(s.tax::numeric * hasta / s.total)::int - ya_tax));
  new.sub_cents := new.monto_cents - new.tax_cents;
  select r.rate_bp, r.fixed_cents into bp, fijo from fee_rules r where r.kind = 'mesa' and r.effective_from <= now() and r.voided_at is null order by r.effective_from desc, r.id desc limit 1;
  new.fee_cents := least(new.monto_cents, greatest(0, greatest(cfg_int('mesa_comision_min_cents'), round(s.sub::numeric * hasta / s.total * coalesce(bp, 0) / 10000)::int + coalesce(fijo, 0)) - ya_fee));
  new.estado := 'en_camino'; new.operation_id := null; new.business_id := c.business_id; new.city_id := c.city_id; new.created_at := now(); new.updated_at := now();
  update mesa_cuentas set movida_at = now() where id = c.id;
  return new;
end $$;
drop trigger if exists mesa_pagos_antes on mesa_pagos; create trigger mesa_pagos_antes before insert or update or delete on mesa_pagos for each row execute function mesa_pagos_antes();

-- La cuenta se cierra sola cuando ya no falta nada, ni hay una ronda esperando, ni un pago en camino.
create or replace function mesa_cuadra() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare k bigint; s record;
begin
  k := (to_jsonb(new)->>'cuenta_id')::bigint;
  perform 1 from mesa_cuentas where id = k and estado in ('abierta', 'sin_pagar') for update;
  if not found or exists (select 1 from mesa_pagos g where g.cuenta_id = k and g.estado = 'en_camino') or exists (select 1 from mesa_rondas r where r.cuenta_id = k and r.estado = 'nueva') then return null; end if;
  select * into s from mesa_suma(k);
  -- Lo que queda después de pagar y no llega a 50 centavos no lo cobra ninguna tarjeta: la cuenta se cierra.
  if s.total > 0 and (s.falta = 0 or s.pagado > 0 and s.falta < 50) then update mesa_cuentas set estado = 'pagada' where id = k; end if;
  return null;
end $$;
drop trigger if exists mesa_pagos_cuadra on mesa_pagos; create trigger mesa_pagos_cuadra after update of estado on mesa_pagos for each row execute function mesa_cuadra();
drop trigger if exists mesa_rondas_cuadra on mesa_rondas; create trigger mesa_rondas_cuadra after update of estado on mesa_rondas for each row execute function mesa_cuadra();
drop trigger if exists mesa_lineas_cuadra on mesa_lineas; create trigger mesa_lineas_cuadra after update of quitada_at on mesa_lineas for each row execute function mesa_cuadra();

-- Quién estuvo en una mesa no se borra: de ahí sale quién debe.
create or replace function mesa_personas_antes() returns trigger language plpgsql as $$ begin raise exception 'mesa: nada se borra'; end $$;
drop trigger if exists mesa_personas_antes on mesa_personas; create trigger mesa_personas_antes before delete on mesa_personas for each row execute function mesa_personas_antes();

-- ── Quién ve qué ── El código de una mesa solo lo leen el negocio y el sistema: quien lo escanea lo manda. De los pagos, cada quien ve los suyos.
do $$
declare t text; suya text; mia text;
begin
  foreach t in array array['mesa_ajustes', 'salon_mesas', 'mesa_cuentas', 'mesa_rondas', 'mesa_pagos', 'mesa_personas', 'mesa_lineas'] loop
    suya := case when t in ('mesa_personas', 'mesa_lineas') then format('exists (select 1 from mesa_cuentas c where c.id = %I.cuenta_id and coalesce(c.business_id = (select acceso_negocio()), false))', t) else format('coalesce(%I.business_id = (select acceso_negocio()), false)', t) end;
    mia := case t when 'mesa_cuentas' then 'mesa_soy(mesa_cuentas.id)' when 'mesa_rondas' then 'mesa_soy(mesa_rondas.cuenta_id)' when 'mesa_lineas' then 'mesa_soy(mesa_lineas.cuenta_id)'
      when 'mesa_pagos' then 'coalesce(mesa_pagos.user_id = (select acceso_usuario()), false)' when 'mesa_personas' then 'coalesce(mesa_personas.user_id = (select acceso_usuario()), false)' else 'false' end;
    execute format('alter table %I enable row level security', t); execute format('alter table %I force row level security', t);
    execute format('drop policy if exists acceso on %I', t);
    -- A una mesa se entra solo por mesa_entrar: nadie se suma escribiendo la fila.
    execute format('create policy acceso on %I to tolatino_app using ((select acceso_ve_todo()) or %s or %s) with check ((select acceso_ve_todo()) or %s)', t, suya, mia, case when t = 'mesa_personas' then 'false' else suya || ' or ' || mia end);
  end loop;
end $$;
alter table mesa_datos enable row level security; alter table mesa_datos force row level security;
drop policy if exists acceso on mesa_datos; create policy acceso on mesa_datos to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from mesa_rondas r where r.id = mesa_datos.ronda_id and (coalesce(r.user_id = (select acceso_usuario()), false) or coalesce(r.business_id = (select acceso_negocio()), false))))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from mesa_rondas r where r.id = mesa_datos.ronda_id and coalesce(r.user_id = (select acceso_usuario()), false)));

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, t.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values
    ('mqr_ok', 'enc_cx', '{"es":"Tu ronda va a la cocina","en":"Your round is going to the kitchen"}', '{"es":"{negocio}, mesa {mesa}.","en":"{negocio}, table {mesa}."}'),
    ('mqr_no', 'enc_cx', '{"es":"Tu ronda no se hizo","en":"Your round was not placed"}', '{"es":"{negocio}, mesa {mesa}. {porque} No se te cobró nada.","en":"{negocio}, table {mesa}. {porque} You weren’t charged."}'),
    ('mqr_sin_pagar', 'enc_cx', '{"es":"Tu cuenta quedó sin pagar","en":"Your check was left unpaid"}', '{"es":"{negocio}, mesa {mesa}. Entra y paga lo que falta, o habla con el negocio.","en":"{negocio}, table {mesa}. Open it and pay the balance, or talk to the business."}'),
    ('biz_mqr_ronda', 'biz_enc_req', '{"es":"Mesa {mesa}: una ronda por aceptar","en":"Table {mesa}: a round to accept"}', '{"es":"La pidió {cliente}. Mira que esté en la mesa y acéptala.","en":"{cliente} ordered it. Check they’re at the table and accept it."}'),
    ('biz_mqr_pagada', 'biz_enc_req', '{"es":"Mesa {mesa}: cuenta pagada","en":"Table {mesa}: check paid"}', '{"es":"Ya no falta nada por cobrar.{dinero}","en":"Nothing left to collect.{dinero}"}'),
    ('biz_mqr_sin_pagar', 'biz_enc_req', '{"es":"Mesa {mesa}: cuenta sin pagar","en":"Table {mesa}: unpaid check"}', '{"es":"Se cerró por falta de movimiento. Dinos si te pagaron en persona o se fueron sin pagar.","en":"It closed after a while with no activity. Tell us if they paid in person or left without paying."}')
  ) v (key, base, title, body) join notif_templates t on t.key = v.base
on conflict (key) do nothing;

revoke execute on function mesa_codigo(), salon_mesas_antes(), mesa_recibe(text), mesa_suma(bigint, uuid), mesa_debe(uuid, text), mesa_nombre(bigint), mesa_cuantos(bigint), mesa_soy(bigint), mesa_cuentas_antes(), mesa_entrar(uuid, text, boolean), mesa_rondas_antes(), mesa_lineas_antes(), mesa_pagos_antes(), mesa_cuadra() from public;
grant execute on function mesa_codigo(), mesa_recibe(text), mesa_suma(bigint, uuid), mesa_debe(uuid, text), mesa_nombre(bigint), mesa_cuantos(bigint), mesa_soy(bigint), mesa_entrar(uuid, text, boolean) to tolatino_app;
grant usage on sequence mesa_qr_seq to tolatino_app;
select tolatino_privilegios();

-- El tipo nuevo de operación, al final: el candado de la tabla grande dura lo mínimo.
do $$
declare de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'operations'::regclass and conname = 'operations_kind_check';
  if position('''dine_in''' in coalesce(de_hoy, '')) = 0 then
    ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ''dine_in''::text]');
    if ampliada is null or position('''dine_in''' in ampliada) = 0 then raise exception 'operations_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
    -- Una sola orden y el commit. Lo de antes ya cumple la regla ampliada; se comprueba en la 1491, sin frenar escrituras.
    execute format('alter table operations drop constraint operations_kind_check, add constraint operations_kind_check %s not valid', ampliada);
  end if;
end $$;
commit;
