-- 1432 · 27 dic (C-10) · Comida por semana: las tablas, sus pasos y la llave de un solo cobro. Plan y reglas: docs/diseno/plan/comida-parte-2.md (W1 a W15).
--   · semana_planes: lo que ofrece la cocina (3, 5 o 7 platos por semana, qué día se recoge, cuántos días antes se cobra y cuántas personas). Una oferta viva por negocio.
--   · semanas y semana_platos: cada semana y su menú. Su corte y su recogida se calculan con la hora de la pared de la ciudad (cambio de hora incluido) y quedan fijos en la fila.
--   · semana_clientes: quien se apuntó. semana_datos: sus alergias, aparte. semana_aceptos: lo que aceptó pagar, con su texto, su monto y su fecha; solo se agrega y solo lo escribe esa persona.
--   · semana_cajas: la semana de una persona, UNA por persona y semana, con su clave. Es lo único que se cobra, una sola vez (W11) y nunca más de lo que aceptó.
-- compatible: tablas, funciones y un interruptor nuevos, apagado; una clase más de pedido con fecha y un tipo más de cobro con la tarjeta guardada (más anchos: lo de antes sigue). Repetible. Nada se borra.
-- Vuelta atrás: dejar comida.semana apagado.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists semana_planes (
  id           bigint generated always as identity primary key,
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  tax_class    text not null check (tax_class in ('comida_preparada', 'comida_casa', 'exento')),
  dias3_cents  integer check (dias3_cents between 100 and 100000),
  dias5_cents  integer check (dias5_cents between 100 and 100000),
  dias7_cents  integer check (dias7_cents between 100 and 100000),
  recoge_dow   smallint not null check (recoge_dow between 0 and 6), -- 0 domingo, como weekday
  recoge_desde smallint not null check (recoge_desde between 0 and 1439),
  recoge_hasta smallint not null check (recoge_hasta between 1 and 1440),
  corte_min    smallint not null check (corte_min between 0 and 1439),
  antes_dias   smallint not null check (antes_dias between 1 and 6), -- cuántos días antes de recoger se cobra
  cupo         smallint not null default 25 check (cupo between 1 and 500), -- personas por semana
  no_acepta    text not null default 'sigue' check (no_acepta in ('sigue', 'termina')), -- W7 · quien no acepta un precio nuevo
  precio_desde date, -- desde qué día de recoger rige el precio de hoy para quien ya estaba apuntado
  activo       boolean not null default true,
  retirado_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint semana_planes_precio check (coalesce(dias3_cents, dias5_cents, dias7_cents) is not null),
  constraint semana_planes_horas check (recoge_desde < recoge_hasta)
);
create unique index if not exists semana_planes_uno on semana_planes (business_id) where retirado_at is null;
create index if not exists semana_planes_ciudad_idx on semana_planes (city_id) where activo and retirado_at is null;

create table if not exists semanas (
  id            bigint generated always as identity primary key,
  plan_id       bigint not null references semana_planes(id),
  business_id   text not null references businesses(id),
  city_id       text not null references cities(id),
  recoge_on     date not null, -- el día en que se recoge, en la fecha del negocio: una semana por plan y día
  corte         timestamptz not null,
  recoge_de     timestamptz not null,
  recoge_a      timestamptz not null,
  estado        text not null default 'borrador' check (estado in ('borrador', 'publicada', 'saltada', 'cancelada')),
  porque        text check (porque in ('cocina', 'sin_menu', 'equipo')),
  mensaje       text check (char_length(mensaje) between 3 and 300), -- lo que la cocina le dice a su gente
  publicada_por uuid references users(id),
  publicada_at  timestamptz,
  resumen_at    timestamptz, -- la cocina ya recibió «esto es lo que se cobró»
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint semanas_una unique (plan_id, recoge_on),
  constraint semanas_orden check (corte < recoge_de and recoge_de < recoge_a),
  constraint semanas_porque check ((estado in ('saltada', 'cancelada')) = (porque is not null))
);
create index if not exists semanas_negocio_idx on semanas (business_id, recoge_on desc);
create index if not exists semanas_corte_idx on semanas (corte) where estado in ('borrador', 'publicada');
create index if not exists semanas_ciudad_idx on semanas (city_id);
create index if not exists semanas_publica_idx on semanas (publicada_por) where publicada_por is not null;

