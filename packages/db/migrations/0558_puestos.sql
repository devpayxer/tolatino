-- 0558 · 22 dic (Productos P-3, pieza 3) · Mercado de agricultores (NEG-MERC-18): los puestos y lo que se aparta en ellos. Plan: docs/diseno/plan/productos-p3.md
-- («Los cambios de la revisión», A1 a A5, mandan).
--   · mercado_puestos: cada vendedor dentro de un mercado (nombre, lugar, qué vende, días que viene, cómo se le paga). Lo lleva el vendedor o, sin él, el mercado.
--   · puesto_productos: su lista. «Lo hay hasta» (hasta) caduca solo: pasado ese día de mercado, baja a «Suele traer». Tope por día opcional.
--   · puesto_apartados y puesto_apartado_lineas: lo que una persona aparta para el próximo día. Se paga en el puesto: la app no cobra, así que un apartado no
--     toca pedidos ni cobros (tablas propias, sin ninguna referencia a ellos).
--   · puesto_invitaciones: el código para llevar un puesto, atado a un teléfono, de un uso y con 7 días. Usada, anulada o vencida, el teléfono se vacía.
--   · puestos_ajustes: del mercado: si se puede apartar, su corte, cómo se paga y qué programas acepta (SNAP y vales), con la fecha en que lo confirmó.
--   · RLS por puesto: el vendedor, su puesto; el mercado, los suyos; el equipo ve puestos y productos (para ocultarlos), nunca lo que apartó una persona.
--   · Interruptor por ciudad mercados.puestos, cuatro valores en Configuración › Negocios y los avisos.
-- compatible: solo tablas, funciones y disparadores nuevos; la app anterior no los lee. El de users solo mira si esa persona lleva un puesto.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function es_mercado_agricultores(p_negocio text) returns boolean language sql stable as $$
  select exists (select 1 from businesses b where b.id = p_negocio and b.category_id = 'NEG-MERC' and 'NEG-MERC-18' = any(b.subcategory_ids)) $$;

-- Alcohol, tabaco y cannabis no van en un puesto. Mira las palabras del nombre y del detalle, en los dos idiomas; el vinagre de vino sí se puede.
create or replace function puesto_restringido(p text) returns boolean language sql immutable as $$
  select regexp_replace(translate(lower(coalesce(p, '')), 'áéíóúüñ', 'aeiouun'), '(vinagres? de vino( tinto| blanco)?|wine vinegars?)', ' ', 'g')
    ~ '\m(alcohol|cervezas?|vinos?|licor(es)?|ron|vodka|tequila|mezcal|whisky|whiskey|ginebra|aguardientes?|hidromiel|beers?|wines?|liquors?|rum|gin|moonshine|mead|hard cider|sidra con alcohol|tabacos?|tobacco|cigarros?|cigarrillos?|cigars?|cigarettes?|vapes?|vapeadores?|nicotina|nicotine|marihuana|marijuana|cannabis|thc)\M' $$;

create or replace function puesto_pagos_ok(p text[]) returns boolean language sql immutable as $$
  select p <@ array['efectivo', 'tarjeta', 'zelle', 'venmo', 'cashapp', 'cheque']::text[] and cardinality(p) <= 6 $$;

create table if not exists puestos_ajustes (
  business_id  text primary key references businesses(id),
  city_id      text not null references cities(id),
  apartar      boolean not null default true,
  corte_h      smallint check (corte_h between 1 and 48),
  pagos        text[] not null default '{}' check (puesto_pagos_ok(pagos)),
  snap         boolean not null default false,
  wic          boolean not null default false,
  mayores      boolean not null default false,
  programas_at date,
  updated_at   timestamptz not null default now(),
  constraint puestos_ajustes_programas check (programas_at is not null or not (snap or wic or mayores))
);

