-- 1400 · 26 dic (F-2, KZ, LB, LG) · El Fogón, ventas con fecha: la venta, sus días y horas, y cuántos hay. Plan: docs/diseno/plan/fogon-f2.md. El motor es apps/web/lib/fogon.ts.
--   · fogones: la venta (borrador, programada, cerrada, cancelada). «Abierta» y «agotada» se calculan con el reloj de la base; no se guardan.
--   · fogon_dias y fogon_horas: los días de entrega y cada hora, con su tope de pedidos.
--   · fogon_grupos y fogon_productos: cuántos hay. Dos cuentas por fila (apartado y vendido) y la regla «no más de lo que hay» en la base. Una caja surtida descuenta cada sabor.
--   · fogon_apartados: el carrito con su reloj. Todo lo que mueve cantidad pasa por fogon_mover, siempre en el mismo orden: persona en la venta, venta, apartado, grupo, producto,
--     producto por día y hora. Lo de un pedido que se cancela vuelve UNA vez, lo cancele quien lo cancele (disparador); lo ya cocinado no vuelve.
--   · operation_encargos.clase = 'fogon': nace aceptado y de un apartado suyo; no gasta el cupo de encargos ni el de pedidos para otro día.
--   · Interruptor por ciudad comida.fogon, apagado.
-- compatible: tablas nuevas; la app anterior no escribe la clase 'fogon' y las otras dos quedan igual. Repetible. Nada se borra.
-- Vuelta atrás: apagar comida.fogon y dejar terminar los vivos.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists fogones (
  id            bigint generated always as identity primary key,
  business_id   text not null references businesses(id),
  city_id       text not null references cities(id),
  enlace        text not null unique default encode(gen_random_bytes(9), 'hex'), -- la dirección de su página; una privada solo se abre con él
  titulo        jsonb not null check (length(titulo->>'es') between 2 and 80),
  nota          jsonb not null default '{}'::jsonb,
  foto_media    uuid references media(id), -- su portada: se ve mientras esa foto se vea
  estado        text not null default 'borrador' check (estado in ('borrador', 'programada', 'cerrada', 'cancelada')),
  abre_at       timestamptz,
  cierra_at     timestamptz,
  privada       boolean not null default false,
  antes_hora    boolean not null default true,  -- qué se ve antes de abrir
  antes_menu    boolean not null default true,
  antes_quedan  boolean not null default true,
  reloj_min     smallint not null default 5 check (reloj_min in (3, 5, 10, 20, 30, 60)),
  tope_persona  smallint check (tope_persona between 1 and 500), -- unidades por cuenta en toda la venta
  recoge        boolean not null default true,
  lleva         boolean not null default false,
  efectivo      boolean not null default false, -- al recoger; apagado de fábrica
  created_by    uuid not null references users(id),
  publicada_at  timestamptz,
  cerrada_at    timestamptz,
  cancelada_at  timestamptz,
  cancelada_por uuid references users(id),
  motivo        text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint fogones_forma check (recoge or lleva),
  constraint fogones_fechas check (estado = 'borrador' or (abre_at is not null and cierra_at is not null and abre_at < cierra_at and publicada_at is not null)),
  constraint fogones_cancelada check ((estado = 'cancelada') = (cancelada_at is not null) and (estado <> 'cancelada' or motivo is not null))
);
create index if not exists fogones_negocio_idx on fogones (business_id, cierra_at desc);
create index if not exists fogones_ciudad_idx on fogones (city_id, cierra_at) where estado = 'programada';

create table if not exists fogon_dias (
  id         bigint generated always as identity primary key,
  fogon_id   bigint not null references fogones(id),
  city_id    text not null references cities(id),
  fecha      date not null,
  desde_min  smallint not null check (desde_min between 0 and 1439),
  hasta_min  smallint not null, -- pasa de 1440 si cruza la medianoche
  cada_min   smallint not null default 30 check (cada_min in (15, 30, 60)),
  cap_hora   smallint check (cap_hora between 1 and 500),
  antes_min  integer not null default 0 check (antes_min between 0 and 10080), -- cada hora deja de pedirse tanto antes
  prep_min   smallint not null default 120 check (prep_min between 0 and 1440), -- cuánto antes sale en Cocina
  created_at timestamptz not null default now(),
  unique (fogon_id, fecha),
  constraint fogon_dias_horas check (hasta_min > desde_min and hasta_min - desde_min <= 1080)
);
create table if not exists fogon_horas (
  id        bigint generated always as identity primary key,
  dia_id    bigint not null references fogon_dias(id),
  fogon_id  bigint not null references fogones(id),
  city_id   text not null references cities(id),
  inicio    timestamptz not null,
  tope      smallint check (tope between 1 and 500), -- pedidos; null = sin tope
  apartado  integer not null default 0 check (apartado >= 0),
  vendido   integer not null default 0 check (vendido >= 0),
  off       boolean not null default false,
  unique (dia_id, inicio),
  constraint fogon_horas_cupo check (tope is null or apartado + vendido <= tope)
);
create index if not exists fogon_horas_fogon_idx on fogon_horas (fogon_id, inicio);

