-- 0273 · Bloque 9w-6 (decisión AZ, 3 dic; plan docs/diseno/plan/repartidor-envios-mandao.md §5.1 y §7.1): llamar con número oculto (Telnyx Voice)
-- entre el repartidor y la otra parte de un tramo, SOLO con el tramo activo. Sin pantallas (el botón es de 9w-7, 9w-10 y 9w-11). Idempotente; solo
-- expande; nada se borra (estados).
--
-- Cómo va una llamada: la persona toca «Llamar» → el servidor comprueba EN ESE MOMENTO que es parte de un tramo activo (aceptado y sin entregar) y deja un
-- INTENTO de 60 s (llamada_intentar). La app marca el número de To'Latino; Telnyx avisa al servidor (webhook firmado), que reconoce a quien llama por la
-- HUELLA de su teléfono (nunca el número), toma el intento (llamada_tomar, una vez, volviendo a mirar el tramo) y puentea con la otra parte mostrando el
-- número de To'Latino. Sin intento vigente: un mensaje corto («No tienes un pedido activo») y cuelga; pero NO se contesta (se rechaza sin gastar) con el
-- tope del mes alcanzado, con el interruptor apagado en todas las ciudades, sin el teléfono de quien llama o si ese teléfono ya llamó así más de lo que
-- dice Configuración en el día (llamada_sin_intento).
--
-- (0) Interruptor reparto.llamada_oculta por ciudad, APAGADO de fábrica (también en producción). Apagado o sin Telnyx: el botón no aparece, quedan los
--     mensajes de la app y nunca se cae al número real.
-- (1) Configuración › Repartidor: cuánto vale el «Llamar» (60 s), llamadas por persona en un viaje, «Llamar» seguidos en 10 minutos (la ráfaga) y minutos
--     por llamada. Configuración › Dinero (Costos): el costo por minuto, el del número al mes y el TOPE del mes (al llegar, no hay más intentos hasta el
--     mes siguiente; al 80 %, alerta voz_cost al equipo de dinero).
-- (2) masked_calls: el intento y lo que pasó con la llamada. Sin números: ni de quien llama ni de quien contesta (guardián llamadaSinNumeros); de quien
--     llama solo la huella (HMAC con la llave de los datos), que se vacía al día; sin grabación ni columna para ella (llamadaSinGrabar). Guarda duración
--     y costo (el costo lo calcula la base al terminar, no quien escribe). Solo sus funciones la cambian (marca tl.llamada), con su máquina de estados.
-- (3) masked_call_events: cada evento del webhook UNA vez (único por proveedor e id), sin su cuerpo. Solo inserción.
-- (4) masked_call_costs: lo del mes (llamadas, segundos, llamadas sin intento y costo), derivado: lo escriben los triggers, nadie más.
-- (5) masked_call_unknowns: cada llamada que entró sin intento (contestada con el mensaje corto o rechazada, con su motivo), con la huella de quien llamó
--     (se vacía al día) para el límite por teléfono. Solo inserción (y vaciar la huella).
-- (6) Revisión (4 dic): llamada_quien_es (quién llama) se vuelve a mirar al tomar; el tope cuenta lo que está en curso (reservado al tomar, por el
--     tope de minutos); la otra pata que cuelga normal con segundos cuenta aunque el «contestó» no haya llegado; el destino solo de EE. UU. continental
--     (lib/llamada-puente.ts); la llave «telnyx_voz_app» (la aplicación de Call Control) es la configuración propia de la voz en el llavero.
-- compatible: tablas y funciones nuevas; la app anterior no las lee. money_alerts suma 'voz_cost' (check ampliado con «not valid» y validación aparte).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (0) Interruptor ════════════════════
insert into feature_flags (key, enabled, scopable, note) values
  ('reparto.llamada_oculta', false, true, '9w-6 · Llamar con número oculto (Telnyx Voice) entre el repartidor y la otra parte, solo con el tramo activo. Apagado de fábrica; por ciudad. Apagado o sin Telnyx, el botón no aparece y nunca se cae al número real.')
on conflict (key) do nothing;

