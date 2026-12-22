-- 0543 · 22 dic (Productos P-2, DB) · Encargos con anticipación y personalización: la base. Plan: docs/diseno/plan/productos-p2.md («Los cambios de la
-- revisión» mandan). El motor es apps/web/lib/encargos.ts.
--   · item_encargo: el producto que se hace por encargo (días de anticipación, cuántos trae el paquete, mínimo en paquetes y hasta 2 campos: texto o foto).
--     Nunca alcohol (disparador, y otra vez al guardar el encargo).
--   · encargo_settings: del negocio: cupo por día (vacío = sin tope), hasta cuántos días adelante (30 de fábrica) y efectivo (apagado de fábrica).
--   · operation_encargos: el encargo de una operación: su fecha local, desde cuándo se prepara, hasta cuándo se cancela solo y la parte que se cobra al
--     aceptar (un dato, hoy siempre 100). modo: recoger o entrega; hoy el motor solo toma recoger (la entrega llega en P-2b sin cambiar la tabla).
--     El cupo lo cierra la base: candado por negocio y día, y se CUENTAN los encargos vivos (no hay contador).
--   · operation_line_encargo: lo que pidió la persona (texto o foto). Datos personales: RLS «encargo» (quien encargó y ese negocio; el equipo de To'Latino
--     no; el sistema sí, para la purga). Con la cuenta borrada espera a que el encargo termine y después se vacía (como la 0493).
--   · Interruptor por ciudad productos.encargos y cuatro valores en Configuración › Negocios.
-- compatible: tablas, funciones, claves y un interruptor nuevos; el disparador de media solo mira la purga de una foto de una línea de encargo. La app
-- anterior no usa nada de esto. No depende de ninguna migración entre la 0519 y la 0539.
-- Idempotente: se puede aplicar dos veces. Nada se borra.
-- Vuelta atrás: apagar productos.encargos y dejar terminar los vivos (la app anterior enseñaría «En cocina» un encargo futuro).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── Los campos de un producto: hasta 2, de texto o foto, con etiqueta ES/EN, si son obligatorios y (texto) su tope de letras ──
create or replace function encargo_campos_ok(p jsonb) returns boolean language sql immutable as $$
  select case when jsonb_typeof(p) is distinct from 'array' then false when jsonb_array_length(p) > 2 then false else
    (select count(*) = count(distinct x->>'k') and coalesce(bool_and(coalesce(
         jsonb_typeof(x) = 'object' and x->>'k' ~ '^[a-z][a-z0-9_]{0,19}$' and x->>'tipo' in ('texto', 'foto') and jsonb_typeof(x->'req') = 'boolean'
         and char_length(btrim(x->>'es')) between 2 and 40 and char_length(btrim(x->>'en')) between 2 and 40
         and case when x->>'tipo' = 'texto' then case when x->>'tope' ~ '^[0-9]{1,3}$' then (x->>'tope')::int between 1 and 200 else false end else not (x ? 'tope') end, false)), true)
       from jsonb_array_elements(p) x) end $$;

create table if not exists item_encargo (
  item_id     bigint primary key references items(id),
  business_id text not null references businesses(id),
  city_id     text not null references cities(id),
  enabled     boolean not null default false,
  lead_days   smallint not null check (lead_days between 1 and 60),
  pack        smallint not null default 1 check (pack in (1, 6, 12, 24)),
  min_packs   smallint not null default 1 check (min_packs between 1 and 20),
  campos      jsonb not null default '[]' constraint item_encargo_campos_ok check (encargo_campos_ok(campos)),
  updated_by  uuid references users(id),
  updated_at  timestamptz not null default now()
);
create index if not exists item_encargo_negocio_idx on item_encargo (business_id) where enabled;