create table if not exists mercado_puestos (
  id            bigint generated always as identity primary key,
  business_id   text not null references businesses(id),
  city_id       text not null references cities(id),
  nombre        text not null check (char_length(btrim(nombre)) between 2 and 60),
  lugar         text check (char_length(btrim(lugar)) between 1 and 30),
  vende         jsonb not null default '{"es":"","en":""}' check (char_length(coalesce(vende->>'es', '')) <= 140 and char_length(coalesce(vende->>'en', '')) <= 140),
  foto_media       uuid references media(id),
  dias          smallint[] not null default '{}' check (dias <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[] and cardinality(dias) <= 7),
  no_va         date[] not null default '{}' check (cardinality(no_va) <= 12 and array_position(no_va, null) is null),
  pagos         text[] not null default '{}' check (puesto_pagos_ok(pagos)),
  snap          boolean not null default false,
  wic           boolean not null default false,
  mayores       boolean not null default false,
  programas_at  date,
  vendedor_id   uuid references users(id),
  vendedor_at   timestamptz,
  pagina_id     text references businesses(id),
  status        text not null default 'live' check (status in ('live', 'hidden')),
  hidden_reason text,
  hidden_by     uuid references users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  removed_at    timestamptz,
  constraint puestos_programas check (programas_at is not null or not (snap or wic or mayores)),
  constraint puestos_quitado check (removed_at is null or vendedor_id is null)
);
create index if not exists puestos_negocio_idx on mercado_puestos (business_id) where removed_at is null;
create index if not exists puestos_vendedor_idx on mercado_puestos (vendedor_id) where vendedor_id is not null;
create index if not exists puestos_foto_idx on mercado_puestos (foto_media) where foto_media is not null;

create table if not exists puesto_productos (
  id            bigint generated always as identity primary key,
  puesto_id     bigint not null references mercado_puestos(id),
  business_id   text not null references businesses(id),
  city_id       text not null references cities(id),
  nombre        jsonb not null check (char_length(btrim(nombre->>'es')) between 2 and 60 and char_length(btrim(nombre->>'en')) between 2 and 60),
  detalle       jsonb not null default '{"es":"","en":""}' check (char_length(coalesce(detalle->>'es', '')) <= 80 and char_length(coalesce(detalle->>'en', '')) <= 80),
  por           text not null default 'unidad' check (por in ('unidad', 'lb', 'manojo', 'docena', 'canasta', 'bolsa', 'frasco', 'caja')),
  price_cents   integer not null check (price_cents between 1 and 1000000),
  foto_media       uuid references media(id),
  hasta         date,
  tope          smallint check (tope between 1 and 999),
  sort          smallint not null default 0,
  status        text not null default 'live' check (status in ('live', 'hidden')),
  hidden_reason text,
  hidden_by     uuid references users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  removed_at    timestamptz
);
create index if not exists puesto_productos_puesto_idx on puesto_productos (puesto_id, sort, id) where removed_at is null;
create index if not exists puesto_productos_negocio_idx on puesto_productos (business_id) where removed_at is null;
create index if not exists puesto_productos_foto_idx on puesto_productos (foto_media) where foto_media is not null;

create table if not exists puesto_invitaciones (
  id          bigint generated always as identity primary key,
  puesto_id   bigint not null references mercado_puestos(id),
  business_id text not null references businesses(id),
  city_id     text not null references cities(id),
  nombre      text check (char_length(btrim(nombre)) between 2 and 40),
  telefono    text,
  codigo      text check (codigo ~ '^[A-Z2-9]{8}$'),
  estado      text not null default 'abierta' check (estado in ('abierta', 'usada', 'anulada', 'vencida')),
  vence_at    timestamptz not null default now() + interval '7 days',
  created_at  timestamptz not null default now(),
  cerrada_at  timestamptz,
  constraint puesto_invitaciones_abierta check (case when estado = 'abierta' then telefono is not null and codigo is not null and nombre is not null and cerrada_at is null
                                                     else telefono is null and codigo is null and nombre is null and cerrada_at is not null end)
);
create index if not exists puesto_invitaciones_telefono_idx on puesto_invitaciones (telefono) where telefono is not null;
create unique index if not exists puesto_invitaciones_codigo_idx on puesto_invitaciones (codigo) where estado = 'abierta';
create unique index if not exists puesto_invitaciones_una_idx on puesto_invitaciones (puesto_id) where estado = 'abierta';
create index if not exists puesto_invitaciones_vence_idx on puesto_invitaciones (vence_at) where estado = 'abierta';
create index if not exists puesto_invitaciones_negocio_idx on puesto_invitaciones (business_id, created_at);

