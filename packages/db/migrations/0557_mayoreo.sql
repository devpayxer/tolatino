-- 0557 · 22 dic (Productos P-3, pieza 1) · Mayoreo (NEG-MERC-17): la base. Plan: docs/diseno/plan/productos-p3.md («Los cambios de la revisión» mandan).
--   · item_mayoreo: la caja de un producto (empaque, cuántas trae y de qué, si se venden sueltas, mínimo y hasta 4 escalones que solo bajan de precio).
--     Nunca alcohol, tabaco ni otro artículo restringido; ni por peso; ni con «cantidad por día» (solo existencias fijas).
--   · mayoreo_settings: del negocio: encendido, mínimo del pedido en dinero, quién compra y cómo se paga.
--   · operations.mayoreo (falso de fábrica) y operations.mayoreo_bp: la marca y la comisión, congeladas al crear el pedido. La comisión la dice un solo sitio,
--     mayoreo_comision_bp(negocio): mayorista confirmado por el equipo, la clase nueva «mayor» de fee_rules (nace en 5 %); sin confirmar, la que pagan sus
--     pedidos de Mercados hoy (la de Márgenes de su ciudad o, sin ella, la clase «merc»).
--   · mayorista_confirmaciones: quién confirmó o quitó, cuándo y por qué. Solo inserción. Si el negocio deja de ser mayorista, la base anota que ya no vale.
--     Con la marca la base rechaza repartidor, oferta y DoorDash, y no deja salir ni terminar un pedido con tarjeta que no esté cobrado. Sin la marca, rechaza
--     las cajas: con la app anterior o el interruptor apagado una caja no se vende como artículo suelto.
--   · operation_line_mayoreo: la copia de la caja en la línea (para la factura), lo que el mayorista propuso bajar y lo que faltó después de aceptar.
--     Una línea de mayoreo solo baja (cantidad y total) y solo mientras el pedido espera respuesta; el precio visto no cambia nunca.
--   · compradores: los datos del negocio de quien compra (solo suyos). operation_comprador: su copia en el pedido, para la factura (esa persona y ese
--     negocio; el equipo no). Con la cuenta borrada, el perfil se borra y la copia se vacía al terminar el pedido.
--   · operation_encargos.mayoreo: el pedido de mayoreo usa el motor de los encargos con fecha (cobrar al aceptar, cancelar, devolver, barridos).
--   · Interruptor por ciudad mercados.mayoreo, cuatro valores en Configuración › Negocios y los avisos (siempre con el día).
-- compatible: columnas con valor de fábrica, tablas, funciones y disparadores nuevos que solo miran lo marcado. El disparador de la entrega de los encargos
--   (0552) se vuelve a crear igual salvo que deja pasar los de mayoreo, que tienen el suyo. La app anterior no usa nada de esto.
-- Vuelta atrás: apagar mercados.mayoreo y terminar o cancelar los pedidos vivos con operations.mayoreo ANTES de volver.
-- Idempotente: se puede aplicar dos veces. Nada se borra.
begin;
-- Lo que ya usa la app se toma al empezar y en su orden: operations, lo que cuelga de ella y lo demás (leer sigue). El plazo es corto, menor que el de un choque de candados: si algo está
-- ocupado cede la migración, sin aplicar nada, y migrar.sh la repite.
set local lock_timeout = '900ms';
set local statement_timeout = '1min';

lock table operations, operation_encargos, operation_lines, delivery_offers, drive_deliveries, operation_drive_splits, fee_rules, items, businesses in share row exclusive mode;

-- ── Los escalones: [{"n": 5, "c": 1700}, …] = desde 5 cajas, $17. Hasta 4; más cajas, siempre menos precio ──
create or replace function mayoreo_escalones_ok(p jsonb) returns boolean language sql immutable as $$
  select case when jsonb_typeof(p) is distinct from 'array' then false when jsonb_array_length(p) > 4 then false else
    coalesce((select bool_and(coalesce(case when jsonb_typeof(x) = 'object' and x->>'n' ~ '^[0-9]{1,2}$' and x->>'c' ~ '^[0-9]{1,8}$'
                then (x->>'n')::int between 2 and 99 and (x->>'c')::int between 1 and 10000000 else false end, false))
              from jsonb_array_elements(p) x), true) end $$;
create or replace function mayoreo_escalones_orden(p jsonb) returns boolean language sql immutable as $$
  select case when not mayoreo_escalones_ok(p) then false else
    not exists (select 1 from (select (x->>'n')::int as n, (x->>'c')::int as c, lag((x->>'n')::int) over (order by i) as n0, lag((x->>'c')::int) over (order by i) as c0
                                 from jsonb_array_elements(p) with ordinality t(x, i)) z where z.n0 >= z.n or z.c0 <= z.c) end $$;

create table if not exists item_mayoreo (
  item_id     bigint primary key references items(id),
  business_id text not null references businesses(id),
  city_id     text not null references cities(id),
  enabled     boolean not null default false,
  empaque     text not null check (empaque in ('caja', 'saco', 'bulto', 'cubeta', 'paleta')),
  trae        numeric(8,2) not null check (trae > 0 and trae <= 99999),
  unidad      jsonb not null check (char_length(btrim(unidad->>'es')) between 1 and 24 and char_length(btrim(unidad->>'en')) between 1 and 24),
  sueltas     boolean not null default false,
  min_cajas   smallint not null default 1 check (min_cajas between 1 and 99),
  escalones   jsonb not null default '[]' constraint item_mayoreo_escalones check (mayoreo_escalones_orden(escalones)),
  updated_by  uuid references users(id),
  updated_at  timestamptz not null default now()
);
create index if not exists item_mayoreo_negocio_idx on item_mayoreo (business_id) where enabled;

