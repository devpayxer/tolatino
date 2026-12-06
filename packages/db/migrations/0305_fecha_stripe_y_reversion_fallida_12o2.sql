-- 0305 · Encargo 9w-12o2. Solo expande; nada se borra (estados).
-- (1) LAUNCH «driver_payouts.transferred_at con la hora del servidor» · transferred_at (0269) lo pone la base con now() al anotar la transferencia, también
--     cuando la anota la consulta a Stripe días después: la conciliación la contaba el día del servidor, no el de Stripe. Columna NUEVA stripe_transferred_at:
--     cuándo creó Stripe la transferencia (su «created»), anotada por la app EN LA MISMA sentencia que transfer_id y nunca después. Las filas de antes quedan
--     como están (sin fecha de Stripe: la conciliación usa transferred_at). transferred_at no cambia de significado (cuándo la anotó el servidor).
--     La base: una vez, solo junto con su transferencia, nunca al nacer; una fecha fuera de lo posible (antes de que naciera el pago, o en el futuro, con
--     5 minutos de reloj) NO se guarda (queda null y cuenta la del servidor): la transferencia se anota igual (no perderla vale más que su fecha).
-- (2) LAUNCH «ejecutarReversionRepartidor reintenta con la misma llave aunque el error sea definitivo» · Un «no» definitivo de Stripe deja la reversión
--     fallida (lib) y lo retenido sigue retenido (driver_retenido no cambia: sigue sin reversal_id y sin «a mano»). Para que el equipo decida desde la
--     alerta, «Resolver a mano» vale también sobre una reversión de un pago de repartidor FALLIDA (antes solo pendiente: fallida, el dinero quedaba retenido
--     sin salida). Las demás reglas de driver_dinero_a_mano no cambian (persona y nota, una vez, 10 minutos tras el último envío).
--     Y una fallida que la consulta a Stripe encuentra HECHA (Stripe dijo que no y la había hecho, o «Resolver a mano» pregunta antes) pasa a hecha
--     (driver_payout_reversals_antes: de fallida a hecha, nunca la resuelta a mano): el pago queda «devuelto» por su trigger y lo retenido se suelta.
-- compatible: una columna nueva (null) y un índice nuevo; la app anterior no la escribe (queda null: cuenta la del servidor) y el índice de 0269 se queda.
begin;

alter table driver_payouts add column if not exists stripe_transferred_at timestamptz;

create or replace function driver_payouts_fecha_stripe() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.stripe_transferred_at is not null then raise exception 'driver_payouts: un pago nace sin fecha de Stripe'; end if;
    return new;
  end if;
  if old.stripe_transferred_at is not null and new.stripe_transferred_at is distinct from old.stripe_transferred_at then
    raise exception 'driver_payouts: la fecha de Stripe de la transferencia se escribe una vez';
  end if;
  if new.stripe_transferred_at is not null and old.stripe_transferred_at is null then
    if not (old.transfer_id is null and new.transfer_id is not null) then
      raise exception 'driver_payouts: la fecha de Stripe va junto con su transferencia (en la misma sentencia)';
    end if;
    if new.stripe_transferred_at < old.created_at - interval '5 minutes' or new.stripe_transferred_at > now() + interval '5 minutes' then
      new.stripe_transferred_at := null;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists driver_payouts_fecha_stripe on driver_payouts;
create trigger driver_payouts_fecha_stripe before insert or update on driver_payouts for each row execute function driver_payouts_fecha_stripe();

-- La conciliación busca por el día en que Stripe la creó (o, sin ella, el del servidor).
create index if not exists driver_payouts_transferido_dia_stripe on driver_payouts ((coalesce(stripe_transferred_at, transferred_at))) where transfer_id is not null;