create table if not exists fogon_grupos (
  id        bigint generated always as identity primary key,
  fogon_id  bigint not null references fogones(id),
  city_id   text not null references cities(id),
  nombre    jsonb not null,
  hay       integer not null check (hay between 0 and 100000),
  apartado  integer not null default 0 check (apartado >= 0),
  vendido   integer not null default 0 check (vendido >= 0),
  constraint fogon_grupos_cupo check (apartado + vendido <= hay)
);
create index if not exists fogon_grupos_fogon_idx on fogon_grupos (fogon_id);
create table if not exists fogon_productos (
  id           bigint generated always as identity primary key,
  fogon_id     bigint not null references fogones(id),
  city_id      text not null references cities(id),
  item_id      bigint references items(id), -- de dónde se copió; su inventario de hoy no se toca
  grupo_id     bigint references fogon_grupos(id),
  grupo_usa    smallint not null default 1 check (grupo_usa between 1 and 100),
  nombre       jsonb not null check (length(nombre->>'es') between 1 and 80),
  descr        jsonb not null default '{}'::jsonb,
  precio_cents integer not null check (precio_cents between 0 and 1000000),
  opciones     jsonb not null default '[]'::jsonb check (jsonb_typeof(opciones) = 'array'),
  tax_pct      numeric not null check (tax_pct between 0 and 20), -- su tasa el día que se puso; sin tasa no se vende
  piezas       smallint check (piezas between 2 and 100), -- una caja: cuántas piezas se eligen entre sus sabores
  sabores      bigint[] not null default '{}',             -- una caja: los productos de esta venta que se pueden elegir
  suelto       boolean not null default true,              -- false: solo se elige dentro de una caja
  hay          integer not null check (hay between 0 and 100000),
  apartado     integer not null default 0 check (apartado >= 0),
  vendido      integer not null default 0 check (vendido >= 0),
  sort         integer not null default 0,
  off          boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint fogon_productos_cupo check (apartado + vendido <= hay),
  constraint fogon_productos_caja check ((piezas is null) = (cardinality(sabores) = 0))
);
create index if not exists fogon_productos_fogon_idx on fogon_productos (fogon_id, sort);
create table if not exists fogon_producto_dias (
  producto_id bigint not null references fogon_productos(id),
  dia_id      bigint not null references fogon_dias(id),
  city_id     text not null references cities(id),
  hay         integer not null check (hay between 0 and 100000),
  apartado    integer not null default 0 check (apartado >= 0),
  vendido     integer not null default 0 check (vendido >= 0),
  primary key (producto_id, dia_id),
  constraint fogon_producto_dias_cupo check (apartado + vendido <= hay)
);

create table if not exists fogon_apartados (
  id             uuid primary key default gen_random_uuid(),
  fogon_id       bigint not null references fogones(id),
  city_id        text not null references cities(id),
  hora_id        bigint not null references fogon_horas(id),
  user_id        uuid references users(id), -- null solo en un pedido a mano, hasta que alguien abre su enlace con su cuenta
  modo           text not null default 'pickup' check (modo in ('pickup', 'delivery')),
  lineas         jsonb not null check (jsonb_typeof(lineas) = 'array' and jsonb_array_length(lineas) between 1 and 30),
  notas          jsonb, -- lo que escribió para cada línea; se borra al pagar (queda en su pedido), al vencer y al soltar
  raiz           uuid references fogon_apartados(id), -- el primer carrito de esta serie: el del enlace o el de su turno, si lo cambió
  unidades       integer not null check (unidades between 1 and 1000),
  subtotal_cents integer not null check (subtotal_cents >= 0),
  status         text not null default 'held' check (status in ('held', 'converted', 'expired', 'released')),
  expires_at     timestamptz not null,
  pagando_hasta  timestamptz, -- la tarjeta se está autorizando: se respeta aunque el reloj llegue a cero
  pagando_llave  text,        -- con qué intento: el doble toque es el mismo; otra tarjeta a la vez, no; vacía: el banco pidió confirmar y se puede cambiar de tarjeta
  payment_intent text,
  pi_llave       text,        -- con qué intento se hizo esa autorización
  pi_released_at timestamptz,
  pay_attempts   smallint not null default 0 check (pay_attempts between 0 and 1000),
  operation_id   bigint unique references operations(id),
  vuelto_at      timestamptz, -- su pedido se canceló y la cantidad volvió a la venta
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint fogon_apartados_orden check ((status = 'converted') = (operation_id is not null)),
  constraint fogon_apartados_vuelto check (vuelto_at is null or status = 'converted')
);
create unique index if not exists fogon_apartados_uno_vivo on fogon_apartados (fogon_id, user_id) where status = 'held' and user_id is not null;
create index if not exists fogon_apartados_vencen_idx on fogon_apartados (expires_at) where status = 'held';
create index if not exists fogon_apartados_persona_idx on fogon_apartados (user_id, fogon_id) where user_id is not null;
create index if not exists fogon_apartados_hora_idx on fogon_apartados (hora_id);
create index if not exists fogon_apartados_raiz_idx on fogon_apartados (raiz) where raiz is not null;
-- Lo que descuenta cada apartado, fijo desde que se aparta: cambiar el grupo o la caja después no descuadra la vuelta.
create table if not exists fogon_apartado_cantidades (
  apartado_id uuid not null references fogon_apartados(id),
  producto_id bigint not null references fogon_productos(id),
  city_id     text not null references cities(id),
  cant        integer not null check (cant between 1 and 100000),
  grupo_id    bigint references fogon_grupos(id),
  cant_grupo  integer not null default 0 check (cant_grupo >= 0),
  por_dia     boolean not null default false,
  primary key (apartado_id, producto_id)
);

