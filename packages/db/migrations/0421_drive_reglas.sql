-- 0421 · 9dd-2 (decisiones BN y BO; plan docs/diseno/plan/doordash-drive.md §4.2 y §4.3) · DoorDash Drive de respaldo: el interruptor y las REGLAS del costo
-- de la entrega. Dinero: lo escribe un modelo y lo revisa otro (regla 14). Solo expande; nada se borra (estados).
-- (1) feature_flags «reparto.drive»: apagado de fábrica, por ciudad (también en producción). Sin él, nada de Drive corre: el pedido sigue como hoy.
-- (2) drive_city_rules: los LÍMITES de la ciudad (Super Admin › Repartidores › DoorDash), versionados y SOLO DE INSERCIÓN, con quién y su motivo (3 a 200):
--     cargo mínimo al cliente con Drive ($0 permite «gratis»), tope máximo que un negocio puede elegir cubrir por pedido (BO: hasta $15), monto mínimo y
--     máximo del pedido, distancia máxima y minutos de espera al equipo antes de Drive (BO: 3). Sin fila: los de fábrica (drive_limites).
--     El cargo de servicio «solo con Drive» (§4.11 b1) NO se construye: BO decidió el cargo de servicio general del 8 % (0415); un interruptor que no
--     cobrara nada sería falso.
-- (3) business_drive_rules: lo que el NEGOCIO elige (Panel › Entrega), versionado y SOLO DE INSERCIÓN: drive_mode (off · fallback · always), lo que paga
--     el cliente (fixed · free_over · reduced_over · full, con su cargo, su monto «desde» y su cargo rebajado) y el tope que cubre por pedido. La BASE la
--     revisa al insertar contra los límites VIGENTES de su ciudad (nunca la pantalla): fuera de ellos no entra. La ciudad la pone la base (la del
--     negocio). Encienden Drive los negocios que VENDEN PRODUCTOS CON PEDIDO EN LA APP (BP, «todos usan la entrega disponible»; antes BO #10 lo limitaba
--     a Restaurantes y Mercados): por CAPACIDAD, no por lista de familias (drive_puede_negocio): su categoría admite el módulo de pedidos
--     (categories.allowed_modules ? 'pedidos': hoy Comida, Mercados y Tiendas, con panaderías, florerías y tiendas de regalos dentro) y el negocio lo
--     tiene encendido. Los de solo servicios (citas, cotizaciones) no tienen nada que entregar. Una familia a la que el Catálogo le dé pedidos entra sola.
--     Congela qué límites rigieron (limits_rule_id).
-- (1b) feature_flags «reparto.drive_sin_cocinas_casa»: ENCENDIDO en una ciudad = DoorDash NO lleva cocinas de casa ahí (comida que se hace en casa:
--     categoría Comida con works_from_home, el dato del alta; drive_cocina_casa). Nace APAGADO como todo interruptor del reparto (guardián
--     trianguloReparto): de fábrica las cocinas de casa usan Drive igual que los demás. drive_puede_negocio lo respeta al guardar la regla.
-- (4) drive_cargo_cliente(...): LA cuenta de lo que paga el cliente por la entrega con la regla del negocio (centavos enteros). La misma, en
--     apps/web/lib/drive-dinero-calculo.ts › cargoClienteDrive; el servidor congela con ella al pedir y la base la comprueba (0423, operation_drive_splits).
--     · fixed: el cargo · free_over: 0 desde el monto, el cargo debajo · reduced_over: el rebajado desde el monto · full: el costo de la cotización de
--       prueba (sin cotización, el cargo: 9dd-3 conecta la cotización) · y nunca menos que el mínimo de la ciudad.
--     El «monto» es el subtotal del pedido (lo mismo que el «gratis desde» de hoy, delivery_settings.free_over_cents).
-- compatible: tablas y funciones nuevas; un interruptor nuevo apagado. Ninguna función existente cambia; la app anterior no las lee.
-- Volver atrás: nada que deshacer en la app anterior (no las usa); las tablas quedan.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) El interruptor ════════════════════
insert into feature_flags (key, enabled, scopable, note) values
  ('reparto.drive', false, true, '9dd · DoorDash Drive de respaldo (BN): el pedido que el equipo del negocio no puede llevar lo lleva DoorDash. Apagado de fábrica; por ciudad.')