create table if not exists mayoreo_settings (
  business_id    text primary key references businesses(id),
  city_id        text not null references cities(id),
  enabled        boolean not null default false,
  min_cents      integer not null default 0 check (min_cents between 0 and 1000000),
  solo_negocios  boolean not null default false,
  paga_app       boolean not null default true,
  local_efectivo boolean not null default true,
  local_tarjeta  boolean not null default false,
  updated_by     uuid references users(id),
  updated_at     timestamptz not null default now(),
  constraint mayoreo_settings_alguna_forma check (paga_app or local_efectivo or local_tarjeta)
);

create or replace function es_mayorista(p_negocio text) returns boolean language sql stable as $$
  select exists (select 1 from businesses b where b.id = p_negocio and b.category_id = 'NEG-MERC' and 'NEG-MERC-17' = any(b.subcategory_ids)) $$;

create or replace function item_mayoreo_antes() returns trigger language plpgsql as $$
declare i record;
begin
  select x.business_id, n.city_id, x.price_cents, x.shop_kind, x.stock_mode, (x.age_min > 0 or x.alcohol_class is not null or x.restricted is not null) as rest into i
    from items x join businesses n on n.id = x.business_id where x.id = new.item_id;
  new.business_id := i.business_id; new.city_id := i.city_id;
  if not new.enabled then return new; end if;
  if not es_mayorista(i.business_id) then raise exception 'mayoreo: solo un mayorista vende por caja' using errcode = '23514', hint = 'mayoreo_negocio'; end if;
  if i.rest then raise exception 'mayoreo: un artículo restringido no va al por mayor' using errcode = '23514', hint = 'mayoreo_restringido'; end if;
  if coalesce(i.shop_kind, 'unid') in ('peso', 'talla', 'plan', 'serv') then raise exception 'mayoreo: la caja tiene un precio fijo' using errcode = '23514', hint = 'mayoreo_peso'; end if;
  if i.stock_mode = 'day' then raise exception 'mayoreo: solo existencias fijas' using errcode = '23514', hint = 'mayoreo_dia'; end if;
  if not mayoreo_escalones_orden(new.escalones) then return new; end if; -- mal escritos: los rechaza item_mayoreo_escalones
  if i.price_cents <= 0 or coalesce((new.escalones->0->>'c')::int >= i.price_cents, false) then raise exception 'mayoreo: el escalón cuesta menos que la caja' using errcode = '23514', hint = 'mayoreo_escalon'; end if;
  if coalesce((new.escalones->0->>'n')::int <= new.min_cajas, false) then raise exception 'mayoreo: el primer escalón va por encima del mínimo' using errcode = '23514', hint = 'mayoreo_escalon_min'; end if;
  return new;
end $$;
drop trigger if exists item_mayoreo_antes on item_mayoreo;
create trigger item_mayoreo_antes before insert or update on item_mayoreo for each row execute function item_mayoreo_antes();

create or replace function mayoreo_settings_antes() returns trigger language plpgsql as $$
begin
  select b.city_id into new.city_id from businesses b where b.id = new.business_id;
  if new.enabled and not es_mayorista(new.business_id) then raise exception 'mayoreo: solo un mayorista vende al por mayor' using errcode = '23514', hint = 'mayoreo_negocio'; end if;
  return new;
end $$;
drop trigger if exists mayoreo_settings_antes on mayoreo_settings;
create trigger mayoreo_settings_antes before insert or update on mayoreo_settings for each row execute function mayoreo_settings_antes();

-- ── Mayorista confirmado: lo dice el equipo, con su motivo; solo inserción, manda la última fila ──
create table if not exists mayorista_confirmaciones (
  id          bigint generated always as identity primary key,
  business_id text not null references businesses(id),
  city_id     text not null references cities(id),
  confirmado  boolean not null,
  staff_id    uuid references users(id), -- vacío: la quitó la base, porque el negocio dejó de ser mayorista
  motivo      text not null check (char_length(btrim(motivo)) between 3 and 300),
  created_at  timestamptz not null default now(),
  constraint mayorista_confirmaciones_quien check (staff_id is not null or not confirmado)
);
create index if not exists mayorista_confirmaciones_negocio_idx on mayorista_confirmaciones (business_id, id desc);
-- confirmado · quitada (la quitó el equipo) · pendiente (nunca, o dejó de ser mayorista y volvió) · null: no es mayorista.
create or replace function mayorista_estado(p_negocio text) returns text language sql stable as $$
  select case when u.confirmado then 'confirmado' when u.staff_id is not null then 'quitada' else 'pendiente' end
    from (select 1) z left join lateral (select c.confirmado, c.staff_id from mayorista_confirmaciones c where c.business_id = p_negocio order by c.id desc limit 1) u on true
   where es_mayorista(p_negocio) $$;
