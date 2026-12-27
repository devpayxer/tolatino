-- 1431 · 27 dic (C-7c, orden LK) · Pastel a la medida: la persona cuenta su idea, el negocio pone el precio, y se paga al aprobarlo. Plan: docs/diseno/plan/comida-parte-2.md (M1 a M16). Motor: apps/web/lib/medida.ts.
--   · medida_pasteles: lo que ofrece el negocio. Vive aparte del menú: nunca entra en un carrito. Su impuesto sale de su clase, como un plato (medida_tasa).
--   · medidas: cada pedido de precio. No es dinero ni aparta la fecha. El pedido nace al pagar (medida_pagar) y desde ahí es un encargo como los demás.
--   · medida_datos y medida_fotos: lo personal (la idea, las alergias, lo que se escriben y las fotos). RLS: esa persona y ese negocio; el equipo de To'Latino no; el sistema sí, para la purga.
--     Al pagar se MUEVE a donde un encargo ya lo guarda (operation_line_encargo y operation_allergies): desde ahí valen sus permisos, sus plazos y su purga.
--   · medida_precios: cada precio que puso el negocio, solo se agrega. Vale el último, para la misma versión de lo pedido, y tiene su propia clave: un precio viejo no se puede pagar.
-- compatible: tablas, funciones, avisos y un interruptor nuevos; el tipo «medida» de una foto solo lo escribe la app nueva. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── Lo que ofrece el negocio ──
create or replace function medida_opciones_ok(p jsonb) returns boolean language sql immutable as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 12 and not exists (select 1 from jsonb_array_elements(p) x
    where jsonb_typeof(x) <> 'object' or not (x ? 'es' and x ? 'en') or char_length(btrim(coalesce(x->>'es', ''))) not between 1 and 40 or char_length(coalesce(x->>'en', '')) > 40) $$;
create table if not exists medida_pasteles (
  id           bigint generated always as identity primary key,
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  nombre       jsonb not null check (char_length(btrim(coalesce(nombre->>'es', ''))) between 2 and 60 and nombre ? 'en' and char_length(coalesce(nombre->>'en', '')) <= 60),
  desde_cents  integer not null check (desde_cents between 100 and 1000000),
  tax_class    text not null check (tax_class in ('comida_preparada', 'comida_casa', 'exento')),
  sabores      jsonb not null default '[]' check (medida_opciones_ok(sabores)),
  rellenos     jsonb not null default '[]' check (medida_opciones_ok(rellenos)),
  porc_min     integer not null check (porc_min between 1 and 500),
  porc_max     integer not null check (porc_max between 1 and 500),
  lead_days    integer not null check (lead_days between 1 and 60),
  cap_dia      integer not null check (cap_dia between 1 and 99),
  activo       boolean not null default true,
  retirado_at  timestamptz,
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint medida_pasteles_porciones check (porc_min <= porc_max)
);
create index if not exists medida_pasteles_negocio_idx on medida_pasteles (business_id, sort, id) where retirado_at is null;
create index if not exists medida_pasteles_ciudad_idx on medida_pasteles (city_id) where activo and retirado_at is null;
create table if not exists medida_pastel_fotos (
  pastel_id   bigint not null references medida_pasteles(id),
  media_id    uuid not null references media(id),
  sort        integer not null default 0,
  quitada_at  timestamptz,
  primary key (pastel_id, media_id)
);
create index if not exists medida_pastel_fotos_media_idx on medida_pastel_fotos (media_id);