on conflict (key) do nothing;
insert into feature_flags (key, enabled, scopable, note) values
  ('reparto.drive_sin_cocinas_casa', false, true, '9dd (BP) · Encendido en una ciudad: DoorDash Drive NO lleva cocinas de casa (comida hecha en casa, works_from_home). Apagado (de fábrica): las llevan como a los demás.')
on conflict (key) do nothing;

-- ════════════════════ (2) Los límites de la ciudad ════════════════════
create table if not exists drive_city_rules (
  id                      bigint generated always as identity primary key,
  city_id                 text not null references cities (id),
  customer_min_cents      integer not null check (customer_min_cents between 0 and 2000),
  business_cap_max_cents  integer not null check (business_cap_max_cents between 0 and 1500),
  order_min_cents         integer not null check (order_min_cents between 0 and 50000),
  order_max_cents         integer not null check (order_max_cents between 1000 and 100000),
  max_miles               smallint not null check (max_miles between 1 and 15),
  team_wait_min           smallint not null check (team_wait_min between 0 and 30),
  created_by              uuid not null references users (id),
  reason                  text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at              timestamptz not null default now(),
  constraint drive_city_rules_pedido check (order_min_cents < order_max_cents)
);
create index if not exists drive_city_rules_vigente on drive_city_rules (city_id, id desc);

create or replace function drive_city_rules_antes() returns trigger language plpgsql as $$
begin new.created_at := now(); return new; end $$;
drop trigger if exists drive_city_rules_antes on drive_city_rules;
create trigger drive_city_rules_antes before insert on drive_city_rules for each row execute function drive_city_rules_antes();
drop trigger if exists drive_city_rules_inmutable on drive_city_rules;
create trigger drive_city_rules_inmutable before update or delete on drive_city_rules for each row execute function reparto_solo_insercion();
drop trigger if exists drive_city_rules_sin_truncate on drive_city_rules;
create trigger drive_city_rules_sin_truncate before truncate on drive_city_rules for each statement execute function reparto_solo_insercion();

-- Los límites que rigen en la ciudad (la última fila) o, sin ninguna, los de fábrica (BO: tope hasta $15; 3 min al equipo; pedido hasta $300 [verificar
-- el máximo de DoorDash]; 10 millas).
create or replace function drive_limites(p_city text, out regla_id bigint, out cliente_min integer, out tope_max integer, out pedido_min integer,
  out pedido_max integer, out millas_max integer, out espera_min integer) language plpgsql stable as $$
begin
  select r.id, r.customer_min_cents, r.business_cap_max_cents, r.order_min_cents, r.order_max_cents, r.max_miles, r.team_wait_min
    into regla_id, cliente_min, tope_max, pedido_min, pedido_max, millas_max, espera_min
    from drive_city_rules r where r.city_id = p_city order by r.id desc limit 1;
  if regla_id is null then
    cliente_min := 0; tope_max := 1500; pedido_min := 0; pedido_max := 30000; millas_max := 10; espera_min := 3;
  end if;
end $$;

-- ════════════════════ (3) Lo que elige el negocio ════════════════════
create table if not exists business_drive_rules (
  id                   bigint generated always as identity primary key,
  business_id          text not null references businesses (id),
  city_id              text not null references cities (id),
  drive_mode           text not null check (drive_mode in ('off', 'fallback', 'always')),
  customer_mode        text not null check (customer_mode in ('fixed', 'free_over', 'reduced_over', 'full')),
  customer_fee_cents   integer not null check (customer_fee_cents between 0 and 5000),
  over_cents           integer not null default 0 check (over_cents between 0 and 50000),
  reduced_fee_cents    integer not null default 0 check (reduced_fee_cents between 0 and 5000),
  business_cap_cents   integer not null check (business_cap_cents between 0 and 1500),
  limits_rule_id       bigint references drive_city_rules (id),
  created_by           uuid not null references users (id),
  created_at           timestamptz not null default now(),
  constraint business_drive_rules_forma check (
       (customer_mode in ('fixed', 'full') and over_cents = 0 and reduced_fee_cents = 0)
    or (customer_mode = 'free_over' and over_cents > 0 and reduced_fee_cents = 0)
    or (customer_mode = 'reduced_over' and over_cents > 0 and reduced_fee_cents < customer_fee_cents))
);
create index if not exists business_drive_rules_vigente on business_drive_rules (business_id, id desc);

-- ¿Es una cocina de casa? Comida hecha en casa: la categoría Comida y el «trabaja desde casa» del alta (businesses.works_from_home).
create or replace function drive_cocina_casa(p_business text) returns boolean language sql stable as $$
  select coalesce((select b.category_id = 'NEG-FOOD' and b.works_from_home from businesses b where b.id = p_business), false)