-- ── Lo que no se mueve ──
create or replace function fogones_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'fogones: nada se borra'; end if;
  if tg_op = 'INSERT' then
    if new.estado <> 'borrador' then raise exception 'fogones: una venta nace en borrador' using hint = 'fogon_forma'; end if;
    select city_id into new.city_id from businesses where id = new.business_id and category_id = 'NEG-FOOD';
    if not found then raise exception 'fogones: solo un negocio de Comida' using hint = 'fogon_forma'; end if;
    return new;
  end if;
  if (new.business_id, new.city_id, new.enlace) is distinct from (old.business_id, old.city_id, old.enlace) then raise exception 'fogones: el negocio y el enlace no cambian'; end if;
  if old.estado = 'cancelada' then raise exception 'fogones: una venta cancelada no cambia' using hint = 'fogon_cancelada'; end if;
  if new.estado is distinct from old.estado and (old.estado, new.estado) not in (('borrador', 'programada'), ('borrador', 'cancelada'), ('programada', 'cerrada'), ('cerrada', 'programada'), ('programada', 'cancelada'), ('cerrada', 'cancelada')) then
    raise exception 'fogones: de % no se pasa a %', old.estado, new.estado using hint = 'fogon_forma';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists fogones_antes on fogones;
create trigger fogones_antes before insert or update or delete on fogones for each row execute function fogones_antes();

-- Los días, las horas y los productos se quitan solo en borrador; con pedidos o carritos dentro, el día y la hora no se mueven.
create or replace function fogon_parte_antes() returns trigger language plpgsql as $$
declare f fogones;
begin
  select * into f from fogones where id = (case when tg_op = 'DELETE' then old.fogon_id else new.fogon_id end);
  if tg_op = 'DELETE' then
    if f.estado <> 'borrador' then raise exception '%: una venta publicada no pierde partes', tg_table_name using hint = 'fogon_forma'; end if;
    return old;
  end if;
  if f.estado = 'cancelada' and tg_op = 'INSERT' then raise exception '%: la venta está cancelada', tg_table_name using hint = 'fogon_cancelada'; end if;
  new.city_id := f.city_id;
  if tg_op = 'UPDATE' and new.fogon_id <> old.fogon_id then raise exception '%: no cambia de venta', tg_table_name; end if;
  if tg_table_name = 'fogon_dias' then
    if (tg_op = 'INSERT' or new.fecha <> old.fecha) and new.fecha > (now() at time zone (select timezone from cities where id = f.city_id))::date + 60 then raise exception 'fogon_dias: hasta 60 días adelante' using hint = 'fogon_lejos'; end if;
    if tg_op = 'UPDATE' and (new.fecha, new.antes_min) is distinct from (old.fecha, old.antes_min) and exists (select 1 from fogon_horas h where h.dia_id = old.id and h.apartado + h.vendido > 0) then
      raise exception 'fogon_dias: con pedidos dentro el día no se mueve' using hint = 'fogon_con_pedidos';
    end if;
  end if;
  if tg_table_name = 'fogon_horas' and tg_op = 'UPDATE' then
    if (new.inicio, new.dia_id) is distinct from (old.inicio, old.dia_id) then raise exception 'fogon_horas: la hora no se mueve' using hint = 'fogon_con_pedidos'; end if;
  end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['fogon_dias', 'fogon_horas', 'fogon_grupos', 'fogon_productos'] loop
    execute format('drop trigger if exists %1$s_antes on %1$s', t);
    execute format('create trigger %1$s_antes before insert or update or delete on %1$s for each row execute function fogon_parte_antes()', t);
  end loop;