create sequence if not exists puesto_apartados_num start 1001;
create table if not exists puesto_apartados (
  id              bigint generated always as identity primary key,
  numero          text not null unique default 'PU-' || nextval('puesto_apartados_num'),
  puesto_id       bigint not null references mercado_puestos(id),
  business_id     text not null references businesses(id),
  city_id         text not null references cities(id),
  user_id         uuid not null references users(id),
  clave           uuid not null,
  nombre          text not null check (char_length(nombre) between 1 and 40),
  puesto_nombre   text not null,
  puesto_lugar    text,
  fecha           date not null,
  abre_at         timestamptz not null,
  cierra_at       timestamptz not null,
  corte_at        timestamptz not null,
  responde_antes  timestamptz not null,
  total_cents     integer not null check (total_cents > 0),
  nota            text check (char_length(nota) <= 200),
  estado          text not null default 'pendiente' check (estado in ('pendiente', 'aceptado', 'recogido', 'no_recogido', 'cancelado', 'vencido')),
  por             text check (por in ('cliente', 'puesto', 'mercado')),
  motivo          text check (motivo in ('no_hay', 'clima', 'no_viene', 'cerrado', 'otro')),
  aviso_pendiente text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  contestado_at   timestamptz,
  cerrado_at      timestamptz,
  constraint puesto_apartados_clave unique (user_id, clave),
  constraint puesto_apartados_horas check (corte_at < abre_at and abre_at < cierra_at and responde_antes <= abre_at),
  constraint puesto_apartados_final check ((estado = 'cancelado') = (por is not null) and (motivo is null or estado = 'cancelado') and (por is null or por = 'cliente' or motivo is not null)
                                            and (estado in ('pendiente', 'aceptado')) = (cerrado_at is null))
);
create index if not exists puesto_apartados_persona_idx on puesto_apartados (user_id, id desc);
create index if not exists puesto_apartados_puesto_idx on puesto_apartados (puesto_id, fecha);
create index if not exists puesto_apartados_vivos_idx on puesto_apartados (business_id, fecha) where estado in ('pendiente', 'aceptado');
create index if not exists puesto_apartados_vence_idx on puesto_apartados (responde_antes) where estado = 'pendiente';
create index if not exists puesto_apartados_cierra_idx on puesto_apartados (cierra_at) where estado = 'aceptado';
create index if not exists puesto_apartados_aviso_idx on puesto_apartados (updated_at) where aviso_pendiente is not null;

create table if not exists puesto_apartado_lineas (
  id          bigint generated always as identity primary key,
  apartado_id bigint not null references puesto_apartados(id),
  producto_id bigint not null references puesto_productos(id),
  city_id     text not null references cities(id),
  nombre      jsonb not null,
  detalle     jsonb not null,
  por         text not null,
  price_cents integer not null check (price_cents > 0),
  qty         smallint not null check (qty between 1 and 99),
  falta       boolean not null default false,
  constraint puesto_apartado_lineas_una unique (apartado_id, producto_id)
);
create index if not exists puesto_apartado_lineas_producto_idx on puesto_apartado_lineas (producto_id);

-- ── Nada se borra (la invitación se vacía sola: al usarse, al anularse o a los 7 días) ──
create or replace function puestos_no_borrar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  raise exception '%: no se borra; cambia de estado', tg_table_name using errcode = '23514', hint = 'puesto_no_borrar';
end $$;
revoke execute on function puestos_no_borrar() from public;
do $$ declare t text; begin
  foreach t in array array['puestos_ajustes', 'mercado_puestos', 'puesto_productos', 'puesto_invitaciones', 'puesto_apartados', 'puesto_apartado_lineas'] loop
    execute format('drop trigger if exists %I on %I', t || '_no_borrar', t);
    execute format('create trigger %I before delete on %I for each row execute function puestos_no_borrar()', t || '_no_borrar', t);
  end loop;
end $$;

-- ── Del mercado sale su ciudad; un puesto solo vive en un mercado de agricultores ──
create or replace function puestos_ajustes_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not es_mercado_agricultores(new.business_id) then raise exception 'puestos: solo un mercado de agricultores' using errcode = '23514', hint = 'puesto_mercado'; end if;
  select b.city_id into new.city_id from businesses b where b.id = new.business_id;
  return new;
end $$;
revoke execute on function puestos_ajustes_antes() from public;
drop trigger if exists puestos_ajustes_antes on puestos_ajustes;
create trigger puestos_ajustes_antes before insert or update on puestos_ajustes for each row execute function puestos_ajustes_antes();

