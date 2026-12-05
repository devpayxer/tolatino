-- 0277 · Encargo 9w-11s (decisiones AZ y BA; plan docs/diseno/plan/repartidor-envios-mandao.md §2.4, §3.3, §3.4, §3.6 y §6.2; diseño R-002): lo que le
-- faltaba al servidor de la app de quien pide un Mandao. Idempotente; solo expande; nada se borra (estados).
-- (1) mandao_contacts («tu gente», privada de cada persona): nombre, cómo le dices, el teléfono CIFRADO con su huella y sus dos últimos dígitos (lo único
--     que se enseña: guardián telefonoNuncaSale), y la dirección que ubicó el servidor (o ninguna: «pone su dirección en el link»). Quitar = estado
--     'removed' (una vez; volver a agregar es una fila nueva). Una persona viva por teléfono y por quien la guarda.
-- (2) mandao_orders (1:1 con el Mandao): la tarjeta con la que se pagó (el id del método de pago de Stripe, nunca el número: lo usan la cancelación con
--     cargo, la propina de después y, si la dirección la pone la otra persona, la retención cuando la ponga), la propina de al pedir, el total que la
--     persona vio, y la calificación (estrellas 1–5 y nota), UNA vez, solo de un Mandao entregado y del repartidor que llevó el último tramo entregado.
-- (3) La propina de DESPUÉS de entregar (calificar con «más propina»): leg_charges.after_delivery. Un cobro vivo por tramo, tipo y momento (la de al pedir
--     y la de después pueden convivir); la de después solo es propina, solo de un tramo entregado y solo de quien pagó el tramo.
-- (3b) Cada cobro de un tramo queda en su operación (la base la pone desde el tramo).
-- (4) Cancelar con el repartidor en camino (R-002 «Cancelar · $3»; plan §3.6): quien pide no pasa un tramo aceptado o «llegué a recoger» de un Mandao
--     a cancelado sin el cobro de la cancelación ya cobrado (lo de la tarifa de SU cotización, entero al repartidor), salvo que esa tarifa no cobre
--     cancelación (cancel_cents = 0). Antes de que un repartidor acepte, gratis; después de recoger, la máquina de estados ya no deja.
-- (4b) El cobro de la cancelación y el «Recogí» no se cruzan: el cobro solo nace con el tramo aceptado o en «llegué a recoger» (con el tramo bajo
--     candado) y, mientras haya uno vivo (pendiente, retenido o cobrado), el tramo no avanza a «llegué» ni a «recogí»: solo se cancela o se suelta.
--     Así nunca queda una cancelación cobrada con el Mandao siguiendo (revisión de 9w-11s).
-- (5) Un precio viejo no se ata: tramo_atar_cotizacion (0270) exige además que la cotización sea de la tarifa VIGENTE de la ciudad. Si la tarifa cambió
--     entre que la persona vio el precio y pagó, se rechaza («tramo: la tarifa cambió») y la app vuelve a cotizar.
-- (6) La plantilla del SMS con el link de la otra persona (mandao_link).
-- compatible: las tablas son nuevas; leg_charges solo gana una columna con valor por defecto (la app anterior no la escribe y sus cobros quedan como
-- «al pedir», con la misma unicidad de antes: el índice nuevo incluye la columna), un trigger que solo mira esa columna y otro que pone la operación
-- del tramo cuando no viene (la app anterior ya la manda en el viaje y la propina, y nunca otra; la cancelación solo la cobra esta app); los triggers nuevos de
-- delivery_legs solo aplica a quien pide un Mandao (la app anterior no tiene esa pantalla); tramo_atar_cotizacion conserva su firma y solo rechaza una
-- cotización de una tarifa que ya no es la vigente (la app anterior cotiza y ata en el mismo momento).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) Tu gente ════════════════════
create table if not exists mandao_contacts (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references users (id),
  city_id       text not null references cities (id),
  name          text not null check (char_length(btrim(name)) between 2 and 40),
  nickname      text check (char_length(btrim(nickname)) between 1 and 20),
  phone_enc     bytea not null check (octet_length(phone_enc) between 20 and 200),
  phone_hash    text not null check (phone_hash ~ '^[a-f0-9]{64}$'),
  phone_last2   text not null check (phone_last2 ~ '^[0-9]{2}$'),
  street        text check (char_length(street) between 4 and 120),
  apt           text check (char_length(apt) <= 20),
  zip           text check (zip ~ '^\d{5}$'),
  instructions  text check (char_length(instructions) <= 160),
  geo           geography(point, 4326),
  status        text not null default 'active' check (status in ('active', 'removed')),
  uses          integer not null default 0 check (uses >= 0),
  last_used_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  removed_at    timestamptz,
  constraint mandao_contacts_direccion check ((street is null) = (geo is null) and (street is null) = (zip is null)),
  constraint mandao_contacts_quitada check ((status = 'removed') = (removed_at is not null))
);
create unique index if not exists mandao_contacts_una_viva on mandao_contacts (user_id, phone_hash) where status = 'active';
create index if not exists mandao_contacts_persona on mandao_contacts (user_id, last_used_at desc nulls last, id desc) where status = 'active';
-- El archivo de la persona («Descargar mis datos»), la purga y la fusión recorren TODAS sus filas (también las quitadas).
create index if not exists mandao_contacts_cuenta on mandao_contacts (user_id, id);
create index if not exists mandao_contacts_ciudad on mandao_contacts (city_id, created_at desc);
create index if not exists mandao_contacts_lugar on mandao_contacts using gist (geo);

