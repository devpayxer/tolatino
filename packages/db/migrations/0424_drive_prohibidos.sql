-- 0424 · 9dd-4 (BN, BO #10, BP y BQ; plan docs/diseno/plan/doordash-drive.md §5 y §8) · DoorDash Drive: LO QUE NO LLEVA, decidido en la base antes de
-- cotizar. Lo escribe un modelo y lo revisa otro (regla 14). Solo expande: columnas, funciones y disparadores NUEVOS (ninguno de 0421–0433 cambia: esta
-- migración corre antes que 0427/0430 en una base nueva y después en una que ya las tiene, y en los dos órdenes deja lo mismo).
-- (1) items.restricted: el negocio marca un artículo del menú o del mercado con su CLASE de lo que DoorDash no lleva (alcohol, tabaco o vape, receta,
--     cannabis o CBD, armas, peligrosos, tarjetas de regalo de alto valor, animales vivos). null = nada de eso. La marca de edad del mercado (age_min 21:
--     licor, tabaco, vape) ya cuenta sola como alcohol/tabaco: no hace falta marcarla dos veces.
--     BQ (alcohol con licencia, más adelante): DoorDash podrá llevar alcohol solo donde lo apruebe y con ID. HOY la clase alcohol NO va por Drive y no hay
--     interruptor que la encienda; cuando llegue BQ será una migración propia con su guardián (alcoholSoloConLicencia), no un cambio de esta función.
-- (2) drive_city_rules.categories / blocked_subcategories: QUIÉN puede usar Drive en la ciudad, en la MISMA regla versionada de los límites (solo inserción,
--     con quién y su motivo de 3 a 200): las familias del catálogo que pueden (de fábrica Comida y Mercados: BO #10 y §5) y las subcategorías que no aunque
--     su familia pueda (de fábrica licorería, cerveza y vino, tabaquería y vape shop). SIN valor de fábrica en la columna: una inserción que llega sin
--     listas (la app anterior en una vuelta atrás, un SQL suelto) HEREDA las de la versión vigente de esa ciudad (o las de fábrica si no hay ninguna);
--     nunca vuelve a las de fábrica en silencio. Las filas de antes de esta migración quedan sin listas (null) y no cuentan como versión de listas.
--     drive_categorias(ciudad): la lista vigente. drive_categoria_ok(negocio): su familia está en la lista y ninguna de sus subcategorías bloqueada.
--     Las cocinas de casa NO entran aquí (BP): las gobierna «reparto.drive_sin_cocinas_casa» en drive_puede_negocio.
-- (3) drive_prohibido(negocio, subtotal, millas, artículos): LA decisión de lo prohibido, una sola, para el carrito (al pagar) y para el pedido (al
--     despachar): la categoría del negocio, un artículo marcado o de 21+, el valor por encima del máximo de la ciudad (de fábrica $300) y la distancia por
--     encima de la máxima. null = se puede; si no, {motivo, clase, es, en} (es/en: el nombre del artículo). drive_prohibido_op(pedido) la llama con lo
--     del pedido (sus líneas, su subtotal y las millas que guardó al pedir). lib/drive-despacho.ts › driveSePuede la usa (checkout, despacho y panel).
--     Límites NO retroactivos: un pedido que ya pagó el cargo de Drive (tiene operation_drive_splits) se mide con el valor y la distancia de SU regla
--     congelada (limits_rule_id; null = los de fábrica), no con un cambio posterior de la ciudad. La categoría y los artículos marcados sí rigen al momento
--     (seguridad: lo que DoorDash no lleva no se lleva aunque se marcara después).
-- (4) La base lo hace valer: drive_deliveries_prohibidos (antes de insertar un intento: ningún pedido prohibido llega a cotizarse) y
--     business_drive_rules_categoria (un negocio cuya familia no está en la lista de su ciudad no enciende Drive; apagarlo, sí).
-- compatible: columnas nuevas con null, funciones y disparadores nuevos. La app anterior no escribe items.restricted (queda null) y al guardar límites
--     no manda las listas (heredan las vigentes de su ciudad); sus pedidos con Drive de Tiendas dejan de despacharse por DoorDash (vuelven al panel,
--     lo que ya pasa con cualquier «no se puede»).
-- Volver atrás: drop trigger drive_deliveries_prohibidos y business_drive_rules_categoria; las columnas, funciones y el disparador que hereda las listas
--     (drive_city_rules_listas) quedan: la app anterior no las lee y lo que inserte hereda las listas vigentes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) El artículo ════════════════════
alter table items add column if not exists restricted text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'items_restricted_clase') then
    alter table items add constraint items_restricted_clase check (restricted is null or restricted in
      ('alcohol', 'tabaco', 'receta', 'cannabis', 'armas', 'peligrosos', 'tarjetas_regalo', 'animales')) not valid;
  end if;
