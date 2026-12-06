-- 0302 · Encargo 9w-12n1 (dos líneas de LAUNCH con «→ 9w-12»). Solo expande; nada se borra (estados).
-- (1) LAUNCH «Restos de "Resolver a mano" y de la corrida (9w-12j2)» · El pago a un repartidor cuya transferencia Stripe tiene VARIAS veces (la consulta
--     por su dato, drvpago-<pago>, contesta «varios»: p. ej. la llave volvió a valer porque Stripe tardó en enseñar la primera) no tenía camino: el pago
--     quedaba «creado» para siempre con su alerta gateway_review y el dinero de más en la cuenta del repartidor. Ahora una persona con Transacciones ›
--     aprobar pulsa «Revertir lo que sobra» (Repartidores › Pagos y costos) y el SERVIDOR decide con lo que Stripe contesta en ese momento: vale la primera
--     transferencia con el monto del pago (el pago sigue con ella hacia su payout) y cada una de las demás se revierte entera, con su intención propia en
--     driver_payout_extra_reversals: una por transferencia (unique), anotada ANTES de ir a Stripe, con su llave (drvrevx-<id>) y su dato buscable; hecha solo
--     cuando Stripe contesta con su trr_; «sin respuesta» no es «no»; pasada la llave se le pregunta a Stripe (gateway_checks) como a las demás. Nada se
--     borra, la ciudad del pago, quién lo decidió y su nota quedan en la fila; la auditoría es solo inserción (audit_entries).
-- (2) LAUNCH «El despacho puede arrancar una ida programada con la verificación de su vuelta pendiente (9w-12m1)» · despacho_programados (la de 0287,
--     igual) ya no abre la ida de un Mandao mientras el banco verifica el pago de su vuelta (el cobro de la vuelta pendiente con su intento y una
--     verificación viva, o vencida hace menos de 2 minutos: el barrido la cierra a los 2 minutos, mandao-cliente › verificacionVencida). Confirmada, la ida
--     sale en la siguiente vuelta del despacho; vencida, la vuelta se cancela sola sin cargo y la ida sigue sola (decisión 9w-12n1; el plan no lo dice).
-- compatible: la tabla es nueva (la app anterior no la lee ni la escribe) y la restricción de gateway_checks solo admite un valor más; despacho_programados
-- conserva su firma y su forma: la app anterior la llama igual y solo recibe menos filas mientras una vuelta espera a su banco.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ (1) Las reversiones por transferencia de un pago con varias en Stripe ════════════════════
create table if not exists driver_payout_extra_reversals (
  id                 bigint generated always as identity primary key,
  payout_id          bigint not null references driver_payouts (id),
  city_id            text not null references cities (id),
  kept_transfer_id   text not null check (kept_transfer_id ~ '^tr_[A-Za-z0-9_-]{3,250}$'),
  transfer_id        text not null unique check (transfer_id ~ '^tr_[A-Za-z0-9_-]{3,250}$'),
  amount_cents       integer not null check (amount_cents > 0),
  -- Cuándo la creó Stripe (lo que dijo la consulta: «creado»): la conciliación la cuenta ese día, no el de la decisión (un cruce de medianoche no
  -- deja una diferencia). Sin ese dato, created_at.
  stripe_created_at  timestamptz,
  idem_key           text not null unique check (idem_key ~ '^drvrevx-[0-9]{1,18}$'),
  status             text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  stripe_reversal_id text unique check (stripe_reversal_id ~ '^trr_[A-Za-z0-9_-]{3,250}$'),
  attempts           smallint not null default 0 check (attempts between 0 and 10000),
  last_error         text check (char_length(last_error) <= 120),
  sent_at            timestamptz,
  last_sent_at       timestamptz,
  gateway_ref        text check (gateway_ref ~ '^driver_payout_extra_reversals:[0-9]{1,18}$'),
  key_from           timestamptz,
  key_n              smallint not null default 0 check (key_n between 0 and 100),
  check_id           bigint references gateway_checks (id),
  staff_id           uuid not null references users (id),
  note               text not null check (char_length(btrim(note)) between 4 and 500),
  created_at         timestamptz not null default now(),
  done_at            timestamptz,
  constraint driver_payout_extra_reversals_hecha check ((status = 'done') = (done_at is not null and stripe_reversal_id is not null)),
  constraint driver_payout_extra_reversals_otra check (transfer_id <> kept_transfer_id)
);
create index if not exists driver_payout_extra_reversals_vivas on driver_payout_extra_reversals ((coalesce(key_from, created_at)), id) where status = 'pending';
create index if not exists driver_payout_extra_reversals_dia on driver_payout_extra_reversals (done_at) where status = 'done';
create index if not exists driver_payout_extra_reversals_creadas on driver_payout_extra_reversals (created_at);
create index if not exists driver_payout_extra_reversals_dia_stripe on driver_payout_extra_reversals ((coalesce(stripe_created_at, created_at)));
create index if not exists driver_payout_extra_reversals_pago on driver_payout_extra_reversals (payout_id);
create index if not exists driver_payout_extra_reversals_ciudad on driver_payout_extra_reversals (city_id, created_at desc);

