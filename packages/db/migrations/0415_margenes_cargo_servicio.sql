-- 0415 · Márgenes por ciudad y cargo de servicio al cliente (decisión BO, 11 dic: «8 % del subtotal, mínimo $0.99, máximo $4.99, solo con tarjeta; $2 de
-- pedido pequeño si el subtotal es menor de $12; sigue el 10 % de comisión al negocio; todo por ciudad en el Super Admin y calculado en el servidor»).
-- Plan docs/diseno/plan/doordash-drive.md §4.11. Solo expande; nada se borra (estados).
--
-- (1) margin_rules: los márgenes de cada ciudad, versionados y SOLO DE INSERCIÓN (como las tarifas y quién paga el viaje): la comisión al negocio de los
--     pedidos (comida y mercado), el cargo de servicio al cliente (porcentaje, mínimo, máximo), el pedido pequeño (umbral y monto) y el tope de DoorDash que
--     cubre el negocio (preparado: de fábrica $8, hasta $15; se conecta en el bloque de Drive). Cada cambio es una fila nueva con quién, su motivo (3 a 200
--     letras) y desde cuándo rige. Lo escribe SOLO lib/margenes.ts › nuevoMargen (permiso de dinero del Super Admin, la ciudad del rol y su auditoría).
--     La BASE exige: nunca con fecha pasada (rige desde ahora como pronto); un cambio de la COMISIÓN rige a 30 días como pronto (como Planes ›
--     Comisiones); con un cambio programado sin anular, no entra otro (se anula primero: margin_rule_voids).
-- (2) margin_rule_voids: anular un cambio PROGRAMADO (que todavía no rige), con motivo. Solo inserción; lo vigente no se anula (se cambia con otra fila).
-- (3) margen_vigente(ciudad): la fila que rige ahora (la última con effective_from <= now(), sin anular). Sin ninguna: los de fábrica de BO (regla_id y
--     comision_bp en null: la comisión sale de fee_rules por tipo, lo de siempre).
-- (4) margen_cargos(...): LA cuenta del cargo de servicio y del pedido pequeño (solo con tarjeta; base = subtotal menos el descuento del negocio):
--     servicio = mín(máx(redondeo(base × %), mínimo), máximo); pequeño = monto si base < umbral. La misma cuenta, en centavos enteros y redondeo a la
--     mitad hacia arriba, está en apps/web/lib/margenes-calculo.ts (la pantalla la usa para MOSTRAR; el servidor congela con ella y la base lo comprueba).
-- (5) operations: service_fee_cents, small_order_fee_cents y margin_rule_id CONGELADOS al pedir (pedido de comida o del mercado). La base comprueba al
--     insertar (operations_cargos_antes): en efectivo o pago en el local, 0 siempre; con tarjeta, lo que diga margen_cargos con la regla vigente de la
--     ciudad del pedido (o la de fábrica). Un pedido viejo conserva lo suyo: una regla nueva no toca filas hechas.
-- (6) payments.service_cents: la parte del application_fee (fee_cents) que es el cargo de servicio + pedido pequeño del cliente (va entera a To'Latino;
--     no es comisión del negocio). Comisión del negocio = fee_cents − service_cents. Al devolver, Stripe devuelve el application_fee en proporción
--     (refund_application_fee): devolución total = todo el cargo de servicio vuelve al cliente.
-- compatible: tablas nuevas; columnas nuevas (las filas que existen quedan en 0 / null). El trigger nuevo deja pasar lo que la app anterior inserta (no
-- nombra las columnas: 0/0/null) y rechaza cargos donde no van (efectivo, otro tipo de operación); un INSERT que las nombra con tarjeta (el servidor que
-- cobra) tiene que traer la regla vigente, sus montos exactos y un total que los lleve (B1). Ninguna función existente cambia.
-- Volver atrás: drop trigger operations_cargos_antes; las columnas y tablas quedan (la app anterior no las lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) Los márgenes de la ciudad ════════════════════
create table if not exists margin_rules (
  id                 bigint generated always as identity primary key,
  city_id            text not null references cities (id),
  commission_bp      integer not null check (commission_bp between 0 and 3000),          -- comisión al negocio (pedidos): 1000 = 10 %
  service_bp         integer not null check (service_bp between 0 and 1500),             -- cargo de servicio al cliente: 800 = 8 %
  service_min_cents  integer not null check (service_min_cents between 0 and 2000),
  service_max_cents  integer not null check (service_max_cents between 0 and 5000),
  small_under_cents  integer not null check (small_under_cents between 0 and 10000),     -- pedido pequeño: subtotal menor que esto
  small_fee_cents    integer not null check (small_fee_cents between 0 and 1000),
  drive_cap_cents    integer not null default 800 check (drive_cap_cents between 0 and 1500), -- preparado (DoorDash Drive, otro bloque)
  effective_from     timestamptz not null default now(),
  created_by         uuid not null references users (id),
  reason             text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at         timestamptz not null default now(),
  constraint margin_rules_min_max check (service_min_cents <= service_max_cents)
);
create index if not exists margin_rules_vigente on margin_rules (city_id, effective_from desc, id desc);

