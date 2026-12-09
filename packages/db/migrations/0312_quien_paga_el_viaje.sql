-- 0312 · Encargo «paga» (decisión BI, 9 dic: «quién paga el viaje del independiente se elige en el Super Admin por ciudad (cliente, negocio, o el negocio
-- cubre hasta un monto)»; plan docs/diseno/plan/repartidor-envios-mandao.md §3.1, fila «Pedido de comida o mercado con independiente»). Solo expande;
-- nada se borra (estados). Lo que el cliente paga y lo que gana el repartidor siguen saliendo de la cotización (0268): aquí solo se decide QUIÉN paga el
-- cargo del viaje (customer_fee_cents de una cotización 'pedido'); al repartidor se le paga lo mismo y lo de To'Latino no cambia.
--
-- (1) delivery_payer_rules: la regla de cada ciudad, versionada y SOLO DE INSERCIÓN (como las tarifas): 'customer' (lo paga el cliente; de fábrica, lo de
--     hoy: una ciudad sin regla es 'customer'), 'business' (lo paga el negocio entero) o 'split' (el negocio cubre hasta cap_cents y el resto el cliente,
--     como DoorDash Drive). cap_cents: centavos enteros de 0 a 5000 ($50), y 0 fuera de 'split'. Cada cambio es una fila nueva con quién y su motivo
--     (de 3 a 200 letras); lo escribe SOLO lib/reparto-paga.ts › nuevaReglaPaga, con «Planes › aprobar», la ciudad del rol y su auditoría.
-- (2) delivery_quotes congela el reparto AL COTIZAR: payer_rule_id, payer_mode y business_cents los pone la BASE (trigger delivery_quotes_paga, antes de
--     insertar) con la regla vigente de la ciudad; lo que mande quien inserta se pisa. Fuera de 'pedido' (Envíos y Mandao tienen su propio «quién paga»)
--     siempre 'customer' y 0. La cotización ya era solo de inserción (delivery_quotes_antes): una regla nueva no mueve una cotización hecha.
-- (3) operation_trip_splits: el reparto CONGELADO EN LA OPERACIÓN (uno por pedido; solo inserción). Lo copia la base de la cotización (nunca del cliente):
--     el cargo del viaje, lo que cubre el negocio y lo que paga el cliente (business_cents + customer_cents = trip_cents). Solo de un pedido de un negocio
--     ('order' o 'market_order') que todavía no se acepta (pendiente o con cambio propuesto: el negocio lo ve ANTES de aceptar), con una cotización 'pedido'
--     viva de la misma ciudad que sale del negocio (a menos de 200 m de su punto).
-- (4) business_trip_ledger: el libro del negocio por los viajes que cubre (SOLO INSERCIÓN, una llave por asiento). 'cover' = lo que el negocio cubre de ese
--     pedido (el monto lo pone la base: el business_cents congelado; nunca con un pedido declinado, vencido o cancelado; uno por pedido); 'return' = se le
--     devuelve al cancelar o si nadie lo tomó (el monto lo pone la base: lo cubierto; solo si hubo 'cover'; uno por pedido). Cobros › la semana lo resta de lo
--     que le llega el martes como línea propia (lib/reparto-paga.ts › viajesDeLaSemana). Las dos operaciones toman el candado del reparto del pedido.
-- compatible: tablas nuevas y tres columnas nuevas de delivery_quotes con valor por omisión; el trigger nuevo solo llena esas columnas al insertar (la app
-- anterior no las manda ni las lee) y el check de la cotización entra «not valid». Ninguna función existente cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) La regla de la ciudad ════════════════════
create table if not exists delivery_payer_rules (
  id          bigint generated always as identity primary key,
  city_id     text not null references cities (id),
  mode        text not null check (mode in ('customer', 'business', 'split')),
  cap_cents   integer not null default 0 check (cap_cents between 0 and 5000),
  created_by  uuid not null references users (id),
  reason      text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at  timestamptz not null default now(),
  constraint delivery_payer_rules_tope check (mode = 'split' or cap_cents = 0)
);
create index if not exists delivery_payer_rules_vigente on delivery_payer_rules (city_id, id desc);

create or replace function delivery_payer_rules_antes() returns trigger language plpgsql as $$
begin
  new.created_at := now();
  if new.mode <> 'split' then new.cap_cents := 0; end if;
  return new;