create or replace function mandao_contacts_antes() returns trigger language plpgsql as $$
begin
  -- Solo la purga de una cuenta borrada a los 30 días (lib/datos/purgar.ts, tl.purga = 'si') saca la fila (mapa de datos: mandao_contacts.user_id → borrar:
  -- son teléfonos y direcciones de OTRAS personas que solo servían a esa cuenta).
  if tg_op = 'DELETE' then
    if coalesce(current_setting('tl.purga', true), '') = 'si' then return old; end if;
    raise exception 'mandao_contacts: nada se borra (se quita: status = removed)';
  end if;
  if tg_op = 'INSERT' then
    if (select count(*) from mandao_contacts c where c.user_id = new.user_id and c.status = 'active') >= 100 then raise exception 'mandao: tu gente llega hasta 100'; end if;
    new.status := 'active'; new.removed_at := null; new.uses := 0; new.last_used_at := null; new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  -- Quién la guardó, su teléfono y su nombre no cambian (otra persona = otra fila). Cambian: cómo le dices, la dirección, el uso y quitarla (una vez).
  if (new.id, new.user_id, new.city_id, new.name, new.phone_enc, new.phone_hash, new.phone_last2, new.created_at)
     is distinct from (old.id, old.user_id, old.city_id, old.name, old.phone_enc, old.phone_hash, old.phone_last2, old.created_at) then
    raise exception 'mandao_contacts: la persona no se edita (se quita y se agrega otra)';
  end if;
  if old.status = 'removed' then raise exception 'mandao_contacts: ya se quitó'; end if;
  if new.uses < old.uses then raise exception 'mandao_contacts: el uso solo crece'; end if;
  if new.status = 'removed' then new.removed_at := now(); end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists mandao_contacts_antes on mandao_contacts;
create trigger mandao_contacts_antes before insert or update or delete on mandao_contacts for each row execute function mandao_contacts_antes();

-- De un Mandao, el contacto vivo de quien lo pidió que es la persona de ese papel (la misma huella de teléfono): «Repetir este Mandao» y «Tus Mandaos».
-- La huella no sale de la base (guardián telefonoNuncaSale: la app no lee phone_hash de shipment_parties).
create or replace function mandao_contacto_de(p_user uuid, p_op bigint, p_role text) returns bigint language sql stable as $$
  select c.id from shipment_parties p join shipments s on s.operation_id = p.operation_id
    join mandao_contacts c on c.user_id = p_user and c.phone_hash = p.phone_hash and c.status = 'active'
   where p.operation_id = p_op and p.role = p_role and s.requested_by = p_user
   order by c.id desc limit 1
