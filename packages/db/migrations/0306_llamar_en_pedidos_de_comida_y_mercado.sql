-- 0306 · Encargo 9w-12p1 · LAUNCH «Llamar en los pedidos de comida y del mercado (9w-6)». Solo expande; nada se borra (estados).
-- Decisión (la más segura): la llamada con número oculto se extiende a repartidor ↔ cliente del pedido de comida y del envío del mercado, con LAS MISMAS reglas
-- que los tramos de Envíos y Mandao: solo mientras la entrega está activa (el pedido «confirmed» con su repartidor activo, hasta «Entregado»), el mismo
-- interruptor (reparto.llamada_oculta, por ciudad), los mismos topes (por viaje, ráfaga y del mes), el PIN de 2 dígitos si el número que entra no trae
-- STIR/SHAKEN «A» (0304), la misma auditoría (masked_calls y su costo) y nadie ve el número del otro. Los pedidos no usan tramos (0271): el intento cuelga del
-- pedido (masked_calls.order_id), no de un tramo (leg_id y operation_id quedan nulos). Funciones nuevas con nombre propio (llamada_pedido_*); de las que
-- ya existían solo cambia el cuerpo (misma firma): llamada_tomar_pin y llamada_pin miran también el pedido, llamada_destino da el teléfono de las dos partes del
-- pedido (el de una persona con cuenta, verificado, solo para la orden de puentear) y masked_calls_antes no deja cambiar order_id. llamada_tomar (0273/0304,
-- la de la app anterior) sigue SOLO con intentos sin PIN: todo intento de un pedido nace con PIN (masked_calls_pedido_pin).

-- compatible: la app anterior solo crea intentos de tramo (leg_id y operation_id llenos, sin order_id, sin papel «customer») y esos cumplen todo; las funciones con la misma firma solo agregan la rama de order_id y dejan igual la de tramos.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table masked_calls add column if not exists order_id bigint references operations (id);
alter table masked_calls alter column leg_id drop not null;
alter table masked_calls alter column operation_id drop not null;
alter table masked_calls drop constraint if exists masked_calls_caller_role_check;
alter table masked_calls drop constraint if exists masked_calls_callee_role_check;
alter table masked_calls add constraint masked_calls_caller_role_check check (caller_role in ('driver', 'requester', 'business', 'counterpart', 'origin', 'customer')) not valid;
alter table masked_calls add constraint masked_calls_callee_role_check check (callee_role in ('driver', 'requester', 'business', 'counterpart', 'origin', 'customer')) not valid;
alter table masked_calls validate constraint masked_calls_caller_role_check;
alter table masked_calls validate constraint masked_calls_callee_role_check;
-- O es de un tramo (leg_id y operation_id) o de un pedido (order_id): nunca de los dos ni de ninguno.
alter table masked_calls drop constraint if exists masked_calls_destino;
alter table masked_calls add constraint masked_calls_destino check ((order_id is null and leg_id is not null and operation_id is not null) or (order_id is not null and leg_id is null and operation_id is null)) not valid;
alter table masked_calls validate constraint masked_calls_destino;
-- El pedido es entre el repartidor y el cliente (customer), y «customer» solo existe en un pedido. Todo intento de un pedido lleva su PIN.
alter table masked_calls drop constraint if exists masked_calls_pedido_papeles;
alter table masked_calls add constraint masked_calls_pedido_papeles check ((order_id is not null) = ('customer' in (caller_role, callee_role))) not valid;
alter table masked_calls validate constraint masked_calls_pedido_papeles;
alter table masked_calls drop constraint if exists masked_calls_pedido_pin;
alter table masked_calls add constraint masked_calls_pedido_pin check (order_id is null or pin_hash is not null) not valid;
alter table masked_calls validate constraint masked_calls_pedido_pin;
create index if not exists masked_calls_pedido on masked_calls (order_id, caller_role) where order_id is not null;