end $$;

create or replace function fogon_apartados_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'fogon_apartados: nada se borra'; end if;
  -- La hora de uno ya vendido se puede mover el mismo día (fogon_cambiar_hora, 1403).
  if new.hora_id <> old.hora_id and not (old.status = 'converted' and old.vuelto_at is null and (select dia_id from fogon_horas where id = new.hora_id) = (select dia_id from fogon_horas where id = old.hora_id)) then
    raise exception 'fogon_apartados: esa hora no se cambia';
  end if;
  if (new.fogon_id, new.lineas, new.unidades, new.subtotal_cents, new.modo, new.raiz) is distinct from (old.fogon_id, old.lineas, old.unidades, old.subtotal_cents, old.modo, old.raiz) then
    raise exception 'fogon_apartados: lo apartado y su precio no cambian';
  end if;
  if old.user_id is not null and new.user_id is distinct from old.user_id then raise exception 'fogon_apartados: no cambia de persona'; end if;
  if old.status <> 'held' and new.status is distinct from old.status then raise exception 'fogon_apartados: de % no se vuelve', old.status; end if;
  if new.status <> 'held' then new.notas := null; end if;
  if old.vuelto_at is not null and new.vuelto_at is distinct from old.vuelto_at then raise exception 'fogon_apartados: la cantidad vuelve una vez'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists fogon_apartados_antes on fogon_apartados;
create trigger fogon_apartados_antes before update or delete on fogon_apartados for each row execute function fogon_apartados_antes();

-- ── Las horas de un día, en el reloj de la ciudad (la que no existe al cambiar la hora no se ofrece) ──
create or replace function fogon_poner_horas(p_dia bigint) returns integer language plpgsql as $$
declare d fogon_dias; z text; n int;
begin
  select * into d from fogon_dias where id = p_dia;
  select timezone into z from cities where id = d.city_id;
  with puestas as (insert into fogon_horas (dia_id, fogon_id, city_id, inicio, tope)
    select d.id, d.fogon_id, d.city_id, w at time zone z, d.cap_hora
      from generate_series(d.fecha::timestamp + make_interval(mins => d.desde_min), d.fecha::timestamp + make_interval(mins => d.hasta_min - 1), make_interval(mins => d.cada_min)) w
     where (w at time zone z) at time zone z = w
  on conflict (dia_id, inicio) do nothing returning 1)
  select count(*)::int into n from puestas;
  return n;
end $$;
-- Hasta cuándo se pide para una hora: el cierre de la venta o su anticipación, lo que llegue antes.
create or replace function fogon_limite(p_hora bigint) returns timestamptz language sql stable as $$
  select least(f.cierra_at, h.inicio - make_interval(mins => d.antes_min)) from fogon_horas h join fogon_dias d on d.id = h.dia_id join fogones f on f.id = h.fogon_id where h.id = p_hora $$;

-- ── La cantidad ──
-- El único sitio que mueve las cuentas. Siempre grupo, producto, producto por día y hora, cada uno en orden.
create or replace function fogon_mover(p_ap uuid, p_apartado integer, p_vendido integer) returns void language plpgsql as $$
declare r record; h bigint; dd bigint;
begin
  select a.hora_id, fh.dia_id into h, dd from fogon_apartados a join fogon_horas fh on fh.id = a.hora_id where a.id = p_ap;
  for r in select grupo_id as id, sum(cant_grupo)::int as n from fogon_apartado_cantidades where apartado_id = p_ap and grupo_id is not null group by grupo_id order by grupo_id loop
    update fogon_grupos set apartado = apartado + p_apartado * r.n, vendido = vendido + p_vendido * r.n where id = r.id;
  end loop;
  for r in select producto_id as id, cant as n from fogon_apartado_cantidades where apartado_id = p_ap order by producto_id loop
    update fogon_productos set apartado = apartado + p_apartado * r.n, vendido = vendido + p_vendido * r.n where id = r.id;
  end loop;
  for r in select producto_id as id, cant as n from fogon_apartado_cantidades where apartado_id = p_ap and por_dia order by producto_id loop
    update fogon_producto_dias set apartado = apartado + p_apartado * r.n, vendido = vendido + p_vendido * r.n where producto_id = r.id and dia_id = dd;
  end loop;
  update fogon_horas set apartado = apartado + p_apartado, vendido = vendido + p_vendido where id = h;
end $$;