-- ════════════════════ (1) Configuración ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('llamada_intento_seg', 30, 120, 60, '{"es":"segundos","en":"seconds"}', 'repartidor', '{"es":"Llamada oculta · cuánto vale el «Llamar»","en":"Masked call · how long «Call» lasts"}',
    '{"es":"Después de tocar «Llamar», la persona tiene este tiempo para que su teléfono marque el número de To''Latino. Pasado, tiene que tocar otra vez.","en":"After tapping «Call», the person has this long for their phone to dial the To''Latino number. After that, they tap again."}',
    true, null, null, 1030),
  ('llamada_max_tramo', 1, 20, 6, '{"es":"llamadas","en":"calls"}', 'repartidor', '{"es":"Llamada oculta · llamadas por persona en un viaje","en":"Masked call · calls per person on a trip"}',
    '{"es":"Cuántas llamadas puede hacer cada persona en un mismo viaje. Después quedan los mensajes de la app.","en":"How many calls each person can make on the same trip. After that, the in-app messages remain."}',
    true, null, null, 1031),
  ('llamada_rafaga_10min', 1, 10, 4, '{"es":"«Llamar» en 10 minutos","en":"«Call» taps in 10 minutes"}', 'repartidor', '{"es":"Llamada oculta · «Llamar» seguidos","en":"Masked call · «Call» in a row"}',
    '{"es":"Cuántas veces puede tocar «Llamar» una persona en 10 minutos (contra el abuso y el gasto).","en":"How many times a person can tap «Call» in 10 minutes (against abuse and spending)."}',
    true, null, null, 1032),
  ('llamada_max_min', 1, 30, 10, '{"es":"minutos","en":"minutes"}', 'repartidor', '{"es":"Llamada oculta · minutos por llamada","en":"Masked call · minutes per call"}',
    '{"es":"La llamada se corta sola al llegar a estos minutos.","en":"The call ends by itself after these minutes."}',
    true, null, null, 1033),
  ('llamada_sin_intento_dia', 0, 10, 2, '{"es":"llamadas al día","en":"calls per day"}', 'repartidor', '{"es":"Llamada oculta · llamadas sin «Llamar» que se contestan","en":"Masked call · calls without «Call» that get answered"}',
    '{"es":"Si alguien marca el número de To''Latino sin tocar «Llamar», se le contesta con un mensaje corto hasta estas veces al día por teléfono. Después (y con el tope del mes o la llamada apagada) no se contesta: no gasta.","en":"If someone dials the To''Latino number without tapping «Call», a short message answers up to this many times a day per phone. After that (and at the monthly cap or with calling off) it is not answered: it costs nothing."}',
    true, null, null, 1034),
  ('llamada_costo_min_mils', 0, 100, 10, '{"es":"milésimas de dólar por minuto","en":"thousandths of a dollar per minute"}', 'dinero', '{"es":"Costo de la llamada oculta · por minuto","en":"Masked call cost · per minute"}',
    '{"es":"Lo que Telnyx cobra por cada minuto de llamada, las dos patas juntas (10 = 1 centavo). Solo para estimar el costo, el tope y la alerta.","en":"What Telnyx charges per minute of call, both legs together (10 = 1 cent). Only to estimate the cost, the cap and the alert."}',
    true, null, null, 961),
  ('llamada_numero_mes_cents', 0, 10000, 100, '{"es":"centavos","en":"cents"}', 'dinero', '{"es":"Costo de la llamada oculta · el número al mes","en":"Masked call cost · the number per month"}',
    '{"es":"Lo que cuesta al mes el número de To''Latino que pone las llamadas. Cuenta en el costo del mes.","en":"What the To''Latino number that places the calls costs per month. It counts in the monthly cost."}',
    true, null, null, 962),
  ('llamada_tope_mes_cents', 0, 10000000, 5000, '{"es":"centavos","en":"cents"}', 'dinero', '{"es":"Costo de la llamada oculta · tope del mes","en":"Masked call cost · monthly cap"}',
    '{"es":"Al llegar el costo estimado del mes a este tope, «Llamar» deja de aparecer hasta el mes siguiente (quedan los mensajes de la app). Al 80 % llega una alerta al equipo de dinero.","en":"When the month''s estimated cost reaches this cap, «Call» stops showing until next month (in-app messages remain). At 80% the money team gets an alert."}',
    true, null, null, 963)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

-- money_alerts suma 'voz_cost' (diminuta: se valida al momento).
alter table money_alerts drop constraint if exists money_alerts_kind_check;
alter table money_alerts add constraint money_alerts_kind_check
  check (kind in ('refund_stuck', 'transfer_reversal_stuck', 'dispute_due', 'recon_diff', 'recon_no_corrio', 'payout_failed', 'refund_failed', 'charge_unapplied',
                  'transfer_stuck', 'charge_stuck', 'offsession_stuck', 'offsession_unapplied', 'gateway_review', 'hold_stuck', 'extra_refund_stuck', 'notice_stuck',
                  'account_missing', 'webhook_stuck', 'connect_cost', 'voz_cost')) not valid;
alter table money_alerts validate constraint money_alerts_kind_check;

-- El llavero acepta la configuración propia de la voz: la aplicación de Call Control de Telnyx (telnyx_voz_app). Sin ella, la voz queda apagada aunque
-- estén las llaves del SMS (lib/compa/canales-proveedor.ts › vozTelnyxLista). Diminuta: se valida al momento.
alter table store_secrets drop constraint if exists store_secrets_kind_check;
alter table store_secrets add constraint store_secrets_kind_check check (kind in ('asc_api_key', 'apns_key', 'fcm_service_account', 'play_service_account',
  'android_upload_keystore', 'ios_dist_cert', 'pass_type_cert', 'google_wallet_sa', 'pass_type_csr', 'github_token',
  'stripe_secret_key', 'stripe_publishable_key', 'stripe_webhook_secret', 'telnyx_api_key', 'telnyx_public_key', 'telnyx_from', 'telnyx_voz_app',
  'whatsapp_app_secret', 'whatsapp_verify_token', 'whatsapp_token', 'whatsapp_waba_id', 'ses_access_key_id', 'ses_secret_access_key',
  'correo_sns_tema', 'anthropic_api_key')) not valid;