create table if not exists encargo_settings (
  business_id text primary key references businesses(id),
  city_id     text not null references cities(id),
  cap_dia     smallint check (cap_dia between 1 and 500),
  dias_max    smallint not null default 30 check (dias_max between 1 and 60),
  efectivo    boolean not null default false,
  updated_by  uuid references users(id),
  updated_at  timestamptz not null default now()
);

create table if not exists operation_encargos (
  operation_id bigint primary key references operations(id),
  business_id  text not null references businesses(id),
  city_id      text not null references cities(id),
  fecha        date not null,
  prep_from    timestamptz not null,
  cancel_until timestamptz not null,
  modo         text not null default 'pickup' check (modo in ('pickup', 'delivery')),
  cobro_pct    smallint not null default 100 constraint operation_encargos_cobro_completo check (cobro_pct = 100),
  created_at   timestamptz not null default now(),
  constraint operation_encargos_plazo check (cancel_until <= prep_from)
);
create index if not exists operation_encargos_negocio_fecha_idx on operation_encargos (business_id, fecha);
create index if not exists operation_encargos_fecha_idx on operation_encargos (fecha);

create table if not exists operation_line_encargo (
  id           bigint generated always as identity primary key,
  operation_id bigint not null references operations(id),
  line_id      bigint not null references operation_lines(id),
  campo        text not null check (campo ~ '^[a-z][a-z0-9_]{0,19}$'),
  etiqueta     jsonb not null check (etiqueta ? 'es' and etiqueta ? 'en'),
  texto        text check (char_length(texto) between 1 and 200),
  media_id     uuid references media(id),
  created_at   timestamptz not null default now(),
  constraint operation_line_encargo_uno check (num_nonnulls(texto, media_id) <= 1),
  unique (line_id, campo)
);
create index if not exists operation_line_encargo_op_idx on operation_line_encargo (operation_id);
create index if not exists operation_line_encargo_media_idx on operation_line_encargo (media_id) where media_id is not null;

-- La foto de un encargo: el negocio la ve mientras lo hace y hasta 30 días después de terminar. Lo que no es un encargo (la balanza del mercado) sigue igual.
create or replace function encargo_foto_negocio(p_op bigint) returns boolean language sql stable as $$
  select not exists (select 1 from operation_encargos e join operations o on o.id = e.operation_id
                      where e.operation_id = p_op and o.status not in ('pending', 'change_proposed', 'confirmed')
                        and coalesce(o.done_at, o.cancelled_at, o.answered_at, o.respond_by, o.updated_at) <= now() - interval '30 days') $$;

-- ── El producto: su negocio y su ciudad los pone la base; alcohol, nunca ──
create or replace function item_encargo_antes() returns trigger language plpgsql as $$
declare b text; c text; alc boolean;
begin
  select i.business_id, n.city_id, coalesce(i.age_min > 0 or i.alcohol_class is not null or i.restricted = 'alcohol', false) into b, c, alc
    from items i join businesses n on n.id = i.business_id where i.id = new.item_id;
  if alc then raise exception 'encargo: el alcohol nunca es por encargo' using hint = 'encargo_alcohol'; end if;
  new.business_id := b; new.city_id := c;
  return new;
end $$;
drop trigger if exists item_encargo_antes on item_encargo;
create trigger item_encargo_antes before insert or update on item_encargo for each row execute function item_encargo_antes();

-- ── Vivo y cuántos lleva un día ──
create or replace function encargo_vivo(p_op bigint) returns boolean language sql stable as $$
  select exists (select 1 from operation_encargos e join operations o on o.id = e.operation_id where e.operation_id = p_op and o.status in ('pending', 'change_proposed', 'confirmed')) $$;
-- Los que ocupan cupo: los que esperan respuesta a tiempo, los aceptados y los ya entregados de ese día. Se cuentan siempre; nada guarda la cifra.
create or replace function encargos_del_dia(p_negocio text, p_fecha date) returns integer language sql volatile as $$
  select count(*)::int from operation_encargos e join operations o on o.id = e.operation_id
   where e.business_id = p_negocio and e.fecha = p_fecha
     and (o.status in ('change_proposed', 'confirmed', 'done') or o.status = 'pending' and (o.respond_by is null or o.respond_by > clock_timestamp())) $$;