create or replace function fogon_soltar(p_ap uuid, p_estado text) returns boolean language plpgsql as $$
begin
  perform 1 from fogon_apartados where id = p_ap and status = 'held' and (p_estado <> 'expired' or expires_at <= clock_timestamp() and coalesce(pagando_hasta, '-infinity') <= clock_timestamp()) for update;
  if not found then return false; end if;
  perform fogon_mover(p_ap, -1, 0);
  update fogon_apartados set status = p_estado where id = p_ap;
  return true;
end $$;

-- Aparta todo o nada. p_lineas: [{ "p": producto, "q": cuántos, "s": [{ "p": sabor, "q": por caja }], … }] con el precio ya calculado por el servidor con la venta tomada.
-- Lo que no se puede sale con hint (fogon_*) y, si es cantidad, detail = '<producto>:<quedan>' (0 = la hora o el grupo).
create or replace function fogon_apartar(p_user uuid, p_fogon bigint, p_hora bigint, p_modo text, p_lineas jsonb, p_sub integer, p_unidades integer, p_vence timestamptz default null) returns uuid language plpgsql as $$
declare f fogones; h fogon_horas; viejo fogon_apartados; ap uuid; ahora timestamptz; r record; ya int; vence timestamptz; v_g bigint[]; v_p bigint[];
begin
  if p_user is not null then perform pg_advisory_xact_lock(hashtextextended('fogon:' || p_fogon || ':' || p_user, 0)); end if;
  select * into f from fogones where id = p_fogon for share;
  if not found or f.estado = 'borrador' then raise exception 'fogon: no existe' using hint = 'fogon_no'; end if;
  ahora := clock_timestamp(); -- después de esperar el candado, no antes
  if f.estado = 'cancelada' then raise exception 'fogon: cancelada' using hint = 'fogon_cancelada'; end if;
  if p_user is not null and ahora < f.abre_at then raise exception 'fogon: todavía no abre' using hint = 'fogon_antes'; end if;
  if f.estado <> 'programada' or ahora >= f.cierra_at then raise exception 'fogon: cerrada' using hint = 'fogon_cerrada'; end if;
  select * into h from fogon_horas where id = p_hora and fogon_id = p_fogon and not off;
  if not found or ahora >= fogon_limite(p_hora) then raise exception 'fogon: esa hora ya no se pide' using hint = 'fogon_hora'; end if;
  if not (case when p_modo = 'delivery' then f.lleva else f.recoge end) then raise exception 'fogon: esa forma no se ofrece' using hint = 'fogon_modo'; end if;
  -- El carrito anterior de esta persona en esta venta se cambia por este, con el reloj que ya corría.
  if p_user is not null then
    select * into viejo from fogon_apartados where fogon_id = p_fogon and user_id = p_user and status = 'held' for update;
    if viejo.id is not null and coalesce(viejo.pagando_hasta, '-infinity') > ahora then raise exception 'fogon: se está pagando' using hint = 'fogon_pagando'; end if;
    if f.tope_persona is not null then
      select coalesce(sum(a.unidades), 0)::int into ya from fogon_apartados a where a.fogon_id = p_fogon and a.user_id = p_user and (a.status = 'converted' and a.vuelto_at is null);
      if ya + p_unidades > f.tope_persona then raise exception 'fogon: tope por persona' using hint = 'fogon_tope', detail = f.tope_persona || ':' || ya; end if;
    end if;
  end if;
  -- El reloj largo de un enlace o de su turno vale para lo mismo (cambió de hora), y nunca pasa de lo que se puede pedir para esa hora; con otro carrito, el de la venta.
  vence := coalesce(p_vence, case when viejo.id is not null and viejo.expires_at > ahora then
    case when viejo.lineas = p_lineas and viejo.modo = p_modo then least(viejo.expires_at, greatest(ahora + make_interval(mins => f.reloj_min), fogon_limite(p_hora))) else least(viejo.expires_at, ahora + make_interval(mins => f.reloj_min)) end end,
    ahora + make_interval(mins => f.reloj_min));
  insert into fogon_apartados (fogon_id, city_id, hora_id, user_id, modo, lineas, unidades, subtotal_cents, expires_at, status, raiz)
    select p_fogon, f.city_id, p_hora, case when viejo.id is null then p_user end, p_modo, p_lineas, p_unidades, p_sub, vence, 'held', coalesce(viejo.raiz, viejo.id) returning id into ap;
  insert into fogon_apartado_cantidades (apartado_id, producto_id, city_id, cant, grupo_id, cant_grupo, por_dia)
    select ap, x.p, f.city_id, sum(x.n)::int, pr.grupo_id, case when pr.grupo_id is null then 0 else sum(x.n)::int * pr.grupo_usa end, exists (select 1 from fogon_producto_dias pd where pd.producto_id = x.p and pd.dia_id = h.dia_id)
      from (select (l->>'p')::bigint as p, (l->>'q')::int as n from jsonb_array_elements(p_lineas) l
            union all select (s->>'p')::bigint, (l->>'q')::int * (s->>'q')::int from jsonb_array_elements(p_lineas) l, jsonb_array_elements(coalesce(l->'s', '[]'::jsonb)) s) x
      join fogon_productos pr on pr.id = x.p and pr.fogon_id = p_fogon and not pr.off
     group by x.p, pr.grupo_id, pr.grupo_usa;
  if (select count(*) from fogon_apartado_cantidades where apartado_id = ap) <> (select count(distinct p) from (select (l->>'p')::bigint as p from jsonb_array_elements(p_lineas) l
       union select (s->>'p')::bigint from jsonb_array_elements(p_lineas) l, jsonb_array_elements(coalesce(l->'s', '[]'::jsonb)) s) x) then
    raise exception 'fogon: un producto ya no se vende' using hint = 'fogon_producto';
  end if;
  -- Todas las filas de los dos carritos, tomadas en orden antes de mover nada.
  select array_agg(distinct grupo_id) filter (where grupo_id is not null), array_agg(distinct producto_id) into v_g, v_p from fogon_apartado_cantidades where apartado_id in (ap, viejo.id);
  perform 1 from fogon_grupos where id = any(v_g) order by id for no key update;
  perform 1 from fogon_productos where id = any(v_p) order by id for no key update;
  perform 1 from fogon_producto_dias where producto_id = any(v_p) and dia_id in (h.dia_id, (select dia_id from fogon_horas where id = viejo.hora_id)) order by producto_id, dia_id for no key update;
  perform 1 from fogon_horas where id in (p_hora, viejo.hora_id) order by id for no key update;
  if viejo.id is not null then
    perform fogon_mover(viejo.id, -1, 0);
    update fogon_apartados set status = 'released' where id = viejo.id;
    update fogon_apartados set user_id = p_user where id = ap;
  end if;
  -- ¿Alcanza? Se dice lo primero que falta; manda el tope más estricto.
  for r in select c.producto_id as id, c.cant, pr.hay - pr.apartado - pr.vendido as q, pd.hay - pd.apartado - pd.vendido as qd from fogon_apartado_cantidades c join fogon_productos pr on pr.id = c.producto_id
             left join fogon_producto_dias pd on c.por_dia and pd.producto_id = c.producto_id and pd.dia_id = h.dia_id where c.apartado_id = ap order by c.producto_id loop
    if least(r.q, coalesce(r.qd, r.q)) < r.cant then raise exception 'fogon: no alcanza' using hint = 'fogon_agotado', detail = r.id || ':' || greatest(0, least(r.q, coalesce(r.qd, r.q))); end if;
  end loop;
  for r in select g.id, sum(c.cant_grupo) as cant, g.hay - g.apartado - g.vendido as q from fogon_apartado_cantidades c join fogon_grupos g on g.id = c.grupo_id where c.apartado_id = ap group by g.id order by g.id loop
    if r.q < r.cant then raise exception 'fogon: no alcanza el grupo' using hint = 'fogon_agotado', detail = '0:' || r.q; end if;
  end loop;
  if exists (select 1 from fogon_horas where id = p_hora and tope is not null and apartado + vendido + 1 > tope) then raise exception 'fogon: esa hora se llenó' using hint = 'fogon_hora_llena'; end if;
  perform fogon_mover(ap, 1, 0);
  return ap;