end $$;
drop trigger if exists delivery_payer_rules_antes on delivery_payer_rules;
create trigger delivery_payer_rules_antes before insert on delivery_payer_rules for each row execute function delivery_payer_rules_antes();
drop trigger if exists delivery_payer_rules_inmutable on delivery_payer_rules;
create trigger delivery_payer_rules_inmutable before update or delete on delivery_payer_rules for each row execute function reparto_solo_insercion();
drop trigger if exists delivery_payer_rules_sin_truncate on delivery_payer_rules;
create trigger delivery_payer_rules_sin_truncate before truncate on delivery_payer_rules for each statement execute function reparto_solo_insercion();

-- La regla vigente de una ciudad (la última). Sin ninguna: null (= 'customer', lo de fábrica).
create or replace function paga_viaje_regla(p_city text) returns delivery_payer_rules language sql stable as $$
  select * from delivery_payer_rules r where r.city_id = p_city order by r.id desc limit 1
$$;
-- La cuenta, una sola: lo que cubre el negocio de un cargo de viaje. El cliente paga el resto (nunca negativo: el negocio cubre como mucho el cargo).
create or replace function paga_viaje_negocio(p_mode text, p_cap integer, p_cargo integer) returns integer language sql immutable as $$
  select case p_mode when 'business' then greatest(p_cargo, 0) when 'split' then least(greatest(p_cap, 0), greatest(p_cargo, 0)) else 0 end
$$;

-- ════════════════════ (2) La cotización congela el reparto ════════════════════
alter table delivery_quotes add column if not exists payer_rule_id bigint references delivery_payer_rules (id);
alter table delivery_quotes add column if not exists payer_mode text not null default 'customer' check (payer_mode in ('customer', 'business', 'split'));
alter table delivery_quotes add column if not exists business_cents integer not null default 0 check (business_cents >= 0);
alter table delivery_quotes drop constraint if exists delivery_quotes_paga;
alter table delivery_quotes add constraint delivery_quotes_paga check (business_cents <= customer_fee_cents
  and (kind = 'pedido' or (payer_mode = 'customer' and business_cents = 0 and payer_rule_id is null))) not valid;

create or replace function delivery_quotes_paga() returns trigger language plpgsql as $$
declare r delivery_payer_rules;
begin
  -- Lo pone la base, siempre: lo que mande quien inserta se pisa.
  new.payer_rule_id := null; new.payer_mode := 'customer'; new.business_cents := 0;
  if new.kind = 'pedido' then
    r := paga_viaje_regla(new.city_id);
    if r.id is not null then
      new.payer_rule_id := r.id; new.payer_mode := r.mode;
      new.business_cents := paga_viaje_negocio(r.mode, r.cap_cents, new.customer_fee_cents);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists delivery_quotes_paga on delivery_quotes;
create trigger delivery_quotes_paga before insert on delivery_quotes for each row execute function delivery_quotes_paga();

-- ════════════════════ (3) El reparto congelado en la operación ════════════════════
create table if not exists operation_trip_splits (
  operation_id   bigint primary key references operations (id),
  business_id    text not null references businesses (id),
  city_id        text not null references cities (id),
  quote_id       bigint not null unique references delivery_quotes (id),
  payer_rule_id  bigint references delivery_payer_rules (id),
  payer_mode     text not null check (payer_mode in ('customer', 'business', 'split')),
  trip_cents     integer not null check (trip_cents >= 0),
  business_cents integer not null check (business_cents >= 0),
  customer_cents integer not null check (customer_cents >= 0),
  created_at     timestamptz not null default now(),
  constraint operation_trip_splits_suma check (business_cents + customer_cents = trip_cents)
);
create index if not exists operation_trip_splits_negocio on operation_trip_splits (business_id, created_at desc);

