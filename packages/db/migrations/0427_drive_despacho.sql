-- 0427 · 9dd-3 (BN, BO, BP y BQ; plan docs/diseno/plan/doordash-drive.md §1, §2.2, §3, §4.7 y §4.8) · DoorDash Drive: el DESPACHO. Lo escribe un modelo y
-- lo revisa otro (regla 14). Todo apagado tras «reparto.drive» (por ciudad).
-- (1) drive_deliveries: lo del despacho que faltaba (por qué se mandó, la última lectura de la API, el paso a soporte cuando DoorDash ya no deja cancelar).
-- (2) drive_deliveries_antes, otra vez (lo de 0422 más): la ciudad con «reparto.drive» encendido; el negocio que todavía puede llevar DoorDash
--     (drive_puede_negocio: vende con pedido en la app y no es una cocina de casa con «reparto.drive_sin_cocinas_casa» en su ciudad); NUNCA un pedido con
--     alcohol (BQ: un artículo con edad mínima); NUNCA un pedido que ya lleva un repartidor del equipo.
-- (3) operations_un_solo_reparto: el pedido que tiene un Drive vivo no toma un repartidor del equipo (las dos puntas en la base, no solo en la app).
-- (4) drive_stores: el negocio dado de alta como Business/Store de DoorDash (§2.2), uno por negocio, con estados (nada se borra).
-- compatible: columnas nuevas con null; tabla nueva; los triggers solo miran pedidos con Drive (no existen fuera de pruebas). Volver atrás: el
-- drive_deliveries_antes de 0422 y drop trigger operations_un_solo_reparto; lo demás queda (la app anterior no lo lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) Lo del despacho ════════════════════
alter table drive_deliveries add column if not exists dispatch_reason text check (dispatch_reason in ('nadie_en_linea', 'nadie_acepta', 'siempre', 'a_mano'));
alter table drive_deliveries add column if not exists synced_at timestamptz;
alter table drive_deliveries add column if not exists support_at timestamptz;
alter table drive_deliveries add column if not exists support_reason text check (char_length(support_reason) <= 60);
create index if not exists drive_deliveries_soporte on drive_deliveries (city_id, support_at) where support_at is not null;

-- ════════════════════ (2) Quién puede ir por DoorDash ════════════════════
create or replace function drive_deliveries_antes() returns trigger language plpgsql as $$
declare o operations;
begin
  select * into o from operations where id = new.operation_id for no key update;
  if o.id is null or o.kind not in ('order', 'market_order') or o.mode is distinct from 'delivery' then
    raise exception 'drive: la operación % no es un pedido con entrega', new.operation_id using errcode = '23514', hint = 'drive_entrega';
  end if;
  if o.pay_mode <> 'app' then raise exception 'drive: un pedido sin tarjeta nunca va por DoorDash' using errcode = '23514', hint = 'drive_tarjeta'; end if;
  if o.status in ('declined', 'expired', 'cancelled', 'done') then raise exception 'drive: el pedido ya no sigue (%)', o.status using errcode = '23514', hint = 'drive_entrega'; end if;
  if not exists (select 1 from operation_drive_splits s where s.operation_id = o.id) then
    raise exception 'drive: el pedido no congeló su reparto de DoorDash al pedir' using errcode = '23514', hint = 'drive_reparto';
  end if;
  -- 9dd-3 · Apagado en la ciudad: nada sale (aunque el pedido se congelara con Drive encendido).
  if not flag_en_ciudad('reparto.drive', o.city_id) then raise exception 'drive: DoorDash está apagado en la ciudad' using errcode = '23514', hint = 'drive_apagado'; end if;
  -- 9dd-3 · BP: al USAR Drive (no solo al pedir): la cocina de casa con la clave de su ciudad encendida, o el negocio que ya no vende con pedido, no.
  if not drive_puede_negocio(o.business_id) then raise exception 'drive: ese negocio ya no lleva DoorDash' using errcode = '23514', hint = 'drive_apagado'; end if;
  -- 9dd-3 · BQ: DoorDash Drive NUNCA lleva un pedido con alcohol (un artículo con edad mínima).
  if exists (select 1 from operation_lines l join items i on i.id = l.item_id where l.operation_id = o.id and i.age_min > 0) then
    raise exception 'drive: un pedido con alcohol nunca va por DoorDash' using errcode = '23514', hint = 'drive_alcohol';
  end if;
  -- 9dd-3 · Un solo reparto: el pedido que ya lleva un repartidor del equipo no va también por DoorDash.
  if o.driver_id is not null then raise exception 'drive: el pedido ya lo lleva el equipo del negocio' using errcode = '23514', hint = 'drive_equipo'; end if;
  if new.status not in ('requesting', 'quote') or new.accepted_at is not null or new.fee_cents is not null then
    raise exception 'drive: un intento nace pidiendo (requesting o quote), sin precio aceptado' using errcode = '23514', hint = 'drive_entrega';
  end if;
  -- Lo pone la base: la ciudad, el negocio, el número de intento y el id que va a DoorDash.
  new.city_id := o.city_id; new.business_id := o.business_id;
  new.attempt := coalesce((select max(d.attempt) from drive_deliveries d where d.operation_id = o.id), 0) + 1;
  new.external_delivery_id := 'tl-' || regexp_replace(lower(o.city_id), '[^a-z0-9]+', '-', 'g') || '-' || regexp_replace(lower(o.number), '[^a-z0-9]+', '-', 'g') || '-' || new.attempt;
  new.created_at := now(); new.updated_at := now();
  new.dasher_at := null; new.picked_up_at := null; new.delivered_at := null; new.returned_at := null; new.cancelled_at := null; new.cap_override_by := null;
  new.synced_at := null; new.support_at := null; new.support_reason := null;
  return new;