-- ── El pedido de precio ──
create table if not exists medidas (
  id            uuid primary key default gen_random_uuid(),
  pastel_id     bigint not null references medida_pasteles(id),
  business_id   text not null references businesses(id),
  city_id       text not null references cities(id),
  user_id       uuid not null references users(id),
  nombre        jsonb not null,
  porciones     integer not null check (porciones between 1 and 500),
  sabor         jsonb,
  relleno       jsonb,
  modo          text not null check (modo in ('pickup', 'delivery')),
  fecha         date not null,
  para          timestamptz not null,
  corte         timestamptz not null, -- hasta cuándo se cancela gratis y hasta cuándo se puede pagar: los días de anticipación del pastel
  estado        text not null default 'pidiendo' check (estado in ('pidiendo', 'precio', 'pagada', 'no_puede', 'sin_respuesta', 'vencida', 'retirada', 'cerrada')),
  version       integer not null default 1 check (version >= 1), -- sube cada vez que la persona cambia lo que pide: un precio vale para lo que se pidió cuando se puso
  respond_by    timestamptz not null,
  motivo        text check (motivo in ('dia', 'diseno', 'pronto', 'alergia')),
  operation_id  bigint unique references operations(id),
  cerrada_por   uuid references users(id),
  cerrada_motivo text check (char_length(cerrada_motivo) between 3 and 300),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  cerrada_at    timestamptz,
  pedida_at     timestamptz[] not null default '{}', -- cada vez que pidió precio en las últimas 24 horas (el tope del día)
  constraint medidas_corte_ok check (corte < para),
  constraint medidas_pagada_ok check ((estado = 'pagada') = (operation_id is not null)),
  constraint medidas_no_puede_ok check ((estado = 'no_puede') = (motivo is not null)),
  constraint medidas_cerrada_ok check ((estado = 'cerrada') = (cerrada_por is not null and cerrada_motivo is not null))
);
create index if not exists medidas_negocio_idx on medidas (business_id, estado, respond_by);
create index if not exists medidas_persona_idx on medidas (user_id, created_at desc);
create index if not exists medidas_dia_idx on medidas (pastel_id, fecha) where estado = 'pagada';
create index if not exists medidas_vivas_idx on medidas (respond_by) where estado in ('pidiendo', 'precio');
create index if not exists medidas_admin_idx on medidas (business_id, created_at desc);
create table if not exists medida_datos (
  medida_id   uuid primary key references medidas(id),
  idea        text check (char_length(idea) between 1 and 300),
  alergenos   text[] check (alergenos <@ array['leche', 'huevo', 'pescado', 'mariscos', 'nueces', 'mani', 'trigo', 'soya', 'sesamo'] and cardinality(alergenos) between 1 and 9),
  alergia_nota text check (char_length(alergia_nota) between 1 and 200),
  incluye     text check (char_length(incluye) between 1 and 300),
  mensaje     text check (char_length(mensaje) between 1 and 300),
  vaciado_at  timestamptz
);
create table if not exists medida_fotos (
  medida_id   uuid not null references medidas(id),
  media_id    uuid not null references media(id),
  sort        integer not null default 0,
  quitada_at  timestamptz,
  primary key (medida_id, media_id)
);
create index if not exists medida_fotos_media_idx on medida_fotos (media_id);
create table if not exists medida_precios (
  id          bigint generated always as identity primary key,
  medida_id   uuid not null references medidas(id),
  city_id     text not null references cities(id),
  version     integer not null,
  cents       integer not null check (cents between 100 and 1000000),
  clave       uuid not null unique default gen_random_uuid(), -- la del cobro: dos toques, dos teléfonos o un precio viejo nunca son dos cobros
  vale_hasta  timestamptz not null,
  created_by  uuid references users(id),
  created_at  timestamptz not null default now()
);
create index if not exists medida_precios_medida_idx on medida_precios (medida_id, id desc);

-- ── Los valores que se pueden cambiar sin tocar el código ──
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('medida_precio_dias', 1, 14, 3, '{"es":"días","en":"days"}', 'negocios', '{"es":"Pastel a la medida: cuánto vale un precio","en":"Custom cake: how long a price is good"}',
    '{"es":"Los días que la persona tiene para aprobar el precio. Nunca pasa de la fecha en que el negocio empieza a hacerlo.","en":"The days a customer has to approve the price. It never goes past the date the business starts making it."}', true, null, null, 2420),
  ('medida_responder_h', 1, 72, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Pastel a la medida: plazo para poner el precio","en":"Custom cake: time to set the price"}',
    '{"es":"Si el negocio no contesta en este plazo, el pedido de precio se cierra solo y se le avisa a la persona.","en":"If the business does not reply in this time, the price request closes on its own and the customer is told."}', true, null, null, 2419),
  ('retener_medida_dias', 7, 90, 30, '{"es":"días","en":"days"}', 'retencion', '{"es":"Pedido de precio de un pastel que no se pagó","en":"Cake price request that was not paid"}',
    '{"es":"Días después de cerrarse: la idea, las alergias, los mensajes y las fotos se borran. Queda que hubo un pedido de precio y cómo terminó.","en":"Days after it closes: the idea, allergies, messages and photos are deleted. The record that there was a price request, and how it ended, stays."}', true, null, null, 914),
  ('medida_abiertas_max', 1, 20, 5, '{"es":"pedidos","en":"requests"}', 'negocios', '{"es":"Pastel a la medida: precios que se piden a la vez","en":"Custom cake: open price requests"}',
    '{"es":"Cuántos pedidos de precio sin terminar puede tener una persona, entre todos los negocios.","en":"How many unfinished price requests a person can have, across all businesses."}', true, null, null, 2421)
on conflict (key) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('medida_dia_max', 3, 100, 15, '{"es":"envíos","en":"requests"}', 'negocios', '{"es":"Pastel a la medida: veces que se pide precio al día","en":"Custom cake: price requests per day"}',
    '{"es":"Cuántas veces puede una persona pedir precio en 24 horas, contando las que cambia o repite. Cada una le avisa a un negocio.","en":"How many times a person can ask for a price in 24 hours, counting changes and repeats. Each one notifies a business."}', true, null, null, 2422)
on conflict (key) do nothing;
insert into feature_flags (key, enabled, scopable, note) values
  ('comida.pastel_medida', false, true, 'C-7c · Pasteles a la medida: la persona pide precio, el negocio lo pone y se paga al aprobarlo. Por ciudad. Apagarlo deja de ofrecerlo y de cobrar precios; lo ya pagado sigue su curso.')
on conflict (key) do nothing;