create or replace function puestos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if not es_mercado_agricultores(new.business_id) then raise exception 'puestos: solo en un mercado de agricultores' using errcode = '23514', hint = 'puesto_mercado'; end if;
    select b.city_id into new.city_id from businesses b where b.id = new.business_id;
  else
    if (new.business_id, new.created_at) is distinct from (old.business_id, old.created_at) or (old.removed_at is not null and new.removed_at is null) then
      raise exception 'puestos: el mercado de un puesto no cambia y uno quitado no vuelve' using errcode = '23514', hint = 'puesto_fijo';
    end if;
    -- El vendedor cambia lo suyo; el nombre, el lugar, los días, quién lo lleva y si To'Latino lo ocultó, no. (Dejar de llevarlo, sí.)
    if (select acceso_usuario()) is not null and ((new.nombre, new.lugar, new.dias, new.status, new.hidden_reason, new.hidden_by, new.removed_at) is distinct from (old.nombre, old.lugar, old.dias, old.status, old.hidden_reason, old.hidden_by, old.removed_at)
         or (new.vendedor_id is distinct from old.vendedor_id and new.vendedor_id is not null)) then
      raise exception 'puestos: eso lo cambia el mercado' using errcode = '42501', hint = 'puesto_del_mercado';
    end if;
    if (select acceso_negocio()) is not null and ((new.status, new.hidden_reason, new.hidden_by) is distinct from (old.status, old.hidden_reason, old.hidden_by) or (new.vendedor_id is distinct from old.vendedor_id and new.vendedor_id is not null)) then
      raise exception 'puestos: eso no lo cambia el mercado' using errcode = '42501', hint = 'puesto_del_equipo';
    end if;
  end if;
  if puesto_restringido(concat_ws(' ', new.nombre, new.vende->>'es', new.vende->>'en')) then raise exception 'puestos: alcohol y tabaco no van' using errcode = '23514', hint = 'puesto_restringido'; end if;
  return new;
end $$;
revoke execute on function puestos_antes() from public;
drop trigger if exists puestos_antes on mercado_puestos;
create trigger puestos_antes before insert or update on mercado_puestos for each row execute function puestos_antes();

create or replace function puesto_productos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    if new.puesto_id <> old.puesto_id or (old.removed_at is not null and new.removed_at is null) then raise exception 'puesto_productos: no cambia de puesto ni vuelve' using errcode = '23514', hint = 'puesto_fijo'; end if;
    if coalesce((select acceso_usuario())::text, (select acceso_negocio())) is not null and (new.status, new.hidden_reason, new.hidden_by) is distinct from (old.status, old.hidden_reason, old.hidden_by) then
      raise exception 'puesto_productos: lo que oculta To''Latino solo lo muestra To''Latino' using errcode = '42501', hint = 'puesto_del_equipo';
    end if;
  end if;
  select p.business_id, p.city_id into new.business_id, new.city_id from mercado_puestos p where p.id = new.puesto_id;
  if puesto_restringido(concat_ws(' ', new.nombre->>'es', new.nombre->>'en', new.detalle->>'es', new.detalle->>'en')) then raise exception 'puesto_productos: alcohol y tabaco no van' using errcode = '23514', hint = 'puesto_restringido'; end if;
  return new;
end $$;
revoke execute on function puesto_productos_antes() from public;
drop trigger if exists puesto_productos_antes on puesto_productos;
create trigger puesto_productos_antes before insert or update on puesto_productos for each row execute function puesto_productos_antes();

create or replace function puesto_invitaciones_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and (old.estado <> 'abierta' or new.estado = 'abierta' or (new.puesto_id, new.vence_at) is distinct from (old.puesto_id, old.vence_at)) then
    raise exception 'puesto_invitaciones: se usa una vez y no se reabre' using errcode = '23514', hint = 'puesto_invitacion';
  end if;
  select p.business_id, p.city_id into new.business_id, new.city_id from mercado_puestos p where p.id = new.puesto_id;
  return new;
end $$;
revoke execute on function puesto_invitaciones_antes() from public;
drop trigger if exists puesto_invitaciones_antes on puesto_invitaciones;
create trigger puesto_invitaciones_antes before insert or update on puesto_invitaciones for each row execute function puesto_invitaciones_antes();