create or replace function mayorista_confirmaciones_antes() returns trigger language plpgsql as $$
begin
  select b.city_id into new.city_id from businesses b where b.id = new.business_id for no key update; -- de una en una, y nunca a la vez que un cambio de categoría
  new.created_at := clock_timestamp();
  if new.confirmado = coalesce((select c.confirmado from mayorista_confirmaciones c where c.business_id = new.business_id order by c.id desc limit 1), false) then
    raise exception 'mayoreo: la confirmación ya estaba así' using errcode = '23514', hint = 'mayorista_igual';
  end if;
  if new.confirmado and not es_mayorista(new.business_id) then raise exception 'mayoreo: el negocio no es mayorista' using errcode = '23514', hint = 'mayoreo_negocio'; end if;
  if new.staff_id is not null and (es_su_negocio(new.staff_id, array[new.business_id]) or not exists (select 1 from staff_members s where s.user_id = new.staff_id and s.status = 'active')) then
    raise exception 'mayoreo: confirma o quita alguien del equipo, nunca en su propio negocio' using errcode = '23514', hint = 'mayorista_quien';
  end if;
  return new;
end $$;
drop trigger if exists mayorista_confirmaciones_antes on mayorista_confirmaciones;
create trigger mayorista_confirmaciones_antes before insert on mayorista_confirmaciones for each row execute function mayorista_confirmaciones_antes();
drop trigger if exists mayorista_confirmaciones_inmutable on mayorista_confirmaciones;
create trigger mayorista_confirmaciones_inmutable before update or delete on mayorista_confirmaciones for each row execute function reparto_solo_insercion();
drop trigger if exists mayorista_confirmaciones_sin_truncate on mayorista_confirmaciones;
create trigger mayorista_confirmaciones_sin_truncate before truncate on mayorista_confirmaciones for each statement execute function reparto_solo_insercion();
create or replace function businesses_deja_mayorista() returns trigger language plpgsql as $$
begin
  if not es_mayorista(new.id) and (select c.confirmado from mayorista_confirmaciones c where c.business_id = new.id order by c.id desc limit 1) then
    insert into mayorista_confirmaciones (business_id, city_id, confirmado, motivo) values (new.id, new.city_id, false, 'El negocio dejó la categoría Mayorista');
  end if;
  return null;
end $$;
drop trigger if exists businesses_deja_mayorista on businesses;
create trigger businesses_deja_mayorista after update of category_id, subcategory_ids on businesses for each row
  when ((old.category_id, old.subcategory_ids) is distinct from (new.category_id, new.subcategory_ids)) execute function businesses_deja_mayorista();

-- ── La comisión del pedido al por mayor. Se cambia en Planes y no toca lo ya pedido ──
alter table fee_rules drop constraint if exists fee_rules_kind_check;
alter table fee_rules add constraint fee_rules_kind_check check (kind = any (array['ped', 'cita', 'bol', 'apt', 'rsv', 'plan', 'renta', 'merc', 'fiesta', 'viaje', 'noche', 'insc', 'evp', 'mayor']));
insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, reason)
select 'mayor', 500, 0, '2026-01-01', 'Comisión inicial del pedido al por mayor de un mayorista confirmado (Super Admin › Planes)'
 where not exists (select 1 from fee_rules where kind = 'mayor');
-- Las dos son solo porcentaje: el pedido congela una tasa. Un monto fijo aquí necesita antes su propia columna congelada en el pedido.
alter table fee_rules drop constraint if exists fee_rules_mayoreo_sin_fijo;
alter table fee_rules add constraint fee_rules_mayoreo_sin_fijo check (kind not in ('merc', 'mayor') or fixed_cents = 0) not valid; -- rige para lo que se escriba desde ahora; una fila de antes no detiene la migración
-- Lo que paga con la confirmación y lo que paga sin ella (las pantallas dicen las dos). Confirmado nunca paga más: la menor de las dos.
create or replace function mayoreo_comision_de(p_negocio text, p_confirmado boolean) returns integer language sql stable as $$
  select case when p_confirmado then least(d.mayor, d.merc) else d.merc end from (
    select (select f.rate_bp from fee_rules f where f.kind = 'mayor' and f.effective_from <= now() order by f.effective_from desc, f.id desc limit 1) as mayor,
           coalesce((select m.comision_bp from margen_vigente(b.city_id) m),
                    (select f.rate_bp from fee_rules f where f.kind = 'merc' and f.effective_from <= now() order by f.effective_from desc, f.id desc limit 1)) as merc
      from businesses b where b.id = p_negocio) d $$;
-- LA comisión de un pedido al por mayor de ese negocio hecho ahora.
create or replace function mayoreo_comision_bp(p_negocio text) returns integer language sql stable as $$
  select mayoreo_comision_de(p_negocio, coalesce(mayorista_estado(p_negocio) = 'confirmado', false)) $$;

-- ── La marca y la comisión del pedido (las columnas, al final: operations es una tabla grande y su candado se toma lo último) ──
-- Con tarjeta: cobrado y sin nada retenido. Pagando en el local, siempre.
create or replace function mayoreo_puede_salir(p_op bigint) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  return (select o.pay_mode = 'local' or (exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded', 'refunded'))
                                  and not exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status = 'held'))
    from operations o where o.id = p_op and o.mayoreo);
end $$;
revoke execute on function mayoreo_puede_salir(bigint) from public;
grant execute on function mayoreo_puede_salir(bigint) to tolatino_app;