end $$;

-- Empieza a pagar: con el carrito vivo, la autorización tiene hasta 3 minutos aunque el reloj llegue a cero (nunca más de 10 después). Un intento a la vez: el doble toque trae la misma llave.
create or replace function fogon_pagando(p_ap uuid, p_user uuid, p_llave text) returns text language plpgsql as $$
declare a fogon_apartados; ahora timestamptz;
begin
  perform 1 from fogones f join fogon_apartados x on x.fogon_id = f.id where x.id = p_ap and f.estado in ('programada', 'cerrada');
  if not found then return 'vencido'; end if;
  select * into a from fogon_apartados where id = p_ap and user_id = p_user for update;
  ahora := clock_timestamp();
  if a.status = 'converted' then return 'pagado'; end if;
  if a.id is null or a.status <> 'held' or not (a.expires_at > ahora or coalesce(a.pagando_hasta > ahora, false)) or ahora >= a.expires_at + interval '10 minutes' then return 'vencido'; end if;
  if a.pagando_hasta > ahora and nullif(a.pagando_llave, '') <> p_llave then return 'otro'; end if;
  update fogon_apartados set pagando_hasta = ahora + interval '3 minutes', pagando_llave = p_llave where id = p_ap;
  return 'si';
end $$;
-- Lo apartado pasa a vendido, en la transacción que guarda su pedido.
-- El carrito vivo (o pagado) de una serie: si la persona cambió el del enlace o el de su turno, el de ahora.
create or replace function fogon_actual(p_ap uuid) returns uuid language sql stable as $$
  select a.id from fogon_apartados a where a.id = p_ap or a.raiz = p_ap order by a.status in ('held', 'converted') desc, a.created_at desc, a.id limit 1 $$;