-- El candado del cupo de un negocio y un día, hasta el final de la transacción: quien cuenta después de tomarlo ve lo que el otro acaba de guardar.
create or replace function encargo_candado(p_negocio text, p_fecha date) returns void language sql volatile as $$
  select pg_advisory_xact_lock(hashtextextended('encargo:' || p_negocio || ':' || p_fecha::text, 0)) $$;

create or replace function operation_encargos_antes() returns trigger language plpgsql as $$
declare o operations; tope int;
begin
  if tg_op = 'DELETE' then raise exception 'operation_encargos: nada se borra'; end if;
  if tg_op = 'UPDATE' then
    if (new.operation_id, new.fecha, new.prep_from, new.cancel_until, new.modo, new.cobro_pct) is distinct from (old.operation_id, old.fecha, old.prep_from, old.cancel_until, old.modo, old.cobro_pct) then
      raise exception 'operation_encargos: la fecha, el modo y los plazos del encargo no cambian';
    end if;
    return new;
  end if;
  select * into o from operations where id = new.operation_id;
  if o.id is null or o.business_id is null then raise exception 'operation_encargos: el encargo es de una operación de un negocio' using hint = 'encargo_forma'; end if;
  if new.modo is distinct from coalesce(o.mode, 'pickup') then raise exception 'operation_encargos: el modo del encargo es el de su operación' using hint = 'encargo_forma'; end if;
  if o.alcohol then raise exception 'encargo: el alcohol nunca es por encargo' using hint = 'encargo_alcohol'; end if;
  new.business_id := o.business_id; new.city_id := o.city_id;
  perform encargo_candado(new.business_id, new.fecha);
  select s.cap_dia into tope from encargo_settings s where s.business_id = new.business_id;
  if tope is not null and encargos_del_dia(new.business_id, new.fecha) >= tope then
    raise exception 'operation_encargos: ese día ya no tiene cupo' using hint = 'encargo_lleno';
  end if;
  return new;
end $$;
drop trigger if exists operation_encargos_antes on operation_encargos;
create trigger operation_encargos_antes before insert or update or delete on operation_encargos for each row execute function operation_encargos_antes();

-- ── Lo personalizado: se escribe una vez, es de su línea, y la foto es de quien encarga ──
create or replace function operation_line_encargo_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'encargo: lo pedido no se borra (la purga lo vacía)'; end if;
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'texto' - 'media_id') <> (to_jsonb(old) - 'texto' - 'media_id') or new.texto is not null or new.media_id is not null then
      raise exception 'encargo: lo que se pidió no se edita; solo se vacía';
    end if;
    -- Cuenta borrada con el encargo vivo: el negocio lo está haciendo. La fila espera, la purga queda incompleta y el barrido la repite (como la 0493).
    if current_setting('tl.purga', true) = 'si' and encargo_vivo(old.operation_id) then return null; end if;
    return new;
  end if;
  if num_nonnulls(new.texto, new.media_id) <> 1 then raise exception 'encargo: un campo lleva su texto o su foto'; end if;
  if not exists (select 1 from operation_lines l join operation_encargos e on e.operation_id = l.operation_id where l.id = new.line_id and l.operation_id = new.operation_id) then
    raise exception 'encargo: la línea no es de ese encargo';
  end if;
  if new.media_id is not null and not exists (select 1 from media m join operations o on o.id = new.operation_id
       where m.id = new.media_id and m.private and m.purged_at is null and m.status = 'visible' and m.uploaded_by = o.user_id) then
    raise exception 'encargo: la foto no es de quien encarga' using hint = 'encargo_foto';
  end if;
  return new;