-- ── El impuesto: la tasa de su clase donde está el negocio, como un plato (tasa_articulo_o_nula). null: no se sabe y no se vende. ──
create or replace function medida_tasa(p_pastel bigint) returns numeric language sql stable as $$
  select case when p.tax_class = 'exento' then 0::numeric else coalesce(
      (select r.rate_pct from tax_class_rules r where v.st = c.state and r.city_id = c.id and r.tax_class = p.tax_class and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1),
      (select r.rate_pct from tax_class_rules r where r.state = v.st and r.tax_class = p.tax_class and r.effective_from <= now() order by r.effective_from desc, r.id desc limit 1)) end
    from medida_pasteles p join businesses b on b.id = p.business_id join cities c on c.id = p.city_id cross join lateral (select coalesce(b.state, c.state) as st) v where p.id = p_pastel $$;

-- ── Cuántos hay ya para un día. Solo cuentan los pagados: preguntar no aparta. ──
create or replace function medidas_del_dia(p_pastel bigint, p_fecha date) returns integer language sql volatile security definer set search_path = public, pg_temp as $$
  select count(*)::int from medidas m join operations o on o.id = m.operation_id where m.pastel_id = p_pastel and m.fecha = p_fecha and m.estado = 'pagada' and o.status in ('pending', 'change_proposed', 'confirmed', 'done') $$;

-- Lleno: el tope de ese pastel, o el de encargos del negocio (encargo_settings.cap_dia), que también cuenta los pasteles.
create or replace function medida_lleno(p_pastel bigint, p_fecha date) returns boolean language sql volatile security definer set search_path = public, pg_temp as $$
  select medidas_del_dia(p.id, p_fecha) >= p.cap_dia or coalesce(encargos_del_dia(p.business_id, p_fecha) >= s.cap_dia, false) from medida_pasteles p left join encargo_settings s on s.business_id = p.business_id where p.id = p_pastel $$;

create or replace function medida_pasteles_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'medida_pasteles: nada se borra'; end if;
  if tg_op = 'UPDATE' and (new.id, new.business_id, new.created_at) is distinct from (old.id, old.business_id, old.created_at) then raise exception 'medida_pasteles: un pastel no cambia de negocio'; end if;
  if tg_op = 'UPDATE' and old.retirado_at is not null then raise exception 'medida_pasteles: ya se quitó'; end if;
  select city_id into new.city_id from businesses where id = new.business_id;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists medida_pasteles_antes on medida_pasteles;
create trigger medida_pasteles_antes before insert or update or delete on medida_pasteles for each row execute function medida_pasteles_antes();

-- Los pasos de un pedido de precio. Todo lo que mueve dinero pasa por medida_pagar.
-- Hasta cuándo contesta el negocio: la regla de todos los plazos (0596). Desde 24 horas, de reloj y con al menos plazo_min_abierto_h con el local abierto; menos de 24, solo con el local abierto. Nunca después del corte.
create or replace function medida_plazo(p_biz text, p_corte timestamptz) returns timestamptz language sql stable as $$
  select (select vence from plazo_negocio(p_biz, now(), (case when h >= 24 then cfg_int('plazo_min_abierto_h') else h end) * 60, p_corte, case when h >= 24 then now() + make_interval(hours => h) end)) from (select cfg_int('medida_responder_h') as h) x $$;
-- Los topes de una persona, con su candado: cuántos pedidos de precio abiertos a la vez y cuántas veces lo pide en 24 horas. También al volver a pedir uno que ya se cerró.
create or replace function medida_tope(p_persona uuid, p_medida uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('medida:' || p_persona, 0));
  if (select count(*) from medidas m where m.user_id = p_persona and m.id <> p_medida and m.estado in ('pidiendo', 'precio')) >= cfg_int('medida_abiertas_max') then
    raise exception 'medida: demasiados pedidos de precio abiertos' using hint = 'medida_abiertas', detail = cfg_int('medida_abiertas_max')::text;
  end if;
  if (select count(*) from medidas m cross join lateral unnest(m.pedida_at) t where m.user_id = p_persona and m.updated_at > now() - interval '1 day' and t > now() - interval '1 day') >= cfg_int('medida_dia_max') then
    raise exception 'medida: demasiadas veces hoy' using hint = 'medida_dia';
  end if;