create or replace function fogon_vender(p_ap uuid, p_op bigint) returns void language plpgsql as $$
declare a fogon_apartados;
begin
  perform 1 from fogones where id = (select fogon_id from fogon_apartados where id = p_ap) and estado in ('programada', 'cerrada') for share;
  if not found then raise exception 'fogon: cancelada' using hint = 'fogon_cancelada'; end if;
  select * into a from fogon_apartados where id = p_ap for update;
  if a.status <> 'held' then raise exception 'fogon: el carrito ya no está' using hint = 'fogon_vencido'; end if;
  if not exists (select 1 from operations o where o.id = p_op and o.user_id = a.user_id and o.business_id = (select business_id from fogones where id = a.fogon_id)) then raise exception 'fogon: el pedido no es de esa persona' using hint = 'fogon_forma'; end if;
  perform fogon_mover(p_ap, -1, 1);
  update fogon_apartados set status = 'converted', operation_id = p_op where id = p_ap;
  insert into delivery_codes (operation_id, city_id, cliente, recogida) values (p_op, a.city_id, codigo4(), codigo4()) on conflict (operation_id) do nothing;
end $$;
-- Al recoger no se entrega sin su código o su identificación, por ningún camino.
create or replace function operations_fogon_recoge() returns trigger language plpgsql as $$
begin
  if coalesce(new.details->>'recogido_con', '') not in ('codigo', 'identificacion') and exists (select 1 from fogon_apartados a where a.operation_id = new.id) then
    raise exception 'fogon: se entrega con su código o su identificación' using hint = 'fogon_codigo';
  end if;
  return new;
end $$;
drop trigger if exists operations_fogon_recoge on operations;
create trigger operations_fogon_recoge before update of status on operations for each row
  when (new.kind = 'order' and new.mode = 'pickup' and new.status = 'done' and new.stage = 'picked_up' and old.status is distinct from 'done') execute function operations_fogon_recoge();
-- Vuelve una vez, en la transacción que cierra el pedido.
create or replace function operations_fogon_vuelve() returns trigger language plpgsql as $$
declare a uuid;
begin
  if coalesce(new.cancel_reason, '') in ('no_recogido', 'enc_nadie', 'enc_no_llevado') then return null; end if; -- ya se cocinó
  select id into a from fogon_apartados where operation_id = new.id and vuelto_at is null for update;
  if a is null then return null; end if;
  perform fogon_mover(a, 0, -1);
  update fogon_apartados set vuelto_at = now() where id = a;
  return null;
end $$;
drop trigger if exists operations_fogon_vuelve on operations;
create trigger operations_fogon_vuelve after update of status on operations for each row
  when (new.kind = 'order' and new.status in ('cancelled', 'declined', 'expired') and old.status is distinct from new.status) execute function operations_fogon_vuelve();