alter table store_secrets validate constraint store_secrets_kind_check;

-- ════════════════════ (2) El intento y la llamada ════════════════════
create table if not exists masked_calls (
  id            bigint generated always as identity primary key,
  city_id       text not null references cities (id),
  leg_id        bigint not null references delivery_legs (id),
  operation_id  bigint not null references shipments (operation_id),
  -- Quién llama y a quién: el repartidor y la otra parte del tramo (nunca dos que no son el repartidor).
  caller_role   text not null check (caller_role in ('driver', 'requester', 'business', 'counterpart', 'origin')),
  caller_user   uuid references users (id),               -- la cuenta de quien llama (la otra persona desde su link no tiene: nulo)
  callee_role   text not null check (callee_role in ('driver', 'requester', 'business', 'counterpart', 'origin')),
  -- La huella del teléfono de quien va a marcar (lib/cifrado.ts › huella), para reconocerlo en el webhook. Nunca el número. Se vacía al día.
  caller_hash   text check (caller_hash ~ '^[a-f0-9]{64}$'),
  status        text not null default 'intent' check (status in ('intent', 'expired', 'blocked', 'bridging', 'connected', 'completed', 'missed', 'failed')),
  provider      text not null check (provider in ('telnyx', 'simulador')),
  call_ref      text unique check (call_ref ~ '^[A-Za-z0-9:_-]{8,200}$'),   -- el id de la llamada entrante en el proveedor (no es un teléfono)
  expires_at    timestamptz not null,
  claimed_at    timestamptz,
  answered_at   timestamptz,
  ended_at      timestamptz,
  duration_sec  integer check (duration_sec between 0 and 3600),
  cost_cents    integer not null default 0 check (cost_cents between 0 and 100000),
  end_reason    text check (end_reason ~ '^[a-z_]{2,40}$'),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint masked_calls_par check ((caller_role = 'driver') <> (callee_role = 'driver')),
  constraint masked_calls_cuenta check (caller_role in ('counterpart', 'origin') or caller_user is not null),
  constraint masked_calls_huella check (status <> 'intent' or caller_hash is not null),
  constraint masked_calls_tomada check ((status in ('intent', 'expired')) = (claimed_at is null) and (claimed_at is null) = (call_ref is null)),
  constraint masked_calls_contestada check ((status in ('connected', 'completed')) = (answered_at is not null)),
  constraint masked_calls_fin check ((status = 'completed') = (duration_sec is not null) and (status in ('completed', 'missed', 'failed')) = (ended_at is not null))
);
-- Un intento vivo por teléfono (tocar «Llamar» otra vez reemplaza el anterior).
create unique index if not exists masked_calls_un_intento on masked_calls (caller_hash) where status = 'intent';
create index if not exists masked_calls_tramo on masked_calls (leg_id, caller_role);
create index if not exists masked_calls_rafaga on masked_calls (caller_hash, created_at) where caller_hash is not null;
create index if not exists masked_calls_vencen on masked_calls (expires_at) where status = 'intent';
create index if not exists masked_calls_en_curso on masked_calls (claimed_at) where status in ('bridging', 'connected');
create index if not exists masked_calls_ciudad on masked_calls (city_id, created_at desc, id desc);
create index if not exists masked_calls_persona on masked_calls (caller_user, created_at desc) where caller_user is not null;

-- ¿El tramo está activo? De «Aceptado» a «Entregado», y nada más (AZ: «solo con el pedido activo»). La vuelta al origen (no se pudo entregar) también.
create or replace function llamada_tramo_activo(s text) returns boolean language sql immutable as $$
  select s in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning')
$$;

-- ¿Puede `de` llamar a `a` en este tramo? Uno de los dos es el repartidor; el otro: en un Mandao, quien lo pidió; en un Envío, el negocio (si tiene su
-- teléfono público, cuando es a quien se llama); y la persona que recibe o entrega EN ESTE TRAMO (con su teléfono guardado).
create or replace function llamada_par_valido(p_leg bigint, de text, a text) returns boolean language sql stable as $$
  select coalesce((de = 'driver') <> (a = 'driver'), false) and exists (
    select 1 from delivery_legs l join shipments s on s.operation_id = l.operation_id
     where l.id = p_leg and case case when de = 'driver' then a else de end
       when 'requester' then s.service = 'mandao'
       when 'business' then s.service = 'envio' and (a <> 'business' or exists (select 1 from businesses b where b.id = s.business_id and b.phone is not null))
       when 'counterpart' then exists (select 1 from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = 'counterpart' and p.phone_enc is not null)
       when 'origin' then exists (select 1 from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = 'origin' and p.phone_enc is not null)
       else false end)
$$;

-- El mes del costo (en la hora de las ciudades: todas en America/New_York hoy).
create or replace function llamada_mes(t timestamptz default now()) returns date language sql stable as $$
  select date_trunc('month', t at time zone 'America/New_York')::date
$$;