end $$;
create or replace function medidas_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p medida_pasteles;
begin
  if tg_op = 'DELETE' then raise exception 'medidas: nada se borra'; end if;
  if tg_op = 'INSERT' then
    select * into p from medida_pasteles where id = new.pastel_id;
    if not found or not p.activo or p.retirado_at is not null then raise exception 'medida: ese pastel ya no se ofrece' using hint = 'medida_pastel'; end if;
    if new.estado <> 'pidiendo' or new.version <> 1 then raise exception 'medida: nace pidiendo precio' using hint = 'medida_paso'; end if;
    perform medida_tope(new.user_id, new.id);
    new.business_id := p.business_id; new.city_id := p.city_id; new.nombre := p.nombre; new.operation_id := null; new.created_at := now(); new.pedida_at := array[clock_timestamp()];
    new.respond_by := medida_plazo(new.business_id, new.corte);
    if new.respond_by <= clock_timestamp() then raise exception 'medida: ya no hay tiempo para hacerlo' using hint = 'medida_tarde'; end if;
  else
    if (new.id, new.pastel_id, new.business_id, new.city_id, new.nombre, new.created_at) is distinct from (old.id, old.pastel_id, old.business_id, old.city_id, old.nombre, old.created_at) then
      raise exception 'medida: el pastel y el negocio no cambian';
    end if;
    -- La persona solo cambia al unir sus dos cuentas, y nada más cambia en ese paso (1167).
    if new.user_id is distinct from old.user_id then
      if not fusion_en_curso(old.user_id, new.user_id) or (to_jsonb(new) - 'user_id') is distinct from (to_jsonb(old) - 'user_id') then raise exception 'medida: la persona no cambia'; end if;
      return new;
    end if;
    if old.estado = 'pagada' then raise exception 'medida: ya se pagó' using hint = 'medida_paso'; end if;
    if new.estado = 'pagada' and coalesce(current_setting('tl.medida_paga', true), '') <> new.id::text then raise exception 'medida: se paga con medida_pagar' using hint = 'medida_paso'; end if;
    if new.estado is distinct from old.estado and not (
         old.estado = 'pidiendo' and new.estado in ('precio', 'no_puede', 'sin_respuesta', 'retirada', 'cerrada')
      or old.estado = 'precio' and new.estado in ('pagada', 'pidiendo', 'no_puede', 'vencida', 'retirada', 'cerrada')
      or old.estado in ('no_puede', 'sin_respuesta', 'vencida') and new.estado = 'pidiendo') then
      raise exception 'medida: de % no se pasa a %', old.estado, new.estado using hint = 'medida_paso';
    end if;
    -- Volver a pedir, o cambiar lo que se pide, es otra versión: el precio de antes deja de valer.
    if (new.estado = 'pidiendo' and old.estado <> 'pidiendo' or (new.porciones, new.sabor, new.relleno, new.modo) is distinct from (old.porciones, old.sabor, old.relleno, old.modo)) and new.version <> old.version + 1 then
      raise exception 'medida: cambiar lo que se pide sube la versión' using hint = 'medida_paso';
    end if;
    if new.estado = 'pidiendo' and new.version > old.version then
      perform medida_tope(new.user_id, new.id);
      new.motivo := null; new.pedida_at := array(select t from unnest(old.pedida_at) t where t > now() - interval '1 day') || clock_timestamp();
      new.respond_by := medida_plazo(new.business_id, new.corte);
      if new.respond_by <= clock_timestamp() then raise exception 'medida: ya no hay tiempo para hacerlo' using hint = 'medida_tarde'; end if;
    elsif new.respond_by is distinct from old.respond_by then raise exception 'medida: el plazo lo pone la base'; end if;
    -- M5 · Otra fecha con el mismo precio, solo si el día que pidió se llenó mientras tanto.
    if new.version = old.version and (new.fecha, new.para, new.corte) is distinct from (old.fecha, old.para, old.corte)
       and not (old.estado = 'precio' and new.estado = 'precio' and new.fecha <> old.fecha and new.corte > clock_timestamp() and medida_lleno(old.pastel_id, old.fecha)) then
      raise exception 'medida: cambiar la fecha es pedir precio otra vez' using hint = 'medida_paso';
    end if;
    if new.version not in (old.version, old.version + 1) then raise exception 'medida: la versión sube de una en una' using hint = 'medida_paso'; end if;
  end if;
  new.updated_at := clock_timestamp();
  new.cerrada_at := case when new.estado in ('pidiendo', 'precio') then null else coalesce(new.cerrada_at, now()) end;
  return new;
end $$;
drop trigger if exists medidas_antes on medidas;
create trigger medidas_antes before insert or update or delete on medidas for each row execute function medidas_antes();

create or replace function medida_datos_antes() returns trigger language plpgsql as $$ begin raise exception 'medida_datos: nada se borra (se vacía)'; end $$;
drop trigger if exists medida_datos_antes on medida_datos;
create trigger medida_datos_antes before delete on medida_datos for each row execute function medida_datos_antes();

create or replace function medida_precios_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare m medidas;
begin
  if tg_op <> 'INSERT' then raise exception 'medida_precios: un precio no cambia ni se borra; se pone otro'; end if;
  select * into m from medidas where id = new.medida_id for update;
  if not found or m.estado not in ('pidiendo', 'precio') or (m.estado = 'pidiendo' and m.respond_by <= clock_timestamp()) then raise exception 'medida: ya no espera un precio' using hint = 'medida_paso'; end if;
  if new.version <> m.version then raise exception 'medida: la persona cambió lo que pidió' using hint = 'medida_cambio'; end if;
  new.city_id := m.city_id; new.created_at := clock_timestamp();
  new.vale_hasta := least(new.created_at + make_interval(days => cfg_int('medida_precio_dias')), m.corte);
  if new.vale_hasta <= new.created_at then raise exception 'medida: ya no hay tiempo para hacerlo' using hint = 'medida_tarde'; end if;
  return new;
end $$;
drop trigger if exists medida_precios_antes on medida_precios;
create trigger medida_precios_antes before insert or update or delete on medida_precios for each row execute function medida_precios_antes();
create or replace function medida_precios_pone() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin update medidas set estado = 'precio' where id = new.medida_id and estado = 'pidiendo'; return null; end $$;
drop trigger if exists medida_precios_pone on medida_precios;
create trigger medida_precios_pone after insert on medida_precios for each row execute function medida_precios_pone();