-- ── La clase 'fogon' del pedido con fecha ──
alter table operation_encargos drop constraint if exists operation_encargos_clase_ok;
alter table operation_encargos add constraint operation_encargos_clase_ok check (clase in ('encargo', 'apertura', 'fogon') and not (mayoreo and clase <> 'encargo'));
-- compatible: las ramas de 'encargo' y 'apertura' son las de la 1390, sin cambios; solo se suma la de 'fogon'
create or replace function operation_encargos_antes() returns trigger language plpgsql as $$
declare o operations; tope int; media int; zona text;
begin
  if tg_op = 'DELETE' then raise exception 'operation_encargos: nada se borra'; end if;
  if tg_op = 'UPDATE' then
    -- Un pedido de una venta puede cambiar de hora el mismo día (fogon_cambiar_hora, 1403): sus plazos van con ella. Su fecha no.
    if old.clase = 'fogon' and (new.operation_id, new.fecha, new.modo, new.cobro_pct, new.clase) is not distinct from (old.operation_id, old.fecha, old.modo, old.cobro_pct, old.clase)
       and exists (select 1 from fogon_apartados a join fogon_horas h on h.id = a.hora_id join operations x on x.id = a.operation_id where x.id = new.operation_id and h.inicio = x.scheduled_at and new.prep_from <= h.inicio) then
      return new;
    end if;
    if (new.operation_id, new.fecha, new.prep_from, new.cancel_until, new.modo, new.cobro_pct, new.clase) is distinct from (old.operation_id, old.fecha, old.prep_from, old.cancel_until, old.modo, old.cobro_pct, old.clase) then
      raise exception 'operation_encargos: la fecha, el modo, la clase y los plazos del encargo no cambian';
    end if;
    return new;
  end if;
  select * into o from operations where id = new.operation_id;
  if o.id is null or o.business_id is null then raise exception 'operation_encargos: el encargo es de una operación de un negocio' using hint = 'encargo_forma'; end if;
  if new.modo is distinct from coalesce(o.mode, 'pickup') then raise exception 'operation_encargos: el modo del encargo es el de su operación' using hint = 'encargo_forma'; end if;
  if o.alcohol then raise exception 'encargo: el alcohol nunca es por encargo' using hint = 'encargo_alcohol'; end if;
  new.business_id := o.business_id; new.city_id := o.city_id;
  if new.clase = 'fogon' then
    -- Nace aceptado, de un apartado suyo ya vendido, en el día y la hora de la venta. No toma el candado ni gasta el cupo de los encargos.
    if o.kind <> 'order' or o.status <> 'confirmed' or not exists (select 1 from fogon_apartados a join fogon_horas h on h.id = a.hora_id join fogon_dias d on d.id = h.dia_id
        where a.operation_id = o.id and h.inicio = o.scheduled_at and d.fecha = new.fecha and a.modo = new.modo) then
      raise exception 'operation_encargos: un pedido de una venta nace de lo que apartó' using hint = 'encargo_forma';
    end if;
    return new;
  end if;
  perform encargo_candado(new.business_id, new.fecha);
  if new.clase = 'apertura' then
    select timezone into zona from cities where id = new.city_id;
    -- Nace esperando respuesta (nunca aceptado solo), con su día de verdad, y contesta antes de que la retención se acabe.
    if o.kind <> 'order' or o.status <> 'pending' or o.scheduled_at is null or (o.scheduled_at at time zone zona)::date <> new.fecha or new.fecha <= (now() at time zone zona)::date then
      raise exception 'operation_encargos: un pedido para otro día nace por contestar y en su fecha' using hint = 'encargo_forma';
    end if;
    if o.respond_by is null or o.respond_by > least(new.prep_from, cita_tope_envio(now())) then
      raise exception 'operation_encargos: el plazo pasa de la preparación o de lo que dura la retención' using hint = 'encargo_forma';
    end if;
    select s.cap_dia, s.cap_media into tope, media from apertura_settings s where s.business_id = new.business_id and s.dias > 0;
    if not found then raise exception 'operation_encargos: el negocio no recibe pedidos para otro día' using hint = 'apertura_apagada'; end if;
    if tope is not null and aperturas_del_dia(new.business_id, new.fecha) >= tope then
      raise exception 'operation_encargos: ese día ya no tiene cupo' using hint = 'encargo_lleno';
    end if;
    if media is not null and aperturas_del_dia(new.business_id, new.fecha, o.scheduled_at) >= media then
      raise exception 'operation_encargos: esa hora ya no tiene cupo' using hint = 'encargo_lleno';
    end if;
    return new;
  end if;
  select s.cap_dia into tope from encargo_settings s where s.business_id = new.business_id;
  if tope is not null and encargos_del_dia(new.business_id, new.fecha) >= tope then
    raise exception 'operation_encargos: ese día ya no tiene cupo' using hint = 'encargo_lleno';
  end if;
  return new;
end $$;
-- ── La comisión de estas ventas (LB): 5 %, solo aquí; se cambia en Super Admin › Planes como las demás ──
alter table fee_rules drop constraint if exists fee_rules_kind_check;
alter table fee_rules add constraint fee_rules_kind_check check (kind = any (array['ped', 'cita', 'bol', 'apt', 'rsv', 'plan', 'renta', 'merc', 'fiesta', 'viaje', 'noche', 'insc', 'evp', 'mayor', 'fog']));
insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, reason)
select 'fog', 500, 0, '2026-01-01', 'Comisión inicial de las ventas con fecha (Super Admin › Planes)' where not exists (select 1 from fee_rules where kind = 'fog');
insert into feature_flags (key, enabled, scopable, note) values
  ('comida.fogon', false, true, 'F-2 · Fogón: ventas con fecha de un negocio de Comida, con cantidad y horas; se cobra al pedir y el negocio lo recibe después de entregar. Por ciudad. Apagarlo solo deja de ofrecerlo; lo vendido sigue su curso.')
on conflict (key) do nothing;

-- El cobro se queda en la plataforma hasta que se entrega, con el grupo de su venta (como el de un evento).
alter table payments drop constraint if exists payments_transfer_group_check;
alter table payments add constraint payments_transfer_group_check check (transfer_group ~ '^(evt|fog)-\d{1,18}$') not valid; -- más ancha que la de antes: las filas viejas ya la cumplen
select tolatino_privilegios();
commit;