end $$;
-- Aparte (el patrón de 0195): se añade «not valid» y se valida en su propia sentencia; la columna es nueva (todo null), así que no hay fila que falle.
alter table items validate constraint items_restricted_clase;

-- ════════════════════ (2) Quién puede usar Drive en la ciudad ════════════════════
-- Sin valor de fábrica en la columna (lo pone el disparador, heredando). Las dos listas van juntas: o las dos (versión con listas) o ninguna (fila de antes).
alter table drive_city_rules add column if not exists categories text[];
alter table drive_city_rules add column if not exists blocked_subcategories text[];
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'drive_city_rules_listas') then
    alter table drive_city_rules add constraint drive_city_rules_listas check ((categories is null) = (blocked_subcategories is null)
      and coalesce(cardinality(categories) <= 17 and cardinality(blocked_subcategories) <= 60
      and array_position(categories, null) is null and array_position(blocked_subcategories, null) is null, true));
  end if;
end $$;

-- Las listas que entran son del catálogo: familias que venden con pedido en la app (las demás no tienen nada que entregar) y subcategorías que existen.
-- La que llega sin lista HEREDA la vigente de su ciudad (drive_categorias: la última versión con listas o, sin ninguna, la de fábrica).
create or replace function drive_city_rules_listas() returns trigger language plpgsql as $$
declare v record;
begin
  if new.categories is null or new.blocked_subcategories is null then
    -- El mismo candado que toma nuevosLimitesDrive (lib/drive-dinero.ts): una inserción sin listas no hereda una lista que otro está cambiando a la vez.
    perform pg_advisory_xact_lock(hashtext('drive-limites:' || new.city_id));
    select * into v from drive_categorias(new.city_id);
    new.categories := coalesce(new.categories, v.categorias);
    new.blocked_subcategories := coalesce(new.blocked_subcategories, v.bloqueadas);
  end if;
  new.categories := array(select distinct x from unnest(new.categories) x order by x);
  new.blocked_subcategories := array(select distinct x from unnest(new.blocked_subcategories) x order by x);
  if exists (select 1 from unnest(new.categories) x where not exists (select 1 from categories c where c.id = x and c.allowed_modules ? 'pedidos')) then
    raise exception 'drive: una categoría de la lista no existe o no vende con pedido en la app' using errcode = '23514', hint = 'drive_categorias';
  end if;
  if exists (select 1 from unnest(new.blocked_subcategories) x where not exists (select 1 from subcategories s where s.id = x)) then
    raise exception 'drive: una subcategoría bloqueada no existe' using errcode = '23514', hint = 'drive_categorias';
  end if;
  return new;
end $$;
drop trigger if exists drive_city_rules_listas on drive_city_rules;
create trigger drive_city_rules_listas before insert on drive_city_rules for each row execute function drive_city_rules_listas();

-- La lista vigente de la ciudad (la última versión CON listas: las filas de antes de 0424 no tienen) o, sin ninguna, la de fábrica.
create or replace function drive_categorias(p_city text, out regla_id bigint, out categorias text[], out bloqueadas text[]) language plpgsql stable as $$
begin
  select r.id, r.categories, r.blocked_subcategories into regla_id, categorias, bloqueadas
    from drive_city_rules r where r.city_id = p_city and r.categories is not null order by r.id desc limit 1;
  if regla_id is null then
    categorias := '{NEG-FOOD,NEG-MERC}'; bloqueadas := '{NEG-MERC-21,NEG-MERC-22,NEG-MERC-23,NEG-MERC-24}';
  end if;
end $$;

create or replace function drive_categoria_ok(p_business text) returns boolean language plpgsql stable as $$
declare b businesses; l record;
begin
  select * into b from businesses where id = p_business;
  if b.id is null then return false; end if;
  select * into l from drive_categorias(b.city_id);
  return b.category_id = any (l.categorias) and not (coalesce(b.subcategory_ids, '{}') && l.bloqueadas);
end $$;

-- ════════════════════ (3) LA decisión ════════════════════
-- Orden de los motivos (el primero que se cumple): categoría → artículo marcado → artículo de 21+ → valor → distancia.
-- p_pedido_max / p_millas_max: los límites congelados de un pedido ya cobrado (drive_prohibido_op); null = los vigentes de la ciudad (el carrito).
create or replace function drive_prohibido(p_business text, p_sub integer, p_millas numeric, p_items bigint[], p_pedido_max integer default null,
  p_millas_max integer default null) returns jsonb language plpgsql stable as $$