create table if not exists masked_call_costs (
  month          date primary key,
  calls          integer not null default 0 check (calls >= 0),
  seconds        bigint not null default 0 check (seconds >= 0),
  unknown_calls  integer not null default 0 check (unknown_calls >= 0),
  cost_cents     bigint not null default 0 check (cost_cents >= 0),
  updated_at     timestamptz not null default now()
);
-- Derivado: solo lo escriben las funciones de la llamada (marca tl.llamada); nada se borra.
create or replace function masked_call_costs_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'masked_call_costs: nada se borra'; end if;
  if current_setting('tl.llamada', true) is distinct from '1' then raise exception 'masked_call_costs: lo escriben las funciones de la llamada'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists masked_call_costs_antes on masked_call_costs;
create trigger masked_call_costs_antes before insert or update or delete on masked_call_costs for each row execute function masked_call_costs_antes();
drop trigger if exists masked_call_costs_sin_truncate on masked_call_costs;
create trigger masked_call_costs_sin_truncate before truncate on masked_call_costs for each statement execute function envio_solo_insercion();

-- El costo de UNA llamada contestada: los minutos empezados por lo que cuesta el minuto (milésimas de dólar), hacia arriba, en centavos.
create or replace function llamada_costo(p_seg integer) returns integer language sql stable as $$
  select ceil(ceil(greatest(coalesce(p_seg, 0), 0) / 60.0) * coalesce(cfg_int('llamada_costo_min_mils'), 10) / 10.0)::integer
$$;

-- Lo del mes (Costos): las llamadas, sus segundos, las que entraron sin intento (el mensaje corto: medio minuto de una pata) y el número.
create or replace function llamada_costo_mes(p_mes date default null) returns table (llamadas integer, segundos bigint, sin_intento integer, costo_cents bigint)
language sql stable as $$
  select coalesce(c.calls, 0), coalesce(c.seconds, 0), coalesce(c.unknown_calls, 0),
         coalesce(c.cost_cents, 0) + coalesce(cfg_int('llamada_numero_mes_cents'), 100)
    from (select llamada_mes(now()) as m) x left join masked_call_costs c on c.month = coalesce(date_trunc('month', p_mes)::date, x.m)
$$;
-- Bajo el tope: lo del mes MÁS lo reservado por las llamadas en curso (cada una, lo más que puede costar: el tope de minutos). Así varias a la vez no
-- pasan el tope (llamada_tomar lo mira con un candado de todas).
create or replace function llamada_bajo_tope() returns boolean language sql stable as $$
  select (select costo_cents from llamada_costo_mes())
         + (select count(*) from masked_calls m where m.status in ('bridging', 'connected')) * llamada_costo(coalesce(cfg_int('llamada_max_min'), 10) * 60)
         < coalesce(cfg_int('llamada_tope_mes_cents'), 5000)
$$;

create or replace function masked_calls_antes() returns trigger language plpgsql as $$
declare tope integer;
begin
  if tg_op = 'DELETE' then raise exception 'masked_calls: nada se borra'; end if;
  if current_setting('tl.llamada', true) is distinct from '1' then raise exception 'masked_calls: la cambian sus funciones (llamada_intentar, llamada_tomar, llamada_evento)'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'intent' or new.claimed_at is not null or new.call_ref is not null or new.answered_at is not null or new.ended_at is not null
       or new.duration_sec is not null or new.cost_cents <> 0 or new.end_reason is not null then
      raise exception 'masked_calls: una llamada nace intento';
    end if;
    -- El plazo lo pone la base (Configuración), no quien escribe.
    new.created_at := now(); new.updated_at := now();
    new.expires_at := now() + make_interval(secs => coalesce(cfg_int('llamada_intento_seg'), 60));
    return new;
  end if;
  if (new.id, new.city_id, new.leg_id, new.operation_id, new.caller_role, new.caller_user, new.callee_role, new.provider, new.created_at, new.expires_at)
     is distinct from (old.id, old.city_id, old.leg_id, old.operation_id, old.caller_role, old.caller_user, old.callee_role, old.provider, old.created_at, old.expires_at) then
    raise exception 'masked_calls: quién, a quién y el plazo no cambian';
  end if;
  -- La huella solo se vacía (nunca se escribe otra).
  if new.caller_hash is distinct from old.caller_hash and new.caller_hash is not null then raise exception 'masked_calls: la huella solo se vacía'; end if;
  if old.call_ref is not null and new.call_ref is distinct from old.call_ref then raise exception 'masked_calls: el id de la llamada se escribe una vez'; end if;
  if new.status is not distinct from old.status then
    if (new.claimed_at, new.answered_at, new.ended_at, new.duration_sec, new.cost_cents, new.end_reason) is distinct from
       (old.claimed_at, old.answered_at, old.ended_at, old.duration_sec, old.cost_cents, old.end_reason) then
      raise exception 'masked_calls: lo que pasó no se edita';
    end if;
    new.updated_at := now();
    return new;
  end if;
  if not ((old.status = 'intent' and new.status in ('expired', 'bridging', 'blocked'))
       or (old.status = 'bridging' and new.status in ('connected', 'missed', 'failed'))
       or (old.status = 'connected' and new.status in ('completed', 'failed'))) then
    raise exception 'masked_calls: paso inválido % → %', old.status, new.status;
  end if;
  -- Las horas las pone la base.
  new.claimed_at := case when old.status = 'intent' and new.status in ('bridging', 'blocked') then now() else old.claimed_at end;
  new.answered_at := case when new.status = 'connected' then now() else old.answered_at end;
  new.ended_at := case when new.status in ('completed', 'missed', 'failed') then now() else old.ended_at end;
  if old.status = 'connected' and new.status = 'failed' then new.status := 'completed'; end if;   -- contestada y cortada: cuenta como hecha (se paga)
  if new.status = 'completed' then
    tope := coalesce(cfg_int('llamada_max_min'), 10) * 60 + 60;
    new.duration_sec := least(greatest(coalesce(new.duration_sec, floor(extract(epoch from now() - old.answered_at))::integer), 0), tope);
    -- El costo lo calcula la base, con el precio de Configuración: quien escribe no lo pone.
    new.cost_cents := llamada_costo(new.duration_sec);
  else
    new.duration_sec := null; new.cost_cents := 0;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists masked_calls_antes on masked_calls;
