-- 0380 · Dinero (E2, 10 dic; LAUNCH 9t «una disputa sin cobro no frena "Devuelta por fuera"» y «la devolución de la cola de Soporte (sop-q) que Stripe da
-- por fallida resta lo que quizá nunca se sumó»). Idempotente; solo expande; nada se borra (estados).
--
-- (1) La disputa sin su cobro. lib/disputas › registrarDisputaEn anota payment_id nulo cuando no encuentra el cobro por su payment_intent (llegó antes que
--     el cobro, o es de otra cuenta). Esa disputa no la veían «Devuelta por fuera» (refunds_por_fuera, 0266), «Devolver otra vez» (refunds_otra_vez, 0209)
--     ni refunds_al_banco: con una abierta así, la persona podía recibir el dinero dos veces. Ahora:
--     · disputes.payment_intent guarda el intento de Stripe de la disputa (lo escribe registrarDisputaEn);
--     · la BASE la une a su cobro, en los dos órdenes y sin carrera: al insertarla (disputes_une_cobro, before insert) y cuando un cobro recibe ese
--       intento (payments_une_disputas, after insert or update of stripe_payment_intent). Los dos toman el candado de transacción del intento
--       (pg_advisory_xact_lock) antes de mirar: el segundo espera al primero y, en lectura confirmada, su siguiente sentencia ve lo que el otro escribió;
--     · al unirla tarde: el cobro con su failure_code de disputa, el caso de Colas con su negocio, linked_at (para avisar al negocio después: el barrido) y,
--       si ya estaba perdida o aceptada, refunds_al_banco (lo que el banco ya devolvió resuelve las fallidas de ese cobro, como al cerrarse);
--     · una disputa unida a su cobro no cambia de cobro (disputes_cobro_fijo);
--     · la que sigue sin cobro pasados 15 minutos abre la alerta 'dispute_unlinked' al equipo de dinero (lib/dinero-alertas, una por disputa; se cierra
--       sola al unirse).
-- (2) La devolución de la cola de Soporte (`sop-q<cola>`, app/admin/acciones-colas › decidirSop): lo devuelto de la solicitud lo suma el paso 3 de Colas
--     (al cerrar el caso). Si Stripe la daba por fallida antes de ese paso (o el paso nunca corrió), cobros › devolucionFallidaEnStripe restaba igual y se
--     comía lo de otra devolución de la misma solicitud. help_queue_refunds (solo inserción): la devolución de la cola que el paso 3 sumó, en la MISMA
--     transacción que la suma; el webhook resta solo si está ahí (una solicitud puede pasar por la cola más de una vez: una fila por devolución).
-- compatible: columnas nuevas que admiten null y una tabla nueva (la app anterior no las lee ni las escribe), triggers nuevos que solo escriben columnas
-- de disputas y cobros que la app anterior ya escribe con los mismos valores (payment_id, operation_id, business_id, city_id, failure_code) y un check
-- que solo se ensancha. Con la app anterior la disputa no guarda su intento (no se une sola: queda como antes, y su alerta la ve el equipo) y el paso 3
-- no deja la marca (el webhook de la app nueva no resta: el equipo lo ve en la alerta de la devolución fallida, como lo que no sumó).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── (1) La disputa sin su cobro ──
alter table disputes add column if not exists payment_intent text;
alter table disputes drop constraint if exists disputes_payment_intent_largo;
alter table disputes add constraint disputes_payment_intent_largo check (payment_intent is null or char_length(payment_intent) between 3 and 200) not valid;
alter table disputes add column if not exists linked_at timestamptz;
-- Las que esperan su cobro: por su intento (la unión) y por fecha (la alerta). Parciales: casi todas las disputas nacen unidas.
create index if not exists disputes_sin_cobro_pi_idx on disputes (payment_intent) where payment_id is null and leg_charge_id is null;
-- Revisión independiente (3, 4) · La alerta solo mira las que tienen intento (las de antes de 0380 no lo guardaron: no hay cómo unirlas y alertarían todas
-- de golpe) y de los últimos 30 días (el barrido no crece con el histórico).
create index if not exists disputes_sin_cobro_creado_idx on disputes (created_at) where payment_id is null and leg_charge_id is null and payment_intent is not null;
create index if not exists disputes_unida_tarde_idx on disputes (linked_at) where linked_at is not null;

-- El candado de un intento (el mismo para los dos órdenes). hashtextextended: 64 bits, sin choques en la práctica.
create or replace function disputa_candado_pi(pi text) returns void language sql as $$
  select pg_advisory_xact_lock(hashtextextended('disputa-pi:' || pi, 0))
$$;

-- Al insertar la disputa sin cobro y sin tramo: se busca su cobro con el candado del intento tomado.
create or replace function disputes_une_cobro() returns trigger language plpgsql as $$
declare p record;
begin
  if new.payment_id is not null or new.leg_charge_id is not null or new.payment_intent is null then return new; end if;
  perform disputa_candado_pi(new.payment_intent);
  select y.id, y.operation_id, y.business_id, y.city_id into p from payments y where y.stripe_payment_intent = new.payment_intent order by y.id desc limit 1;
  if found then
    new.payment_id := p.id; new.operation_id := coalesce(new.operation_id, p.operation_id); new.business_id := coalesce(new.business_id, p.business_id);
    new.city_id := coalesce(new.city_id, p.city_id);
  end if;
  return new;
end $$;
drop trigger if exists disputes_une_cobro on disputes;
create trigger disputes_une_cobro before insert on disputes for each row execute function disputes_une_cobro();