-- La de 0304 igual, más: order_id tampoco cambia.
create or replace function masked_calls_antes() returns trigger language plpgsql as $$
declare tope integer;
begin
  if tg_op = 'DELETE' then raise exception 'masked_calls: nada se borra'; end if;
  if current_setting('tl.llamada', true) is distinct from '1' then raise exception 'masked_calls: la cambian sus funciones (llamada_intentar, llamada_tomar, llamada_evento)'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'intent' or new.claimed_at is not null or new.call_ref is not null or new.answered_at is not null or new.ended_at is not null
       or new.duration_sec is not null or new.cost_cents <> 0 or new.end_reason is not null or new.pin_tries <> 0 then
      raise exception 'masked_calls: una llamada nace intento';
    end if;
    -- El plazo lo pone la base (Configuración), no quien escribe.
    new.created_at := now(); new.updated_at := now();
    new.expires_at := now() + make_interval(secs => coalesce(cfg_int('llamada_intento_seg'), 60));
    return new;
  end if;
  if (new.id, new.city_id, new.leg_id, new.operation_id, new.order_id, new.caller_role, new.caller_user, new.callee_role, new.provider, new.created_at, new.expires_at, new.pin_salt, new.pin_hash)
     is distinct from (old.id, old.city_id, old.leg_id, old.operation_id, old.order_id, old.caller_role, old.caller_user, old.callee_role, old.provider, old.created_at, old.expires_at, old.pin_salt, old.pin_hash) then
    raise exception 'masked_calls: quién, a quién, el plazo y el PIN no cambian';
  end if;
  -- La huella solo se vacía (nunca se escribe otra).
  if new.caller_hash is distinct from old.caller_hash and new.caller_hash is not null then raise exception 'masked_calls: la huella solo se vacía'; end if;
  if old.call_ref is not null and new.call_ref is distinct from old.call_ref then raise exception 'masked_calls: el id de la llamada se escribe una vez'; end if;
  if new.pin_tries is distinct from old.pin_tries and (old.status <> 'pin' or new.pin_tries <> old.pin_tries + 1) then
    raise exception 'masked_calls: los intentos del PIN suben de uno en uno, y solo esperando el PIN';
  end if;
  if new.status is not distinct from old.status then
    if (new.claimed_at, new.answered_at, new.ended_at, new.duration_sec, new.cost_cents, new.end_reason) is distinct from
       (old.claimed_at, old.answered_at, old.ended_at, old.duration_sec, old.cost_cents, old.end_reason) then
      raise exception 'masked_calls: lo que pasó no se edita';
    end if;
    new.updated_at := now();
    return new;
  end if;
  if not ((old.status = 'intent' and new.status in ('expired', 'bridging', 'blocked', 'pin'))
       or (old.status = 'pin' and new.status in ('bridging', 'blocked'))
       or (old.status = 'bridging' and new.status in ('connected', 'missed', 'failed'))
       or (old.status = 'connected' and new.status in ('completed', 'failed'))) then
    raise exception 'masked_calls: paso inválido % → %', old.status, new.status;
  end if;
  -- Las horas las pone la base.
  new.claimed_at := case when old.status = 'intent' and new.status in ('bridging', 'blocked', 'pin') then now() else old.claimed_at end;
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

-- ¿La entrega del pedido está activa? Un pedido de comida o del mercado a domicilio, «confirmed» (de aceptado a antes de «Entregado») y con su repartidor activo.
create or replace function llamada_pedido_activo(p_order bigint) returns boolean language sql stable as $$
  select exists (select 1 from operations o join delivery_drivers d on d.id = o.driver_id
                  where o.id = p_order and o.kind in ('order', 'market_order') and coalesce(o.mode, 'pickup') = 'delivery' and o.status = 'confirmed' and d.status = 'active')
$$;

-- ¿Puede `de` llamar a `a` en este pedido? Uno es el repartidor del pedido y el otro el cliente (quien lo pidió), los dos con su teléfono verificado.
create or replace function llamada_pedido_par_valido(p_order bigint, de text, a text) returns boolean language sql stable as $$
  select coalesce((de = 'driver') <> (a = 'driver'), false) and (case when de = 'driver' then a else de end) = 'customer'
     and exists (select 1 from operations o join delivery_drivers d on d.id = o.driver_id join users ud on ud.id = d.user_id join users uc on uc.id = o.user_id
                  where o.id = p_order and ud.phone_verified_at is not null and ud.phone ~ '^\+1\d{10}$' and uc.phone_verified_at is not null and uc.phone ~ '^\+1\d{10}$')