create or replace function operations_mayoreo_antes() returns trigger language plpgsql as $$
begin
  if not new.mayoreo and (tg_op = 'INSERT' or not old.mayoreo) then return new; end if; -- un pedido del mercado de siempre
  if tg_op = 'INSERT' then
    if not es_mayorista(new.business_id) then raise exception 'mayoreo: el negocio no es mayorista' using errcode = '23514', hint = 'mayoreo_negocio'; end if;
    if new.mayoreo_bp is distinct from mayoreo_comision_bp(new.business_id) then raise exception 'mayoreo: la comisión es la que rige al pedir' using errcode = '23514', hint = 'mayoreo_comision'; end if;
    if new.pay_mode not in ('app', 'local') or (new.mode = 'delivery' and new.pay_mode <> 'app') then raise exception 'mayoreo: con entrega se paga con tarjeta' using errcode = '23514', hint = 'mayoreo_pago'; end if;
    if new.pay_mode = 'app' and new.total_cents > cfg_int('mayoreo_tope_cents') then raise exception 'mayoreo: pasa del tope con tarjeta' using errcode = '23514', hint = 'mayoreo_tope'; end if;
    if new.status <> 'pending' or new.respond_by is null or new.respond_by > now() + interval '24 hours' then raise exception 'mayoreo: nace esperando respuesta, con su plazo' using errcode = '23514', hint = 'mayoreo_plazo'; end if;
    return new;
  end if;
  if (new.mayoreo, new.mayoreo_bp, new.mode, new.pay_mode, new.delivery_cents, new.service_fee_cents, new.small_order_fee_cents, new.subtotal_cents, new.tax_cents, new.total_cents)
     is distinct from (old.mayoreo, old.mayoreo_bp, old.mode, old.pay_mode, old.delivery_cents, old.service_fee_cents, old.small_order_fee_cents, old.subtotal_cents, old.tax_cents, old.total_cents) then
    raise exception 'mayoreo: la marca, la comisión, la forma y las cuentas del pedido no cambian' using errcode = '23514', hint = 'mayoreo_fijo';
  end if;
  if new.driver_id is not null then raise exception 'mayoreo: lo lleva el mayorista, nunca un repartidor' using errcode = '23514', hint = 'mayoreo_reparto'; end if;
  if coalesce((new.details->>'est_cents')::int, 0) > coalesce((old.details->>'est_cents')::int, old.total_cents)
     or (old.status <> 'pending' and new.details->>'est_cents' is distinct from old.details->>'est_cents') then
    raise exception 'mayoreo: el total solo baja, y solo mientras espera respuesta' using errcode = '23514', hint = 'mayoreo_sube';
  end if;
  if (new.stage = 'on_the_way' and old.stage is distinct from 'on_the_way' or new.status = 'done' and old.status is distinct from 'done') and not mayoreo_puede_salir(new.id) then
    raise exception 'mayoreo: el cobro sigue pendiente' using errcode = '23514', hint = 'mayoreo_cobro';
  end if;
  return new;
end $$;
drop trigger if exists operations_mayoreo_nuevo on operations;
create trigger operations_mayoreo_nuevo before insert on operations for each row when (new.kind = 'market_order') execute function operations_mayoreo_antes();
drop trigger if exists operations_mayoreo_cambio on operations;
create trigger operations_mayoreo_cambio before update on operations for each row when (old.kind = 'market_order' or new.kind = 'market_order') execute function operations_mayoreo_antes();

-- ── Las líneas: la caja solo en un pedido de mayoreo; en él, solo cajas y nada restringido. Después, solo bajan ──
create or replace function operation_lines_mayoreo() returns trigger language plpgsql as $$
declare o record; caja boolean; rest boolean;
begin
  select x.mayoreo, x.status into o from operations x where x.id = new.operation_id;
  if tg_op = 'INSERT' then
    caja := new.item_id is not null and exists (select 1 from item_mayoreo m where m.item_id = new.item_id and m.enabled);
    if not o.mayoreo then
      if caja then raise exception 'mayoreo: una caja solo va en un pedido al por mayor' using errcode = '23514', hint = 'mayoreo_aparte'; end if;
      return new;
    end if;
    if not caja then raise exception 'mayoreo: ese artículo no se vende por caja' using errcode = '23514', hint = 'mayoreo_no_es_caja'; end if;
    select (i.age_min > 0 or i.alcohol_class is not null or i.restricted is not null) into rest from items i where i.id = new.item_id;
    if rest then raise exception 'mayoreo: un artículo restringido no va al por mayor' using errcode = '23514', hint = 'mayoreo_restringido'; end if;
    if new.weight_est is not null or new.line_total_cents <> new.unit_price_cents * new.qty then raise exception 'mayoreo: el total de la línea es su precio por sus cajas' using errcode = '23514', hint = 'mayoreo_linea'; end if;
    return new;
  end if;
  if not o.mayoreo then return new; end if;
  if (new.operation_id, new.item_id, new.unit_price_cents, new.tax_pct, new.weight_est, new.weight_final) is distinct from (old.operation_id, old.item_id, old.unit_price_cents, old.tax_pct, old.weight_est, old.weight_final)
     or new.qty > old.qty or new.line_total_cents <> new.unit_price_cents * new.qty or (new.status <> old.status and (old.status <> 'ok' or new.status <> 'out')) then
    raise exception 'mayoreo: una línea solo baja de cantidad, con el precio que vio la persona' using errcode = '23514', hint = 'mayoreo_sube';
  end if;
  if (new.qty, new.status) is distinct from (old.qty, old.status) and o.status <> 'pending' then
    raise exception 'mayoreo: después de aceptar las líneas no cambian' using errcode = '23514', hint = 'mayoreo_aceptado';
  end if;
  return new;