$$;
-- El teléfono CIFRADO de la otra persona de un Mandao, solo para mandarle su link por SMS (lib/mandao-avisos.ts, el único que lo descifra; guardián
-- telefonoNuncaSale). Solo de un Mandao de quien lo pidió y sin terminar.
create or replace function mandao_telefono_para_link(p_user uuid, p_op bigint) returns bytea language sql stable as $$
  select p.phone_enc from shipment_parties p join shipments s on s.operation_id = p.operation_id join operations o on o.id = s.operation_id
   where p.operation_id = p_op and p.role = 'counterpart' and s.service = 'mandao' and s.requested_by = p_user and o.status = 'confirmed'
$$;

-- ════════════════════ (2) El pago y la calificación del Mandao ════════════════════
create table if not exists mandao_orders (
  operation_id   bigint primary key references shipments (operation_id),
  city_id        text not null references cities (id),
  user_id        uuid not null references users (id),
  pm             text not null check (pm ~ '^pm_[A-Za-z0-9_]{3,200}$'),        -- el método de pago de Stripe (en el sandbox, pm_sim_…); nunca el número
  customer       text check (customer ~ '^cus_[A-Za-z0-9]{3,200}$'),
  tip_cents      integer not null default 0 check (tip_cents between 0 and 20000),  -- la propina de al pedir (100 % del repartidor)
  seen_cents     integer not null check (seen_cents >= 0),                    -- el total que la persona vio al pagar
  stars          smallint check (stars between 1 and 5),
  note           text check (char_length(btrim(note)) between 1 and 300),
  rated_leg_id   bigint references delivery_legs (id),
  rated_driver   uuid references users (id),
  rated_at       timestamptz,
  created_at     timestamptz not null default now(),
  constraint mandao_orders_calificacion check ((stars is null) = (rated_at is null) and (stars is null) = (rated_leg_id is null) and (note is null or stars is not null))
);
create index if not exists mandao_orders_persona on mandao_orders (user_id, created_at desc);
create index if not exists mandao_orders_repartidor on mandao_orders (rated_driver, rated_at desc) where rated_driver is not null;
create index if not exists mandao_orders_ciudad on mandao_orders (city_id, created_at desc);

create or replace function mandao_orders_antes() returns trigger language plpgsql as $$
declare s shipments; l delivery_legs;
begin
  if tg_op = 'DELETE' then raise exception 'mandao_orders: nada se borra'; end if;
  if tg_op = 'INSERT' then
    select * into s from shipments where operation_id = new.operation_id;
    if s.operation_id is null or s.service <> 'mandao' or s.requested_by <> new.user_id then raise exception 'mandao: el pago es de un Mandao de quien lo pide'; end if;
    new.city_id := s.city_id; new.created_at := now();
    new.stars := null; new.note := null; new.rated_leg_id := null; new.rated_driver := null; new.rated_at := null;
    return new;
  end if;
  -- La purga de una cuenta borrada (tl.purga = 'si'; mapa de datos: mandao_orders.user_id → seudonimizar, set note = null) solo vacía la nota.
  if coalesce(current_setting('tl.purga', true), '') = 'si' and new.note is null
     and (new.operation_id, new.city_id, new.user_id, new.pm, new.customer, new.tip_cents, new.seen_cents, new.stars, new.rated_leg_id, new.rated_driver, new.rated_at, new.created_at)
         is not distinct from (old.operation_id, old.city_id, old.user_id, old.pm, old.customer, old.tip_cents, old.seen_cents, old.stars, old.rated_leg_id, old.rated_driver, old.rated_at, old.created_at) then
    return new;
  end if;
  -- Lo pagado no cambia. Solo la calificación, UNA vez.
  if (new.operation_id, new.city_id, new.user_id, new.pm, new.customer, new.tip_cents, new.seen_cents, new.created_at)
     is distinct from (old.operation_id, old.city_id, old.user_id, old.pm, old.customer, old.tip_cents, old.seen_cents, old.created_at) then
    raise exception 'mandao_orders: lo pagado no se edita';
  end if;
  if old.stars is not null then raise exception 'mandao: ya calificaste este Mandao'; end if;
  if new.stars is null then return new; end if;
  -- El tramo calificado: el último entregado del Mandao, y su repartidor.
  select * into l from delivery_legs x where x.operation_id = new.operation_id and x.status = 'delivered' order by x.seq desc limit 1;
  if l.id is null then raise exception 'mandao: se califica un Mandao entregado'; end if;
  if (select status from operations where id = new.operation_id) <> 'done' then raise exception 'mandao: se califica cuando termina'; end if;
  new.rated_leg_id := l.id;
  new.rated_driver := (select d.user_id from delivery_drivers d where d.id = l.driver_id);
  new.rated_at := now();
  return new;