end $$;

-- ════════════════════ (3) Un solo reparto por pedido ════════════════════
create or replace function operations_un_solo_reparto() returns trigger language plpgsql as $$
begin
  if new.driver_id is not null and new.driver_id is distinct from old.driver_id
     and exists (select 1 from drive_deliveries d where d.operation_id = new.id and not drive_estado_final(d.status)) then
    raise exception 'drive: el pedido va por DoorDash; el equipo no lo toma' using errcode = '23514', hint = 'drive_vivo';
  end if;
  return new;
end $$;
drop trigger if exists operations_un_solo_reparto on operations;
create trigger operations_un_solo_reparto before update of driver_id on operations for each row when (new.kind in ('order', 'market_order'))
  execute function operations_un_solo_reparto();

-- ════════════════════ (4) El negocio en DoorDash ════════════════════
create table if not exists drive_stores (
  business_id           text primary key references businesses (id),
  city_id               text not null references cities (id),
  external_business_id  text not null unique check (external_business_id ~ '^tl-[a-z0-9-]{3,80}$'),
  external_store_id     text not null unique check (external_store_id ~ '^tl-[a-z0-9-]{3,80}$'),
  status                text not null default 'pending' check (status in ('pending', 'ok', 'failed')),
  last_code             text check (last_code ~ '^[a-z0-9_]{2,60}$'),
  tries                 smallint not null default 0 check (tries between 0 and 100),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create index if not exists drive_stores_pendientes on drive_stores (updated_at) where status <> 'ok';
create index if not exists drive_stores_ciudad on drive_stores (city_id);
create or replace function drive_stores_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    -- Lo pone la base: la ciudad del negocio y sus ids externos (tl-b-<negocio> y tl-s-<negocio>).
    select b.city_id into new.city_id from businesses b where b.id = new.business_id;
    if new.city_id is null then raise exception 'drive: ese negocio no existe' using errcode = '23514', hint = 'drive_tienda'; end if;
    new.external_business_id := 'tl-b-' || regexp_replace(lower(new.business_id), '[^a-z0-9]+', '-', 'g');
    new.external_store_id := 'tl-s-' || regexp_replace(lower(new.business_id), '[^a-z0-9]+', '-', 'g');
    new.created_at := now();
  elsif new.business_id <> old.business_id or new.city_id <> old.city_id or new.external_business_id <> old.external_business_id
        or new.external_store_id <> old.external_store_id or new.created_at <> old.created_at then
    raise exception 'drive: el alta del negocio en DoorDash no cambia de negocio ni de ids' using errcode = '23514', hint = 'drive_tienda';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists drive_stores_antes on drive_stores;
create trigger drive_stores_antes before insert or update on drive_stores for each row execute function drive_stores_antes();
drop trigger if exists drive_stores_sin_borrar on drive_stores;
create trigger drive_stores_sin_borrar before delete on drive_stores for each row execute function reparto_solo_insercion();
drop trigger if exists drive_stores_sin_truncate on drive_stores;
create trigger drive_stores_sin_truncate before truncate on drive_stores for each statement execute function reparto_solo_insercion();

select tolatino_privilegios();

commit;