end $$;
drop trigger if exists operation_lines_mayoreo on operation_lines;
create trigger operation_lines_mayoreo before insert or update of operation_id, item_id, qty, unit_price_cents, line_total_cents, tax_pct, weight_est, weight_final, status on operation_lines
  for each row execute function operation_lines_mayoreo();

create table if not exists operation_line_mayoreo (
  line_id      bigint primary key references operation_lines(id),
  operation_id bigint not null references operations(id),
  empaque      text not null,
  trae         numeric(8,2) not null,
  unidad       jsonb not null,
  lista_cents  integer not null check (lista_cents > 0),
  escalon      smallint,
  q_pedida     smallint not null check (q_pedida between 1 and 99),
  q_propuesta  smallint,
  q_falta      smallint not null default 0,
  created_at   timestamptz not null default now(),
  constraint operation_line_mayoreo_cuentas check ((q_propuesta is null or q_propuesta between 0 and q_pedida) and q_falta between 0 and coalesce(q_propuesta, q_pedida))
);
create index if not exists operation_line_mayoreo_op_idx on operation_line_mayoreo (operation_id);
create or replace function operation_line_mayoreo_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'operation_line_mayoreo: nada se borra'; end if;
  if (to_jsonb(new) - 'q_propuesta' - 'q_falta') <> (to_jsonb(old) - 'q_propuesta' - 'q_falta') or (old.q_propuesta is not null and new.q_propuesta is distinct from old.q_propuesta)
     or (new.q_falta <> old.q_falta and old.q_falta <> 0) then
    raise exception 'mayoreo: la copia de la caja no cambia; lo propuesto y lo que faltó se anotan una vez' using errcode = '23514', hint = 'mayoreo_fijo';
  end if;
  return new;
end $$;
drop trigger if exists operation_line_mayoreo_antes on operation_line_mayoreo;
create trigger operation_line_mayoreo_antes before update or delete on operation_line_mayoreo for each row execute function operation_line_mayoreo_antes();

-- ── Lo que se debe ahora: las cajas que quedan (menos lo que faltó) con su impuesto por línea, el envío y los cargos. Si faltó todo, nada. La MISMA cuenta que
--    la vista del pedido (lib/mayoreo.ts); la leen todas las listas: panel, cliente, Super Admin y exportaciones ──
-- DF · Los cargos sobre lo que de verdad se recibe, en Mercados (el pedido de siempre, lib/mercado.ts › totales, y el de mayoreo): el MENOR entre el que la persona
-- vio al pedir y LA cuenta (0415 › margen_cargos) con la regla que ese pedido congeló, leída por su número (null = la de fábrica). Nunca suben; sin nada recibido, 0.
create or replace function cargos_de_lo_recibido(p_regla bigint, p_vio_servicio integer, p_vio_pequeno integer, p_recibido integer, out servicio integer, out pequeno integer) language sql stable as $$
  select least(p_vio_servicio, k.servicio), least(p_vio_pequeno, k.pequeno)
    from (select r.service_bp as bp, r.service_min_cents as mn, r.service_max_cents as mx, r.small_under_cents as bajo, r.small_fee_cents as peq from margin_rules r where r.id = p_regla
          union all select f.servicio_bp, f.servicio_min, f.servicio_max, f.pequeno_bajo, f.pequeno_cargo from margen_vigente(null) f where p_regla is null) v
         cross join lateral margen_cargos(v.bp, v.mn, v.mx, v.bajo, v.peq, p_recibido, true) k $$;
-- Leen operations.mayoreo, que se crea al final (la tabla grande va lo último): la base no las revisa al crearlas, sí al usarlas.
set local check_function_bodies = off;
-- Los cargos que se deben ahora: EL punto donde se dicen (mayoreo_cuenta y la vista del pedido los toman de aquí). operations guarda los que la persona vio al pedir; aquí,
-- sobre las cajas del pedido (las que quedaron si aceptó menos). Lo que faltó después de cobrar (q_falta) no los mueve.
create or replace function mayoreo_cargos(p_op bigint, out servicio integer, out pequeno integer) language sql stable as $$
  select k.servicio, k.pequeno from operations o
         cross join lateral (select coalesce(sum(l.unit_price_cents * l.qty), 0)::int as sub from operation_lines l where l.operation_id = o.id and l.status = 'ok') z
         cross join lateral cargos_de_lo_recibido(o.margin_rule_id, o.service_fee_cents, o.small_order_fee_cents, z.sub) k where o.id = p_op and o.mayoreo $$;
create or replace function mayoreo_cuenta(p_op bigint, out sub integer, out tax integer, out envio integer, out cargos integer, out total integer) language sql stable as $$
  select z.sub, z.tax, case when z.sub > 0 then z.envio else 0 end, case when z.sub > 0 then z.cargos else 0 end, case when z.sub > 0 then z.sub + z.tax + z.envio + z.cargos else 0 end
    from (select coalesce(sum(l.unit_price_cents * (l.qty - m.q_falta)), 0)::int as sub, coalesce(sum(round(l.unit_price_cents * (l.qty - m.q_falta) * l.tax_pct / 100)), 0)::int as tax,
                 max(o.delivery_cents)::int as envio, max(g.servicio + g.pequeno)::int as cargos
            from operations o cross join lateral mayoreo_cargos(o.id) g join operation_lines l on l.operation_id = o.id and l.status = 'ok' join operation_line_mayoreo m on m.line_id = l.id where o.id = p_op and o.mayoreo) z $$;