-- El precio que se puede pagar ahora: el último, de la versión que está pedida, dentro de su plazo.
create or replace function medida_precio_vigente(p_medida uuid) returns table (id bigint, cents integer, clave uuid, vale_hasta timestamptz) language sql volatile security definer set search_path = public, pg_temp as $$
  select x.id, x.cents, x.clave, least(x.vale_hasta, m.corte) from medidas m join lateral (select * from medida_precios p where p.medida_id = m.id order by p.id desc limit 1) x on true
   where m.id = p_medida and m.estado = 'precio' and x.version = m.version and least(x.vale_hasta, m.corte) > clock_timestamp() $$;

-- Lo que se escribió cabe entero en el encargo (300; antes 200).
alter table operation_line_encargo drop constraint if exists operation_line_encargo_texto_check;
alter table operation_line_encargo add constraint operation_line_encargo_texto_check check (char_length(texto) between 1 and 300) not valid; -- más ancha: las filas viejas ya la cumplen

-- Pagar: en la transacción que crea el pedido, después de su línea y de su encargo. Mira otra vez el precio, la persona, el monto y el cupo del día, con candado, y mueve lo personal al
-- encargo. Sin esto, un pedido de precio nunca pasa a pagado.
create or replace function medida_pagar(p_medida uuid, p_clave uuid, p_op bigint) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare m medidas; d medida_datos; v record; o operations; e operation_encargos; linea bigint; n int; f record;
begin
  perform acceso_exigir_persona((select x.user_id from medidas x where x.id = p_medida), 'medida_pagar'); -- la persona, lo suyo
  select * into m from medidas where id = p_medida for update;
  if not found then raise exception 'medida: no existe' using hint = 'medida_paso'; end if;
  select x.*, (select p.created_by from medida_precios p where p.id = x.id) as de into v from medida_precio_vigente(p_medida) x;
  if v.id is null or v.clave <> p_clave then raise exception 'medida: ese precio ya no vale' using hint = 'medida_precio'; end if;
  select * into o from operations where id = p_op;
  select * into e from operation_encargos where operation_id = p_op;
  select min(id), count(*) into linea, n from operation_lines where operation_id = p_op;
  if o.id is null or e.operation_id is null or n <> 1 or o.kind <> 'order' or o.status <> 'confirmed' or o.user_id is distinct from m.user_id or o.business_id is distinct from m.business_id
     or o.client_key is distinct from p_clave or o.subtotal_cents <> v.cents or o.discount_cents <> 0 or o.pay_mode <> 'app' or o.scheduled_at is distinct from m.para or coalesce(o.mode, 'pickup') <> m.modo
     or e.fecha <> m.fecha or e.cancel_until <> m.corte or e.clase <> 'encargo' then
    raise exception 'medida: el pedido no es el que se aprobó' using hint = 'medida_forma';
  end if;
  -- El candado del día lo tomó operation_encargos (es el mismo del negocio y la fecha), que ya miró el tope de encargos del negocio; aquí, el de este pastel.
  perform encargo_candado(m.business_id, m.fecha);
  if medidas_del_dia(m.pastel_id, m.fecha) >= (select cap_dia from medida_pasteles where id = m.pastel_id) then raise exception 'medida: ese día ya no tiene cupo' using hint = 'encargo_lleno'; end if;
  perform set_config('tl.medida_paga', m.id::text, true);
  update medidas set estado = 'pagada', operation_id = p_op where id = m.id;
  -- Lo personal pasa a su encargo, y aquí se vacía.
  select * into d from medida_datos where medida_id = m.id for update;
  if d.idea is not null then insert into operation_line_encargo (operation_id, line_id, campo, etiqueta, texto) values (p_op, linea, 'idea', '{"es":"Su idea","en":"The idea"}', d.idea); end if;
  if d.incluye is not null then insert into operation_line_encargo (operation_id, line_id, campo, etiqueta, texto) values (p_op, linea, 'incluye', '{"es":"Qué incluye","en":"What’s included"}', d.incluye); end if;
  n := 0;
  for f in select x.media_id from medida_fotos x join media q on q.id = x.media_id where x.medida_id = m.id and x.quitada_at is null and q.purged_at is null and q.status = 'visible' order by x.sort, x.media_id loop
    n := n + 1;
    insert into operation_line_encargo (operation_id, line_id, campo, etiqueta, media_id) values (p_op, linea, 'foto' || n, jsonb_build_object('es', 'Foto de ejemplo ' || n, 'en', 'Example photo ' || n), f.media_id);
    update media set owner_kind = 'line', owner_id = linea::text where id = f.media_id;
  end loop;
  -- La alergia que el negocio leyó antes de poner el precio: su petición, contestada por quien puso ese precio.
  if num_nonnulls(d.alergenos, d.alergia_nota) > 0 then
    insert into operation_allergies (operation_id, city_id, user_id, alergenos, nota, respuesta, answered_by, answered_at) values (p_op, m.city_id, m.user_id, d.alergenos, d.alergia_nota, 'aceptada', v.de, now());
  end if;
  perform set_config('tl.medida_paga', '', true);
  update medida_datos set idea = null, alergenos = null, alergia_nota = null, incluye = null, mensaje = null, vaciado_at = now() where medida_id = m.id;
  update medida_fotos set quitada_at = now() where medida_id = m.id and quitada_at is null;
  -- Se recoge o se entrega con su código, como lo demás que ya está pagado.
  insert into delivery_codes (operation_id, city_id, cliente, recogida) values (p_op, m.city_id, codigo4(), codigo4()) on conflict (operation_id) do nothing;