-- ── Un apartado: nace pendiente y antes del corte, con su tope por persona (candado); después solo cambia de estado, por su camino ──
create or replace function puesto_apartados_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
-- Dentro de otro disparador (la cuenta que se borra: users_puestos_soltar) no actúa la persona, sino la base.
declare p record; u uuid := case when pg_trigger_depth() > 1 then null else (select acceso_usuario()) end;
begin
  if tg_op = 'INSERT' then
    select x.business_id, x.city_id, x.status, x.removed_at, x.no_va, x.vendedor_id into p from mercado_puestos x where x.id = new.puesto_id;
    new.business_id := p.business_id; new.city_id := p.city_id;
    if p.status <> 'live' or p.removed_at is not null or new.fecha = any(p.no_va) then raise exception 'puesto_apartados: ese puesto no está' using errcode = '23514', hint = 'puesto_no_esta'; end if;
    if p.vendedor_id = new.user_id then raise exception 'puesto_apartados: quien lleva el puesto no aparta en él' using errcode = '23514', hint = 'puesto_propio'; end if;
    if new.estado <> 'pendiente' or new.corte_at <= now() or new.responde_antes <= now() then raise exception 'puesto_apartados: nace pendiente y antes del corte' using errcode = '23514', hint = 'puesto_corte'; end if;
    perform pg_advisory_xact_lock(hashtextextended('puestos-persona:' || new.user_id::text, 0));
    if (select count(*) from puesto_apartados a where a.user_id = new.user_id and a.estado = 'pendiente') >= cfg_int('puestos_pendientes_max') then
      raise exception 'puesto_apartados: demasiados pendientes' using errcode = '23514', hint = 'puesto_pendientes';
    end if;
    -- Por persona, en 24 horas: por puesto y en total. Cuenta todo lo que apartó, también lo cancelado.
    if (select count(*) from puesto_apartados a where a.user_id = new.user_id and a.puesto_id = new.puesto_id and a.created_at > now() - interval '24 hours') >= cfg_int('puestos_puesto_dia') then
      raise exception 'puesto_apartados: tope del día en ese puesto' using errcode = '23514', hint = 'puesto_dia_puesto';
    end if;
    if (select count(*) from puesto_apartados a where a.user_id = new.user_id and a.created_at > now() - interval '24 hours') >= cfg_int('puestos_persona_dia') then
      raise exception 'puesto_apartados: tope del día' using errcode = '23514', hint = 'puesto_dia';
    end if;
    return new;
  end if;
  if (new.numero, new.puesto_id, new.business_id, new.city_id, new.clave, new.fecha, new.abre_at, new.cierra_at, new.corte_at, new.responde_antes, new.total_cents, new.created_at)
     is distinct from (old.numero, old.puesto_id, old.business_id, old.city_id, old.clave, old.fecha, old.abre_at, old.cierra_at, old.corte_at, old.responde_antes, old.total_cents, old.created_at)
     or (new.user_id <> old.user_id and not fusion_en_curso(old.user_id, new.user_id)) then
    raise exception 'puesto_apartados: lo apartado no se edita' using errcode = '23514', hint = 'puesto_fijo';
  end if;
  if new.estado is distinct from old.estado then
    if not (case old.estado when 'pendiente' then new.estado in ('aceptado', 'cancelado', 'vencido') when 'aceptado' then new.estado in ('recogido', 'no_recogido', 'cancelado') when 'no_recogido' then new.estado = 'recogido' else false end) then
      raise exception 'puesto_apartados: de % no pasa a %', old.estado, new.estado using errcode = '23514', hint = 'puesto_paso';
    end if;
    -- Quien apartó solo cancela, y hasta el corte; el resto lo hace quien lleva el puesto.
    if u is not null and not exists (select 1 from mercado_puestos x where x.id = old.puesto_id and x.vendedor_id = u) and not (new.estado = 'cancelado' and new.por = 'cliente' and old.corte_at > now()) then
      raise exception 'puesto_apartados: eso lo hace el puesto' using errcode = '42501', hint = 'puesto_paso';
    end if;
  elsif (new.por, new.motivo) is distinct from (old.por, old.motivo) then
    raise exception 'puesto_apartados: el motivo no se cambia' using errcode = '23514', hint = 'puesto_fijo';
  end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function puesto_apartados_antes() from public;
drop trigger if exists puesto_apartados_antes on puesto_apartados;
create trigger puesto_apartados_antes before insert or update on puesto_apartados for each row execute function puesto_apartados_antes();