create table if not exists margin_rule_voids (
  rule_id     bigint primary key references margin_rules (id),
  city_id     text not null references cities (id),
  created_by  uuid not null references users (id),
  reason      text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at  timestamptz not null default now()
);

-- La que rige ahora (o la de fábrica, BO). comision_bp null = sin regla de la ciudad: la comisión sale de fee_rules por tipo (lo de siempre).
create or replace function margen_vigente(p_city text, out regla_id bigint, out comision_bp integer, out servicio_bp integer, out servicio_min integer,
  out servicio_max integer, out pequeno_bajo integer, out pequeno_cargo integer, out drive_tope integer, out desde timestamptz)
language plpgsql stable as $$
begin
  select r.id, r.commission_bp, r.service_bp, r.service_min_cents, r.service_max_cents, r.small_under_cents, r.small_fee_cents, r.drive_cap_cents, r.effective_from
    into regla_id, comision_bp, servicio_bp, servicio_min, servicio_max, pequeno_bajo, pequeno_cargo, drive_tope, desde
    from margin_rules r
   where r.city_id = p_city and r.effective_from <= now() and not exists (select 1 from margin_rule_voids v where v.rule_id = r.id)
   order by r.effective_from desc, r.id desc limit 1;
  if regla_id is null then
    comision_bp := null; servicio_bp := 800; servicio_min := 99; servicio_max := 499; pequeno_bajo := 1200; pequeno_cargo := 200; drive_tope := 800; desde := null;
  end if;
end $$;

-- LA cuenta (centavos enteros; redondeo a la mitad hacia arriba). Sin tarjeta o sin nada que pagar: 0 y 0.
create or replace function margen_cargos(p_bp integer, p_min integer, p_max integer, p_bajo integer, p_pequeno integer, p_base integer, p_tarjeta boolean,
  out servicio integer, out pequeno integer) language sql immutable as $$
  select case when not coalesce(p_tarjeta, false) or coalesce(p_base, 0) <= 0 then 0
              else least(p_max, greatest(p_min, ((p_base::bigint * p_bp + 5000) / 10000)::integer)) end,
         case when not coalesce(p_tarjeta, false) or coalesce(p_base, 0) <= 0 or p_base >= p_bajo then 0 else p_pequeno end
$$;

-- La comisión de pedidos que rige hoy en la ciudad (para saber si un cambio la mueve): la de su regla o, sin regla, la de fee_rules 'ped'.
create or replace function margen_comision_hoy(p_city text) returns integer language sql stable as $$
  select coalesce((select comision_bp from margen_vigente(p_city)),
                  (select f.rate_bp from fee_rules f where f.kind = 'ped' and f.effective_from <= now() order by f.effective_from desc, f.id desc limit 1), 0)
$$;

create or replace function margin_rules_antes() returns trigger language plpgsql as $$
begin
  new.created_at := now();
  if new.effective_from is null or new.effective_from < now() then new.effective_from := now(); end if;
  if exists (select 1 from margin_rules r where r.city_id = new.city_id and r.effective_from > now()
                and not exists (select 1 from margin_rule_voids v where v.rule_id = r.id)) then
    raise exception 'margenes: la ciudad tiene un cambio programado; anúlalo antes de hacer otro' using errcode = '23514', hint = 'margen_programado';
  end if;
  if new.commission_bp is distinct from margen_comision_hoy(new.city_id) and new.effective_from < now() + interval '30 days' - interval '5 minutes' then
    raise exception 'margenes: un cambio de la comisión rige a 30 días como pronto' using errcode = '23514', hint = 'margen_comision_30';
  end if;
  return new;