declare b businesses; l record; i record; vmax integer; mmax integer;
begin
  select * into b from businesses where id = p_business;
  if b.id is null then return jsonb_build_object('motivo', 'categoria', 'clase', null, 'es', null, 'en', null); end if;
  if not drive_categoria_ok(b.id) then return jsonb_build_object('motivo', 'categoria', 'clase', null, 'es', null, 'en', null); end if;
  -- Un artículo marcado (del negocio, aunque ya no esté en su menú: lo que se pidió es lo que va).
  select x.restricted, x.name into i from items x where x.id = any (coalesce(p_items, '{}')) and x.business_id = b.id and x.restricted is not null order by x.id limit 1;
  if found then return jsonb_build_object('motivo', 'articulo', 'clase', i.restricted, 'es', i.name->>'es', 'en', coalesce(nullif(i.name->>'en', ''), i.name->>'es')); end if;
  -- La marca de edad del mercado (21+: licor, tabaco, vape). BQ: hoy NUNCA por Drive.
  select x.name into i from items x where x.id = any (coalesce(p_items, '{}')) and x.business_id = b.id and x.age_min > 0 order by x.id limit 1;
  if found then return jsonb_build_object('motivo', 'articulo', 'clase', 'alcohol', 'es', i.name->>'es', 'en', coalesce(nullif(i.name->>'en', ''), i.name->>'es')); end if;
  select * into l from drive_limites(b.city_id);
  vmax := coalesce(p_pedido_max, l.pedido_max); mmax := coalesce(p_millas_max, l.millas_max);
  if coalesce(p_sub, 0) > vmax then return jsonb_build_object('motivo', 'valor', 'clase', null, 'es', null, 'en', null, 'max', vmax); end if;
  if p_millas is not null and p_millas > mmax then return jsonb_build_object('motivo', 'distancia', 'clase', null, 'es', null, 'en', null, 'max', mmax); end if;
  return null;
end $$;

-- Lo mismo, con lo que guardó el pedido: sus líneas, su subtotal y las millas de su dirección. Si el pedido ya pagó el cargo de Drive (su reparto,
-- 0422), el valor y la distancia se miden con los límites CONGELADOS de ese reparto (limits_rule_id; null = los de fábrica), no con los de hoy.
create or replace function drive_prohibido_op(p_op bigint) returns jsonb language plpgsql stable as $$
declare o operations; sp operation_drive_splits; f record; vmax integer; mmax integer;
begin
  select * into o from operations where id = p_op;
  if o.id is null then return jsonb_build_object('motivo', 'categoria', 'clase', null, 'es', null, 'en', null); end if;
  select * into sp from operation_drive_splits where operation_id = o.id;
  if sp.operation_id is not null then
    if sp.limits_rule_id is not null then
      select r.order_max_cents, r.max_miles into vmax, mmax from drive_city_rules r where r.id = sp.limits_rule_id;
    else
      select * into f from drive_limites(null::text); vmax := f.pedido_max; mmax := f.millas_max;
    end if;
  end if;
  return drive_prohibido(o.business_id, o.subtotal_cents, case when (o.details->'to'->>'mi') ~ '^[0-9]+(\.[0-9]+)?$' then (o.details->'to'->>'mi')::numeric end,
    array(select l.item_id from operation_lines l where l.operation_id = o.id and l.item_id is not null), vmax, mmax);
end $$;

-- ════════════════════ (4) La base lo hace valer ════════════════════
create or replace function drive_deliveries_prohibidos() returns trigger language plpgsql as $$
declare p jsonb;
begin
  p := drive_prohibido_op(new.operation_id);
  if p is not null then
    raise exception 'drive: DoorDash no lleva este pedido (%)', p->>'motivo' using errcode = '23514', hint = 'drive_prohibido';
  end if;
  return new;
end $$;
drop trigger if exists drive_deliveries_prohibidos on drive_deliveries;
create trigger drive_deliveries_prohibidos before insert on drive_deliveries for each row execute function drive_deliveries_prohibidos();

create or replace function business_drive_rules_categoria() returns trigger language plpgsql as $$
begin
  if new.drive_mode <> 'off' and not drive_categoria_ok(new.business_id) then
    raise exception 'drive: en esta ciudad DoorDash no es para esta categoría de negocio' using errcode = '23514', hint = 'drive_categoria_ciudad';
  end if;
  return new;
end $$;
drop trigger if exists business_drive_rules_categoria on business_drive_rules;
create trigger business_drive_rules_categoria before insert on business_drive_rules for each row execute function business_drive_rules_categoria();

select tolatino_privilegios();

commit;