$$;
-- ¿Este negocio puede llevar DoorDash? Vende productos con pedido en la app (su categoría admite el módulo de pedidos y el negocio lo tiene encendido) y,
-- si es una cocina de casa, su ciudad no tiene encendido «reparto.drive_sin_cocinas_casa».
create or replace function drive_puede_negocio(p_business text) returns boolean language sql stable as $$
  select exists (select 1 from businesses b join categories c on c.id = b.category_id
                  where b.id = p_business and c.allowed_modules ? 'pedidos' and 'pedidos' = any (b.modules_on)
                    and not (drive_cocina_casa(b.id) and flag_en_ciudad('reparto.drive_sin_cocinas_casa', b.city_id)))
$$;

create or replace function business_drive_rules_antes() returns trigger language plpgsql as $$
declare b businesses; l record;
begin
  -- La ciudad y los límites los pone la base: lo que mande quien inserta se pisa.
  select * into b from businesses where id = new.business_id;
  if b.id is null then raise exception 'drive: ese negocio no existe' using errcode = '23514', hint = 'drive_regla'; end if;
  new.city_id := b.city_id; new.created_at := now();
  if new.drive_mode <> 'off' and drive_cocina_casa(b.id) and flag_en_ciudad('reparto.drive_sin_cocinas_casa', b.city_id) then
    raise exception 'drive: en esta ciudad DoorDash no lleva cocinas de casa' using errcode = '23514', hint = 'drive_cocina_casa';
  end if;
  if new.drive_mode <> 'off' and not drive_puede_negocio(b.id) then
    raise exception 'drive: solo los negocios que venden productos con pedido en la app llevan DoorDash' using errcode = '23514', hint = 'drive_categoria';
  end if;
  select * into l from drive_limites(new.city_id);
  new.limits_rule_id := l.regla_id;
  if new.customer_fee_cents < l.cliente_min or (new.customer_mode = 'reduced_over' and new.reduced_fee_cents < l.cliente_min) then
    raise exception 'drive: el cliente paga como mínimo % centavos en esta ciudad', l.cliente_min using errcode = '23514', hint = 'drive_minimo';
  end if;
  if new.customer_mode = 'free_over' and l.cliente_min > 0 then
    raise exception 'drive: en esta ciudad la entrega con DoorDash no puede ser gratis' using errcode = '23514', hint = 'drive_minimo';
  end if;
  if new.business_cap_cents > l.tope_max then
    raise exception 'drive: el tope que cubre el negocio es como mucho % centavos en esta ciudad', l.tope_max using errcode = '23514', hint = 'drive_tope';
  end if;
  return new;
end $$;
drop trigger if exists business_drive_rules_antes on business_drive_rules;
create trigger business_drive_rules_antes before insert on business_drive_rules for each row execute function business_drive_rules_antes();
drop trigger if exists business_drive_rules_inmutable on business_drive_rules;
create trigger business_drive_rules_inmutable before update or delete on business_drive_rules for each row execute function reparto_solo_insercion();
drop trigger if exists business_drive_rules_sin_truncate on business_drive_rules;
create trigger business_drive_rules_sin_truncate before truncate on business_drive_rules for each statement execute function reparto_solo_insercion();

-- La regla vigente del negocio (la última). Sin ninguna: null (= Drive apagado, lo de hoy).
create or replace function drive_regla_negocio(p_business text) returns business_drive_rules language sql stable as $$
  select * from business_drive_rules r where r.business_id = p_business order by r.id desc limit 1
$$;

-- ════════════════════ (4) LA cuenta de lo que paga el cliente ════════════════════
create or replace function drive_cargo_cliente(p_modo text, p_cargo integer, p_desde integer, p_rebajado integer, p_minimo integer, p_base integer, p_cotizado integer)
returns integer language sql immutable as $$
  select greatest(coalesce(p_minimo, 0), case p_modo
    when 'fixed' then p_cargo
    when 'free_over' then case when coalesce(p_base, 0) >= p_desde then 0 else p_cargo end
    when 'reduced_over' then case when coalesce(p_base, 0) >= p_desde then p_rebajado else p_cargo end
    when 'full' then coalesce(p_cotizado, p_cargo)
    else p_cargo end)
$$;

select tolatino_privilegios();

commit;