end $$;
drop trigger if exists margin_rules_antes on margin_rules;
create trigger margin_rules_antes before insert on margin_rules for each row execute function margin_rules_antes();
drop trigger if exists margin_rules_inmutable on margin_rules;
create trigger margin_rules_inmutable before update or delete on margin_rules for each row execute function reparto_solo_insercion();
drop trigger if exists margin_rules_sin_truncate on margin_rules;
create trigger margin_rules_sin_truncate before truncate on margin_rules for each statement execute function reparto_solo_insercion();

create or replace function margin_rule_voids_antes() returns trigger language plpgsql as $$
declare r margin_rules;
begin
  new.created_at := now();
  select * into r from margin_rules where id = new.rule_id;
  if r.id is null or r.city_id <> new.city_id then raise exception 'margenes: ese cambio no es de esa ciudad' using errcode = '23514'; end if;
  if r.effective_from <= now() then raise exception 'margenes: solo se anula un cambio que todavía no rige' using errcode = '23514', hint = 'margen_ya_rige'; end if;
  return new;
end $$;
drop trigger if exists margin_rule_voids_antes on margin_rule_voids;
create trigger margin_rule_voids_antes before insert on margin_rule_voids for each row execute function margin_rule_voids_antes();
drop trigger if exists margin_rule_voids_inmutable on margin_rule_voids;
create trigger margin_rule_voids_inmutable before update or delete on margin_rule_voids for each row execute function reparto_solo_insercion();
drop trigger if exists margin_rule_voids_sin_truncate on margin_rule_voids;
create trigger margin_rule_voids_sin_truncate before truncate on margin_rule_voids for each statement execute function reparto_solo_insercion();

-- ════════════════════ (5) Lo congelado en el pedido ════════════════════
alter table operations add column if not exists service_fee_cents integer not null default 0;
alter table operations add column if not exists small_order_fee_cents integer not null default 0;
-- B1 · Sin valor por omisión (las filas que ya existen quedan en 0): un INSERT que NO nombra estas columnas es de código que no cobra cargos (la app
-- anterior durante el despliegue, la semilla, pruebas directas) y operations_cargos_antes lo deja en 0/0/null; uno que las nombra es el del servidor que
-- cobra (pedir.ts, mercado.ts) y la base lo exige completo y exacto. Así nunca entra con tarjeta un pedido «sin regla» del código que cobra.
alter table operations alter column service_fee_cents drop default;
alter table operations alter column small_order_fee_cents drop default;
alter table operations add column if not exists margin_rule_id bigint;
alter table operations drop constraint if exists operations_margin_rule_fk;
alter table operations add constraint operations_margin_rule_fk foreign key (margin_rule_id) references margin_rules (id) not valid;
alter table operations validate constraint operations_margin_rule_fk;
alter table operations drop constraint if exists operations_cargos_no_negativos;
alter table operations add constraint operations_cargos_no_negativos check (service_fee_cents >= 0 and small_order_fee_cents >= 0) not valid;
alter table operations validate constraint operations_cargos_no_negativos;