-- Cada línea: un producto de ESE puesto, que haya para ese día y que quepa en su tope. El candado es la fila del producto: dos por lo último, entra uno.
create or replace function puesto_apartado_lineas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare a record; p record;
begin
  if tg_op = 'UPDATE' then
    if to_jsonb(new) - 'falta' is distinct from to_jsonb(old) - 'falta' or (old.falta and not new.falta) then raise exception 'puesto_apartado_lineas: lo apartado no se edita' using errcode = '23514', hint = 'puesto_fijo'; end if;
    return new;
  end if;
  select x.puesto_id, x.fecha, x.city_id, x.estado into a from puesto_apartados x where x.id = new.apartado_id;
  select x.puesto_id, x.price_cents, x.hasta, x.tope, x.status, x.removed_at into p from puesto_productos x where x.id = new.producto_id for update;
  if a.estado <> 'pendiente' or p.puesto_id <> a.puesto_id or p.status <> 'live' or p.removed_at is not null or p.hasta is null or p.hasta < a.fecha or p.price_cents <> new.price_cents then
    raise exception 'puesto_apartado_lineas: ese producto no está para ese día' using errcode = '23514', hint = 'puesto_producto';
  end if;
  new.city_id := a.city_id;
  if p.tope is not null and new.qty + coalesce((select sum(l.qty) from puesto_apartado_lineas l join puesto_apartados x on x.id = l.apartado_id
       where l.producto_id = new.producto_id and not l.falta and x.fecha = a.fecha and x.estado in ('pendiente', 'aceptado', 'recogido')), 0) > p.tope then
    raise exception 'puesto_apartado_lineas: no queda tanto' using errcode = '23514', hint = 'puesto_tope';
  end if;
  return new;
end $$;
revoke execute on function puesto_apartado_lineas_antes() from public;
drop trigger if exists puesto_apartado_lineas_antes on puesto_apartado_lineas;
create trigger puesto_apartado_lineas_antes before insert or update on puesto_apartado_lineas for each row execute function puesto_apartado_lineas_antes();

-- ── La cuenta que se borra, se bloquea o se fusiona deja de llevar su puesto en ese momento: vuelve al mercado. La que se borra cancela además lo que tenía
--    apartado, y su aviso al puesto queda pendiente (dice que canceló, no por qué). En una fusión sus apartados siguen, en la cuenta que queda ──
create or replace function users_puestos_soltar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (new.delete_at is not null and old.delete_at is null) or (new.status in ('deleted_pending', 'deleted', 'banned', 'merged') and new.status is distinct from old.status) then
    update mercado_puestos set vendedor_id = null, vendedor_at = null, pagina_id = null, updated_at = now() where vendedor_id = new.id;
  end if;
  if (new.delete_at is not null and old.delete_at is null) or (new.status in ('deleted_pending', 'deleted') and new.status is distinct from old.status) then
    update puesto_apartados set estado = 'cancelado', por = 'cliente', cerrado_at = now(), aviso_pendiente = 'pst_cx_vend' where user_id = new.id and estado in ('pendiente', 'aceptado');
  end if;
  return null;
end $$;
revoke execute on function users_puestos_soltar() from public;
drop trigger if exists users_puestos_soltar on users;
create trigger users_puestos_soltar after update of delete_at, status on users for each row execute function users_puestos_soltar();

-- ── RLS ──
alter table puestos_ajustes enable row level security;
alter table puestos_ajustes force row level security;
drop policy if exists acceso on puestos_ajustes;
create policy acceso on puestos_ajustes to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false))
  with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));
alter table mercado_puestos enable row level security;
alter table mercado_puestos force row level security;
drop policy if exists acceso on mercado_puestos;
create policy acceso on mercado_puestos to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(vendedor_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false))
  with check ((select acceso_ve_todo()) or coalesce(vendedor_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false));
alter table puesto_productos enable row level security;
alter table puesto_productos force row level security;
drop policy if exists acceso on puesto_productos;
create policy acceso on puesto_productos to tolatino_app
  using ((select acceso_ve_todo()) or exists (select 1 from mercado_puestos p where p.id = puesto_productos.puesto_id and (coalesce(p.vendedor_id = (select acceso_usuario()), false) or coalesce(p.business_id = (select acceso_negocio()), false))))
  with check ((select acceso_ve_todo()) or exists (select 1 from mercado_puestos p where p.id = puesto_productos.puesto_id and (coalesce(p.vendedor_id = (select acceso_usuario()), false) or coalesce(p.business_id = (select acceso_negocio()), false))));