create trigger masked_calls_antes before insert or update or delete on masked_calls for each row execute function masked_calls_antes();
drop trigger if exists masked_calls_sin_truncate on masked_calls;
create trigger masked_calls_sin_truncate before truncate on masked_calls for each statement execute function envio_solo_insercion();

-- Lo del mes, al terminar cada llamada (el mes en que terminó).
create or replace function masked_calls_despues() returns trigger language plpgsql as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    insert into masked_call_costs as c (month, calls, seconds, cost_cents) values (llamada_mes(now()), 1, new.duration_sec, new.cost_cents)
      on conflict (month) do update set calls = c.calls + 1, seconds = c.seconds + excluded.seconds, cost_cents = c.cost_cents + excluded.cost_cents;
  end if;
  return null;
end $$;
drop trigger if exists masked_calls_despues on masked_calls;
create trigger masked_calls_despues after update of status on masked_calls for each row execute function masked_calls_despues();

-- ¿Quien llama es quien dice ser EN ESTE TRAMO? El repartidor que lo lleva, quien pidió ese Mandao, alguien activo (con su panel) del negocio de ese
-- Envío, o la persona que recibe o entrega en ese tramo con ESE teléfono (su huella). Lo miran llamada_intentar y, otra vez, llamada_tomar.
create or replace function llamada_quien_es(p_leg bigint, p_de text, p_user uuid, p_hash text) returns boolean language sql stable as $$
  select coalesce((select case p_de
      when 'driver' then p_user is not null and d.user_id is not distinct from p_user
      when 'requester' then p_user is not null and s.requested_by is not distinct from p_user
      when 'business' then p_user is not null and exists (select 1 from business_members m where m.business_id = s.business_id and m.user_id = p_user and m.status = 'active' and m.panel_off_at is null)
      when 'counterpart' then p_hash is not null and exists (select 1 from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = p_de and p.phone_hash = p_hash)
      when 'origin' then p_hash is not null and exists (select 1 from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = p_de and p.phone_hash = p_hash)
      else false end
    from delivery_legs l join shipments s on s.operation_id = l.operation_id left join delivery_drivers d on d.id = l.driver_id where l.id = p_leg), false)
$$;

-- «Llamar»: el intento. La base vuelve a mirar TODO en este momento: el interruptor de la ciudad del tramo, el tramo activo, que las dos partes sean de
-- ese tramo, quién es quien llama (el repartidor de ese tramo, quien pidió ese Mandao, alguien activo del negocio de ese Envío, o la persona del tramo
-- con ESE teléfono), el tope por viaje, la ráfaga y el tope del mes. Un intento vivo por teléfono.
create or replace function llamada_intentar(p_leg bigint, p_de text, p_a text, p_user uuid, p_hash text, p_provider text) returns bigint
language plpgsql as $$
declare l record; n integer; nuevo bigint;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'llamada: sin el teléfono de quien llama'; end if;
  if p_provider is null or p_provider not in ('telnyx', 'simulador') then raise exception 'llamada: sin proveedor'; end if;
  select l0.id, l0.status, l0.city_id, l0.operation_id into l from delivery_legs l0 where l0.id = p_leg for share of l0;
  if l.id is null then raise exception 'llamada: no es parte de este viaje'; end if;
  if not flag_en_ciudad('reparto.llamada_oculta', l.city_id) then raise exception 'llamada: apagada'; end if;
  if not llamada_tramo_activo(l.status) then raise exception 'llamada: el viaje no está activo'; end if;
  if not llamada_par_valido(p_leg, p_de, p_a) then raise exception 'llamada: no es parte de este viaje'; end if;
  if not llamada_quien_es(p_leg, p_de, p_user, p_hash) then raise exception 'llamada: no es parte de este viaje'; end if;
  perform pg_advisory_xact_lock(hashtext('llamada:' || p_hash));
  select count(*) into n from masked_calls where leg_id = p_leg and caller_role = p_de and claimed_at is not null;
  if n >= coalesce(cfg_int('llamada_max_tramo'), 6) then raise exception 'llamada: tope del viaje'; end if;
  select count(*) into n from masked_calls where caller_hash = p_hash and created_at > now() - interval '10 minutes';
  if n >= coalesce(cfg_int('llamada_rafaga_10min'), 4) then raise exception 'llamada: espera'; end if;
  if not llamada_bajo_tope() then raise exception 'llamada: tope del mes'; end if;
  perform set_config('tl.llamada', '1', true);
  update masked_calls set status = 'expired' where caller_hash = p_hash and status = 'intent';
  insert into masked_calls (city_id, leg_id, operation_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at)
    values (l.city_id, p_leg, l.operation_id, p_de, case when p_de in ('counterpart', 'origin') then null else p_user end, p_a, p_hash, p_provider, now())
    returning id into nuevo;
  perform set_config('tl.llamada', '0', true);
  return nuevo;