create or replace function operations_cargos_antes() returns trigger language plpgsql as $$
declare v record; k record; nombra boolean;
begin
  -- B1 · NULL = el INSERT no nombró las columnas (no tienen valor por omisión): código que no cobra cargos. Se deja en 0/0/null y sin regla.
  nombra := new.service_fee_cents is not null or new.small_order_fee_cents is not null;
  if not nombra then
    if new.margin_rule_id is not null then
      raise exception 'cargo de servicio: una regla sin sus montos' using errcode = '23514', hint = 'cargo_servicio';
    end if;
    new.service_fee_cents := 0; new.small_order_fee_cents := 0;
    return new;
  end if;
  if new.service_fee_cents is null or new.small_order_fee_cents is null then
    raise exception 'cargo de servicio: van los dos montos (servicio y pedido pequeño)' using errcode = '23514', hint = 'cargo_servicio';
  end if;
  if new.kind not in ('order', 'market_order') then
    if new.service_fee_cents <> 0 or new.small_order_fee_cents <> 0 or new.margin_rule_id is not null then
      raise exception 'cargo de servicio: solo en pedidos de comida o del mercado' using errcode = '23514', hint = 'cargo_servicio';
    end if;
    return new;
  end if;
  if coalesce(new.pay_mode, '') <> 'app' then
    if new.service_fee_cents <> 0 or new.small_order_fee_cents <> 0 or new.margin_rule_id is not null then
      raise exception 'cargo de servicio: solo con tarjeta (en efectivo o en el local no se cobra)' using errcode = '23514', hint = 'cargo_servicio';
    end if;
    return new;
  end if;
  -- Con tarjeta y nombradas (el servidor que cobra): SIEMPRE la regla vigente de SU ciudad (null = la de fábrica) y sus montos exactos, aunque sean 0;
  -- y el total del pedido lleva exactamente esos cargos (nunca se guarda un total con cargos distintos de los congelados).
  select * into v from margen_vigente(new.city_id);
  if new.margin_rule_id is distinct from v.regla_id then
    raise exception 'cargo de servicio: la regla no es la que rige en la ciudad' using errcode = '23514', hint = 'cargo_servicio_regla';
  end if;
  select * into k from margen_cargos(v.servicio_bp, v.servicio_min, v.servicio_max, v.pequeno_bajo, v.pequeno_cargo,
                                     coalesce(new.subtotal_cents, 0) - coalesce(new.discount_cents, 0), true);
  if new.service_fee_cents <> k.servicio or new.small_order_fee_cents <> k.pequeno then
    raise exception 'cargo de servicio: no cuadra con la regla (servicio %, pequeño %)', k.servicio, k.pequeno using errcode = '23514', hint = 'cargo_servicio';
  end if;
  if new.total_cents is distinct from coalesce(new.subtotal_cents, 0) - coalesce(new.discount_cents, 0) + coalesce(new.tax_cents, 0) + coalesce(new.delivery_cents, 0)
                                       + coalesce(new.tip_cents, 0) + new.service_fee_cents + new.small_order_fee_cents then
    raise exception 'cargo de servicio: el total no lleva exactamente los cargos congelados' using errcode = '23514', hint = 'cargo_servicio';
  end if;
  return new;
end $$;
drop trigger if exists operations_cargos_antes on operations;
create trigger operations_cargos_antes before insert on operations for each row execute function operations_cargos_antes();
-- B1 · ALWAYS: también con session_replication_role = replica (las pruebas y las cargas que atrasan filas con los triggers apagados; la semilla). Sin
-- valor por omisión, un INSERT que no nombra los cargos llega en NULL y solo este trigger lo deja en 0/0/null; apagado, el NOT NULL lo rechazaría. Con
-- ALWAYS la base sigue comprobando lo que se nombra también en ese modo (nunca menos estricta).
alter table operations enable always trigger operations_cargos_antes;
-- Congelado: nunca cambia después de pedir.
create or replace function operations_cargos_fijos() returns trigger language plpgsql as $$
begin
  if new.service_fee_cents is distinct from old.service_fee_cents or new.small_order_fee_cents is distinct from old.small_order_fee_cents
     or new.margin_rule_id is distinct from old.margin_rule_id then
    raise exception 'cargo de servicio: se congela al pedir y no cambia' using errcode = '23514', hint = 'cargo_servicio';
  end if;
  return new;
end $$;
drop trigger if exists operations_cargos_fijos on operations;
create trigger operations_cargos_fijos before update of service_fee_cents, small_order_fee_cents, margin_rule_id on operations for each row execute function operations_cargos_fijos();

-- ════════════════════ (6) La parte del cobro que es del cliente para To'Latino ════════════════════
alter table payments add column if not exists service_cents integer not null default 0;
alter table payments drop constraint if exists payments_servicio_no_negativo;
alter table payments add constraint payments_servicio_no_negativo check (service_cents >= 0) not valid;
alter table payments validate constraint payments_servicio_no_negativo;

-- Los privilegios de la app sobre las tablas nuevas (solo inserción) en el mismo paquete, sin esperar al refresco de migrar.sh.
select tolatino_privilegios();

commit;