create table if not exists semana_platos (
  id         bigint generated always as identity primary key,
  semana_id  bigint not null references semanas(id),
  city_id    text not null references cities(id),
  nombre     jsonb not null check (char_length(btrim(coalesce(nombre->>'es', ''))) between 2 and 60 and nombre ? 'en' and char_length(coalesce(nombre->>'en', '')) <= 60),
  descr      jsonb not null default '{"es":"","en":""}' check (char_length(coalesce(descr->>'es', '')) <= 120 and char_length(coalesce(descr->>'en', '')) <= 120),
  foto       uuid references media(id),
  alergenos  text[] constraint semana_platos_alergenos check (alergenos_ok(alergenos)),
  coc        smallint not null default 0 check (coc between 0 and 7), -- cuántos van a quien no escoge (W12)
  sort       integer not null default 0,
  quitado_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists semana_platos_semana_idx on semana_platos (semana_id, sort, id);
create index if not exists semana_platos_foto_idx on semana_platos (foto) where foto is not null;

create table if not exists semana_clientes (
  id             bigint generated always as identity primary key,
  plan_id        bigint not null references semana_planes(id),
  business_id    text not null references businesses(id),
  city_id        text not null references cities(id),
  user_id        uuid not null references users(id),
  dias           smallint not null check (dias in (3, 5, 7)),
  pm             text not null check (char_length(pm) between 3 and 200),
  estado         text not null default 'activo' check (estado in ('activo', 'pausa', 'detenido', 'terminado')), -- detenido: dos semanas sin poder cobrar (W14)
  pausa_hasta    date, -- la primera recogida después de la pausa; ese día se pregunta, no se cobra sola (W15)
  preguntado_at  timestamptz,
  fallos         smallint not null default 0 check (fallos between 0 and 9), -- semanas seguidas sin poder cobrar
  terminado_por  text check (terminado_por in ('persona', 'precio', 'negocio', 'equipo', 'cuenta')),
  terminado_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint semana_clientes_fin check ((estado = 'terminado') = (terminado_at is not null) and (estado = 'terminado') = (terminado_por is not null)),
  constraint semana_clientes_pausa check ((estado = 'pausa') = (pausa_hasta is not null))
);
create unique index if not exists semana_clientes_uno on semana_clientes (plan_id, user_id) where estado <> 'terminado';
create index if not exists semana_clientes_persona_idx on semana_clientes (user_id, id desc);
create index if not exists semana_clientes_negocio_idx on semana_clientes (business_id, estado);
create index if not exists semana_clientes_ciudad_idx on semana_clientes (city_id);

create table if not exists semana_datos (
  cliente_id   bigint primary key references semana_clientes(id),
  city_id      text not null references cities(id),
  alergenos    text[] constraint semana_datos_alergenos check (alergenos_ok(alergenos)),
  alergia_nota text check (char_length(alergia_nota) between 1 and 200),
  vaciado_at   timestamptz,
  -- La respuesta de la cocina a esa alergia, tal como está escrita: si la persona cambia algo, sube la versión y vuelve a «pendiente». Sin un «aceptada» no se cobra.
  alergia_v    integer not null default 1,
  respuesta    text not null default 'pendiente' check (respuesta in ('pendiente', 'aceptada', 'rechazada')),
  contesto_por uuid references users(id),
  contesto_at  timestamptz,
  constraint semana_datos_contestada check ((respuesta = 'pendiente') = (contesto_at is null) and (contesto_at is null) = (contesto_por is null))
);
create index if not exists semana_datos_contesto_idx on semana_datos (contesto_por) where contesto_por is not null;
create index if not exists semana_datos_espera_idx on semana_datos (cliente_id) where respuesta = 'pendiente' and (alergenos is not null or alergia_nota is not null);
create index if not exists semana_datos_ciudad_idx on semana_datos (city_id);

create table if not exists semana_aceptos (
  id          bigint generated always as identity primary key,
  cliente_id  bigint not null references semana_clientes(id),
  city_id     text not null references cities(id),
  cents       integer not null check (cents between 100 and 100000), -- los platos, sin impuesto
  total_cents integer not null check (total_cents between 100 and 200000), -- lo MÁS que se le puede cobrar en una semana
  desde       date not null, -- desde qué día de recoger vale
  texto       jsonb not null check (char_length(coalesce(texto->>'es', '')) between 20 and 600 and char_length(coalesce(texto->>'en', '')) between 20 and 600),
  created_at  timestamptz not null default now(),
  constraint semana_aceptos_total check (total_cents >= cents)
);
create index if not exists semana_aceptos_cliente_idx on semana_aceptos (cliente_id, desde desc, id desc);
create index if not exists semana_aceptos_ciudad_idx on semana_aceptos (city_id);

create table if not exists semana_cajas (
  id           bigint generated always as identity primary key,
  cliente_id   bigint not null references semana_clientes(id),
  semana_id    bigint not null references semanas(id),
  city_id      text not null references cities(id),
  dias         smallint not null check (dias in (3, 5, 7)),
  cents        integer not null check (cents between 100 and 100000),
  total_cents  integer check (total_cents >= cents), -- lo que se mandó a cobrar
  clave        uuid not null unique default gen_random_uuid(), -- la del cobro: dos barridos, o uno que murió a la mitad, van siempre con esta
  estado       text not null default 'abierta' check (estado in ('abierta', 'saltada', 'por_cobrar', 'cobrada', 'no_paso')),
  motivo       text check (motivo in ('persona', 'pausa', 'fin', 'cocina', 'sin_menu', 'escoger', 'monto', 'precio', 'tarjeta', 'apagada', 'cuenta', 'sin_aviso', 'tarde', 'equipo', 'detenido', 'peticion_no', 'peticion_sin')), -- peticion_*: la cocina no puede con lo que la persona anotó, o no contestó
  operation_id bigint unique references operations(id),
  aviso_at     timestamptz, -- W13 · se le dijo el monto y la hora antes del corte; sin esto no se cobra
  tomada_at    timestamptz,
  proximo_at   timestamptz, -- W8 · cuándo se prueba otra vez
  fallo_de     bigint, -- el último «no» del banco ya aplicado
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint semana_cajas_una unique (cliente_id, semana_id),
  constraint semana_cajas_cobrada check ((estado = 'cobrada') = (operation_id is not null)),
  constraint semana_cajas_motivo check ((estado in ('saltada', 'no_paso')) = (motivo is not null))
);
create index if not exists semana_cajas_semana_idx on semana_cajas (semana_id, estado);
create index if not exists semana_cajas_camino_idx on semana_cajas (proximo_at) where estado = 'por_cobrar';
create index if not exists semana_cajas_ciudad_idx on semana_cajas (city_id);
create table if not exists semana_caja_platos (
  caja_id   bigint not null references semana_cajas(id),
  plato_id  bigint not null references semana_platos(id),
  cantidad  smallint not null check (cantidad between 0 and 7), -- quitar un plato es ponerlo en 0
  primary key (caja_id, plato_id)
);
create index if not exists semana_caja_platos_plato_idx on semana_caja_platos (plato_id);

-- «Avísame cuando abra»: una por persona y oferta; el aviso sale una vez.
create table if not exists semana_espera (
  plan_id    bigint not null references semana_planes(id),
  user_id    uuid not null references users(id),
  city_id    text not null references cities(id),
  created_at timestamptz not null default now(),
  avisado_at timestamptz,
  primary key (plan_id, user_id)
);
create index if not exists semana_espera_persona_idx on semana_espera (user_id);
create index if not exists semana_espera_toca_idx on semana_espera (plan_id, created_at) where avisado_at is null;
create index if not exists semana_espera_ciudad_idx on semana_espera (city_id);

insert into feature_flags (key, enabled, scopable, note) values
  ('comida.semana', false, true, 'C-10 · Comida por semana: la persona se apunta a 3, 5 o 7 platos y se cobra cada semana en el corte. Por ciudad. Apagarlo deja de ofrecerlo y de cobrar semanas nuevas; las ya cobradas siguen su curso.')
on conflict (key) do nothing;

-- ── Lo que se lee ──
create or replace function semana_tasa(p_plan bigint) returns numeric language sql stable as $$
  select case when p.tax_class = 'exento' then 0::numeric else coalesce(
      (select r.rate_pct from tax_class_rules r where v.st = c.state and r.city_id = c.id and r.tax_class = p.tax_class and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1),
      (select r.rate_pct from tax_class_rules r where r.state = v.st and r.tax_class = p.tax_class and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1)) end
    from semana_planes p join businesses b on b.id = p.business_id join cities c on c.id = p.city_id cross join lateral (select coalesce(b.state, c.state) as st) v where p.id = p_plan $$;
create or replace function semana_precio_de(p semana_planes, p_dias integer) returns integer language sql immutable as $$ select case p_dias when 3 then p.dias3_cents when 5 then p.dias5_cents when 7 then p.dias7_cents end $$;
-- Lo que esa persona aceptó para una semana: lo último que rige ese día.
create or replace function semana_acepto(p_cliente bigint, p_on date) returns table (cents integer, total_cents integer, created_at timestamptz) language sql stable as $$
  select a.cents, a.total_cents, a.created_at from semana_aceptos a where a.cliente_id = p_cliente and a.desde <= p_on order by a.desde desc, a.id desc limit 1 $$;
-- El corte y la recogida de un día, con la hora de la pared de la ciudad: el día del cambio de hora, las 8 PM siguen siendo las 8 PM.
create or replace function semana_horas(p_plan semana_planes, p_on date) returns table (corte timestamptz, recoge_de timestamptz, recoge_a timestamptz) language sql stable as $$
  select (p_on - p_plan.antes_dias + make_interval(mins => p_plan.corte_min)) at time zone z.t, (p_on + make_interval(mins => p_plan.recoge_desde)) at time zone z.t, (p_on + make_interval(mins => p_plan.recoge_hasta)) at time zone z.t
    from (select zona_ciudad(p_plan.city_id) as t) z $$;
create or replace function semana_ocupadas(p_semana bigint) returns integer language sql stable security definer set search_path = public, pg_temp as $$ select count(*)::int from semana_cajas where semana_id = p_semana and estado in ('abierta', 'por_cobrar', 'cobrada') $$;
create or replace function semana_de(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$ select exists (select 1 from semana_cajas x where x.operation_id = p_op) $$;
-- W12 · Lo que falta por poner en una caja, con el menú de la cocina: esas cantidades, en ese orden, hasta completar.
create or replace function semana_pone(p_caja bigint) returns table (plato_id bigint, cantidad integer, alergenos text[]) language sql stable as $$
  with x as (select c.semana_id, c.dias - coalesce((select sum(z.cantidad) from semana_caja_platos z where z.caja_id = c.id), 0) as falta from semana_cajas c where c.id = p_caja),
       p as (select q.id, q.coc, q.alergenos, coalesce(sum(q.coc) over (order by q.sort, q.id rows between unbounded preceding and 1 preceding), 0) as antes from semana_platos q join x on x.semana_id = q.semana_id where q.quitado_at is null and q.coc > 0)
  select p.id, least(p.coc, x.falta - p.antes)::int, p.alergenos from p, x where x.falta > p.antes $$;
-- ¿Tiene que escoger? null: ya escogió todo, o el menú de la cocina le sirve. 'alergia': ese menú choca con lo suyo. 'menu': la cocina no puso platos suficientes.
create or replace function semana_falta(p_caja bigint) returns text language sql stable as $$
  select case when c.dias <= coalesce((select sum(z.cantidad) from semana_caja_platos z where z.caja_id = c.id), 0) then null
      when d.alergia_nota is not null or exists (select 1 from semana_pone(c.id) y where y.alergenos && d.alergenos) then 'alergia'
      when c.dias > coalesce((select sum(z.cantidad) from semana_caja_platos z where z.caja_id = c.id), 0) + coalesce((select sum(y.cantidad) from semana_pone(c.id) y), 0) then 'menu' end
    from semana_cajas c left join semana_datos d on d.cliente_id = c.cliente_id where c.id = p_caja $$;
-- Lo que contestó la cocina a la alergia que esa persona tiene escrita hoy. null: no tiene ninguna.
create or replace function semana_peticion(p_cliente bigint) returns text language sql stable as $$ select d.respuesta from semana_datos d where d.cliente_id = p_cliente and num_nonnulls(d.alergenos, d.alergia_nota) > 0 $$;

-- ── Los pasos ──
create or replace function semana_planes_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare vivos boolean; hay record;
begin
  if tg_op = 'DELETE' then raise exception 'semana_planes: nada se borra (se retira)'; end if;
  new.updated_at := clock_timestamp();
  if tg_op = 'INSERT' then select b.city_id into new.city_id from businesses b where b.id = new.business_id; new.precio_desde := null; return new; end if;
  if (new.id, new.business_id, new.city_id, new.created_at) is distinct from (old.id, old.business_id, old.city_id, old.created_at) then raise exception 'semana: el negocio de un plan no cambia'; end if;
  if old.retirado_at is not null and new.retirado_at is distinct from old.retirado_at then raise exception 'semana: ya se retiró' using hint = 'semana_plan'; end if;
  vivos := exists (select 1 from semana_clientes k where k.plan_id = new.id and k.estado <> 'terminado');
  -- W7 · Con gente apuntada, el día y las horas no se mueven: es lo que aceptaron.
  if vivos and (new.recoge_dow, new.recoge_desde, new.recoge_hasta, new.corte_min, new.antes_dias) is distinct from (old.recoge_dow, old.recoge_desde, old.recoge_hasta, old.corte_min, old.antes_dias) then
    raise exception 'semana: con gente apuntada el día y las horas no cambian' using hint = 'semana_dia_fijo'; end if;
  if (new.dias3_cents, new.dias5_cents, new.dias7_cents) is distinct from (old.dias3_cents, old.dias5_cents, old.dias7_cents) then
    for hay in select k.dias from semana_clientes k where k.plan_id = new.id and k.estado <> 'terminado' group by k.dias loop
      if semana_precio_de(new, hay.dias) is null then raise exception 'semana: hay gente con ese tamaño' using hint = 'semana_dias_usados', detail = hay.dias::text; end if;
    end loop;
    if vivos and old.precio_desde > (now() at time zone zona_ciudad(new.city_id))::date then raise exception 'semana: ya hay un cambio de precio en camino' using hint = 'semana_precio_ya', detail = old.precio_desde::text; end if;
    -- Para quien ya estaba, el precio nuevo rige desde la primera semana cuyo corte queda a 14 días o más: tiempo para leerlo y contestar.
    new.precio_desde := case when vivos then (select min(d.d) from (select ((now() at time zone zona_ciudad(new.city_id))::date + 13 + n) as d from generate_series(0, 21) n) d where extract(dow from d.d) = new.recoge_dow and (select h.corte from semana_horas(new, d.d) h) >= now() + interval '14 days') end;
  else new.precio_desde := old.precio_desde; end if;
  return new;
end $$;
drop trigger if exists semana_planes_antes on semana_planes;
create trigger semana_planes_antes before insert or update or delete on semana_planes for each row execute function semana_planes_antes();
-- Un precio más bajo no se le pregunta a nadie: se le cobra menos de lo que aceptó, desde la próxima semana sin cobrar. Lo más que se le puede cobrar no sube.
create or replace function semana_planes_baja() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into semana_aceptos (cliente_id, city_id, cents, total_cents, desde, texto)
    select k.id, k.city_id, semana_precio_de(new, k.dias), a.total_cents, (now() at time zone zona_ciudad(new.city_id))::date,
           '{"es":"La cocina bajó el precio de su plan: se cobra menos de lo que aceptó.","en":"The kitchen lowered the price of their plan: they are charged less than they agreed to."}'
      from semana_clientes k cross join lateral semana_acepto(k.id, 'infinity') a where k.plan_id = new.id and k.estado <> 'terminado' and semana_precio_de(new, k.dias) < a.cents;
  return null;
end $$;
drop trigger if exists semana_planes_baja on semana_planes;
create trigger semana_planes_baja after update of dias3_cents, dias5_cents, dias7_cents on semana_planes for each row when ((new.dias3_cents, new.dias5_cents, new.dias7_cents) is distinct from (old.dias3_cents, old.dias5_cents, old.dias7_cents)) execute function semana_planes_baja();

-- «Dejar de ofrecer»: el plan de todos termina en la misma transacción que lo retira. Nadie queda pagando una oferta que ya no existe.
create or replace function semana_planes_retira() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update semana_clientes set estado = 'terminado', terminado_por = 'negocio' where plan_id = new.id and estado <> 'terminado';
  return null;
end $$;
drop trigger if exists semana_planes_retira on semana_planes;
create trigger semana_planes_retira after update of retirado_at on semana_planes for each row when (new.retirado_at is not null and old.retirado_at is null) execute function semana_planes_retira();

-- Una semana: se salta antes del corte (W4) y se cancela después (W5). Con alguien adentro, o publicada, su corte y su recogida no se mueven.
create or replace function semanas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p semana_planes; h record;
begin
  if tg_op = 'DELETE' then raise exception 'semanas: nada se borra'; end if;
  select * into p from semana_planes where id = new.plan_id;
  if tg_op = 'INSERT' then
    if p.id is null or p.retirado_at is not null then raise exception 'semana: ese plan ya no se ofrece' using hint = 'semana_plan'; end if;
    if new.estado <> 'borrador' then raise exception 'semana: nace en borrador' using hint = 'semana_paso'; end if;
    if extract(dow from new.recoge_on) <> p.recoge_dow then raise exception 'semana: ese no es su día de recoger' using hint = 'semana_paso'; end if;
    select * into h from semana_horas(p, new.recoge_on);
    new.corte := h.corte; new.recoge_de := h.recoge_de; new.recoge_a := h.recoge_a; new.business_id := p.business_id; new.city_id := p.city_id; new.publicada_at := null; new.publicada_por := null;
  else
    if (new.id, new.plan_id, new.business_id, new.city_id, new.created_at) is distinct from (old.id, old.plan_id, old.business_id, old.city_id, old.created_at) then raise exception 'semana: el plan no cambia'; end if;
    if (new.recoge_on, new.corte, new.recoge_de, new.recoge_a) is distinct from (old.recoge_on, old.corte, old.recoge_de, old.recoge_a) and exists (select 1 from semana_cajas c join semana_clientes k on k.id = c.cliente_id where c.semana_id = new.id and (c.estado in ('abierta', 'por_cobrar', 'cobrada') or k.estado <> 'terminado')) then
      raise exception 'semana: con gente adentro, su fecha y su corte no cambian' using hint = 'semana_paso'; end if;
    if new.estado is distinct from old.estado and not (
         old.estado = 'borrador' and new.estado = 'publicada' and new.corte > clock_timestamp()
      or old.estado in ('borrador', 'publicada') and new.estado = 'saltada' and (old.corte > clock_timestamp() or old.estado = 'borrador')
      or old.estado = 'publicada' and new.estado = 'cancelada' and old.corte <= clock_timestamp()) then
      raise exception 'semana: de % no se pasa a %', old.estado, new.estado using hint = 'semana_paso'; end if;
    if new.estado = 'publicada' and old.estado <> 'publicada' then
      -- El menú sale al menos un día antes del corte: a cada quien se le avisa 24 horas antes de cobrar (W13).
      if new.corte < clock_timestamp() + interval '24 hours' then raise exception 'semana: el menú se publica un día antes del corte' using hint = 'semana_menu_tarde'; end if;
      if (select coalesce(sum(x.coc), 0) from semana_platos x where x.semana_id = new.id and x.quitado_at is null) < greatest(case when p.dias3_cents is not null then 3 end, case when p.dias5_cents is not null then 5 end, case when p.dias7_cents is not null then 7 end,
          (select max(k.dias) from semana_clientes k where k.plan_id = p.id and k.estado <> 'terminado')) then raise exception 'semana: el menú de la cocina no alcanza' using hint = 'semana_sin_menu'; end if;
      new.publicada_at := clock_timestamp();
    end if;
  end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists semanas_antes on semanas;
create trigger semanas_antes before insert or update or delete on semanas for each row execute function semanas_antes();

create or replace function semana_platos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare s semanas;
begin
  if tg_op = 'DELETE' then raise exception 'semana_platos: nada se borra (se quita)'; end if;
  if tg_op = 'UPDATE' and (new.id, new.semana_id, new.city_id, new.created_at) is distinct from (old.id, old.semana_id, old.city_id, old.created_at) then raise exception 'semana: un plato no cambia de semana'; end if;
  select * into s from semanas where id = new.semana_id;
  new.city_id := s.city_id;
  if s.estado not in ('borrador', 'publicada') or s.corte <= clock_timestamp() then raise exception 'semana: ya pasó el corte' using hint = 'semana_tarde'; end if;
  -- Publicado, el menú ya se vio: lo que alguien escogió no cambia, y lo que va a quien no escoge tampoco.
  if s.estado = 'publicada' then
    if tg_op = 'INSERT' and new.coc > 0 or tg_op = 'UPDATE' and new.coc is distinct from old.coc then raise exception 'semana: el menú de la cocina ya está publicado' using hint = 'semana_publicada'; end if;
    if tg_op = 'UPDATE' and (new.nombre, new.alergenos, new.quitado_at) is distinct from (old.nombre, old.alergenos, old.quitado_at) and (new.coc > 0 or exists (select 1 from semana_caja_platos x where x.plato_id = new.id and x.cantidad > 0)) then
      raise exception 'semana: alguien ya cuenta con ese plato' using hint = 'semana_plato_escogido'; end if;
  end if;
  return new;
end $$;
drop trigger if exists semana_platos_antes on semana_platos;
create trigger semana_platos_antes before insert or update or delete on semana_platos for each row execute function semana_platos_antes();

-- Quien se apuntó: se apunta, cambia de tarjeta o vuelve ESA persona, nadie por ella. Pausar o terminar también lo puede hacer el sistema.
create or replace function semana_clientes_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p semana_planes; suya boolean := acceso_es_dueno() or acceso_usuario() is not distinct from new.user_id;
begin
  if tg_op = 'DELETE' then raise exception 'semana_clientes: nada se borra (se termina)'; end if;
  if tg_op = 'INSERT' then
    if not suya then raise exception 'semana: se apunta la persona' using hint = 'semana_persona'; end if;
    select * into p from semana_planes where id = new.plan_id;
    if p.id is null or p.retirado_at is not null or not p.activo then raise exception 'semana: ese plan ya no se ofrece' using hint = 'semana_plan'; end if;
    if semana_precio_de(p, new.dias) is null then raise exception 'semana: ese tamaño no se ofrece' using hint = 'semana_plan'; end if;
    new.business_id := p.business_id; new.city_id := p.city_id; new.estado := 'activo'; new.fallos := 0; new.created_at := now(); new.terminado_at := null; new.terminado_por := null; new.pausa_hasta := null;
    return new;
  end if;
  if (new.id, new.plan_id, new.business_id, new.city_id, new.dias, new.created_at) is distinct from (old.id, old.plan_id, old.business_id, old.city_id, old.dias, old.created_at) then raise exception 'semana: el plan no cambia'; end if;
  if new.user_id is distinct from old.user_id then
    if not fusion_en_curso(old.user_id, new.user_id) or (to_jsonb(new) - 'user_id') is distinct from (to_jsonb(old) - 'user_id') then raise exception 'semana: la persona no cambia'; end if;
    return new;
  end if;
  if old.estado = 'terminado' then raise exception 'semana: ya se terminó' using hint = 'semana_paso'; end if;
  if new.pm is distinct from old.pm and not suya then raise exception 'semana: la tarjeta la pone la persona' using hint = 'semana_persona'; end if;
  if new.estado = 'activo' and old.estado <> 'activo' then
    if not suya then raise exception 'semana: seguir lo dice la persona' using hint = 'semana_persona'; end if;
    select * into p from semana_planes where id = new.plan_id;
    if p.retirado_at is not null then raise exception 'semana: ese plan ya no se ofrece' using hint = 'semana_plan'; end if;
  end if;
  if new.estado <> 'pausa' then new.pausa_hasta := null; new.preguntado_at := null; end if;
  -- W15 · Hasta 8 semanas.
  if new.estado = 'pausa' and new.pausa_hasta is distinct from old.pausa_hasta and new.pausa_hasta > (now() at time zone zona_ciudad(new.city_id))::date + 70 then raise exception 'semana: una pausa es de 8 semanas como mucho' using hint = 'semana_pausa'; end if;
  new.terminado_at := case when new.estado = 'terminado' then now() end;
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists semana_clientes_antes on semana_clientes;
create trigger semana_clientes_antes before insert or update or delete on semana_clientes for each row execute function semana_clientes_antes();

-- Lo aceptado: solo se agrega. El precio es el de la cocina, lo escribe la persona, y uno nuevo vale desde el día que la cocina dijo (W7).
create or replace function semana_aceptos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare k semana_clientes; p semana_planes; a record; hoy date;
begin
  if tg_op <> 'INSERT' then raise exception 'semana_aceptos: lo aceptado no cambia ni se borra'; end if;
  select * into k from semana_clientes where id = new.cliente_id for update;
  select * into p from semana_planes where id = k.plan_id;
  new.city_id := k.city_id; new.created_at := now(); hoy := (now() at time zone zona_ciudad(k.city_id))::date;
  if k.id is null or k.estado = 'terminado' then raise exception 'semana: ya se terminó' using hint = 'semana_paso'; end if;
  if semana_precio_de(p, k.dias) is distinct from new.cents and new.cents is distinct from (select x.cents from semana_acepto(k.id, hoy) x) then raise exception 'semana: ese no es el precio de hoy' using hint = 'semana_precio'; end if;
  select * into a from semana_acepto(k.id, 'infinity');
  if not (acceso_es_dueno() or acceso_usuario() is not distinct from k.user_id) and not (pg_trigger_depth() > 1 and a.cents is not null and new.cents < a.cents and new.total_cents <= a.total_cents) then raise exception 'semana: lo acepta la persona' using hint = 'semana_persona'; end if;
  new.desde := case when a.cents is not null and new.cents > (select x.cents from semana_acepto(k.id, hoy) x) then greatest(hoy, coalesce(p.precio_desde, hoy)) else hoy end;
  return new;
end $$;
drop trigger if exists semana_aceptos_antes on semana_aceptos;
create trigger semana_aceptos_antes before insert or update or delete on semana_aceptos for each row execute function semana_aceptos_antes();
create or replace function semana_aceptos_cajas() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update semana_cajas x set cents = a.cents from semanas s cross join lateral semana_acepto(new.cliente_id, s.recoge_on) a where s.id = x.semana_id and x.cliente_id = new.cliente_id and x.estado = 'abierta' and s.corte > clock_timestamp() and x.cents <> a.cents;
  return null;
end $$;
drop trigger if exists semana_aceptos_cajas on semana_aceptos;
create trigger semana_aceptos_cajas after insert on semana_aceptos for each row execute function semana_aceptos_cajas();

-- Pausar, quedar detenido o terminar (W2, W9, W14), y que el negocio salte la semana (W4) o la cancele (W5): lo que no se tomó para cobrar no se cobra. Lo que ya se tomó sigue (W3).
create or replace function semana_cajas_siguen() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform set_config('tl.semana_caja', '*', true);
  if tg_table_name = 'semanas' then update semana_cajas set estado = 'saltada', motivo = case new.porque when 'sin_menu' then 'sin_menu' when 'equipo' then 'equipo' else 'cocina' end where semana_id = new.id and estado = 'abierta';
  else update semana_cajas x set estado = 'saltada', motivo = case new.estado when 'pausa' then 'pausa' when 'detenido' then 'detenido' else 'fin' end from semanas s where s.id = x.semana_id and x.cliente_id = new.id and x.estado = 'abierta' and s.corte > clock_timestamp(); end if;
  perform set_config('tl.semana_caja', '', true);
  return null;
end $$;
drop trigger if exists semanas_cajas_siguen on semanas;
create trigger semanas_cajas_siguen after update of estado on semanas for each row when (new.estado in ('saltada', 'cancelada') and new.estado is distinct from old.estado) execute function semana_cajas_siguen();
drop trigger if exists semana_clientes_cajas_siguen on semana_clientes;
create trigger semana_clientes_cajas_siguen after update of estado on semana_clientes for each row when (new.estado <> 'activo' and new.estado is distinct from old.estado) execute function semana_cajas_siguen();

-- Una caja: abierta o saltada hasta el corte; después solo la mueven las funciones de abajo.
create or replace function semana_cajas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare k semana_clientes; s semanas; a record; paso boolean := coalesce(current_setting('tl.semana_caja', true), '') in (new.id::text, '*');
begin
  if tg_op = 'DELETE' then raise exception 'semana_cajas: nada se borra'; end if;
  if tg_op = 'INSERT' then
    -- El lugar se cuenta con la semana tomada: dos personas a la vez no pasan del cupo.
    select * into s from semanas where id = new.semana_id for update;
    select * into k from semana_clientes where id = new.cliente_id;
    if k.id is null or s.id is null or k.plan_id <> s.plan_id then raise exception 'semana: esa semana es de otro plan' using hint = 'semana_plan'; end if;
    if k.estado <> 'activo' or s.estado not in ('borrador', 'publicada') or s.corte <= clock_timestamp() then raise exception 'semana: esa semana ya no se pide' using hint = 'semana_tarde'; end if;
    if semana_ocupadas(s.id) >= (select p.cupo from semana_planes p where p.id = s.plan_id) then raise exception 'semana: se llenó' using hint = 'semana_llena'; end if;
    select * into a from semana_acepto(k.id, s.recoge_on);
    if a.cents is null then raise exception 'semana: falta aceptar el cobro' using hint = 'semana_acepto'; end if;
    new.city_id := s.city_id; new.dias := k.dias; new.cents := a.cents; new.clave := gen_random_uuid(); new.estado := 'abierta'; new.motivo := null; new.operation_id := null; new.tomada_at := null; new.total_cents := null;
    new.proximo_at := null; new.fallo_de := null; new.aviso_at := null; new.created_at := now(); new.updated_at := clock_timestamp();
    return new;
  end if;
  if (new.id, new.cliente_id, new.semana_id, new.city_id, new.dias, new.clave, new.created_at) is distinct from (old.id, old.cliente_id, old.semana_id, old.city_id, old.dias, old.clave, old.created_at) then raise exception 'semana: la caja y su clave no cambian'; end if;
  if old.estado in ('cobrada', 'no_paso') then raise exception 'semana: esa caja ya se cerró' using hint = 'semana_paso'; end if;
  if paso then new.updated_at := clock_timestamp(); return new; end if;
  -- Fuera de las funciones: nada del cobro, y el precio solo es el que la persona aceptó para esa semana.
  if (new.total_cents, new.operation_id, new.tomada_at, new.proximo_at, new.fallo_de, new.aviso_at) is distinct from (old.total_cents, old.operation_id, old.tomada_at, old.proximo_at, old.fallo_de, old.aviso_at) or new.estado not in ('abierta', 'saltada') or old.estado not in ('abierta', 'saltada') then
    raise exception 'semana: se cobra con sus funciones' using hint = 'semana_paso'; end if;
  select * into s from semanas where id = new.semana_id;
  if s.corte <= clock_timestamp() then raise exception 'semana: ya pasó el corte' using hint = 'semana_tarde'; end if;
  select * into a from semana_acepto(new.cliente_id, s.recoge_on);
  if old.estado = 'saltada' and new.estado = 'abierta' then
    -- La persona vuelve a pedir lo que ella saltó o pausó; lo que saltó la cocina o el equipo, no.
    if old.motivo not in ('persona', 'pausa', 'detenido') then raise exception 'semana: esa semana no se puede volver a pedir' using hint = 'semana_paso'; end if;
    select * into s from semanas where id = new.semana_id for update;
    if s.estado not in ('borrador', 'publicada') or not exists (select 1 from semana_clientes q where q.id = new.cliente_id and q.estado = 'activo') then raise exception 'semana: esa semana no se puede volver a pedir' using hint = 'semana_paso'; end if;
    if semana_ocupadas(s.id) >= (select p.cupo from semana_planes p where p.id = s.plan_id) then raise exception 'semana: se llenó' using hint = 'semana_llena'; end if;
    new.cents := a.cents; new.motivo := null;
  elsif new.cents is distinct from old.cents and new.cents is distinct from a.cents then raise exception 'semana: el precio de una caja es el que la persona aceptó' using hint = 'semana_precio'; end if;
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists semana_cajas_antes on semana_cajas;
create trigger semana_cajas_antes before insert or update or delete on semana_cajas for each row execute function semana_cajas_antes();

-- Sus platos: de esa semana, hasta el corte y nunca más que su tamaño. La caja se toma con candado: dos teléfonos a la vez no pasan del tope.
create or replace function semana_caja_platos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare x semana_cajas; suma integer; paso boolean;
begin
  if tg_op = 'DELETE' then raise exception 'semana_caja_platos: nada se borra (se pone en 0)'; end if;
  if tg_op = 'UPDATE' and (new.caja_id, new.plato_id) is distinct from (old.caja_id, old.plato_id) then raise exception 'semana: el plato de una caja no cambia de lugar'; end if;
  select * into x from semana_cajas where id = new.caja_id for update;
  paso := coalesce(current_setting('tl.semana_caja', true), '') = new.caja_id::text;
  if x.id is null or x.estado <> 'abierta' or not paso and not exists (select 1 from semanas s where s.id = x.semana_id and s.estado = 'publicada' and s.corte > clock_timestamp()) then raise exception 'semana: ya pasó el corte' using hint = 'semana_tarde'; end if;
  if not exists (select 1 from semana_platos p where p.id = new.plato_id and p.semana_id = x.semana_id and (p.quitado_at is null or new.cantidad = 0)) then raise exception 'semana: ese plato no está en el menú' using hint = 'semana_plato'; end if;
  select coalesce(sum(cantidad), 0) into suma from semana_caja_platos where caja_id = new.caja_id and plato_id <> new.plato_id;
  if suma + new.cantidad > x.dias then raise exception 'semana: son más platos que su tamaño' using hint = 'semana_platos'; end if;
  return new;
end $$;
drop trigger if exists semana_caja_platos_antes on semana_caja_platos;
create trigger semana_caja_platos_antes before insert or update or delete on semana_caja_platos for each row execute function semana_caja_platos_antes();

-- ── Las semanas que siguen ── Pone las 4 próximas y la caja de cada persona apuntada en las que tengan lugar, primero quien lleva más tiempo. Se puede llamar cuantas veces haga falta.
create or replace function semana_abrir(p_plan bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare p semana_planes; hoy date; s semanas; x record;
begin
  perform acceso_exigir_sistema('semana_abrir');
  select * into p from semana_planes where id = p_plan and retirado_at is null for update; -- una vuelta a la vez por oferta
  if not found then return; end if;
  hoy := (now() at time zone zona_ciudad(p.city_id))::date;
  insert into semanas (plan_id, business_id, city_id, recoge_on, corte, recoge_de, recoge_a)
    select p.id, p.business_id, p.city_id, d.d, h.corte, h.recoge_de, h.recoge_a from (select hoy + n as d from generate_series(0, 48) n) d cross join lateral semana_horas(p, d.d) h
     where extract(dow from d.d) = p.recoge_dow and h.corte > now() + interval '24 hours' order by d.d limit 4 on conflict (plan_id, recoge_on) do nothing;
  for s in select * from semanas q where q.plan_id = p.id and q.estado in ('borrador', 'publicada') and q.corte > clock_timestamp() order by q.recoge_on limit 5 loop
    for x in select k.id from semana_clientes k where k.plan_id = p.id and k.estado = 'activo' and not exists (select 1 from semana_cajas c where c.cliente_id = k.id and c.semana_id = s.id)
        and (p.no_acepta = 'sigue' or p.precio_desde is null or s.recoge_on < p.precio_desde or (select a.cents from semana_acepto(k.id, s.recoge_on) a) = semana_precio_de(p, k.dias)) order by k.id for update of k loop
      exit when semana_ocupadas(s.id) >= p.cupo;
      insert into semana_cajas (cliente_id, semana_id, city_id, dias, cents) values (x.id, s.id, s.city_id, 3, 100); -- los días y el precio los pone su disparador
    end loop;
  end loop;
end $$;
-- Quien ya terminó su plan no detiene el cambio: si no, quedarían a la vez las semanas del día viejo y las del nuevo. Sin nadie apuntado, cambiar el día o las horas mueve las semanas que vienen. Las que ya no alcanzan su corte se quitan del camino.
create or replace function semana_mover(p_plan bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare p semana_planes; s record; h record; d date;
begin
  perform acceso_exigir_sistema('semana_mover');
  select * into p from semana_planes where id = p_plan and retirado_at is null for update;
  if not found then return; end if;
  for s in select q.* from semanas q where q.plan_id = p.id and q.corte > clock_timestamp() and q.estado in ('borrador', 'publicada') and not exists (select 1 from semana_cajas c join semana_clientes k on k.id = c.cliente_id where c.semana_id = q.id and (c.estado in ('abierta', 'por_cobrar', 'cobrada') or k.estado <> 'terminado')) order by q.recoge_on desc for update of q loop
    d := s.recoge_on + ((p.recoge_dow - extract(dow from s.recoge_on)::int + 7) % 7);
    select * into h from semana_horas(p, d);
    continue when (d, h.corte, h.recoge_de, h.recoge_a) is not distinct from (s.recoge_on, s.corte, s.recoge_de, s.recoge_a); -- guardar otra cosa (el cupo, un precio) no toca ninguna semana
    if h.corte > clock_timestamp() + interval '24 hours' and not exists (select 1 from semanas z where z.plan_id = p.id and z.recoge_on = d and z.id <> s.id) then update semanas set recoge_on = d, corte = h.corte, recoge_de = h.recoge_de, recoge_a = h.recoge_a where id = s.id;
    else update semanas set estado = 'saltada', porque = 'cocina' where id = s.id; end if;
  end loop;
end $$;

-- ── La llave de un solo cobro ── Solo el sistema (el barrido del corte, o la persona que paga lo que no pasó) la usa.
-- W13 · El aviso salió: sin él no se cobra.
create or replace function semana_avisada(p_caja bigint) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_sistema('semana_avisada');
  perform set_config('tl.semana_caja', p_caja::text, true);
  update semana_cajas c set aviso_at = clock_timestamp() from semanas s where c.id = p_caja and s.id = c.semana_id and c.estado = 'abierta' and c.aviso_at is null and s.estado = 'publicada' and s.corte > clock_timestamp();
  perform set_config('tl.semana_caja', '', true);
  return found;
end $$;
-- Aparta la caja para cobrarla: su corte pasó, la semana sigue en pie, se le avisó y sus platos están completos (los suyos, o los de la cocina si no chocan). Pedirla otra vez da la MISMA clave.
-- falta: por qué no se cobra (quien llama la cierra con semana_cerrar). Sin fila: no hay nada que cobrar.
create or replace function semana_tomar(p_caja bigint) returns table (clave uuid, cents integer, tope integer, dias smallint, falta text) language plpgsql security definer set search_path = public, pg_temp as $$
declare x semana_cajas; s semanas; a record; p semana_planes; f text; k semana_clientes; pet text;
begin
  perform acceso_exigir_sistema('semana_tomar');
  -- La alergia de esa persona no cambia mientras se decide si se cobra (semana_datos_antes toma el mismo candado).
  perform pg_advisory_xact_lock_shared(hashtextextended('semana_alergia:' || (select c.cliente_id from semana_cajas c where c.id = p_caja), 0));
  -- Primero la semana y después la caja, como quien salta o cancela la semana.
  select q.* into s from semanas q join semana_cajas c on c.semana_id = q.id where c.id = p_caja for share of q;
  select * into x from semana_cajas c where c.id = p_caja for update;
  if x.id is null or x.estado not in ('abierta', 'por_cobrar') or s.estado <> 'publicada' then return; end if; -- cancelada: nada nuevo se cobra
  if s.corte > clock_timestamp() then return; end if;
  select * into k from semana_clientes q where q.id = x.cliente_id;
  select * into p from semana_planes q where q.id = s.plan_id;
  select * into a from semana_acepto(x.cliente_id, s.recoge_on);
  pet := semana_peticion(x.cliente_id);
  if s.recoge_de <= clock_timestamp() then f := 'tarde';
  -- La tarjeta no pasó y después la persona pausó o terminó: la segunda vez ya no se prueba.
  elsif x.estado = 'por_cobrar' and x.fallo_de is not null and k.estado <> 'activo' then f := case k.estado when 'pausa' then 'pausa' else 'fin' end;
  -- Con una alergia, solo con el «sí» de la cocina a lo que la persona tiene escrito hoy. También la segunda vez.
  elsif pet = 'rechazada' then f := 'peticion_no';
  elsif pet = 'pendiente' then f := 'peticion_sin';
  -- El «sí» que llega después del corte vale para las que siguen: de esta ya se le dijo que sin respuesta no pagaba.
  elsif x.estado = 'abierta' and pet = 'aceptada' and exists (select 1 from semana_datos d where d.cliente_id = x.cliente_id and d.contesto_at > s.corte) then f := 'peticion_sin';
  elsif x.estado = 'abierta' and x.aviso_at is null then f := 'sin_aviso';
  elsif x.estado = 'abierta' and p.no_acepta = 'termina' and s.recoge_on >= p.precio_desde and x.cents <> semana_precio_de(p, k.dias) then f := 'precio';
  elsif x.estado = 'abierta' and semana_falta(x.id) is not null then f := 'escoger';
  elsif x.estado = 'abierta' then
    perform set_config('tl.semana_caja', x.id::text, true);
    insert into semana_caja_platos (caja_id, plato_id, cantidad) select x.id, y.plato_id, y.cantidad from semana_pone(x.id) y on conflict (caja_id, plato_id) do update set cantidad = semana_caja_platos.cantidad + excluded.cantidad;
    update semana_cajas c set estado = 'por_cobrar', tomada_at = clock_timestamp(), proximo_at = clock_timestamp() where c.id = x.id;
    perform set_config('tl.semana_caja', '', true);
  end if;
  return query select x.clave, x.cents, a.total_cents, x.dias, f;
end $$;
-- Lo que se manda a cobrar: nunca más de lo que la persona aceptó. Queda escrito, y el pedido tiene que ser por eso.
create or replace function semana_mandada(p_caja bigint, p_clave uuid, p_total integer) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare x semana_cajas;
begin
  perform acceso_exigir_sistema('semana_mandada');
  select * into x from semana_cajas c where c.id = p_caja for update;
  if x.id is null or x.clave is distinct from p_clave or x.estado <> 'por_cobrar' then raise exception 'semana: esa caja no se está cobrando' using hint = 'semana_paso'; end if;
  if p_total is null or p_total < x.cents or p_total > coalesce((select a.total_cents from semanas s cross join lateral semana_acepto(x.cliente_id, s.recoge_on) a where s.id = x.semana_id), 0) then raise exception 'semana: es más de lo que aceptó' using hint = 'semana_monto'; end if;
  perform set_config('tl.semana_caja', x.id::text, true);
  update semana_cajas c set total_cents = p_total where c.id = x.id;
  perform set_config('tl.semana_caja', '', true);
end $$;
-- El cierre, en la transacción que crea el pedido: de esa persona, ese negocio, esa semana y ese monto. false: otro ya la cerró, y quien llama deshace lo suyo.
create or replace function semana_cobrada(p_caja bigint, p_clave uuid, p_op bigint) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare x semana_cajas; k semana_clientes; s semanas; d semana_datos;
begin
  perform acceso_exigir_sistema('semana_cobrada');
  select * into x from semana_cajas c where c.id = p_caja for update;
  if x.id is null or x.clave is distinct from p_clave then raise exception 'semana: esa clave no es la de la caja' using hint = 'semana_clave'; end if;
  if x.estado <> 'por_cobrar' then return false; end if;
  select * into k from semana_clientes q where q.id = x.cliente_id;
  select * into s from semanas q where q.id = x.semana_id;
  if not exists (select 1 from operations o join operation_encargos e on e.operation_id = o.id where o.id = p_op and o.kind = 'order' and o.user_id = k.user_id and o.business_id = k.business_id and o.subtotal_cents = x.cents and o.total_cents = x.total_cents and o.client_key = x.clave
      and e.clase = 'semana' and e.fecha = s.recoge_on) then raise exception 'semana: ese pedido no es el de esta caja' using hint = 'semana_pedido'; end if;
  perform set_config('tl.semana_caja', x.id::text, true);
  update semana_cajas c set estado = 'cobrada', operation_id = p_op, proximo_at = null where c.id = x.id;
  -- Sus alergias van con el pedido, con quién las contestó y cuándo. Sin esa respuesta no hay pedido.
  select * into d from semana_datos q where q.cliente_id = k.id;
  if num_nonnulls(d.alergenos, d.alergia_nota) > 0 then
    if d.respuesta <> 'aceptada' then raise exception 'semana: la cocina no ha aceptado la petición de esa persona' using hint = 'semana_peticion'; end if;
    insert into operation_allergies (operation_id, city_id, user_id, alergenos, nota, respuesta, answered_by, answered_at) values (p_op, x.city_id, k.user_id, d.alergenos, d.alergia_nota, d.respuesta, d.contesto_por, d.contesto_at);
  end if;
  perform set_config('tl.semana_caja', '', true);
  update semana_clientes q set fallos = 0 where q.id = k.id and q.fallos <> 0 and q.estado <> 'terminado';
  insert into delivery_codes (operation_id, city_id, cliente, recogida) values (p_op, x.city_id, codigo4(), codigo4()) on conflict (operation_id) do nothing;
  return true;
end $$;
-- W8 · Un «no» del banco, una sola vez por intento: se prueba otra vez a esa hora; sin hora, la semana se salta y cuenta para las dos seguidas (W14). Devuelve en qué quedó.
create or replace function semana_fallo(p_caja bigint, p_intento bigint, p_otra timestamptz) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare x semana_cajas; n int;
begin
  perform acceso_exigir_sistema('semana_fallo');
  select * into x from semana_cajas c where c.id = p_caja for update;
  if x.id is null or x.estado <> 'por_cobrar' or x.fallo_de >= p_intento then return null; end if;
  -- La persona ya está pagando con otra tarjeta: primero se sabe en qué queda. Ese «no» se cuenta después si hace falta.
  if exists (select 1 from offsession_charges i where i.kind = 'semana' and i.ref_id = p_caja::text and i.status in ('pending', 'done')) then return null; end if;
  if not exists (select 1 from offsession_charges i where i.id = p_intento and i.kind = 'semana' and i.ref_id = p_caja::text and i.status = 'failed') then raise exception 'semana: ese intento no es suyo o no falló' using hint = 'semana_paso'; end if;
  perform set_config('tl.semana_caja', x.id::text, true);
  if p_otra is not null then update semana_cajas c set fallo_de = p_intento, proximo_at = p_otra where c.id = x.id;
  else update semana_cajas c set estado = 'no_paso', motivo = 'tarjeta', fallo_de = p_intento, proximo_at = null where c.id = x.id; end if;
  perform set_config('tl.semana_caja', '', true);
  if p_otra is not null then return 'otra'; end if;
  update semana_clientes q set fallos = least(9, q.fallos + 1) where q.id = x.cliente_id and q.estado <> 'terminado' returning q.fallos into n;
  if n >= 2 then update semana_clientes q set estado = 'detenido' where q.id = x.cliente_id and q.estado in ('activo', 'pausa'); return 'detenido'; end if;
  return 'saltada';
end $$;
-- Esta semana no se cobra: nada salió hacia el banco. Con un cobro en camino no se cierra: primero se sabe en qué quedó.
create or replace function semana_cerrar(p_caja bigint, p_motivo text) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare x semana_cajas;
begin
  perform acceso_exigir_sistema('semana_cerrar');
  select * into x from semana_cajas c where c.id = p_caja for update;
  if x.id is null or x.estado not in ('abierta', 'por_cobrar') then return false; end if;
  if exists (select 1 from offsession_charges i where i.kind = 'semana' and i.ref_id = p_caja::text and i.status in ('pending', 'done')) then raise exception 'semana: hay un cobro en camino' using hint = 'semana_en_camino'; end if;
  perform set_config('tl.semana_caja', x.id::text, true);
  update semana_cajas c set estado = case x.estado when 'abierta' then 'saltada' else 'no_paso' end, motivo = p_motivo, proximo_at = null where c.id = x.id;
  perform set_config('tl.semana_caja', '', true);
  return true;
end $$;
-- El pedido de una caja que se está cerrando ahora mismo (para su petición de alergia).
-- Solo con la respuesta de verdad: lo que la persona tiene escrito, quién lo contestó y a qué hora.
create or replace function semana_cerrando(p operation_allergies) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from semana_cajas x join semana_datos d on d.cliente_id = x.cliente_id where x.operation_id = p.operation_id and x.id = entero_o_nulo(current_setting('tl.semana_caja', true))
    and d.respuesta = 'aceptada' and (d.contesto_por, d.contesto_at) = (p.answered_by, p.answered_at) and d.alergenos is not distinct from p.alergenos and d.alergia_nota is not distinct from p.nota) $$;

-- ── Con lo que ya había ──
-- Un cobro más con la tarjeta guardada (como la 1281).
do $$
declare tipo_nuevo constant text := 'semana'; de_hoy text; ampliada text;
begin
  select pg_get_constraintdef(oid) into de_hoy from pg_constraint where conrelid = 'offsession_charges'::regclass and conname = 'offsession_charges_kind_check';
  if position(quote_literal(tipo_nuevo) in coalesce(de_hoy, '')) > 0 then return; end if;
  ampliada := regexp_replace(regexp_replace(de_hoy, '\s+NOT VALID$', ''), '^(CHECK \(\(kind = ANY \(ARRAY\[[^]]*)\]', '\1, ' || quote_literal(tipo_nuevo) || '::text]');
  if ampliada is null or position(quote_literal(tipo_nuevo) in ampliada) = 0 then raise exception 'offsession_charges_kind_check no tiene la forma esperada: %', coalesce(de_hoy, '(no existe)'); end if;
  alter table offsession_charges drop constraint offsession_charges_kind_check;
  execute format('alter table offsession_charges add constraint %I %s not valid', 'offsession_charges_kind_check', ampliada);
  alter table offsession_charges validate constraint offsession_charges_kind_check;
end $$;
-- Una clase más de pedido con fecha: nace pagado y aceptado, de su caja, en el día y la hora de su semana. No gasta el cupo de los encargos.
alter table operation_encargos drop constraint if exists operation_encargos_clase_ok;
alter table operation_encargos add constraint operation_encargos_clase_ok check (clase in ('encargo', 'apertura', 'fogon', 'semana') and not (mayoreo and clase <> 'encargo')) not valid; -- más ancha: las filas viejas ya la cumplen
do $$
declare f text; viejo text := $v$  perform encargo_candado(new.business_id, new.fecha);$v$;
begin
  select pg_get_functiondef('operation_encargos_antes()'::regprocedure) into f;
  if position('semana_cajas' in f) = 0 then
    if position(viejo in f) = 0 then raise exception '1432: operation_encargos_antes cambió; revisar'; end if;
    execute replace(f, viejo, $v$  if new.clase = 'semana' then -- 1432 · comida por semana
    if o.kind <> 'order' or o.status <> 'confirmed' or not exists (select 1 from semana_cajas x join semanas s on s.id = x.semana_id join semana_clientes k on k.id = x.cliente_id
        where x.clave = o.client_key and x.estado = 'por_cobrar' and k.user_id = o.user_id and k.business_id = o.business_id and s.recoge_on = new.fecha and s.recoge_de = o.scheduled_at) then
      raise exception 'operation_encargos: la comida de una semana nace de su caja' using hint = 'encargo_forma';
    end if;
    return new;
  end if;
$v$ || viejo);
  end if;
  select pg_get_functiondef('operation_allergies_antes()'::regprocedure) into f;
  viejo := $v$    -- La escribe quien pide, con el pedido todavía sin aceptar$v$;
  if position('semana_cerrando' in f) = 0 then
    if position(viejo in f) = 0 then raise exception '1432: operation_allergies_antes cambió; revisar'; end if;
    execute replace(f, viejo, $v$    if new.respuesta = 'aceptada' and new.answered_by is not null and semana_cerrando(new) then -- 1432 · comida por semana: la copia su cierre, con quién la contestó y cuándo
      if o.kind is distinct from 'order' or o.user_id is distinct from new.user_id or not alergenos_ok(new.alergenos) or num_nonnulls(new.alergenos, new.nota) = 0 then raise exception 'alergia: la petición no tiene su forma' using hint = 'alergia_forma'; end if;
      new.city_id := o.city_id; new.created_at := now(); new.ajuste := null; new.purged_at := null;
      return new;
    end if;
$v$ || viejo);
  end if;
end $$;
-- Se recoge con su código o la identificación, como una venta con fecha (1419, 1431). Pasado su día, lo cierran el negocio o el equipo.
create or replace function operations_fogon_recoge() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare con text := coalesce(new.details->>'recogido_con', ''); med boolean;
begin
  if con in ('codigo', 'identificacion') then return new; end if;
  med := medida_de(new.id);
  if not med and not semana_de(new.id) and not exists (select 1 from fogon_apartados a where a.operation_id = new.id) then return new; end if;
  if (med or con in ('negocio', 'equipo')) and exists (select 1 from operation_encargos e where e.operation_id = new.id and (med or e.clase in ('fogon', 'semana')) and e.fecha < (now() at time zone zona_ciudad(new.city_id))::date) then return new; end if;
  raise exception 'fogon: se entrega con su código o su identificación' using hint = 'fogon_codigo';
end $$;

-- ── Los avisos ── Ninguno lleva las alergias.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, t.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values
    ('sem_apuntado', 'enc_cx', '{"es":"Quedaste apuntado","en":"You’re signed up"}', '{"es":"{negocio}, {platos} platos a la semana. Hoy no pagas nada: se cobran {monto} el {corte} y después cada semana, hasta que lo termines.","en":"{negocio}, {platos} meals a week. You pay nothing today: {monto} is charged on {corte} and then every week until you end it."}'),
    ('sem_menu', 'enc_cx', '{"es":"Ya salió el menú de la semana","en":"This week’s menu is out"}', '{"es":"{negocio}, para el {dia}. Escoge o salta antes del {corte}.","en":"{negocio}, for {dia}. Choose or skip before {corte}."}'),
    ('sem_escoge', 'enc_cx', '{"es":"Te toca escoger tus platos","en":"You need to choose your meals"}', '{"es":"El menú de {negocio} para el {dia} no lo ponemos por ti. Si no escoges antes del {corte}, esa semana se salta y no pagas nada.","en":"We won’t choose {negocio}’s menu for {dia} for you. If you don’t choose before {corte}, that week is skipped and you pay nothing."}'),
    ('sem_aviso', 'enc_cx', '{"es":"Mañana se cobra tu comida: {monto}","en":"Your meals are charged tomorrow: {monto}"}', '{"es":"{negocio}, para el {dia}. Se cobra el {corte}. Hasta esa hora la puedes saltar y no pagas nada.","en":"{negocio}, for {dia}. Charged on {corte}. Until then you can skip it and pay nothing."}'),
    ('sem_aviso_peticion', 'enc_cx', '{"es":"Falta que la cocina te conteste","en":"The kitchen still has to reply"}', '{"es":"{negocio} no ha dicho si puede preparar tu comida del {dia} con la alergia que anotaste. Si dice que sí, se cobran {monto} el {corte}. Si no contesta, no pagas nada.","en":"{negocio} hasn’t said if it can make your meals for {dia} with the allergy you noted. If it says yes, {monto} is charged on {corte}. If it doesn’t reply, you pay nothing."}'),
    ('sem_peticion_si', 'enc_cx', '{"es":"La cocina dijo que sí","en":"The kitchen said yes"}', '{"es":"{negocio} puede preparar tu comida con la alergia que anotaste. Si la cambias, te contesta otra vez.","en":"{negocio} can make your meals with the allergy you noted. If you change it, they’ll reply again."}'),
    ('sem_peticion_no', 'enc_cx', '{"es":"La cocina no puede prepararlo","en":"The kitchen can’t make it"}', '{"es":"{negocio} no puede preparar tu comida con la alergia que anotaste. No se te cobra nada. Puedes terminar tu plan cuando quieras.","en":"{negocio} can’t make your meals with the allergy you noted. You aren’t charged. You can end your plan anytime."}'),
    ('sem_monto', 'enc_cx', '{"es":"El total subió: falta que lo aceptes","en":"The total went up: we need your OK"}', '{"es":"Tu comida del {dia} en {negocio} ahora son {monto}, con el impuesto y los cargos de hoy. Si no lo aceptas antes del {corte}, esa semana no se cobra.","en":"Your meals for {dia} at {negocio} are now {monto}, with today’s tax and fees. If you don’t accept before {corte}, that week isn’t charged."}'),
    ('sem_cobrada', 'enc_cx', '{"es":"Tu semana está pagada","en":"Your week is paid"}', '{"es":"{negocio}: recoges el {dia} desde las {hora}. Pedido #{num}.{dinero}","en":"{negocio}: pick up on {dia} from {hora}. Order #{num}.{dinero}"}'),
    ('sem_tarjeta', 'enc_cx', '{"es":"Tu tarjeta no pasó","en":"Your card was declined"}', '{"es":"No se cobró tu comida del {dia} en {negocio}. Probamos otra vez el {otra}. También puedes pagar ahora con otra tarjeta.","en":"Your meals for {dia} at {negocio} weren’t charged. We’ll try again on {otra}. You can also pay now with another card."}'),
    ('sem_saltada', 'enc_cx', '{"es":"Esta semana se saltó","en":"This week was skipped"}', '{"es":"{negocio}, para el {dia}: {porque} No se te cobró nada.","en":"{negocio}, for {dia}: {porque} You weren’t charged."}'),
    ('sem_detenido', 'enc_cx', '{"es":"Pausamos tu plan","en":"We put your plan on hold"}', '{"es":"Tu tarjeta no pasó dos semanas seguidas en {negocio}. No debes nada. Sigue cuando quieras con otra tarjeta.","en":"Your card was declined two weeks in a row at {negocio}. You owe nothing. Continue anytime with another card."}'),
    ('sem_sigue', 'enc_cx', '{"es":"Terminó tu pausa. ¿Sigues?","en":"Your pause ended. Continue?"}', '{"es":"Tu comida de {negocio} te espera. Si no respondes, no se cobra nada.","en":"Your meals from {negocio} are waiting. If you don’t reply, nothing is charged."}'),
    ('sem_precio', 'enc_cx', '{"es":"{negocio} cambia su precio","en":"{negocio} is changing its price"}', '{"es":"De {antes} a {ahora} desde el {dia}. Solo cambia si lo aceptas. {si_no}","en":"From {antes} to {ahora} starting {dia}. It only changes if you accept. {si_no}"}'),
    ('sem_fin', 'enc_cx', '{"es":"Tu plan terminó","en":"Your plan ended"}', '{"es":"{negocio}: {porque} Ya no se te cobra más.","en":"{negocio}: {porque} You won’t be charged again."}'),
    ('biz_sem_nuevo', 'biz_enc_cx', '{"es":"Alguien se apuntó a tu comida","en":"Someone signed up for your meals"}', '{"es":"{cliente}, {platos} platos a la semana. Empieza el {dia}.","en":"{cliente}, {platos} meals a week. Starting {dia}."}'),
    ('biz_sem_peticion', 'biz_enc_cx', '{"es":"Tienes una alergia por contestar","en":"You have an allergy to answer"}', '{"es":"Es de {cliente}, en tu comida por semana. Di si puedes prepararlo antes del {limite}. Sin tu respuesta no se le cobra.","en":"It’s from {cliente}, in your weekly meals. Say if you can make it before {limite}. Without your answer they aren’t charged."}'),
    ('biz_sem_peticion_sin', 'biz_enc_cx', '{"es":"No se le cobró a {cliente}","en":"{cliente} wasn’t charged"}', '{"es":"Faltó contestar su alergia antes del corte: no cocines para esa persona el {dia}.","en":"Their allergy wasn’t answered before the cutoff: don’t cook for them on {dia}."}'),
    ('biz_sem_menu', 'biz_enc_cx', '{"es":"Falta tu menú del {dia}","en":"Your menu for {dia} is missing"}', '{"es":"Publícalo antes del {limite}. Sin menú, esa semana se salta y no se le cobra a nadie.","en":"Publish it before {limite}. With no menu, that week is skipped and no one is charged."}'),
    ('biz_sem_lista', 'biz_enc_cx', '{"es":"Ya sabes qué cocinar","en":"You know what to cook"}', '{"es":"Para el {dia}: {platos} platos, de {personas} que ya pagaron.","en":"For {dia}: {platos} meals, from {personas} who already paid."}'),
    ('biz_sem_detenido', 'biz_enc_cx', '{"es":"Un plan quedó en pausa","en":"A plan is on hold"}', '{"es":"No cocines para {cliente} hasta que vuelva.{dinero} Ya se lo dijimos.","en":"Don’t cook for {cliente} until they’re back.{dinero} We’ve told them."}'),
    ('biz_sem_equipo', 'biz_enc_cx', '{"es":"To’Latino cambió algo de tu comida por semana","en":"To’Latino changed something in your weekly meals"}', '{"es":"{que} Motivo: {motivo}.","en":"{que} Reason: {motivo}."}')
  ) v (key, base, title, body) join notif_templates t on t.key = v.base
on conflict (key) do nothing;

insert into notif_templates (key, grp, title, body, sms, sms_mode, push, push_private, app) values
    ('sem_lugar', 'tx', '{"es":"Ya hay lugar","en":"There’s room now"}', '{"es":"{negocio} puede tomarte desde el {dia}. Escoge tu plan antes de que se llene.","en":"{negocio} can take you from {dia}. Choose your plan before it fills up."}', false, 'nunca', true, false, 'cliente')
on conflict (key) do nothing;

-- ── Quién ve qué ── La oferta y su menú son públicos, como cualquier menú. Quién se apuntó, qué escogió, sus alergias y lo que paga: esa persona, ese negocio y el sistema; el equipo, sin las alergias.
do $$
declare t text; suyo text; mia text;
begin
  foreach t in array array['semana_planes', 'semanas', 'semana_platos', 'semana_clientes', 'semana_datos', 'semana_aceptos', 'semana_cajas', 'semana_caja_platos', 'semana_espera'] loop
    execute format('alter table %I enable row level security', t); execute format('alter table %I force row level security', t);
    execute format('drop policy if exists lee on %I', t); execute format('drop policy if exists escribe on %I', t); execute format('drop policy if exists pone on %I', t); execute format('drop policy if exists cambia on %I', t);
  end loop;
  foreach t in array array['semana_planes', 'semanas', 'semana_platos'] loop
    mia := case t when 'semana_platos' then 'exists (select 1 from semanas s where s.id = semana_id and s.business_id = (select acceso_negocio()))' else 'coalesce(business_id = (select acceso_negocio()), false)' end;
    execute format('create policy lee on %I for select to tolatino_app using (true)', t);
    execute format('create policy escribe on %I to tolatino_app using ((select acceso_ve_todo()) or %s) with check ((select acceso_ve_todo()) or %s)', t, mia, mia);
  end loop;
  foreach t in array array['semana_clientes', 'semana_aceptos', 'semana_cajas', 'semana_caja_platos'] loop
    mia := case t when 'semana_clientes' then 'coalesce(user_id = (select acceso_usuario()), false)'
      when 'semana_caja_platos' then 'exists (select 1 from semana_cajas x join semana_clientes k on k.id = x.cliente_id where x.id = caja_id and k.user_id = (select acceso_usuario()))'
      else 'exists (select 1 from semana_clientes k where k.id = cliente_id and k.user_id = (select acceso_usuario()))' end;
    suyo := replace(replace(mia, 'user_id = (select acceso_usuario())', 'business_id = (select acceso_negocio())'), 'k.user_id', 'k.business_id');
    execute format('create policy lee on %I for select to tolatino_app using ((select acceso_ve_todo()) or %s or %s)', t, mia, suyo);
    -- El negocio lee; quien escribe es la persona o el sistema.
    execute format('create policy pone on %I for insert to tolatino_app with check ((select acceso_ve_todo()) or %s)', t, mia);
    execute format('create policy cambia on %I for update to tolatino_app using ((select acceso_ve_todo()) or %s) with check ((select acceso_ve_todo()) or %s)', t, mia, mia);
  end loop;
  mia := 'exists (select 1 from semana_clientes k where k.id = cliente_id and k.user_id = (select acceso_usuario()))';
  execute format($p$create policy lee on semana_datos for select to tolatino_app using ((select acceso_texto()) like 'sistema:%%' or %s or %s)$p$, mia, replace(mia, 'k.user_id = (select acceso_usuario())', 'k.business_id = (select acceso_negocio())'));
  execute format($p$create policy pone on semana_datos for insert to tolatino_app with check (%s)$p$, mia);
  execute format($p$create policy cambia on semana_datos for update to tolatino_app using ((select acceso_texto()) like 'sistema:%%' or %s) with check ((select acceso_texto()) like 'sistema:%%' or %s)$p$, mia, mia);
  execute 'create policy escribe on semana_espera to tolatino_app using ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false)) with check ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false))';
end $$;
-- La cocina contesta una vez a lo que la persona tiene escrito. Si la persona lo cambia, la respuesta anterior ya no vale y hay que contestar otra vez.
create or replace function semana_datos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'semana_datos: nada se borra (se vacía)'; end if;
  if tg_op = 'UPDATE' and (new.cliente_id, new.city_id) is distinct from (old.cliente_id, old.city_id) then raise exception 'semana_datos: no cambia de plan'; end if;
  if tg_op = 'INSERT' or (new.alergenos, new.alergia_nota) is distinct from (old.alergenos, old.alergia_nota) then
    -- Guardar lo mismo otra vez no es un cambio (el «on conflict» de la app pasa primero por aquí).
    if tg_op = 'INSERT' and exists (select 1 from semana_datos d where d.cliente_id = new.cliente_id and (d.alergenos, d.alergia_nota) is not distinct from (new.alergenos, new.alergia_nota)) then return new; end if;
    perform pg_advisory_xact_lock(hashtextextended('semana_alergia:' || new.cliente_id, 0));
    -- Con un cobro en camino, el pedido nace con la alergia que la cocina aceptó: se cambia cuando el banco conteste.
    if new.vaciado_at is null and exists (select 1 from semana_cajas x join offsession_charges i on i.kind = 'semana' and i.ref_id = x.id::text and i.status in ('pending', 'done') where x.cliente_id = new.cliente_id and x.estado = 'por_cobrar') then
      raise exception 'semana: hay un cobro en camino' using hint = 'semana_en_camino';
    end if;
    new.alergia_v := case when tg_op = 'INSERT' then 1 else old.alergia_v + 1 end;
    new.respuesta := 'pendiente'; new.contesto_por := null; new.contesto_at := null;
    return new;
  end if;
  if (new.alergia_v, new.respuesta, new.contesto_por, new.contesto_at) is distinct from (old.alergia_v, old.respuesta, old.contesto_por, old.contesto_at) then
    if old.respuesta <> 'pendiente' or new.respuesta not in ('aceptada', 'rechazada') or num_nonnulls(old.alergenos, old.alergia_nota) = 0 or new.alergia_v <> old.alergia_v then raise exception 'semana: esa petición ya no espera respuesta' using hint = 'semana_peticion_ya'; end if;
    if acceso_usuario() is distinct from new.contesto_por or not exists (select 1 from semana_clientes k where k.id = new.cliente_id and k.estado <> 'terminado' and atiende_pedidos(k.business_id, new.contesto_por)) then raise exception 'semana: contesta quien atiende pedidos en ese negocio' using hint = 'semana_peticion_permiso'; end if;
    new.contesto_at := clock_timestamp();
  end if;
  return new;
end $$;
drop trigger if exists semana_datos_antes on semana_datos;
create trigger semana_datos_antes before insert or update or delete on semana_datos for each row execute function semana_datos_antes();
-- «Puedo prepararlo así» o «No puedo», a la versión que se leyó. El negocio no escribe en semana_datos por otro lado.
create or replace function semana_contesta(p_negocio text, p_cliente bigint, p_v integer, p_persona uuid, p_si boolean) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare c text;
begin
  perform acceso_exigir_persona(p_persona, 'semana_contesta');
  if p_si is null then raise exception 'semana: falta la respuesta' using hint = 'semana_peticion_ya'; end if;
  update semana_datos d set respuesta = case when p_si then 'aceptada' else 'rechazada' end, contesto_por = p_persona, contesto_at = clock_timestamp()
    where d.cliente_id = p_cliente and d.alergia_v = p_v and d.respuesta = 'pendiente' and exists (select 1 from semana_clientes k where k.id = d.cliente_id and k.business_id = p_negocio) returning d.city_id into c;
  if not found then raise exception 'semana: esa petición ya no espera respuesta' using hint = 'semana_peticion_ya'; end if;
  return c;
end $$;

revoke execute on function semana_abrir(bigint), semana_mover(bigint), semana_avisada(bigint), semana_tomar(bigint), semana_mandada(bigint, uuid, integer), semana_cobrada(bigint, uuid, bigint), semana_fallo(bigint, bigint, timestamptz), semana_cerrar(bigint, text), semana_cerrando(operation_allergies), semana_contesta(text, bigint, integer, uuid, boolean), semana_ocupadas(bigint), semana_de(bigint),
  semana_planes_antes(), semana_planes_baja(), semana_planes_retira(), semanas_antes(), semana_platos_antes(), semana_clientes_antes(), semana_aceptos_antes(), semana_aceptos_cajas(), semana_cajas_siguen(), semana_cajas_antes(), semana_caja_platos_antes(), semana_datos_antes(), operations_fogon_recoge() from public;
grant execute on function semana_abrir(bigint), semana_mover(bigint), semana_avisada(bigint), semana_tomar(bigint), semana_mandada(bigint, uuid, integer), semana_cobrada(bigint, uuid, bigint), semana_fallo(bigint, bigint, timestamptz), semana_cerrar(bigint, text), semana_cerrando(operation_allergies), semana_contesta(text, bigint, integer, uuid, boolean), semana_ocupadas(bigint), semana_de(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