end $$;

-- «Llamar» desde el link de la otra persona (quien recibe o entrega; el de «Compartir» no llama): el link vivo, atado a ESE dispositivo, y la huella del
-- teléfono que quien pidió escribió para esa persona. El teléfono no sale de la base (ni su huella): la app pasa solo el hash del token y del dispositivo.
create or replace function llamada_intentar_link(p_leg bigint, p_token_hash text, p_device_hash text, p_provider text) returns bigint
language plpgsql as $$
declare k record;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' or p_device_hash is null then raise exception 'llamada: no es parte de este viaje'; end if;
  select p.role as papel, p.phone_hash as h into k
    from shipment_links x join shipment_parties p on p.id = x.party_id
   where x.token_hash = p_token_hash and x.device_hash = p_device_hash and x.revoked_at is null and x.expires_at > now() and x.role in ('counterpart', 'origin');
  if k.h is null then raise exception 'llamada: el link ya no sirve'; end if;
  return llamada_intentar(p_leg, k.papel, 'driver', null, k.h, p_provider);
end $$;

-- A quién puentear: el teléfono de la otra parte de una llamada YA tomada (bridging), para la orden de puentear y nada más. El de una persona con cuenta
-- (el repartidor, quien pidió; solo si está verificado) o el público del negocio sale tal cual; el de la otra persona de un Envío o un Mandao sale CIFRADO (lo abre solo
-- apps/web/lib/llamada-puente.ts, que no lo devuelve ni lo anota).
create or replace function llamada_destino(p_id bigint) returns table (tel text, enc bytea) language sql stable as $$
  select case m.callee_role when 'driver' then (select u.phone from delivery_drivers d join users u on u.id = d.user_id where d.id = l.driver_id and u.phone_verified_at is not null)
                            when 'requester' then (select u.phone from users u where u.id = s.requested_by and u.phone_verified_at is not null)
                            when 'business' then (select b.phone from businesses b where b.id = s.business_id) end,
         case when m.callee_role in ('counterpart', 'origin') then
           (select p.phone_enc from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = m.callee_role limit 1) end
    from masked_calls m join delivery_legs l on l.id = m.leg_id join shipments s on s.operation_id = m.operation_id
   where m.id = p_id and m.status = 'bridging'
$$;

-- Entra la llamada al número de To'Latino (webhook): el intento vivo de ESA huella, una vez, y la base vuelve a mirar el tramo, el interruptor, las dos
-- partes, quién llama (llamada_quien_es: el repartidor reasignado o el negocio sin panel ya no) y el tope (con lo reservado, bajo un candado de todas).
-- Nada (sin intento, vencido o el tramo ya terminó) = no hay a quién puentear: el servidor dice «No tienes un pedido activo» y cuelga.
create or replace function llamada_tomar(p_hash text, p_ref text, p_provider text) returns table (id bigint, leg_id bigint, caller_role text, callee_role text, max_seg integer)
language plpgsql as $$
declare k masked_calls; st text; ciudad text; motivo text;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_ref is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('llamada:' || p_hash));
  select * into k from masked_calls m where m.caller_hash = p_hash and m.status = 'intent' and m.provider = p_provider order by m.id desc limit 1 for update;
  if k.id is null then return; end if;
  perform set_config('tl.llamada', '1', true);
  if k.expires_at < clock_timestamp() then
    update masked_calls set status = 'expired' where masked_calls.id = k.id;
    perform set_config('tl.llamada', '0', true);
    return;
  end if;
  select l.status, l.city_id into st, ciudad from delivery_legs l where l.id = k.leg_id for share;
  perform pg_advisory_xact_lock(hashtext('llamada:tope'));
  motivo := case when not llamada_tramo_activo(st) then 'viaje_terminado' when not flag_en_ciudad('reparto.llamada_oculta', ciudad) then 'apagada'
                 when not llamada_par_valido(k.leg_id, k.caller_role, k.callee_role) then 'sin_parte'
                 when not llamada_quien_es(k.leg_id, k.caller_role, k.caller_user, k.caller_hash) then 'sin_parte' when not llamada_bajo_tope() then 'tope_mes' end;
  if motivo is not null then
    update masked_calls set status = 'blocked', call_ref = p_ref, end_reason = motivo where masked_calls.id = k.id;
    perform set_config('tl.llamada', '0', true);
    return;
  end if;
  update masked_calls set status = 'bridging', call_ref = p_ref where masked_calls.id = k.id;
  perform set_config('tl.llamada', '0', true);
  return query select k.id, k.leg_id, k.caller_role, k.callee_role, coalesce(cfg_int('llamada_max_min'), 10) * 60;