-- Una disputa unida a su cobro no cambia de cobro (ni vuelve a quedar sin él).
create or replace function disputes_cobro_fijo() returns trigger language plpgsql as $$
begin
  if old.payment_id is not null and new.payment_id is distinct from old.payment_id then
    raise exception 'disputa_cobro: una disputa unida a su cobro no cambia de cobro';
  end if;
  if old.linked_at is not null and new.linked_at is distinct from old.linked_at then raise exception 'disputa_cobro: linked_at lo pone la base una vez'; end if;
  if old.payment_intent is not null and new.payment_intent is distinct from old.payment_intent then raise exception 'disputa_cobro: el intento de la disputa no cambia'; end if;
  return new;
end $$;
drop trigger if exists disputes_cobro_fijo on disputes;
create trigger disputes_cobro_fijo before update on disputes for each row execute function disputes_cobro_fijo();

-- Cuando un cobro recibe su intento (al crearse o después): las disputas de ese intento que esperaban se unen a él, con todo lo que eso deja.
-- Revisión independiente (2) · Cada disputa en su propio bloque con excepción (subtransacción): si unir una (o lo que deja) falla, esa disputa queda como
-- estaba (sin cobro), se abre su alerta dispute_unlinked con el error y el cobro se escribe igual: un fallo aquí nunca tumba el INSERT del cobro.
-- El orden de los candados es siempre el intento y después la fila (como lib/disputas › registrarDisputaEn y candadoDeDisputa).
create or replace function payments_une_disputas() returns trigger language plpgsql as $$
declare v record; d record;
begin
  if tg_op = 'UPDATE' and old.stripe_payment_intent is not distinct from new.stripe_payment_intent then return null; end if;
  perform disputa_candado_pi(new.stripe_payment_intent);
  for v in select x.id, x.amount_cents, x.city_id from disputes x
            where x.payment_intent = new.stripe_payment_intent and x.payment_id is null and x.leg_charge_id is null order by x.id for update loop
    begin
      update disputes x set payment_id = new.id, operation_id = coalesce(x.operation_id, new.operation_id), business_id = coalesce(x.business_id, new.business_id),
                            city_id = coalesce(x.city_id, new.city_id), linked_at = now(), updated_at = now()
       where x.id = v.id returning x.id, x.status, x.business_id, x.city_id into d;
      update payments set failure_code = case d.status when 'lost' then 'dispute_lost' when 'won' then 'dispute_won' else 'dispute' end, updated_at = now()
       where id = new.id and failure_code is distinct from (case d.status when 'lost' then 'dispute_lost' when 'won' then 'dispute_won' else 'dispute' end);
      update queue_items set business_id = coalesce(business_id, d.business_id), city_id = coalesce(city_id, d.city_id)
       where queue = 'disputa' and subject_kind = 'dispute' and subject_id = d.id::text and status = 'open';
      insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after, reason)
      values ('system', null, 'pago.disputa.unida', 'dispute', d.id::text, d.city_id, jsonb_build_object('cobro', new.id, 'estado', d.status),
              'La disputa llegó antes que su cobro (o sin él): la base la unió al cobro de su intento.');
      if d.status in ('lost', 'accepted') then perform refunds_al_banco(new.id); end if;
    exception when others then
      raise warning 'payments_une_disputas: la disputa % no se unió al cobro %: %', v.id, new.id, sqlerrm;
      insert into money_alerts (kind, subject_id, city_id, amount_cents, detail)
      values ('dispute_unlinked', v.id::text, v.city_id, v.amount_cents,
              jsonb_build_object('es', format('La base no pudo unir la disputa %s a su cobro %s (intento %s): %s. Sigue sin cobro: revísala a mano.', v.id, new.id, new.stripe_payment_intent, left(sqlerrm, 200)),
                                 'en', format('The database could not link dispute %s to its charge %s (intent %s): %s. It is still without a charge: check it by hand.', v.id, new.id, new.stripe_payment_intent, left(sqlerrm, 200))))
      on conflict (kind, subject_id) do nothing;
    end;
  end loop;
  return null;
end $$;
drop trigger if exists payments_une_disputas on payments;
create trigger payments_une_disputas after insert or update of stripe_payment_intent on payments for each row when (new.stripe_payment_intent is not null)
  execute function payments_une_disputas();

-- La alerta al equipo de dinero.
alter table money_alerts drop constraint if exists money_alerts_kind_check;
alter table money_alerts add constraint money_alerts_kind_check
  check (kind in ('refund_stuck', 'transfer_reversal_stuck', 'dispute_due', 'recon_diff', 'recon_no_corrio', 'payout_failed', 'refund_failed', 'charge_unapplied',
                  'transfer_stuck', 'charge_stuck', 'offsession_stuck', 'offsession_unapplied', 'gateway_review', 'hold_stuck', 'extra_refund_stuck', 'notice_stuck',
                  'account_missing', 'webhook_stuck', 'connect_cost', 'voz_cost', 'connected_negative', 'dispute_unlinked')) not valid;

-- ── (2) La devolución de la cola de Soporte ──
-- Lo que el paso 3 de Colas sumó a la solicitud: una fila por devolución de la cola (una solicitud puede pasar por la cola más de una vez), en la MISMA
-- transacción que la suma; solo inserción.
create table if not exists help_queue_refunds (
  refund_id        bigint primary key references refunds (id),
  help_request_id  bigint not null references help_requests (id),
  city_id          text references cities (id),
  amount_cents     integer not null check (amount_cents > 0),
  created_at       timestamptz not null default now()
);
create index if not exists help_queue_refunds_solicitud_idx on help_queue_refunds (help_request_id);
create index if not exists help_queue_refunds_ciudad_idx on help_queue_refunds (city_id, created_at);
drop trigger if exists help_queue_refunds_no_cambia on help_queue_refunds;
create trigger help_queue_refunds_no_cambia before update or delete on help_queue_refunds for each row execute function dinero_solo_insercion();

commit;
