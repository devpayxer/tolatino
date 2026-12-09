-- 0318 · Modo por cuenta (9 dic, revisión de encargo-modocuenta): el martes del organizador nunca transfiere desde un saldo que no recibió el dinero.
-- En el sandbox con la clave de PRUEBA de Stripe conviven los dos lados: los cobros simulados (pi_sim_, el simulador) y los de Stripe de prueba. Un cobro
-- de boletos es de la plataforma y el martes se le transfiere al organizador: la cuenta que recibe tiene que ser del lado de los cobros de la fecha.
-- (1) evt_liq_otro_lado(fecha, cuenta): ¿algún cobro de boletos capturado de la fecha es del otro lado que la cuenta? (pi_sim_ frente a acct_sim_).
-- (2) hold_kind 'modo' (retenida por eso; sale sola cuando ya no hay cruce: lib/evt-liquidacion › liquidar). Solo se ensancha el check.
-- (3) event_settlements_antes (la de 0110, igual salvo dos cosas): no pasa a 'paying' con cobros del otro lado (evt_liq_modo), y una en camino que nunca se
--     mandó (sin sent_at ni transferencia) puede volver a retenida por 'modo' (pagarUna; antes quedaba en camino para siempre).
-- (4) driver_sin_cubrir(persona, simulado, pago): lo ganado con cobros de tramos de ese lado (sin los devueltos enteros) menos lo que ya sacaron los pagos
--     hacia cuentas de ese lado (los que salieron o están en camino; no el pago que se pregunta). lib/repartidor-dinero › saldoDelOtroLado frena el pago
--     al repartidor si del otro lado que su cuenta queda algo sin cubrir. Solo lee; la app solo la pide fuera de producción.
-- En producción todo es real: nunca hay cruce y nada cambia.
-- compatible: el check solo se ensancha (la app anterior nunca escribe 'modo'); la función nueva solo lee; el trigger frena solo un cruce de lados que la
-- app anterior no podía producir en producción, y la vuelta a retenida solo la pide la app nueva.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function evt_liq_otro_lado(fid bigint, cuenta text) returns boolean language sql stable as $$
  select cuenta is not null and exists (
    select 1 from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.transfer_group is not null
     where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = fid and p.status in ('captured', 'partially_refunded', 'refunded')
       and (left(p.stripe_payment_intent, 7) = 'pi_sim_') <> (left(cuenta, 9) = 'acct_sim_'))
$$;

alter table event_settlements drop constraint if exists event_settlements_hold_kind_check;
alter table event_settlements add constraint event_settlements_hold_kind_check check (hold_kind in ('disputa', 'nuevo', 'admin', 'cuenta', 'devolucion', 'modo')) not valid;