end $$;

-- La petición de alergia de un pastel ya nace contestada: el negocio la leyó y puso precio. Solo dentro de medida_pagar (su pedido de precio ya apunta a este pedido); lo demás, como en la 0855.
do $$
declare f text; viejo text := $v$    if o.status is distinct from 'pending' then raise exception 'alergia: un pedido con petición no nace aceptado'$v$;
begin
  select pg_get_functiondef('operation_allergies_antes()'::regprocedure) into f;
  if position('medida_pagando' in f) > 0 then return; end if;
  if position(viejo in f) = 0 then raise exception '1431: operation_allergies_antes cambió; revisar'; end if;
  f := replace(f, viejo, $v$    if new.respuesta = 'aceptada' and new.answered_by is not null and medida_pagando(new.operation_id) then -- 1431 · pastel a la medida
      if not alergenos_ok(new.alergenos) or num_nonnulls(new.alergenos, new.nota) = 0 then raise exception 'alergia: la petición no tiene su forma' using hint = 'alergia_forma'; end if;
      new.user_id := o.user_id; new.city_id := o.city_id; new.created_at := now(); new.ajuste := null; new.answered_at := now(); new.purged_at := null;
      return new;
    end if;
$v$ || viejo);
  execute $c$create or replace function medida_de(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $q$ select exists (select 1 from medidas m where m.operation_id = p_op and m.estado = 'pagada') $q$ $c$;
  execute $c$create or replace function medida_pagando(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $q$ select exists (select 1 from medidas m where m.operation_id = p_op and m.id::text = coalesce(current_setting('tl.medida_paga', true), '')) $q$ $c$;
  execute f;
end $$;

-- Para recoger un pastel pagado hace falta su código o la identificación, como en una venta con fecha (1419). Pasado su día, lo cierran los barridos de siempre.
create or replace function operations_fogon_recoge() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare con text := coalesce(new.details->>'recogido_con', ''); med boolean;
begin
  if con in ('codigo', 'identificacion') then return new; end if;
  med := medida_de(new.id);
  if not med and not exists (select 1 from fogon_apartados a where a.operation_id = new.id) then return new; end if;
  if (med or con in ('negocio', 'equipo')) and exists (select 1 from operation_encargos e where e.operation_id = new.id and (med or e.clase = 'fogon') and e.fecha < (now() at time zone zona_ciudad(new.city_id))::date) then return new; end if;
  raise exception 'fogon: se entrega con su código o su identificación' using hint = 'fogon_codigo';
end $$;

-- ── Las fotos de la idea ── Privadas. El negocio las ve mientras el pedido de precio está abierto; al pagar pasan a ser la foto de un encargo ('line'), con sus reglas.
-- De quién es la foto privada y qué negocio la puede ver ahora (lib/fotos-privadas.ts). El equipo de To'Latino, no.
create or replace function medida_foto_de(p_media uuid) returns table (cliente uuid, negocio text) language sql stable security definer set search_path = public, pg_temp as $$
  select m.user_id, case when m.estado in ('pidiendo', 'precio') then m.business_id end from medida_fotos x join medidas m on m.id = x.medida_id where x.media_id = p_media and x.quitada_at is null $$;
-- Una foto puesta en un pedido de precio no cambia de dueño, salvo a la línea del pedido que lo pagó (0799 + este caso).
create or replace function media_foto_puesta() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if old.owner_kind in ('line', 'estimate_line') or exists (select 1 from rentals r where r.damage_photo = old.id or r.said_photo = old.id) or foto_de_un_puesto(old.id)
    or (old.owner_kind = 'medida' and not (new.owner_kind = 'line' and exists (select 1 from medida_fotos x join medidas m on m.id = x.medida_id join operation_lines l on l.operation_id = m.operation_id where x.media_id = old.id and l.id = entero_o_nulo(new.owner_id))))
    or exists (select 1 from operations o where o.details ? 'ausencia' and o.details #>> '{ausencia,foto}' = old.id::text) then
    raise exception 'foto: ya está puesta en otra cosa' using errcode = '23514', hint = 'foto_puesta';
  end if;
  return new;
end $$;
-- El archivo de una foto de la idea es privado, como el de una cita o un viaje (1341 + este tipo).
create or replace function archivo_se_ve(p_tipo text, p_id text) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v boolean;
begin
  case p_tipo
    when 'business', 'logo' then return archivo_negocio_se_ve(p_id);
    when 'item' then select i.status = 'live' and i.removed_at is null and archivo_negocio_se_ve(i.business_id) into v from items i where i.id = entero_o_nulo(p_id);
    when 'member' then select m.status = 'active' and m.hidden_by_admin is null and archivo_negocio_se_ve(m.business_id) into v from business_members m where m.id = uuid_o_nulo(p_id);
    when 'review' then select r.status = 'visible' and archivo_negocio_se_ve(r.business_id) into v from reviews r where r.id = entero_o_nulo(p_id);
    when 'post' then select p.status <> 'removed' and p.hidden_at is null and archivo_negocio_se_ve(p.business_id) into v from business_posts p where p.id = entero_o_nulo(p_id);
    when 'event' then select e.status <> 'rejected' and e.hidden_at is null and archivo_negocio_se_ve(e.business_id) into v from events e where e.id = entero_o_nulo(p_id);
    when 'com_post' then select p.status = 'visible' into v from com_posts p where p.id = entero_o_nulo(p_id);
    -- Una suspensión con fecha termina sola (cuenta_estado): cuenta como visible.
    when 'cuenta' then select u.status in ('active', 'muted', 'suspended') into v from users u where u.id = uuid_o_nulo(p_id);
    -- La portada de una categoría la ve todo el mundo; las de destino privado (cita, ayuda, mensaje, viaje…) no usan n/: si queda una de antes, la mueve
    -- su propio barrido (lib/fotos-privadas.ts › barrerPrivadas), que también cambia las direcciones de operations.details.preFotos.
    when 'category', 'dm', 'chat', 'delivery', 'help', 'support', 'claim', 'appointment', 'estimate_line', 'request', 'line', 'trip', 'wake', 'medida' then return true;
    -- Lo retenido de un video nunca usa n/ y no se ve.
    when 'video', 'papel' then return false;
    else return true;
  end case;
  return coalesce(v, true);
end $$;
create or replace function medida_fotos_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'medida_fotos: nada se borra (se quita)'; end if;
  if tg_op = 'UPDATE' then
    if (new.medida_id, new.media_id) is distinct from (old.medida_id, old.media_id) then raise exception 'medida_fotos: una foto no cambia de pedido'; end if;
    return new;
  end if;
  if not exists (select 1 from media f join medidas m on m.id = new.medida_id where f.id = new.media_id and f.private and f.status = 'visible' and f.purged_at is null and f.owner_kind = 'medida' and f.owner_id = new.medida_id::text and f.uploaded_by = m.user_id) then
    raise exception 'medida: esa foto no es suya' using hint = 'encargo_foto';
  end if;
  if (select count(*) from medida_fotos x where x.medida_id = new.medida_id and x.quitada_at is null) >= 3 then raise exception 'medida: hasta 3 fotos' using hint = 'medida_fotos'; end if;
  return new;
end $$;
drop trigger if exists medida_fotos_antes on medida_fotos;
create trigger medida_fotos_antes before insert or update or delete on medida_fotos for each row execute function medida_fotos_antes();
create or replace function medida_pastel_fotos_antes() returns trigger language plpgsql as $$ begin raise exception 'medida_pastel_fotos: nada se borra (se quita)'; end $$;
drop trigger if exists medida_pastel_fotos_antes on medida_pastel_fotos;
create trigger medida_pastel_fotos_antes before delete on medida_pastel_fotos for each row execute function medida_pastel_fotos_antes();
-- ── Quién ve qué ──
alter table medida_pasteles enable row level security; alter table medida_pasteles force row level security;
alter table medida_pastel_fotos enable row level security; alter table medida_pastel_fotos force row level security;
drop policy if exists lee on medida_pasteles; create policy lee on medida_pasteles for select to tolatino_app using (true); -- lo que se ofrece es público, como el menú
drop policy if exists escribe on medida_pasteles; create policy escribe on medida_pasteles to tolatino_app using (coalesce(business_id = (select acceso_negocio()), false)) with check (coalesce(business_id = (select acceso_negocio()), false));
drop policy if exists lee on medida_pastel_fotos; create policy lee on medida_pastel_fotos for select to tolatino_app using (true);
drop policy if exists escribe on medida_pastel_fotos; create policy escribe on medida_pastel_fotos to tolatino_app
  using (exists (select 1 from medida_pasteles p where p.id = pastel_id and p.business_id = (select acceso_negocio()))) with check (exists (select 1 from medida_pasteles p where p.id = pastel_id and p.business_id = (select acceso_negocio())));
do $$
declare t text; mia text;
begin
  -- El pedido y sus precios: esa persona, ese negocio, el equipo y el sistema.
  foreach t in array array['medidas', 'medida_precios'] loop
    mia := case t when 'medidas' then 'coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false)'
      else 'exists (select 1 from medidas m where m.id = medida_id and (coalesce(m.user_id = (select acceso_usuario()), false) or coalesce(m.business_id = (select acceso_negocio()), false)))' end;
    execute format('alter table %I enable row level security', t); execute format('alter table %I force row level security', t);
    execute format('drop policy if exists acceso on %I', t);
    execute format('create policy acceso on %I to tolatino_app using ((select acceso_ve_todo()) or %s) with check ((select acceso_ve_todo()) or %s)', t, mia, mia);
  end loop;
  -- Lo personal: esa persona y ese negocio. El equipo no.
  foreach t in array array['medida_datos', 'medida_fotos'] loop
    mia := 'coalesce((select acceso_texto()) like ''sistema:%'', false) or exists (select 1 from medidas m where m.id = medida_id and (coalesce(m.user_id = (select acceso_usuario()), false) or coalesce(m.business_id = (select acceso_negocio()), false)))';
    execute format('alter table %I enable row level security', t); execute format('alter table %I force row level security', t);
    execute format('drop policy if exists acceso on %I', t);
    execute 'create policy acceso on ' || quote_ident(t) || ' to tolatino_app using (' || mia || ') with check (' || mia || ')';
  end loop;
end $$;

-- ── Los avisos ── A la persona: con su app y su teléfono. Al negocio: a quien lleva los pedidos. Nunca llevan la idea ni la alergia.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select v.key, t.grp, null, false, 'nunca', true, t.push_private, t.app, t.sms_enlace, t.biz_pref, t.sms_promo, null, t.biz_parte, t.biz_suyo, v.title::jsonb, v.body::jsonb
  from (values
    ('med_precio', 'enc_cx', '{"es":"Ya tienes el precio de tu pastel","en":"The price of your cake is in"}', '{"es":"{negocio}: {monto} para el {dia}. Vale hasta el {hasta}.","en":"{negocio}: {monto} for {dia}. Good until {hasta}."}'),
    ('med_no', 'enc_cx', '{"es":"{negocio} no puede hacer ese pastel","en":"{negocio} can’t make that cake"}', '{"es":"Era para el {dia}. No se te cobró nada. Mira por qué y qué puedes hacer.","en":"It was for {dia}. You weren’t charged. See why and what you can do."}'),
    ('med_sin', 'enc_cx', '{"es":"No te pusieron precio","en":"No price came in"}', '{"es":"{negocio} no contestó a tiempo lo de tu pastel para el {dia}. No se te cobró nada.","en":"{negocio} didn’t reply in time about your cake for {dia}. You weren’t charged."}'),
    ('med_vence', 'enc_cx', '{"es":"El precio de tu pastel se venció","en":"The price of your cake expired"}', '{"es":"{negocio}, para el {dia}. No se te cobró nada y tu idea sigue guardada.","en":"{negocio}, for {dia}. You weren’t charged and your idea is still saved."}'),
    ('med_cerrada', 'enc_cx', '{"es":"Cerramos tu pedido de precio","en":"We closed your price request"}', '{"es":"Tu pastel con {negocio} para el {dia}. Motivo: {motivo}. No se te cobró nada.","en":"Your cake with {negocio} for {dia}. Reason: {motivo}. You weren’t charged."}'),
    ('biz_med_pide', 'biz_enc_req', '{"es":"Te piden precio de un pastel","en":"New cake price request"}', '{"es":"{cliente}: {que} para el {dia}. Contesta antes del {responde}.","en":"{cliente}: {que} for {dia}. Reply before {responde}."}'),
    ('biz_med_cambia', 'biz_enc_req', '{"es":"Cambiaron lo que pidieron","en":"They changed the request"}', '{"es":"{cliente} cambió su pastel para el {dia}. Ponle precio antes del {responde}.","en":"{cliente} changed their cake for {dia}. Set a price before {responde}."}'),
    ('biz_med_pago', 'biz_enc_req', '{"es":"Aprobaron tu precio y pagaron","en":"Your price was approved and paid"}', '{"es":"{cliente}: {que} para el {dia}, {hora}. Pedido #{num}.","en":"{cliente}: {que} for {dia}, {hora}. Order #{num}."}'),
    ('biz_med_vence', 'biz_enc_cx', '{"es":"Se cerró un pedido de precio","en":"A price request closed"}', '{"es":"{cliente}: pastel para el {dia}. Pasó el plazo sin respuesta tuya.","en":"{cliente}: cake for {dia}. The time to reply ran out."}'),
    ('biz_med_cerrada', 'biz_enc_cx', '{"es":"To’Latino cerró un pedido de precio","en":"To’Latino closed a price request"}', '{"es":"Era un pastel para el {dia}. Motivo: {motivo}.","en":"It was a cake for {dia}. Reason: {motivo}."}')
  ) v (key, base, title, body) join notif_templates t on t.key = v.base
on conflict (key) do nothing;

revoke execute on function medida_pagar(uuid, uuid, bigint), medida_precio_vigente(uuid), medidas_del_dia(bigint, date), medida_foto_de(uuid), medida_de(bigint), medida_pagando(bigint), medida_lleno(bigint, date), medida_plazo(text, timestamptz), medida_tope(uuid, uuid), media_foto_puesta(), medidas_antes(), medida_precios_antes(), medida_precios_pone(), medida_fotos_antes(), medida_pasteles_antes(), archivo_se_ve(text, text), operations_fogon_recoge() from public;
grant execute on function medida_pagar(uuid, uuid, bigint), medida_precio_vigente(uuid), medidas_del_dia(bigint, date), medida_foto_de(uuid), medida_de(bigint), medida_pagando(bigint), medida_lleno(bigint, date), medida_plazo(text, timestamptz) to tolatino_app;
select tolatino_privilegios();

-- El tipo de foto nuevo. Al final: el candado de media dura lo mínimo.
alter table media drop constraint if exists media_owner_kind_check;
alter table media add constraint media_owner_kind_check check (owner_kind = any (array['papel', 'video', 'wake', 'category', 'dm', 'chat', 'delivery', 'business', 'logo', 'item', 'member', 'review', 'post', 'event', 'user', 'help', 'support', 'claim', 'appointment',
  'estimate_line', 'request', 'line', 'trip', 'com_post', 'medida'])) not valid; -- más ancha que la de antes: las filas viejas ya la cumplen
commit;