-- «A mano» del dinero del repartidor (0278), y (0305) la reversión de un pago de repartidor que Stripe rechazó: fallida, también se resuelve a mano.
create or replace function driver_dinero_a_mano() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.manual_at is not null or new.manual_by is not null or new.manual_note is not null then raise exception 'dinero_a_mano: nace sin resolver a mano'; end if;
    return new;
  end if;
  if old.manual_at is not null and (new.manual_at, new.manual_by, new.manual_note) is distinct from (old.manual_at, old.manual_by, old.manual_note) then
    raise exception 'dinero_a_mano: ya se resolvió a mano (no se cambia)';
  end if;
  if old.manual_at is null and (new.manual_by, new.manual_note) is distinct from (old.manual_by, old.manual_note) and new.manual_at is null then
    raise exception 'dinero_a_mano: quién y la nota van con «a mano»';
  end if;
  if new.manual_at is not null and old.manual_at is null then
    if old.status <> 'pending' and not (tg_table_name = 'driver_payout_reversals' and old.status = 'failed') then
      raise exception 'dinero_a_mano: solo lo que sigue pendiente se resuelve a mano';
    end if;
    if new.manual_by is null or new.manual_note is null then raise exception 'dinero_a_mano: falta quién y la nota'; end if;
    if old.attempts < 1 and coalesce(old.sent_at, old.created_at) > now() - interval '23 hours' then
      raise exception 'dinero_a_mano: primero Stripe tiene que haberla intentado (o pasar 23 h sin que nadie la mande)';
    end if;
    if old.last_sent_at > now() - interval '10 minutes' then
      raise exception 'dinero_a_mano_reciente: se mandó a Stripe hace menos de 10 minutos; espera y vuelve a intentarlo (Stripe puede no mostrarla todavía)';
    end if;
  end if;
  return new;
end $$;

-- 0305 · driver_payout_reversals_antes (de 0269) con el paso de fallida a hecha.
create or replace function driver_payout_reversals_antes() returns trigger language plpgsql as $$
declare p driver_payouts;
begin
  if tg_op = 'DELETE' then raise exception 'driver_payout_reversals: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    select * into p from driver_payouts x where x.id = new.payout_id;
    if p.id is null or p.status <> 'failed' or p.transfer_id is null then raise exception 'driver_payout_reversals: solo la transferencia de un pago fallido'; end if;
    new.city_id := p.city_id; new.transfer_id := p.transfer_id; new.amount_cents := p.amount_cents; new.idem_key := 'drvrev-' || p.id;
    new.status := 'pending'; new.stripe_reversal_id := null; new.attempts := 0; new.sent_at := null; new.last_sent_at := null; new.gateway_ref := null;
    new.key_from := null; new.key_n := 0; new.manual_at := null; new.created_at := now(); new.done_at := null;
    return new;
  end if;
  if (new.payout_id, new.city_id, new.transfer_id, new.amount_cents, new.idem_key, new.created_at) is distinct from
     (old.payout_id, old.city_id, old.transfer_id, old.amount_cents, old.idem_key, old.created_at) then
    raise exception 'driver_payout_reversals: de una reversión solo cambian su estado, su id de Stripe, su envío y sus intentos';
  end if;
  if old.stripe_reversal_id is not null and new.stripe_reversal_id is distinct from old.stripe_reversal_id then raise exception 'driver_payout_reversals: el id de Stripe se escribe una vez'; end if;
  if old.gateway_ref is not null and new.gateway_ref is distinct from old.gateway_ref then raise exception 'driver_payout_reversals: gateway_ref se anota una vez'; end if;
  if new.gateway_ref is not null and new.gateway_ref <> ('driver_payout_reversals:' || new.id) then raise exception 'driver_payout_reversals: gateway_ref es el de esta fila'; end if;
  if (new.sent_at, new.gateway_ref) is distinct from (old.sent_at, old.gateway_ref) and old.status <> 'pending' then raise exception 'driver_payout_reversals: solo en camino se anota que se manda'; end if;
  if (new.key_from, new.key_n) is distinct from (old.key_from, old.key_n) and (old.status <> 'pending' or old.manual_at is not null or old.sent_at is null
      or new.key_from is null or new.key_n <> old.key_n + 1 or new.key_from < coalesce(old.key_from, old.created_at) + interval '23 hours') then
    raise exception 'driver_payout_reversals: la llave vuelve a valer una vez por ventana, en camino y ya mandada';
  end if;
  if old.manual_at is not null and new.manual_at is distinct from old.manual_at then raise exception 'driver_payout_reversals: «a mano» se anota una vez'; end if;
  -- 0305 · Y de fallida a hecha: Stripe dijo que no y después la consulta confirma que sí la hizo (nunca una resuelta a mano).
  if new.status <> old.status and not ((old.status = 'pending' and new.status in ('done', 'failed'))
                                       or (old.status = 'failed' and new.status = 'done' and old.manual_at is null and new.manual_at is null)) then
    raise exception 'driver_payout_reversals: de % no se pasa a %', old.status, new.status;
  end if;
  if new.status = 'done' and old.status <> 'done' then new.done_at := now(); end if;
  return new;
end $$;

commit;