create or replace function event_settlements_antes() returns trigger language plpgsql as $$
declare d event_dates; e events; tz text; k record; a stripe_accounts; deuda int;
begin
  if tg_op = 'DELETE' then raise exception 'una liquidación no se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    select * into d from event_dates where id = new.event_date_id;
    if not found then raise exception 'esa fecha no existe'; end if;
    select * into e from events where id = d.event_id;
    select timezone into tz from cities where id = d.city_id;
    new.event_id := d.event_id; new.business_id := e.business_id; new.city_id := d.city_id;
    new.pay_on := evt_pago_dia((d.ends_at at time zone tz)::date);
    new.idem_key := 'evt-liq-' || new.event_date_id;
    new.status := 'pending'; new.hold_kind := null; new.hold_note := null; new.held_at := null; new.held_by := null;
    new.released_at := null; new.released_by := null; new.release_note := null;
    new.gross_cents := 0; new.fee_cents := 0; new.refunded_cents := 0; new.disputed_cents := 0; new.base_cents := 0; new.carry_cents := 0; new.net_cents := 0;
    new.destination := null; new.transfer_id := null; new.attempts := 0; new.last_error := null; new.paying_at := null; new.paid_at := null;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  if (new.event_date_id, new.event_id, new.business_id, new.city_id, new.idem_key, new.created_at) is distinct from (old.event_date_id, old.event_id, old.business_id, old.city_id, old.idem_key, old.created_at) then
    raise exception 'de una liquidación no cambia de qué fecha es';
  end if;
  new.updated_at := now();
  -- 0318 · En camino SIN haberse mandado nunca (sent_at y transferencia nulos) y con cobros del otro lado que la cuenta que recibe: vuelve a retenida por
  -- «modo» (lib/evt-liquidacion › pagarUna, en su transacción con su auditoría). Lo calculado se suelta: se calcula otra vez al volver a pagarse.
  if old.status = 'paying' and new.status = 'held' and new.hold_kind = 'modo' then
    if old.sent_at is not null or old.transfer_id is not null then raise exception 'evt_liq_estado: una liquidación ya mandada no vuelve a retenida'; end if;
    if not evt_liq_otro_lado(old.event_date_id, old.destination) then raise exception 'evt_liq_estado: solo vuelve a retenida si sus cobros son del otro lado que la cuenta'; end if;
    new.gross_cents := 0; new.fee_cents := 0; new.refunded_cents := 0; new.disputed_cents := 0; new.base_cents := 0; new.carry_cents := 0; new.net_cents := 0;
    new.destination := null; new.paying_at := null; new.paid_at := null; new.transfer_id := null; new.pay_on := old.pay_on;
    new.held_at := now(); new.held_by := null;
    return new;
  end if;
  -- Ya en camino o pagada: lo calculado no cambia (los reintentos van con la misma llave y el mismo monto).
  if old.status in ('paying', 'paid', 'reversed') then
    if (new.gross_cents, new.fee_cents, new.refunded_cents, new.disputed_cents, new.base_cents, new.carry_cents, new.net_cents, new.destination, new.pay_on, new.paying_at)
       is distinct from (old.gross_cents, old.fee_cents, old.refunded_cents, old.disputed_cents, old.base_cents, old.carry_cents, old.net_cents, old.destination, old.pay_on, old.paying_at) then
      raise exception 'evt_liq_fija: lo que se transfiere ya quedó fijo';
    end if;
    if old.transfer_id is not null and new.transfer_id is distinct from old.transfer_id then raise exception 'evt_liq_fija: la transferencia ya quedó'; end if;
    if new.status is distinct from old.status and not ((old.status = 'paying' and new.status = 'paid') or (old.status = 'paid' and new.status = 'reversed')) then
      raise exception 'evt_liq_estado: % no pasa a %', old.status, new.status;
    end if;
    return new;
  end if;
  -- Pendiente o retenida: solo cambia el estado (y su motivo); los montos se escriben al pagar.
  if new.status is distinct from old.status and not ((old.status = 'pending' and new.status in ('held', 'paying')) or (old.status = 'held' and new.status = 'pending')) then
    raise exception 'evt_liq_estado: % no pasa a %', old.status, new.status;
  end if;
  if new.status <> 'paying' then
    new.gross_cents := old.gross_cents; new.fee_cents := old.fee_cents; new.refunded_cents := old.refunded_cents; new.disputed_cents := old.disputed_cents;
    new.base_cents := old.base_cents; new.carry_cents := old.carry_cents; new.net_cents := old.net_cents; new.destination := old.destination; new.pay_on := old.pay_on;
    new.paying_at := null; new.paid_at := null; new.transfer_id := null;
    return new;
  end if;
  -- → 'paying': todo lo que la regla pide, en la base.
  select * into d from event_dates where id = new.event_date_id;
  select * into e from events where id = d.event_id;
  select timezone into tz from cities where id = d.city_id;
  new.pay_on := old.pay_on;
  if d.ends_at > now() then raise exception 'evt_liq_antes: la fecha todavía no termina'; end if;
  if (now() at time zone tz)::date < old.pay_on then raise exception 'evt_liq_antes: se paga el % (el martes después de la fecha)', old.pay_on; end if;
  select * into k from evt_liq_calc(new.event_date_id);
  if k.abiertas > 0 then raise exception 'evt_liq_disputa: hay una disputa abierta en esta fecha'; end if;
  if k.pendientes > 0 then raise exception 'evt_liq_devolucion: hay devoluciones pendientes en esta fecha'; end if;
  if k.retenidos > 0 then raise exception 'evt_liq_cobro: hay cobros a medias en esta fecha'; end if;
  if k.vivos_cx > 0 then raise exception 'evt_liq_cancelada: la fecha se canceló y todavía hay boletos sin devolver'; end if;
  if evt_liq_retener_nuevo(new.event_id, new.business_id) then raise exception 'evt_liq_nuevo: primer evento de un organizador nuevo sobre el tope: lo revisa Confianza'; end if;
  select * into a from stripe_accounts where business_id = new.business_id;
  if not found or a.stripe_account_id is null or not a.payouts_enabled or a.payouts_paused then raise exception 'evt_liq_cuenta: la cuenta de cobro no recibe pagos'; end if;
  -- 0318 · Nunca a 'paying' con cobros de boletos del otro lado que la cuenta que recibe (simulados hacia una cuenta de Stripe, o al revés).
  if evt_liq_otro_lado(new.event_date_id, a.stripe_account_id) then raise exception 'evt_liq_modo: los cobros de esta fecha son del otro lado que la cuenta de cobro'; end if;
  -- El candado de las liquidaciones del negocio: dos a la vez no descuentan la misma deuda.
  perform pg_advisory_xact_lock(hashtext('evt-liq:' || new.business_id));
  deuda := evt_liq_deuda(new.business_id, new.id);
  new.gross_cents := k.gross; new.fee_cents := k.fee; new.refunded_cents := k.refunded; new.disputed_cents := k.disputed; new.base_cents := k.base;
  new.carry_cents := least(k.base, deuda); new.net_cents := k.base - least(k.base, deuda);
  new.destination := a.stripe_account_id; new.paying_at := now(); new.hold_kind := null; new.hold_note := null; new.transfer_id := null; new.paid_at := null;
  return new;
end $$;
-- (4) Lo de un lado (simulado o de Stripe) que el repartidor ganó y todavía no sacó por una cuenta de ese mismo lado. Por persona: driver_ledger_persona y
-- driver_payouts_persona.
create or replace function driver_sin_cubrir(u uuid, sim boolean, pago bigint) returns bigint language sql stable as $$
  select coalesce((select sum(l.amount_cents) from driver_ledger l join leg_charges c on c.id = l.charge_id
                    where l.user_id = u and l.kind in ('delivery_pay', 'tip', 'return_pay', 'cancel_pay') and c.status <> 'refunded' and c.simulated = sim), 0)
       - coalesce((select sum(x.amount_cents + x.fee_cents) from driver_payouts x
                    where x.user_id = u and x.id <> pago and x.status not in ('failed', 'reversed') and not (x.status = 'created' and x.sent_at is null)
                      and (left(x.stripe_account_id, 9) = 'acct_sim_') = sim), 0)
$$;

drop trigger if exists event_settlements_antes on event_settlements;
create trigger event_settlements_antes before insert or update or delete on event_settlements for each row execute function event_settlements_antes();

commit;