end $$;
drop trigger if exists mandao_orders_antes on mandao_orders;
create trigger mandao_orders_antes before insert or update or delete on mandao_orders for each row execute function mandao_orders_antes();

-- ════════════════════ (3) La propina de después ════════════════════
alter table leg_charges add column if not exists after_delivery boolean not null default false;
drop index if exists leg_charges_vivo;
create unique index if not exists leg_charges_vivo on leg_charges (leg_id, kind, after_delivery) where status not in ('released', 'failed');

create or replace function leg_charges_propina_despues() returns trigger language plpgsql as $$
declare l delivery_legs;
begin
  if tg_op = 'UPDATE' then
    if new.after_delivery is distinct from old.after_delivery then raise exception 'leg_charges: el momento de la propina no cambia'; end if;
    return new;
  end if;
  if not new.after_delivery then return new; end if;
  if new.kind <> 'tip' then raise exception 'leg_charges: después de entregar solo va propina'; end if;
  select * into l from delivery_legs where id = new.leg_id;
  if l.id is null or l.status <> 'delivered' then raise exception 'leg_charges: la propina de después es de un tramo entregado'; end if;
  return new;
end $$;
drop trigger if exists leg_charges_propina_despues on leg_charges;
create trigger leg_charges_propina_despues before insert or update on leg_charges for each row execute function leg_charges_propina_despues();

-- Cada cobro de un tramo queda en SU operación (la cancelación y la vuelta llegaban sin ella: «Tus Mandaos», el seguimiento y los reportes por
-- operación no las veían). Si no viene, la pone la base desde el tramo; si viene otra, no entra. (Guardián cobroConSuOperacion.)
create or replace function leg_charges_operacion() returns trigger language plpgsql as $$
declare op bigint;
begin
  select l.operation_id into op from delivery_legs l where l.id = new.leg_id;
  if op is null then return new; end if;
  if new.operation_id is null then new.operation_id := op;
  elsif new.operation_id <> op then raise exception 'leg_charges: la operación es la del tramo';
  end if;
  return new;
end $$;
drop trigger if exists leg_charges_operacion on leg_charges;
create trigger leg_charges_operacion before insert on leg_charges for each row execute function leg_charges_operacion();

-- ════════════════════ (4) Cancelar con el repartidor en camino ════════════════════
create or replace function delivery_legs_cancelar_con_cargo() returns trigger language plpgsql as $$
declare cargo integer;
begin
  if new.status is not distinct from old.status or new.status <> 'cancelled' or old.status not in ('accepted', 'at_pickup') then return new; end if;
  if coalesce(current_setting('tl.tramo_rol', true), '') <> 'requester' then return new; end if;
  if not exists (select 1 from shipments s where s.operation_id = new.operation_id and s.service = 'mandao') then return new; end if;
  select r.cancel_cents into cargo from delivery_quotes q join delivery_rates r on r.id = q.rate_id where q.id = new.quote_id;
  if coalesce(cargo, 0) > 0 and not exists (select 1 from leg_charges c where c.leg_id = new.id and c.kind = 'cancel' and c.status in ('captured', 'partially_refunded', 'refunded')) then
    raise exception 'mandao: cancelar con el repartidor en camino cobra la cancelación';
  end if;
  return new;
end $$;
drop trigger if exists delivery_legs_cancelar_con_cargo on delivery_legs;
create trigger delivery_legs_cancelar_con_cargo before update of status on delivery_legs for each row execute function delivery_legs_cancelar_con_cargo();