$$;

-- ¿Quien llama es quien dice ser EN ESTE PEDIDO? El repartidor activo que lo lleva, o el cliente que lo pidió (con su cuenta).
create or replace function llamada_pedido_quien_es(p_order bigint, p_de text, p_user uuid, p_hash text) returns boolean language sql stable as $$
  select coalesce((select case p_de
      when 'driver' then p_user is not null and d.status = 'active' and d.user_id is not distinct from p_user
      when 'customer' then p_user is not null and o.user_id is not distinct from p_user
      else false end
    from operations o left join delivery_drivers d on d.id = o.driver_id where o.id = p_order), false)
$$;

-- Por qué una llamada de un pedido ya no vale (null = vale): la entrega ya no está activa, el interruptor de la ciudad, las partes, quién llama o el tope del mes.
-- Lo miran llamada_pedido_intentar_pin (al tocar «Llamar»), llamada_tomar_pin (al entrar la llamada) y llamada_pin (con el PIN bien).
create or replace function llamada_pedido_motivo(p_order bigint, p_de text, p_a text, p_user uuid, p_hash text) returns text language sql stable as $$
  select case when not llamada_pedido_activo(p_order) then 'viaje_terminado'
              when not flag_en_ciudad('reparto.llamada_oculta', (select o.city_id from operations o where o.id = p_order)) then 'apagada'
              when not llamada_pedido_par_valido(p_order, p_de, p_a) or not llamada_pedido_quien_es(p_order, p_de, p_user, p_hash) then 'sin_parte'
              when not llamada_bajo_tope() then 'tope_mes' end
$$;

-- ¿Hay «Llamar» para `p_de` en este pedido? Lo mismo que vuelve a mirar llamada_pedido_intentar_pin (sin el tope por viaje ni la ráfaga, que cuentan al llamar).
create or replace function llamada_pedido_disponible(p_order bigint, p_de text) returns boolean language sql stable as $$
  select p_de in ('driver', 'customer') and llamada_pedido_activo(p_order)
     and flag_en_ciudad('reparto.llamada_oculta', (select o.city_id from operations o where o.id = p_order))
     and llamada_bajo_tope() and llamada_pedido_par_valido(p_order, p_de, case when p_de = 'driver' then 'customer' else 'driver' end)
$$;

-- «Llamar» en un pedido: llamada_intentar_pin (0304) con las mismas reglas y el mismo PIN, sobre el pedido.
create or replace function llamada_pedido_intentar_pin(p_order bigint, p_de text, p_a text, p_user uuid, p_hash text, p_provider text, p_pin_salt text, p_pin_hash text) returns bigint
language plpgsql as $$
declare o record; n integer; nuevo bigint;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'llamada: sin el teléfono de quien llama'; end if;
  if p_provider is null or p_provider not in ('telnyx', 'simulador') then raise exception 'llamada: sin proveedor'; end if;
  if (p_pin_salt is null) <> (p_pin_hash is null) or p_pin_salt is null or p_pin_salt !~ '^[a-f0-9]{32}$' or p_pin_hash !~ '^[a-f0-9]{64}$' then raise exception 'llamada: el PIN no es válido'; end if;
  select o0.id, o0.city_id into o from operations o0 where o0.id = p_order for share of o0;
  if o.id is null then raise exception 'llamada: no es parte de este viaje'; end if;
  if not flag_en_ciudad('reparto.llamada_oculta', o.city_id) then raise exception 'llamada: apagada'; end if;
  if not llamada_pedido_activo(p_order) then raise exception 'llamada: el viaje no está activo'; end if;
  if not llamada_pedido_par_valido(p_order, p_de, p_a) then raise exception 'llamada: no es parte de este viaje'; end if;
  if not llamada_pedido_quien_es(p_order, p_de, p_user, p_hash) then raise exception 'llamada: no es parte de este viaje'; end if;
  perform pg_advisory_xact_lock(hashtext('llamada:' || p_hash));
  select count(*) into n from masked_calls where order_id = p_order and caller_role = p_de and claimed_at is not null;
  if n >= coalesce(cfg_int('llamada_max_tramo'), 6) then raise exception 'llamada: tope del viaje'; end if;
  select count(*) into n from masked_calls where caller_hash = p_hash and created_at > now() - interval '10 minutes';
  if n >= coalesce(cfg_int('llamada_rafaga_10min'), 4) then raise exception 'llamada: espera'; end if;
  if not llamada_bajo_tope() then raise exception 'llamada: tope del mes'; end if;
  perform set_config('tl.llamada', '1', true);
  update masked_calls set status = 'expired' where caller_hash = p_hash and status = 'intent';
  insert into masked_calls (city_id, order_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at, pin_salt, pin_hash)
    values (o.city_id, p_order, p_de, p_user, p_a, p_hash, p_provider, now(), p_pin_salt, p_pin_hash)
    returning id into nuevo;
  perform set_config('tl.llamada', '0', true);
  return nuevo;