create or replace function mayoreo_debe(p_op bigint) returns integer language sql stable as $$ select total from mayoreo_cuenta(p_op) $$;
set local check_function_bodies = on;

-- ── Nunca a repartidores ni a DoorDash ──
create or replace function mayoreo_sin_reparto() returns trigger language plpgsql as $$
begin
  if exists (select 1 from operations o where o.id = new.operation_id and o.mayoreo) then raise exception 'mayoreo: lo lleva el mayorista, nunca un repartidor' using errcode = '23514', hint = 'mayoreo_reparto'; end if;
  return new;
end $$;
drop trigger if exists delivery_offers_sin_mayoreo on delivery_offers;
create trigger delivery_offers_sin_mayoreo before insert on delivery_offers for each row execute function mayoreo_sin_reparto();
drop trigger if exists drive_deliveries_sin_mayoreo on drive_deliveries;
create trigger drive_deliveries_sin_mayoreo before insert on drive_deliveries for each row execute function mayoreo_sin_reparto();
drop trigger if exists operation_drive_splits_sin_mayoreo on operation_drive_splits;
create trigger operation_drive_splits_sin_mayoreo before insert on operation_drive_splits for each row execute function mayoreo_sin_reparto();

-- ── El motor de los encargos con fecha, también para mayoreo ──
alter table operation_encargos add column if not exists mayoreo boolean not null default false;
create or replace function operation_encargos_mayoreo() returns trigger language plpgsql as $$
declare o record;
begin
  select x.mayoreo, x.pay_mode, x.details->'to'->>'street' as calle into o from operations x where x.id = new.operation_id;
  if new.mayoreo is distinct from o.mayoreo then raise exception 'operation_encargos: la marca de mayoreo es la de su operación' using hint = 'encargo_forma'; end if;
  if tg_op = 'INSERT' and new.mayoreo and new.modo = 'delivery' and (o.pay_mode <> 'app' or coalesce(o.calle, '') = '') then
    raise exception 'operation_encargos: un pedido de mayoreo con entrega va con tarjeta y con su dirección' using hint = 'encargo_entrega';
  end if;
  return new;
end $$;
drop trigger if exists operation_encargos_mayoreo on operation_encargos;
create trigger operation_encargos_mayoreo before insert or update of mayoreo on operation_encargos for each row execute function operation_encargos_mayoreo();
drop trigger if exists operation_encargos_entrega on operation_encargos;
create trigger operation_encargos_entrega before insert on operation_encargos for each row when (new.modo = 'delivery' and not new.mayoreo) execute function operation_encargos_entrega();
-- Con la cuenta borrada, la dirección de un pedido vivo espera a que termine (como la 0552).
drop trigger if exists operations_mayoreo_purga on operations;
create trigger operations_mayoreo_purga before update of details on operations for each row
  when (old.kind = 'market_order' and old.mode = 'delivery' and old.details is distinct from new.details) execute function operations_encargo_purga();

-- ── Quien compra ──
create table if not exists compradores (
  user_id    uuid primary key references users(id),
  nombre     text not null check (char_length(btrim(nombre)) between 2 and 80),
  giro       text check (char_length(giro) between 2 and 60),
  telefono   text check (telefono ~ '^\+1[2-9][0-9]{9}$'),
  calle      text not null check (char_length(btrim(calle)) between 4 and 120),
  ciudad     text not null check (char_length(btrim(ciudad)) between 2 and 60),
  estado     text not null check (estado ~ '^[A-Z]{2}$'),
  zip        text not null check (zip ~ '^\d{5}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists operation_comprador (
  operation_id bigint primary key references operations(id),
  nombre       text, giro text, telefono text, calle text, ciudad text, estado text, zip text,
  orden_compra text check (char_length(orden_compra) between 1 and 30),
  created_at   timestamptz not null default now()
);
create or replace function operation_comprador_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'operation_comprador: nada se borra (la purga lo vacía)'; end if;
  if tg_op = 'INSERT' then
    if not exists (select 1 from operations o where o.id = new.operation_id and o.mayoreo) then raise exception 'operation_comprador: es de un pedido de mayoreo'; end if;
    return new;
  end if;
  if (new.operation_id, new.created_at) is distinct from (old.operation_id, old.created_at) or num_nonnulls(new.nombre, new.giro, new.telefono, new.calle, new.ciudad, new.estado, new.zip, new.orden_compra) > 0 then
    raise exception 'operation_comprador: la copia del comprador no se edita; solo se vacía';
  end if;
  if current_setting('tl.purga', true) = 'si' and encargo_vivo(old.operation_id) then return null; end if;
  return new;
end $$;
drop trigger if exists operation_comprador_antes on operation_comprador;
create trigger operation_comprador_antes before insert or update or delete on operation_comprador for each row execute function operation_comprador_antes();

alter table compradores enable row level security;
alter table compradores force row level security;
drop policy if exists acceso on compradores;
create policy acceso on compradores to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or coalesce(user_id = (select acceso_usuario()), false));
alter table operation_comprador enable row level security;
alter table operation_comprador force row level security;
drop policy if exists acceso on operation_comprador;
create policy acceso on operation_comprador to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from operations o where o.id = operation_comprador.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false))))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from operations o where o.id = operation_comprador.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false))));