end $$;

-- Lo que dice el proveedor de una llamada puenteada: contestó, colgó (con los segundos que el proveedor midió) o falló. Un paso que ya no aplica (un
-- evento repetido o fuera de orden) se ignora, no rompe. «colgada_contestada» = la otra pata terminó normal con segundos: sí contestó, aunque el aviso de
-- «contestó» no haya llegado (o llegue después): cuenta como hecha, con su costo (nunca en 0 con tiempo que se cobra).
create or replace function llamada_evento(p_id bigint, p_que text, p_seg integer, p_motivo text) returns text language plpgsql as $$
declare k masked_calls; a text;
begin
  select * into k from masked_calls where id = p_id for update;
  if k.id is null then return 'ignorado'; end if;
  a := case when p_que = 'contestada' and k.status = 'bridging' then 'connected'
            when p_que in ('colgada', 'colgada_contestada') and k.status = 'connected' then 'completed'
            when p_que = 'colgada_contestada' and k.status = 'bridging' and coalesce(p_seg, 0) > 0 then 'completed'
            when p_que = 'colgada' and k.status = 'bridging' then 'missed'
            when p_que = 'fallo' and k.status in ('bridging', 'connected') then 'failed' end;
  if a is null then return 'ignorado'; end if;
  perform set_config('tl.llamada', '1', true);
  if a = 'completed' and k.status = 'bridging' then update masked_calls set status = 'connected' where id = p_id; end if;
  update masked_calls set status = a, duration_sec = case when a = 'completed' then p_seg end,
         end_reason = case when a in ('missed', 'failed', 'completed') then left(nullif(regexp_replace(lower(coalesce(p_motivo, '')), '[^a-z_]', '_', 'g'), ''), 40) end
   where id = p_id;
  perform set_config('tl.llamada', '0', true);
  return 'aplicado';
end $$;

-- ════════════════════ (3) Los eventos del webhook ════════════════════
create table if not exists masked_call_events (
  id          bigint generated always as identity primary key,
  provider    text not null check (provider in ('telnyx', 'simulador')),
  event_id    text not null check (event_id ~ '^[A-Za-z0-9_-]{3,100}$'),
  kind        text not null check (kind ~ '^[a-z_.]{3,60}$'),
  call_id     bigint references masked_calls (id),
  city_id     text references cities (id),                 -- la ciudad de la llamada (la pone la base); nula si entró sin intento
  outcome     text not null check (outcome in ('aplicado', 'ignorado', 'sin_intento', 'rechazada')),
  created_at  timestamptz not null default now()
);
create unique index if not exists masked_call_events_una_vez on masked_call_events (provider, event_id);
create index if not exists masked_call_events_llamada on masked_call_events (call_id) where call_id is not null;
create index if not exists masked_call_events_ciudad on masked_call_events (city_id, created_at desc) where city_id is not null;
create or replace function masked_call_events_antes() returns trigger language plpgsql as $$
begin
  if tg_op <> 'INSERT' then raise exception 'masked_call_events es solo de inserción'; end if;
  new.city_id := (select m.city_id from masked_calls m where m.id = new.call_id);
  new.created_at := now();
  return new;
end $$;
drop trigger if exists masked_call_events_antes on masked_call_events;
create trigger masked_call_events_antes before insert or update or delete on masked_call_events for each row execute function masked_call_events_antes();
drop trigger if exists masked_call_events_sin_truncate on masked_call_events;
create trigger masked_call_events_sin_truncate before truncate on masked_call_events for each statement execute function envio_solo_insercion();

-- (5) Las llamadas que entraron sin intento vigente: una fila cada una, contestada o rechazada, con su motivo. La huella de quien llamó (nunca el número)
-- se vacía al día (llamada_barrido). Solo inserción; lo único que cambia es vaciar la huella.
create table if not exists masked_call_unknowns (
  id           bigint generated always as identity primary key,
  caller_hash  text check (caller_hash ~ '^[a-f0-9]{64}$'),
  outcome      text not null check (outcome in ('contestada', 'tope_mes', 'apagada', 'repite', 'sin_huella')),
  created_at   timestamptz not null default now()
);
create index if not exists masked_call_unknowns_huella on masked_call_unknowns (caller_hash, created_at) where caller_hash is not null;
create index if not exists masked_call_unknowns_vacia on masked_call_unknowns (created_at) where caller_hash is not null;
create or replace function masked_call_unknowns_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'masked_call_unknowns: nada se borra'; end if;
  if current_setting('tl.llamada', true) is distinct from '1' then raise exception 'masked_call_unknowns: la escriben las funciones de la llamada'; end if;
  if tg_op = 'UPDATE' and ((new.id, new.outcome, new.created_at) is distinct from (old.id, old.outcome, old.created_at) or new.caller_hash is not null) then
    raise exception 'masked_call_unknowns: solo se vacía la huella';
  end if;
  if tg_op = 'INSERT' then new.created_at := now(); end if;
  return new;