create or replace function operation_trip_splits_antes() returns trigger language plpgsql as $$
declare o operations; q delivery_quotes;
begin
  select * into o from operations where id = new.operation_id;
  if o.id is null or o.kind not in ('order', 'market_order') or o.business_id is null then
    raise exception 'viaje: la operación % no es un pedido de un negocio', new.operation_id;
  end if;
  if o.status not in ('pending', 'change_proposed') then raise exception 'viaje: el pedido ya no está por aceptar (%)', o.status; end if;
  select * into q from delivery_quotes where id = new.quote_id;
  if q.id is null or q.kind <> 'pedido' then raise exception 'viaje: la cotización % no es de un pedido', new.quote_id; end if;
  if q.city_id <> o.city_id then raise exception 'viaje: la cotización es de otra ciudad'; end if;
  if q.expires_at < now() or q.purged_at is not null then raise exception 'viaje: la cotización venció'; end if;
  if not exists (select 1 from businesses b where b.id = o.business_id and b.geo is not null and st_dwithin(b.geo, q.pickup, 200)) then
    raise exception 'viaje: la cotización no sale de este negocio';
  end if;
  -- Todo lo copia la base de la cotización: lo que mande quien inserta se pisa.
  new.business_id := o.business_id; new.city_id := o.city_id; new.payer_rule_id := q.payer_rule_id; new.payer_mode := q.payer_mode;
  new.trip_cents := q.customer_fee_cents; new.business_cents := q.business_cents; new.customer_cents := q.customer_fee_cents - q.business_cents;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists operation_trip_splits_antes on operation_trip_splits;
create trigger operation_trip_splits_antes before insert on operation_trip_splits for each row execute function operation_trip_splits_antes();
drop trigger if exists operation_trip_splits_inmutable on operation_trip_splits;
create trigger operation_trip_splits_inmutable before update or delete on operation_trip_splits for each row execute function reparto_solo_insercion();
drop trigger if exists operation_trip_splits_sin_truncate on operation_trip_splits;
create trigger operation_trip_splits_sin_truncate before truncate on operation_trip_splits for each statement execute function reparto_solo_insercion();

-- ════════════════════ (4) El libro del negocio por los viajes que cubre ════════════════════
create table if not exists business_trip_ledger (
  id           bigint generated always as identity primary key,
  operation_id bigint not null references operation_trip_splits (operation_id),
  business_id  text not null references businesses (id),
  city_id      text not null references cities (id),
  kind         text not null check (kind in ('cover', 'return')),
  amount_cents integer not null check (amount_cents > 0 and amount_cents <= 100000),
  idem_key     text not null unique check (char_length(idem_key) between 3 and 200),
  reason       text check (reason is null or char_length(reason) between 3 and 200),
  created_at   timestamptz not null default now()
);
create unique index if not exists business_trip_ledger_uno on business_trip_ledger (operation_id, kind);
create index if not exists business_trip_ledger_semana on business_trip_ledger (business_id, created_at desc);

create or replace function business_trip_ledger_antes() returns trigger language plpgsql as $$
declare s operation_trip_splits; o operations; c business_trip_ledger;
begin
  -- El mismo asiento pedido otra vez (la misma llave): no es otro; la fila no se escribe.
  if exists (select 1 from business_trip_ledger x where x.idem_key = new.idem_key) then return null; end if;
  -- El candado del reparto del pedido: cubrir y devolver del mismo pedido van uno detrás del otro.
  select * into s from operation_trip_splits where operation_id = new.operation_id for update;
  if s.operation_id is null then raise exception 'viaje: el pedido % no tiene reparto del viaje', new.operation_id; end if;
  new.business_id := s.business_id; new.city_id := s.city_id;
  if new.kind = 'cover' then
    select * into o from operations where id = new.operation_id;
    if o.status in ('declined', 'expired', 'cancelled') then raise exception 'viaje: el pedido % ya no sigue (%)', new.operation_id, o.status; end if;
    if s.business_cents <= 0 then raise exception 'viaje: el negocio no cubre nada en el pedido %', new.operation_id; end if;
    new.amount_cents := s.business_cents;
  else
    select * into c from business_trip_ledger x where x.operation_id = new.operation_id and x.kind = 'cover';
    if c.id is null then raise exception 'viaje: no hay nada que devolverle al negocio en el pedido %', new.operation_id; end if;
    new.amount_cents := c.amount_cents;
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists business_trip_ledger_antes on business_trip_ledger;
create trigger business_trip_ledger_antes before insert on business_trip_ledger for each row execute function business_trip_ledger_antes();
drop trigger if exists business_trip_ledger_inmutable on business_trip_ledger;
create trigger business_trip_ledger_inmutable before update or delete on business_trip_ledger for each row execute function reparto_solo_insercion();
drop trigger if exists business_trip_ledger_sin_truncate on business_trip_ledger;
create trigger business_trip_ledger_sin_truncate before truncate on business_trip_ledger for each statement execute function reparto_solo_insercion();

commit;