end $$;

-- Entra la llamada: la de 0304 igual, más: un intento de un pedido se mira con llamada_pedido_motivo (las mismas reglas, bajo el mismo candado del tope).
create or replace function llamada_tomar_pin(p_hash text, p_ref text, p_provider text, p_verificado boolean)
returns table (id bigint, leg_id bigint, caller_role text, callee_role text, max_seg integer, pide_pin boolean)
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
  if k.order_id is not null then
    -- 9w-12p1 · Un intento de un pedido de comida o del mercado: las mismas reglas, con llamada_pedido_motivo (la entrega activa, el interruptor, las partes, quién llama y el tope).
    perform 1 from operations o where o.id = k.order_id for share;
    perform pg_advisory_xact_lock(hashtext('llamada:tope'));
    motivo := llamada_pedido_motivo(k.order_id, k.caller_role, k.callee_role, k.caller_user, k.caller_hash);
  else
    select l.status, l.city_id into st, ciudad from delivery_legs l where l.id = k.leg_id for share;
    perform pg_advisory_xact_lock(hashtext('llamada:tope'));
    motivo := case when not llamada_tramo_activo(st) then 'viaje_terminado' when not flag_en_ciudad('reparto.llamada_oculta', ciudad) then 'apagada'
                   when not llamada_par_valido(k.leg_id, k.caller_role, k.callee_role) then 'sin_parte'
                   when not llamada_quien_es(k.leg_id, k.caller_role, k.caller_user, k.caller_hash) then 'sin_parte' when not llamada_bajo_tope() then 'tope_mes' end;
  end if;
  if motivo is null and p_verificado is not true and k.pin_hash is null then motivo := 'sin_pin'; end if;
  if motivo is not null then
    update masked_calls set status = 'blocked', call_ref = p_ref, end_reason = motivo where masked_calls.id = k.id;
    perform set_config('tl.llamada', '0', true);
    return;
  end if;
  if p_verificado is not true then
    -- El número no viene verificado: se toma el intento (nadie más lo puede tomar) y se espera el PIN.
    update masked_calls set status = 'pin', call_ref = p_ref where masked_calls.id = k.id;
    perform set_config('tl.llamada', '0', true);
    return query select k.id, k.leg_id, k.caller_role, k.callee_role, null::integer, true;
    return;
  end if;
  update masked_calls set status = 'bridging', call_ref = p_ref where masked_calls.id = k.id;
  perform set_config('tl.llamada', '0', true);
  return query select k.id, k.leg_id, k.caller_role, k.callee_role, coalesce(cfg_int('llamada_max_min'), 10) * 60, false;
end $$;