end $$;
drop trigger if exists masked_call_unknowns_antes on masked_call_unknowns;
create trigger masked_call_unknowns_antes before insert or update or delete on masked_call_unknowns for each row execute function masked_call_unknowns_antes();
drop trigger if exists masked_call_unknowns_sin_truncate on masked_call_unknowns;
create trigger masked_call_unknowns_sin_truncate before truncate on masked_call_unknowns for each statement execute function envio_solo_insercion();

-- Una llamada que entró sin intento vigente. ¿Se contesta con el mensaje corto? NO (se rechaza: nada gasta) sin la huella de quien llama, con el tope del
-- mes alcanzado, con el interruptor apagado en todas las ciudades, o si esa huella ya llamó así llamada_sin_intento_dia veces en 24 horas (contestadas o
-- no). Contestada, cuenta en lo del mes (medio minuto de una pata). Devuelve 'contestada' o el motivo.
create or replace function llamada_sin_intento(p_hash text) returns text language plpgsql as $$
declare n integer; motivo text;
begin
  if p_hash is not null and p_hash !~ '^[a-f0-9]{64}$' then p_hash := null; end if;
  if p_hash is not null then perform pg_advisory_xact_lock(hashtext('llamada:' || p_hash)); end if;
  perform pg_advisory_xact_lock(hashtext('llamada:tope'));
  if p_hash is not null then
    select count(*) into n from masked_call_unknowns u where u.caller_hash = p_hash and u.created_at > now() - interval '1 day';
  end if;
  motivo := case when p_hash is null then 'sin_huella'
                 when not llamada_bajo_tope() then 'tope_mes'
                 when not exists (select 1 from feature_flags f where f.key = 'reparto.llamada_oculta' and f.enabled and (f.scope = 'all' or (f.scope = 'city' and cardinality(f.cities) > 0))) then 'apagada'
                 when n >= coalesce(cfg_int('llamada_sin_intento_dia'), 2) then 'repite'
                 else 'contestada' end;
  perform set_config('tl.llamada', '1', true);
  insert into masked_call_unknowns (caller_hash, outcome) values (p_hash, motivo);
  if motivo = 'contestada' then
    insert into masked_call_costs as c (month, unknown_calls, cost_cents) values (llamada_mes(now()), 1, ceil(coalesce(cfg_int('llamada_costo_min_mils'), 10) / 20.0)::bigint)
      on conflict (month) do update set unknown_calls = c.unknown_calls + 1, cost_cents = c.cost_cents + excluded.cost_cents;
  end if;
  perform set_config('tl.llamada', '0', true);
  return motivo;
end $$;

-- El barrido (cada minuto): vence los intentos, cierra lo que quedó colgado (sin aviso del proveedor) y vacía las huellas de más de un día.
create or replace function llamada_barrido(lim integer default 500) returns jsonb language plpgsql as $$
declare v integer; c integer; h integer;
begin
  perform set_config('tl.llamada', '1', true);
  with x as (select id from masked_calls where status = 'intent' and expires_at < now() order by expires_at limit lim),
       u as (update masked_calls m set status = 'expired' from x where m.id = x.id returning 1)
  select count(*) into v from u;
  -- Puenteada sin contestar ni colgar en 10 minutos: falló. Contestada y sin «colgó» pasado su tope + 5 minutos: hecha con el tope (lo más que pudo costar).
  with x as (select id from masked_calls where status = 'bridging' and claimed_at < now() - interval '10 minutes' order by claimed_at limit lim),
       u as (update masked_calls m set status = 'failed', end_reason = 'sin_aviso' from x where m.id = x.id returning 1)
  select count(*) into c from u;
  with x as (select id from masked_calls where status = 'connected' and answered_at < now() - make_interval(mins => coalesce(cfg_int('llamada_max_min'), 10) + 5) order by claimed_at limit lim),
       u as (update masked_calls m set status = 'completed', duration_sec = coalesce(cfg_int('llamada_max_min'), 10) * 60, end_reason = 'sin_aviso' from x where m.id = x.id returning 1)
  select c + count(*) into c from u;
  with x as (select id from masked_calls where caller_hash is not null and status <> 'intent' and created_at < now() - interval '1 day' order by id limit lim * 10),
       u as (update masked_calls m set caller_hash = null from x where m.id = x.id returning 1)
  select count(*) into h from u;
  with x as (select id from masked_call_unknowns where caller_hash is not null and created_at < now() - interval '1 day' order by created_at limit lim * 10),
       u as (update masked_call_unknowns m set caller_hash = null from x where m.id = x.id returning 1)
  select h + count(*) into h from u;
  perform set_config('tl.llamada', '0', true);
  return jsonb_build_object('vencidos', v, 'cerradas', c, 'huellas', h);
end $$;

commit;