create or replace function driver_payout_extra_reversals_antes() returns trigger language plpgsql as $$
declare p driver_payouts;
begin
  if tg_op = 'DELETE' then raise exception 'driver_payout_extra_reversals: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    -- Solo la transferencia que sobra de un pago que sigue «creado» y ya quedó con la que vale (la misma transacción de la decisión).
    select * into p from driver_payouts x where x.id = new.payout_id;
    if p.id is null or p.status <> 'created' or p.transfer_id is null or p.transfer_id <> new.kept_transfer_id then
      raise exception 'driver_payout_extra_reversals: solo lo que sobra de un pago en camino que ya quedó con la transferencia que vale';
    end if;
    new.city_id := p.city_id; new.idem_key := 'drvrevx-' || new.id;
    new.status := 'pending'; new.stripe_reversal_id := null; new.attempts := 0; new.last_error := null; new.sent_at := null; new.last_sent_at := null;
    new.gateway_ref := null; new.key_from := null; new.key_n := 0; new.created_at := now(); new.done_at := null;
    return new;
  end if;
  if (new.payout_id, new.city_id, new.kept_transfer_id, new.transfer_id, new.amount_cents, new.stripe_created_at, new.idem_key, new.check_id, new.staff_id, new.note, new.created_at) is distinct from
     (old.payout_id, old.city_id, old.kept_transfer_id, old.transfer_id, old.amount_cents, old.stripe_created_at, old.idem_key, old.check_id, old.staff_id, old.note, old.created_at) then
    raise exception 'driver_payout_extra_reversals: de una reversión solo cambian su estado, su id de Stripe, su envío y sus intentos';
  end if;
  if old.stripe_reversal_id is not null and new.stripe_reversal_id is distinct from old.stripe_reversal_id then raise exception 'driver_payout_extra_reversals: el id de Stripe se escribe una vez'; end if;
  if old.gateway_ref is not null and new.gateway_ref is distinct from old.gateway_ref then raise exception 'driver_payout_extra_reversals: gateway_ref se anota una vez'; end if;
  if new.gateway_ref is not null and new.gateway_ref <> ('driver_payout_extra_reversals:' || new.id) then raise exception 'driver_payout_extra_reversals: gateway_ref es el de esta fila'; end if;
  if old.sent_at is not null and new.sent_at is distinct from old.sent_at then raise exception 'driver_payout_extra_reversals: la primera vez que se mandó se escribe una vez'; end if;
  if (new.sent_at, new.gateway_ref, new.last_sent_at) is distinct from (old.sent_at, old.gateway_ref, old.last_sent_at) and old.status <> 'pending' then
    raise exception 'driver_payout_extra_reversals: solo en camino se anota que se manda';
  end if;
  if (new.key_from, new.key_n) is distinct from (old.key_from, old.key_n) and (old.status <> 'pending' or old.sent_at is null
      or new.key_from is null or new.key_n <> old.key_n + 1 or new.key_from < coalesce(old.key_from, old.created_at) + interval '23 hours') then
    raise exception 'driver_payout_extra_reversals: la llave vuelve a valer una vez por ventana, en camino y ya mandada';
  end if;
  if new.attempts < old.attempts then raise exception 'driver_payout_extra_reversals: los intentos solo crecen'; end if;
  if new.status <> old.status and not (old.status = 'pending' and new.status in ('done', 'failed')) then raise exception 'driver_payout_extra_reversals: de % no se pasa a %', old.status, new.status; end if;
  if new.status = 'done' and old.status <> 'done' then new.done_at := now(); end if;
  return new;
end $$;
drop trigger if exists driver_payout_extra_reversals_antes on driver_payout_extra_reversals;
create trigger driver_payout_extra_reversals_antes before insert or update or delete on driver_payout_extra_reversals for each row execute function driver_payout_extra_reversals_antes();
drop trigger if exists driver_payout_extra_reversals_sin_truncate on driver_payout_extra_reversals;
create trigger driver_payout_extra_reversals_sin_truncate before truncate on driver_payout_extra_reversals for each statement execute function reparto_solo_insercion();

-- La consulta a la pasarela por su dato (consulta-pasarela › consultar), anotada como las demás.
alter table gateway_checks drop constraint if exists gateway_checks_subject_kind_check;
alter table gateway_checks add constraint gateway_checks_subject_kind_check
  check (subject_kind in ('subscription_charges', 'offsession_charges', 'event_settlements', 'hold_renewals', 'gateway_refunds', 'refunds', 'event_settlement_reversals',
                          'sponsorship_refunds', 'leg_charge_refunds', 'driver_payout_reversals', 'driver_payouts', 'leg_charges', 'driver_payout_extra_reversals')) not valid;
alter table gateway_checks validate constraint gateway_checks_subject_kind_check;

-- ════════════════════ (2) La ida programada espera a la verificación de su vuelta ════════════════════
create or replace function despacho_programados() returns table (leg_id bigint, operation_id bigint) language plpgsql as $$
declare x record;
begin
  for x in select l.id, l.operation_id from delivery_legs l join shipments s on s.operation_id = l.operation_id
            where l.status = 'scheduled' and l.seq = 1 and l.quote_id is not null and s.window_start is not null and s.when_mode in ('later', 'counterpart')
              and s.window_start <= now() + make_interval(mins => cfg_int('despacho_programado_min'))
              -- 0302 · Mientras el banco verifica el pago de la vuelta (o hasta 2 minutos después de vencer, cuando el barrido la cancela), la ida espera.
              and not exists (select 1 from delivery_legs v join leg_charges c on c.leg_id = v.id
                               where v.operation_id = l.operation_id and v.seq = 2 and v.status = 'scheduled'
                                 and c.kind = 'leg' and not c.after_delivery and c.status = 'pending' and c.pi is not null
                                 and exists (select 1 from payment_actions a where a.base_idem = 'tramo-' || c.id and a.expires_at > now() - interval '2 minutes'))
              and not (s.service = 'mandao' and exists (select 1 from users u where u.id = s.requested_by and u.delete_at is not null))
            order by s.window_start, l.id limit 200 for update of l skip locked loop
    perform tramo_mover(x.id, 'searching', null, 'system', null, 'Programado: buscamos repartidor antes de la ventana', null, null, null);
    leg_id := x.id; operation_id := x.operation_id;
    return next;
  end loop;
end $$;

commit;