alter table puesto_invitaciones enable row level security;
alter table puesto_invitaciones force row level security;
drop policy if exists acceso on puesto_invitaciones;
create policy acceso on puesto_invitaciones to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(business_id = (select acceso_negocio()), false))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(business_id = (select acceso_negocio()), false));
alter table puesto_apartados enable row level security;
alter table puesto_apartados force row level security;
drop policy if exists acceso on puesto_apartados;
create policy acceso on puesto_apartados to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false) or exists (select 1 from mercado_puestos p where p.id = puesto_apartados.puesto_id and coalesce(p.vendedor_id = (select acceso_usuario()), false)))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false) or exists (select 1 from mercado_puestos p where p.id = puesto_apartados.puesto_id and coalesce(p.vendedor_id = (select acceso_usuario()), false)));
alter table puesto_apartado_lineas enable row level security;
alter table puesto_apartado_lineas force row level security;
drop policy if exists acceso on puesto_apartado_lineas;
create policy acceso on puesto_apartado_lineas to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from puesto_apartados a where a.id = puesto_apartado_lineas.apartado_id))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from puesto_apartados a where a.id = puesto_apartado_lineas.apartado_id));

-- ── Interruptor, valores y avisos ──
insert into feature_flags (key, enabled, scopable, note) values
  ('mercados.puestos', legal_entorno() = 'pruebas', true, 'P-3 · Mercado de agricultores: los puestos, lo que traen esta semana y apartar para el próximo día (se paga en el puesto). Por ciudad. Apagarlo solo deja de ofrecerlo; lo apartado sigue su curso.')
on conflict (key) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('puestos_corte_h', 1, 48, 12, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Puestos · corte para apartar","en":"Stalls · cutoff to reserve"}',
    '{"es":"Cuántas horas antes de que abra el mercado se deja de apartar y de cancelar. Cada mercado puede poner el suyo.","en":"How many hours before the market opens reserving and canceling stop. Each market can set its own."}', 74),
  ('puestos_responder_h', 1, 48, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Puestos · horas para contestar","en":"Stalls · hours to answer"}',
    '{"es":"Lo que tiene el puesto para contestar un apartado. Nunca después de que abre el mercado.","en":"How long the stall has to answer a reservation. Never after the market opens."}', 75),
  ('puestos_pendientes_max', 1, 10, 3, '{"es":"apartados","en":"reservations"}', 'negocios', '{"es":"Puestos · apartados sin contestar por persona","en":"Stalls · unanswered reservations per person"}',
    '{"es":"Cuántos apartados sin contestar puede tener una persona a la vez, entre todos los puestos.","en":"How many unanswered reservations a person can have at once, across all stalls."}', 76),
  ('puestos_puesto_dia', 1, 100, 3, '{"es":"apartados","en":"reservations"}', 'negocios', '{"es":"Puestos · apartados al día por persona en un puesto","en":"Stalls · daily reservations per person at one stall"}',
    '{"es":"Cuántas veces puede apartar una persona en el mismo puesto en 24 horas. Cuenta también lo que canceló.","en":"How many times a person can reserve at the same stall in 24 hours. Canceled ones count too."}', 78),
  ('puestos_persona_dia', 1, 100, 10, '{"es":"apartados","en":"reservations"}', 'negocios', '{"es":"Puestos · apartados al día por persona","en":"Stalls · daily reservations per person"}',
    '{"es":"Cuántas veces puede apartar una persona en 24 horas, entre todos los puestos. Cuenta también lo que canceló.","en":"How many times a person can reserve in 24 hours, across all stalls. Canceled ones count too."}', 79),
  ('puestos_pide_pro', 0, 1, 0, '{"es":"(1 = sí, 0 = no)","en":"(1 = yes, 0 = no)"}', 'negocios', '{"es":"Puestos · apartar pide plan Pro al mercado","en":"Stalls · reserving requires the market to have Pro"}',
    '{"es":"Con 0 (de fábrica), apartar en un puesto es gratis: el mercado no necesita Pro porque la app no cobra. Con 1, necesita que el mercado tenga Pro, como los demás pedidos.","en":"With 0 (default), reserving at a stall is free: the market does not need Pro because the app does not charge. With 1, the market needs Pro, like other orders."}', 77)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('pst_ok', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, '{"es":"{puesto} te lo guarda","en":"{puesto} is holding it for you"}',
    '{"es":"{puesto} aceptó tu apartado {num} para el {dia} en {negocio}. Se paga en el puesto.","en":"{puesto} accepted your reservation {num} for {dia} at {negocio}. You pay at the stall."}'),
  ('pst_cx', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu apartado no sigue","en":"Your reservation was canceled"}',
    '{"es":"Tu apartado {num} en {puesto} para el {dia} se canceló: {motivo}. No se te cobró nada.","en":"Your reservation {num} at {puesto} for {dia} was canceled: {motivo}. You were not charged."}'),
  ('pst_exp', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"El puesto no contestó","en":"The stall did not answer"}',
    '{"es":"{puesto} no contestó a tiempo tu apartado {num} para el {dia}. No se te cobró nada; puedes comprarlo allá.","en":"{puesto} did not answer your reservation {num} for {dia} in time. You were not charged; you can buy it there."}'),
  ('pst_falta', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Falta algo de tu apartado","en":"Something is missing from your reservation"}',
    '{"es":"{puesto} ya no trae {que} el {dia}. Lo demás de tu apartado {num} sigue en pie.","en":"{puesto} will not have {que} on {dia}. The rest of your reservation {num} still stands."}'),
  ('pst_nuevo', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Te apartaron algo en {puesto}","en":"New reservation at {puesto}"}',
    '{"es":"{cliente} apartó en tu puesto para el {dia} ({num}). Contesta antes del {responde}.","en":"{cliente} reserved at your stall for {dia} ({num}). Answer before {responde}."}'),
  ('pst_cx_vend', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Cancelaron un apartado","en":"A reservation was canceled"}',
    '{"es":"{cliente} canceló a tiempo su apartado {num} para el {dia}.","en":"{cliente} canceled reservation {num} for {dia} in time."}'),
  ('pst_quitado', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Ya no llevas {puesto}","en":"You no longer run {puesto}"}',
    '{"es":"{negocio} lleva ahora ese puesto. Si es un error, habla con el mercado.","en":"{negocio} now runs that stall. If this is a mistake, talk to the market."}'),
  ('biz_pst_nuevo', 'biz', null, true, 'sin_push', true, false, 'negocio', 'citas', '{"es":"Apartado nuevo en {puesto}","en":"New reservation at {puesto}"}',
    '{"es":"{cliente} apartó para el {dia} ({num}). Contesta antes del {responde}.","en":"{cliente} reserved for {dia} ({num}). Answer before {responde}."}'),
  ('biz_pst_cx', 'biz', null, false, 'nunca', true, false, 'negocio', 'citas', '{"es":"Cancelaron un apartado","en":"A reservation was canceled"}',
    '{"es":"{cliente} canceló a tiempo su apartado {num} en {puesto} para el {dia}.","en":"{cliente} canceled reservation {num} at {puesto} for {dia} in time."}'),
  ('biz_pst_vend', 'biz', null, false, 'nunca', true, false, 'negocio', null, '{"es":"{cliente} ya lleva su puesto","en":"{cliente} now runs their stall"}',
    '{"es":"{cliente} aceptó tu invitación para {puesto}. Pone su lista y contesta sus apartados.","en":"{cliente} accepted your invitation to {puesto}. They set their list and answer their reservations."}')