end $$;
drop trigger if exists operation_line_encargo_antes on operation_line_encargo;
create trigger operation_line_encargo_antes before insert or update or delete on operation_line_encargo for each row execute function operation_line_encargo_antes();

-- La foto de una línea de un encargo vivo también espera a que termine (la purga la vuelve a intentar).
create or replace function media_encargo_purga() returns trigger language plpgsql as $$
begin
  if current_setting('tl.purga', true) = 'si' and exists (select 1 from operation_line_encargo_fotos_vivas(old.id)) then return null; end if;
  return new;
end $$;
create or replace function operation_line_encargo_fotos_vivas(p_media uuid) returns setof bigint language sql stable security definer set search_path = public, pg_temp as $$
  select x.operation_id from operation_line_encargo x where x.media_id = p_media and encargo_vivo(x.operation_id) $$;
revoke execute on function operation_line_encargo_fotos_vivas(uuid) from public;
grant execute on function operation_line_encargo_fotos_vivas(uuid) to tolatino_app;
drop trigger if exists media_encargo_purga on media;
create trigger media_encargo_purga before update on media for each row
  when (old.owner_kind = 'line' and old.purged_at is null and new.purged_at is not null) execute function media_encargo_purga();

-- ── Quién ve lo personalizado: quien encargó y ese negocio. El equipo de To'Latino no (la política no lo nombra); el sistema sí (la purga). ──
alter table operation_line_encargo enable row level security;
alter table operation_line_encargo force row level security;
drop policy if exists acceso on operation_line_encargo;
create policy acceso on operation_line_encargo to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from operations o where o.id = operation_line_encargo.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false))))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from operations o where o.id = operation_line_encargo.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false))));

-- ── Interruptor y valores ──
insert into feature_flags (key, enabled, scopable, note) values
  ('productos.encargos', legal_entorno() = 'pruebas', true, 'P-2 · Encargos con fecha (pasteles, tamales, grabados): se retiene al enviar y se cobra todo cuando el negocio acepta. Por ciudad. Apagarlo solo deja de ofrecerlo; los encargos vivos siguen su curso.')
on conflict (key) do nothing;

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('encargo_anticipacion_min', 1, 60, 1, '{"es":"días","en":"days"}', 'negocios', '{"es":"Encargos · anticipación mínima","en":"Special orders · minimum notice"}',
    '{"es":"Lo menos que un negocio puede pedir de anticipación en un producto por encargo.","en":"The least notice a business can require for a made-to-order product."}', 60),
  ('encargo_anticipacion_max', 1, 60, 60, '{"es":"días","en":"days"}', 'negocios', '{"es":"Encargos · anticipación máxima","en":"Special orders · maximum notice"}',
    '{"es":"Lo más que un negocio puede pedir de anticipación en un producto por encargo.","en":"The most notice a business can require for a made-to-order product."}', 61),
  ('encargo_dias_max', 1, 60, 60, '{"es":"días","en":"days"}', 'negocios', '{"es":"Encargos · hasta cuántos días adelante","en":"Special orders · how many days ahead"}',
    '{"es":"El techo para todos los negocios. Cada negocio elige el suyo (30 de fábrica) sin pasar de este. El dinero se cobra al aceptar: mientras más lejos la fecha, más tiempo cobrado sin entregar.","en":"The ceiling for every business. Each business sets its own (30 by default) up to this one. Money is charged on acceptance: the further the date, the longer it is charged before pickup."}', 62),
  ('encargo_responder_h', 1, 24, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Encargos · horas para contestar","en":"Special orders · hours to answer"}',
    '{"es":"Lo que tiene el negocio para aceptar un encargo. Si no contesta, vence y se suelta la tarjeta. Nunca más de 24: la retención de la tarjeta dura pocos días.","en":"How long the business has to accept. With no answer it expires and the card hold is released. Never over 24: a card hold only lasts a few days."}', 63)
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