-- (4b) El cobro de la cancelación y el «Recogí» no se cruzan. Los dos toman el candado del tramo y miran DESPUÉS de tenerlo (cada sentencia ve lo ya
-- confirmado): si el cobro llegó primero, el repartidor no avanza; si el «Recogí» llegó primero, el cobro no nace.
create or replace function leg_charges_cancelar_tramo() returns trigger language plpgsql as $$
declare st text;
begin
  if new.kind <> 'cancel' then return new; end if;
  select l.status into st from delivery_legs l where l.id = new.leg_id for update;
  -- El cobro de algo que todavía no es un tramo de delivery_legs (leg_id sin llave foránea: 9w-12) pasa, como en leg_charges_dueno (0271).
  if st is not null and st not in ('accepted', 'at_pickup') then raise exception 'leg_charges: la cancelación se cobra con el repartidor en camino (%)', st; end if;
  return new;
end $$;
drop trigger if exists leg_charges_cancelar_tramo on leg_charges;
create trigger leg_charges_cancelar_tramo before insert on leg_charges for each row execute function leg_charges_cancelar_tramo();

create or replace function delivery_legs_cancelando() returns trigger language plpgsql as $$
begin
  if new.status is not distinct from old.status or old.status not in ('accepted', 'at_pickup') or new.status not in ('at_pickup', 'picked_up') then return new; end if;
  perform 1 from delivery_legs l where l.id = new.id for update;
  if exists (select 1 from leg_charges c where c.leg_id = new.id and c.kind = 'cancel' and c.status in ('pending', 'held', 'captured', 'partially_refunded')) then
    raise exception 'tramo: quien lo pidió lo está cancelando';
  end if;
  return new;
end $$;
drop trigger if exists delivery_legs_cancelando on delivery_legs;
create trigger delivery_legs_cancelando before update of status on delivery_legs for each row execute function delivery_legs_cancelando();

-- ════════════════════ (5) Un precio viejo no se ata ════════════════════
create or replace function tramo_atar_cotizacion(p_leg bigint, p_quote bigint) returns delivery_legs language plpgsql as $$
declare l delivery_legs; q delivery_quotes; s shipments;
begin
  select * into l from delivery_legs where id = p_leg for update;
  if l.id is null then raise exception 'tramo: no existe'; end if;
  if l.quote_id is not null then raise exception 'tramo: ya tiene su cotización'; end if;
  if l.status not in ('scheduled', 'waiting_counterpart') then raise exception 'tramo: ya no se cotiza (%)', l.status; end if;
  if l.pickup is null or l.dropoff is null then raise exception 'tramo: sin recogida o entrega'; end if;
  select * into q from delivery_quotes where id = p_quote for update;
  if q.id is null or q.leg_id is not null or q.purged_at is not null then raise exception 'tramo: esa cotización no se puede atar'; end if;
  if q.expires_at <= now() then raise exception 'tramo: la cotización venció'; end if;
  -- 0277: de la tarifa VIGENTE (si cambió entre la cotización y el pago, se vuelve a cotizar).
  if q.rate_id is distinct from (reparto_tarifa_vigente(l.city_id)).id then raise exception 'tramo: la tarifa cambió'; end if;
  select * into s from shipments where operation_id = l.operation_id;
  if q.city_id <> l.city_id or q.kind <> s.service then raise exception 'tramo: la cotización es de otro tipo o de otra ciudad'; end if;
  if not st_dwithin(q.pickup, l.pickup, 100) or not st_dwithin(q.dropoff, l.dropoff, 100) then raise exception 'tramo: la cotización es de otro viaje'; end if;
  update delivery_quotes set leg_id = l.id where id = q.id;
  perform set_config('tl.tramo_atar', '1', true);
  update delivery_legs set quote_id = q.id where id = l.id returning * into l;
  perform set_config('tl.tramo_atar', '', true);
  return l;
end $$;

-- ════════════════════ (6) El SMS con el link de la otra persona ════════════════════
-- Su texto se edita en Super Admin › Notificaciones (ES y EN; sale con los dos: no sabemos el idioma de quien lo recibe). Siempre lleva {enlace}.
-- Genérico («míralo aquí»): el link puede ser para poner la dirección o para elegir la hora.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('mandao_link', 'tx', null, true, 'siempre', false, '{"es":"Te mandan un Mandao","en":"Someone is sending you a Mandao"}', '{"es":"{quien} te manda un Mandao por To''Latino. Míralo aquí: {enlace}","en":"{quien} is sending you a Mandao on To''Latino. See it here: {enlace}"}')
on conflict (key) do nothing;

commit;