alter function operation_comprador_antes() security definer set search_path = public, pg_temp; -- mira operations y encargo_vivo sin que RLS le esconda la fila
revoke execute on function operation_comprador_antes() from public;

-- ── Interruptor, valores y avisos ──
insert into feature_flags (key, enabled, scopable, note) values
  ('mercados.mayoreo', legal_entorno() = 'pruebas', true, 'P-3 · Mayoreo: el mayorista vende por caja, con escalones y mínimo; se retiene al enviar y se cobra al aceptar. Por ciudad. Apagarlo solo deja de ofrecerlo; los pedidos vivos siguen su curso.')
on conflict (key) do nothing;
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('mayoreo_tope_cents', 10000, 5000000, 500000, '{"es":"centavos","en":"cents"}', 'negocios', '{"es":"Mayoreo · tope con tarjeta por pedido","en":"Wholesale · card limit per order"}',
    '{"es":"Lo más que se retiene en una tarjeta por un pedido al por mayor. Por encima, se paga al recoger en el local.","en":"The most held on a card for one wholesale order. Above it, the order is paid at pickup."}', 70),
  ('mayoreo_responder_h', 1, 24, 4, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Mayoreo · horas para contestar","en":"Wholesale · hours to answer"}',
    '{"es":"Lo que tiene el mayorista para contestar, y el cliente para decidir si acepta menos cajas. Nunca más tarde que 2 horas antes de la franja del pedido.","en":"How long the wholesaler has to answer, and the client to decide on fewer cases. The wholesaler never answers later than 2 hours before the order window."}', 71),
  ('mayoreo_dias_max', 1, 5, 5, '{"es":"días","en":"days"}', 'negocios', '{"es":"Mayoreo · hasta cuántos días adelante","en":"Wholesale · how many days ahead"}',
    '{"es":"El pedido se puede hacer para hoy o hasta estos días adelante.","en":"Orders can be placed for today or up to this many days ahead."}', 72),
  ('mayoreo_cancelar_h', 1, 72, 24, '{"es":"horas","en":"hours"}', 'negocios', '{"es":"Mayoreo · horas para cancelar gratis","en":"Wholesale · hours to cancel for free"}',
    '{"es":"Hasta cuántas horas antes de la franja el cliente cancela gratis un pedido ya aceptado, si no han empezado a armarlo.","en":"Up to how many hours before the window the client can cancel an accepted order for free, if it is not being packed yet."}', 73)