on conflict (key) do nothing;

-- La guía de El Compa: la sección «Puestos del mercado» del panel (la misma parte que pide la página: «Lo que vendes»).
insert into compa_panel_guide (code, ruta, parte, needs, title, what, help_slugs, words, sort) values
  ('puestos', 'puestos', 'cat', 'sells', '{"es":"Puestos del mercado","en":"Market stalls"}',
    '{"es":"En un mercado de agricultores: los vendedores, lo que trae cada uno, sus apartados y los ajustes del mercado.","en":"At a farmers market: the vendors, what each one brings, their reservations and the market settings."}',
    '{panel-puestos}', '{puesto,puestos,vendedor,vendedores,apartado,apartados,agricultores,stall,stalls,vendor,farmers market}', 56),
  ('hoy/puestos', 'hoy/puestos', 'ord', 'sells', '{"es":"Apartados de los puestos","en":"Stall reservations"}',
    '{"es":"En un mercado de agricultores: lo que apartaron en los puestos para el próximo día, para contestarlo.","en":"At a farmers market: what was reserved at the stalls for the next day, to answer it."}',
    '{panel-puestos}', '{apartado,apartados,reservation,reservations}', 57)
on conflict (code) do update set ruta = excluded.ruta, parte = excluded.parte, needs = excluded.needs, title = excluded.title, what = excluded.what, help_slugs = excluded.help_slugs, words = excluded.words, sort = excluded.sort, updated_at = now();

select tolatino_privilegios();
commit;