-- Lo marcado: la de 0304 igual, más: un intento de un pedido se vuelve a mirar con llamada_pedido_motivo antes de puentear.
create or replace function llamada_pin(p_id bigint, p_ref text, p_hash text) returns table (r text, max_seg integer) language plpgsql as $$
declare k masked_calls; st text; ciudad text; por text;
begin
  select * into k from masked_calls x where x.id = p_id for update;
  if k.id is null or k.status <> 'pin' or k.call_ref is distinct from p_ref then r := 'ignorado'; return next; return; end if;
  perform set_config('tl.llamada', '1', true);
  if k.claimed_at < now() - interval '3 minutes' then
    update masked_calls set status = 'blocked', end_reason = 'pin_tarde' where masked_calls.id = k.id;
    r := 'fin';
  elsif p_hash is null or k.pin_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_hash <> k.pin_hash then
    if k.pin_tries + 1 >= coalesce(cfg_int('llamada_pin_intentos'), 3) then
      update masked_calls set status = 'blocked', pin_tries = k.pin_tries + 1, end_reason = 'pin_malo' where masked_calls.id = k.id;
      r := 'fin';
    else
      update masked_calls set pin_tries = k.pin_tries + 1 where masked_calls.id = k.id;
      r := 'otra';
    end if;
  else
    if k.order_id is not null then
      -- 9w-12p1 · Un pedido de comida o del mercado: lo mismo, con llamada_pedido_motivo.
      perform 1 from operations o where o.id = k.order_id for share;
      perform pg_advisory_xact_lock(hashtext('llamada:tope'));
      por := llamada_pedido_motivo(k.order_id, k.caller_role, k.callee_role, k.caller_user, k.caller_hash);
    else
      select l.status, l.city_id into st, ciudad from delivery_legs l where l.id = k.leg_id for share;
      perform pg_advisory_xact_lock(hashtext('llamada:tope'));
      por := case
        when not llamada_tramo_activo(st) then 'viaje_terminado'
        when not flag_en_ciudad('reparto.llamada_oculta', ciudad) then 'apagada'
        when not llamada_par_valido(k.leg_id, k.caller_role, k.callee_role) or not llamada_quien_es(k.leg_id, k.caller_role, k.caller_user, k.caller_hash) then 'sin_parte'
        when not llamada_bajo_tope() then 'tope_mes'
      end;
    end if;
    if por is not null then
      update masked_calls set status = 'blocked', end_reason = por where masked_calls.id = k.id;
      r := 'fin';
    else
      update masked_calls set status = 'bridging' where masked_calls.id = k.id;
      r := 'ok'; max_seg := coalesce(cfg_int('llamada_max_min'), 10) * 60;
    end if;
  end if;
  perform set_config('tl.llamada', '0', true);
  return next;
end $$;

-- A quién puentear: la de 0273 igual (tramos), más el pedido: el teléfono de quien lleva el pedido o del cliente (cuentas con teléfono verificado), solo de una
-- llamada YA tomada (bridging) y solo para la orden de puentear (lib/llamada-puente.ts).
create or replace function llamada_destino(p_id bigint) returns table (tel text, enc bytea) language sql stable as $$
  select case when m.order_id is not null then
           case m.callee_role when 'driver' then (select u.phone from operations o join delivery_drivers d on d.id = o.driver_id join users u on u.id = d.user_id where o.id = m.order_id and u.phone_verified_at is not null)
                              when 'customer' then (select u.phone from operations o join users u on u.id = o.user_id where o.id = m.order_id and u.phone_verified_at is not null) end
         else
           case m.callee_role when 'driver' then (select u.phone from delivery_drivers d join users u on u.id = d.user_id where d.id = l.driver_id and u.phone_verified_at is not null)
                              when 'requester' then (select u.phone from users u where u.id = s.requested_by and u.phone_verified_at is not null)
                              when 'business' then (select b.phone from businesses b where b.id = s.business_id) end
         end,
         case when m.order_id is null and m.callee_role in ('counterpart', 'origin') then
           (select p.phone_enc from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = m.callee_role limit 1) end
    from masked_calls m left join delivery_legs l on l.id = m.leg_id left join shipments s on s.operation_id = m.operation_id
   where m.id = p_id and m.status = 'bridging'
$$;

commit;