on conflict (key) do nothing;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('may_ok', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, '{"es":"Pedido al por mayor aceptado","en":"Wholesale order accepted"}',
    '{"es":"{negocio} aceptó tu pedido {num} para el {dia}, {hora}.{dinero}","en":"{negocio} accepted your order {num} for {dia}, {hora}.{dinero}"}'),
  ('may_no', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Pedido al por mayor no aceptado","en":"Wholesale order not accepted"}',
    '{"es":"{negocio} no pudo aceptar tu pedido {num} para el {dia}. {dinero}","en":"{negocio} could not accept your order {num} for {dia}. {dinero}"}'),
  ('may_exp', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu pedido al por mayor venció","en":"Your wholesale order expired"}',
    '{"es":"El pedido {num} en {negocio} para el {dia} venció sin una respuesta a tiempo. {dinero}","en":"Order {num} at {negocio} for {dia} expired without an answer in time. {dinero}"}'),
  ('may_cx', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Pedido cancelado","en":"Order cancelled"}',
    '{"es":"Cancelaste tu pedido {num} para el {dia} en {negocio}. {dinero}","en":"You cancelled your order {num} for {dia} at {negocio}. {dinero}"}'),
  ('may_cx_neg', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"{negocio} canceló tu pedido","en":"{negocio} cancelled your order"}',
    '{"es":"{negocio} canceló tu pedido {num} para el {dia}: {motivo}. {dinero}","en":"{negocio} cancelled your order {num} for {dia}: {motivo}. {dinero}"}'),
  ('may_tarjeta', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"No se pudo cobrar tu tarjeta","en":"Your card could not be charged"}',
    '{"es":"Tu pedido {num} para el {dia} en {negocio} no quedó en pie: tu banco no dejó cobrar la tarjeta. {dinero} Puedes hacerlo otra vez con otra tarjeta.","en":"Your order {num} for {dia} at {negocio} did not go through: your bank did not allow the charge. {dinero} You can place it again with another card."}'),
  ('may_cobro', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Se cobró tu pedido","en":"Your order was charged"}',
    '{"es":"Se cobró tu pedido {num} para el {dia} en {negocio}: {monto}.","en":"Your order {num} for {dia} at {negocio} was charged: {monto}."}'),
  ('may_listo', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu pedido está listo","en":"Your order is ready"}',
    '{"es":"Tu pedido {num} en {negocio} está armado. Es para el {dia}, {hora}.","en":"Your order {num} at {negocio} is packed. It is for {dia}, {hora}."}'),
  ('may_camino', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu pedido va en camino","en":"Your order is on its way"}',
    '{"es":"{negocio} salió con tu pedido {num}. Llega el {dia} entre {franja}.","en":"{negocio} left with your order {num}. It arrives {dia} between {franja}."}'),
  ('may_menos', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, '{"es":"{negocio} tiene menos cajas","en":"{negocio} has fewer cases"}',
    '{"es":"De tu pedido {num} para el {dia} hay menos cajas. El nuevo total es {monto}. Dinos si lo quieres así antes del {responde}; si no contestas, se cancela y no se cobra.","en":"There are fewer cases for your order {num} for {dia}. The new total is {monto}. Tell us if you want it that way before {responde}; with no answer it is cancelled and not charged."}'),
  ('may_falta', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Faltó algo en tu pedido","en":"Something was missing from your order"}',
    '{"es":"En tu pedido {num} para el {dia} en {negocio} faltó: {que}. {dinero}","en":"Missing from your order {num} for {dia} at {negocio}: {que}. {dinero}"}'),
  ('biz_may_req', 'biz', null, true, 'sin_push', true, false, 'negocio', 'citas', '{"es":"Pedido al por mayor para el {dia}","en":"Wholesale order for {dia}"}',
    '{"es":"{cliente} hizo el pedido {num} para el {dia}, {hora}. Contesta antes del {responde}.","en":"{cliente} placed order {num} for {dia}, {hora}. Answer before {responde}."}'),
  ('biz_may_cx', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Pedido al por mayor cancelado","en":"Wholesale order cancelled"}',
    '{"es":"El cliente canceló a tiempo el pedido {num} para el {dia}.{dinero}","en":"The client cancelled order {num} for {dia} in time.{dinero}"}'),
  ('biz_may_tarjeta', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Un pedido al por mayor no quedó en pie","en":"A wholesale order did not go through"}',
    '{"es":"La tarjeta del pedido {num} para el {dia} no se dejó cobrar. No lo armes: el cliente ya lo sabe y puede hacerlo otra vez con otra tarjeta.","en":"The card for order {num} for {dia} could not be charged. Do not pack it: the client knows and can place it again with another card."}'),
  ('biz_may_prep', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Toca armar un pedido","en":"An order is due for packing"}',
    '{"es":"Empieza a armar el pedido {num} para el {dia}, {hora}. Desde hoy el cliente ya no lo cancela solo.","en":"Start packing order {num} for {dia}, {hora}. From today the client can no longer cancel it alone."}'),
  ('biz_may_tarde', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Un pedido al por mayor no ha salido","en":"A wholesale order has not left"}',
    '{"es":"El pedido {num} era para el {dia} entre {franja} y no ha salido. Llévalo ya o, si no puedes, cancélalo: se le devuelve todo al cliente.","en":"Order {num} was due {dia} between {franja} and has not left. Take it now or, if you cannot, cancel it: the client is fully refunded."}'),
  ('biz_may_camino', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"¿Entregaste el pedido {num}?","en":"Did you deliver order {num}?"}',
    '{"es":"El pedido {num} para el {dia} sigue «En camino». Si ya lo entregaste, márcalo «Entregado».","en":"Order {num} for {dia} is still “On the way”. If you delivered it, mark it “Delivered”."}'),
  ('biz_may_menos_ok', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Aceptó con menos cajas","en":"Accepted with fewer cases"}',
    '{"es":"{cliente} aceptó el pedido {num} para el {dia} con lo que tienes. Ya está confirmado.","en":"{cliente} accepted order {num} for {dia} with what you have. It is confirmed."}'),
  ('biz_may_menos_no', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"No lo quiso con menos cajas","en":"Declined with fewer cases"}',
    '{"es":"{cliente} no quiso el pedido {num} para el {dia} con menos cajas. Quedó cancelado: no lo armes.","en":"{cliente} did not want order {num} for {dia} with fewer cases. It is cancelled: do not pack it."}'),
  ('biz_may_conf', 'biz', null, false, 'nunca', true, false, 'negocio', null, '{"es":"Mayorista confirmado","en":"Wholesaler confirmed"}',
    '{"es":"To’Latino confirmó que {negocio} es mayorista. Desde ahora la comisión de tus pedidos al por mayor es del {comision}. Los que ya tenías no cambian.","en":"To’Latino confirmed that {negocio} is a wholesaler. From now on the fee on your wholesale orders is {comision}. Orders you already had do not change."}'),
  ('biz_may_desconf', 'biz', null, false, 'nunca', true, false, 'negocio', null, '{"es":"Ya no estás como mayorista confirmado","en":"You are no longer a confirmed wholesaler"}',
    '{"es":"To’Latino quitó la confirmación de mayorista de {negocio}: {motivo}. Sigues vendiendo por caja; desde ahora la comisión de esos pedidos es del {comision}. Los que ya tenías no cambian.","en":"To’Latino removed the wholesaler confirmation from {negocio}: {motivo}. You keep selling by the case; from now on the fee on those orders is {comision}. Orders you already had do not change."}')
on conflict (key) do nothing;

-- ── Lo de la tabla grande, al final ──
alter table operations add column if not exists mayoreo boolean not null default false;
alter table operations add column if not exists mayoreo_bp integer;
alter table operations drop constraint if exists operations_mayoreo_forma;
alter table operations add constraint operations_mayoreo_forma check ((mayoreo and kind = 'market_order' and mayoreo_bp is not null and mayoreo_bp between 0 and 3000 and not alcohol and driver_id is null) or (not mayoreo and mayoreo_bp is null)) not valid;

select tolatino_privilegios();
commit;
