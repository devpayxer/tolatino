-- 0304 · Encargo 9w-12o1 (dos líneas de LAUNCH con «→ 9w-12»). Solo expande; nada se borra (estados).
-- (1) LAUNCH «La llamada se toma solo por el número de quien llama (revisión de seguridad 9w-12, B8)» · llamada_tomar (0273) buscaba el intento vivo
--     SOLO por la huella del número que entra (60 s): quien falsificaba el número de la otra parte dentro de esa ventana se conectaba con el repartidor.
--     Ahora cada intento nace con un PIN de 2 dígitos que genera el SERVIDOR (lib/llamada.ts: se guarda solo su huella con sal, masked_calls.pin_hash; el
--     PIN en claro no se guarda ni va a un registro) y que se le muestra a quien llama junto a su botón «Llamar». Cuando el número que entra NO viene
--     verificado por la red (STIR/SHAKEN distinto de «A», o sin dato), la llamada no se puentea: To'Latino contesta, pide el PIN (masked_calls «pin») y
--     solo con el PIN correcto se vuelve a mirar todo y se puentea (llamada_pin). Con el PIN mal, hasta llamada_pin_intentos veces (Configuración ›
--     Repartidor; 3 de fábrica) y cuelga («bloqueada: PIN equivocado»). Con «A» validado sigue como hoy. Quien cuelga esperando el PIN, o lo deja más de
--     3 minutos, queda «bloqueada» (llamada_pin_colgo y el barrido).
-- (2) LAUNCH «Una ida que espera la verificación puede salir pasada su ventana (9w-12n1)» · despacho_programados (la de 0302, igual) anota desde cuándo
--     espera la ida programada de un Mandao mientras el banco verifica el pago de su vuelta (delivery_leg_waits, una fila por tramo). Al salir, su
--     ventana se corre lo que duró la espera (en minutos enteros), como mucho despacho_espera_corre_max_min (Configuración › Repartidor; 30 de fábrica)
--     y nunca más allá de los 6 días del pedido; el cambio de estado lo dice y quien pidió recibe el aviso mandao_ida_corrida (no había un aviso de cambio
--     de hora: se sigue el patrón de los del Mandao). Decisión 9w-12o1 (la más segura y reversible: correr la ventana en vez de cancelar la ida).
-- compatible: columnas, tabla y funciones nuevas (la app anterior no las lee). llamada_intentar, llamada_intentar_link y llamada_tomar de 0273 quedan
-- como estaban para la app anterior (la nueva llama a sus versiones con PIN, *_pin: otra firma, otro nombre; las viejas se retiran en un despliegue
-- posterior). masked_calls_antes y llamada_barrido solo suman el estado «pin». despacho_programados conserva su firma.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) La llamada con PIN si el número no viene verificado ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('llamada_pin_intentos', 1, 5, 3, '{"es":"intentos","en":"attempts"}', 'repartidor', '{"es":"Llamada oculta · intentos del PIN","en":"Masked call · PIN attempts"}',
    '{"es":"Si el número de quien llama no viene verificado por la red, To''Latino le pide el PIN de 2 números que ve en la app junto a «Llamar». Después de estos intentos equivocados, cuelga.","en":"If the caller''s number is not verified by the network, To''Latino asks for the 2-digit PIN they see in the app next to «Call». After this many wrong attempts, it hangs up."}',
    true, null, null, 1035),
  ('despacho_espera_corre_max_min', 0, 60, 30, '{"es":"minutos","en":"minutes"}', 'repartidor', '{"es":"Mandao programado · cuánto se corre la ventana si espera al banco","en":"Scheduled Mandao · how far the window moves while waiting on the bank"}',
    '{"es":"Si la ida de un Mandao programado espera a que el banco verifique el pago de su vuelta, su ventana se corre lo que duró la espera, hasta estos minutos. A quien lo pidió le llega un aviso con la hora nueva.","en":"If the first trip of a scheduled Mandao waits for the bank to verify its return payment, its window moves by how long it waited, up to these minutes. The requester gets a notification with the new time."}',
    true, null, null, 1036)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

-- El PIN del intento: su sal y su huella (HMAC con la llave de los datos, lib/llamada.ts), nunca el PIN; cuántas veces se marcó mal.
alter table masked_calls add column if not exists pin_salt text check (pin_salt ~ '^[a-f0-9]{32}$');
alter table masked_calls add column if not exists pin_hash text check (pin_hash ~ '^[a-f0-9]{64}$');
alter table masked_calls add column if not exists pin_tries smallint not null default 0 check (pin_tries between 0 and 10);
alter table masked_calls drop constraint if exists masked_calls_pin_par;
alter table masked_calls add constraint masked_calls_pin_par check ((pin_salt is null) = (pin_hash is null)) not valid;
alter table masked_calls validate constraint masked_calls_pin_par;
-- Un estado más: «pin» (la llamada ya entró y To'Latino espera el PIN; tomada: con su hora y el id de la llamada). Diminuta: se valida al momento.
alter table masked_calls drop constraint if exists masked_calls_status_check;
alter table masked_calls add constraint masked_calls_status_check
  check (status in ('intent', 'expired', 'blocked', 'pin', 'bridging', 'connected', 'completed', 'missed', 'failed')) not valid;
alter table masked_calls validate constraint masked_calls_status_check;
create index if not exists masked_calls_esperan_pin on masked_calls (claimed_at) where status = 'pin';

-- La de 0273 igual, más: el PIN (sal y huella) no cambia; sus intentos suben de uno en uno y solo esperando el PIN; intent → pin → (bridging | blocked).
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
  if (new.id, new.city_id, new.leg_id, new.operation_id, new.caller_role, new.caller_user, new.callee_role, new.provider, new.created_at, new.expires_at, new.pin_salt, new.pin_hash)
     is distinct from (old.id, old.city_id, old.leg_id, old.operation_id, old.caller_role, old.caller_user, old.callee_role, old.provider, old.created_at, old.expires_at, old.pin_salt, old.pin_hash) then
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

-- «Llamar»: llamada_intentar de 0273 igual (otro nombre: la firma cambia), más el PIN del intento (su sal y su huella, de lib/llamada.ts; los dos o ninguno).
create or replace function llamada_intentar_pin(p_leg bigint, p_de text, p_a text, p_user uuid, p_hash text, p_provider text, p_pin_salt text, p_pin_hash text) returns bigint
language plpgsql as $$
declare l record; n integer; nuevo bigint;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'llamada: sin el teléfono de quien llama'; end if;
  if p_provider is null or p_provider not in ('telnyx', 'simulador') then raise exception 'llamada: sin proveedor'; end if;
  if (p_pin_salt is null) <> (p_pin_hash is null) or p_pin_salt !~ '^[a-f0-9]{32}$' or p_pin_hash !~ '^[a-f0-9]{64}$' then raise exception 'llamada: el PIN no es válido'; end if;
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
  insert into masked_calls (city_id, leg_id, operation_id, caller_role, caller_user, callee_role, caller_hash, provider, expires_at, pin_salt, pin_hash)
    values (l.city_id, p_leg, l.operation_id, p_de, case when p_de in ('counterpart', 'origin') then null else p_user end, p_a, p_hash, p_provider, now(), p_pin_salt, p_pin_hash)
    returning id into nuevo;
  perform set_config('tl.llamada', '0', true);
  return nuevo;
end $$;

-- Desde el link de la otra persona: llamada_intentar_link de 0273 igual (otro nombre), con el PIN del intento.
create or replace function llamada_intentar_link_pin(p_leg bigint, p_token_hash text, p_device_hash text, p_provider text, p_pin_salt text, p_pin_hash text) returns bigint
language plpgsql as $$
declare k record;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' or p_device_hash is null then raise exception 'llamada: no es parte de este viaje'; end if;
  select p.role as papel, p.phone_hash as h into k
    from shipment_links x join shipment_parties p on p.id = x.party_id
   where x.token_hash = p_token_hash and x.device_hash = p_device_hash and x.revoked_at is null and x.expires_at > now() and x.role in ('counterpart', 'origin');
  if k.h is null then raise exception 'llamada: el link ya no sirve'; end if;
  return llamada_intentar_pin(p_leg, k.papel, 'driver', null, k.h, p_provider, p_pin_salt, p_pin_hash);
end $$;

-- Entra la llamada: llamada_tomar de 0273 igual (otro nombre: la firma cambia; el intento vivo de ESA huella, una vez, y se vuelve a mirar todo), más: si el número NO viene verificado por la red
-- (p_verificado falso: STIR/SHAKEN distinto de «A» validado, o sin dato), no se puentea: queda «pin» y pide_pin (el servidor contesta y pide el PIN).
-- Sin PIN en el intento (uno de la app anterior) y sin verificar: «bloqueada» (sin_pin).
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
  select l.status, l.city_id into st, ciudad from delivery_legs l where l.id = k.leg_id for share;
  perform pg_advisory_xact_lock(hashtext('llamada:tope'));
  motivo := case when not llamada_tramo_activo(st) then 'viaje_terminado' when not flag_en_ciudad('reparto.llamada_oculta', ciudad) then 'apagada'
                 when not llamada_par_valido(k.leg_id, k.caller_role, k.callee_role) then 'sin_parte'
                 when not llamada_quien_es(k.leg_id, k.caller_role, k.caller_user, k.caller_hash) then 'sin_parte' when not llamada_bajo_tope() then 'tope_mes' end;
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

-- La sal del PIN de una llamada que espera el PIN (para que lib/llamada.ts saque la huella de lo marcado). Nada más.
create or replace function llamada_pin_sal(p_id bigint, p_ref text) returns text language sql stable as $$
  select m.pin_salt from masked_calls m where m.id = p_id and m.call_ref = p_ref and m.status = 'pin'
$$;

-- Lo que marcó quien llama (su huella; null = no marcó nada o no eran 2 números). Correcto: se vuelve a mirar todo (el tramo, el interruptor, las dos
-- partes, quién llama y el tope, bajo su candado) y se puentea ('ok', con el tope de segundos); si algo ya no vale, «bloqueada» con su motivo ('fin').
-- Equivocado: otra vez ('otra') hasta llamada_pin_intentos; al tope, «bloqueada: pin_malo» ('fin': el servidor cuelga). Más de 3 minutos esperando el
-- PIN: «bloqueada: pin_tarde». Otra llamada, otro estado o repetido: 'ignorado'.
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
    select l.status, l.city_id into st, ciudad from delivery_legs l where l.id = k.leg_id for share;
    perform pg_advisory_xact_lock(hashtext('llamada:tope'));
    por := case
      when not llamada_tramo_activo(st) then 'viaje_terminado'
      when not flag_en_ciudad('reparto.llamada_oculta', ciudad) then 'apagada'
      when not llamada_par_valido(k.leg_id, k.caller_role, k.callee_role) or not llamada_quien_es(k.leg_id, k.caller_role, k.caller_user, k.caller_hash) then 'sin_parte'
      when not llamada_bajo_tope() then 'tope_mes'
    end;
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

-- Quien llamó colgó esperando el PIN: «bloqueada» (colgo_pin). Otra cosa: 'ignorado'.
create or replace function llamada_pin_colgo(p_id bigint, p_ref text) returns text language plpgsql as $$
declare n integer;
begin
  perform set_config('tl.llamada', '1', true);
  with u as (update masked_calls set status = 'blocked', end_reason = 'colgo_pin' where id = p_id and call_ref = p_ref and status = 'pin' returning 1)
  select count(*) into n from u;
  perform set_config('tl.llamada', '0', true);
  return case when n > 0 then 'aplicado' else 'ignorado' end;
end $$;

-- Revisión de Sonnet (6 dic) · llamada_tomar (0273, la de la app anterior) no mira la red ni el PIN: con SQL directo o una app vieja puenteaba
-- cualquier intento vivo, también uno con PIN. Ahora solo toma intentos SIN PIN (los de la app anterior); los que traen PIN solo los toma
-- llamada_tomar_pin. Misma firma; el resto, igual que en 0273. Guardián llamadaPinSinVerificar (ninguna otra función puentea).
create or replace function llamada_tomar(p_hash text, p_ref text, p_provider text) returns table (id bigint, leg_id bigint, caller_role text, callee_role text, max_seg integer)
language plpgsql as $$
declare k masked_calls; st text; ciudad text; motivo text;
begin
  if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_ref is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('llamada:' || p_hash));
  select * into k from masked_calls m where m.caller_hash = p_hash and m.status = 'intent' and m.provider = p_provider and m.pin_hash is null order by m.id desc limit 1 for update;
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

-- El barrido: el de 0273 igual, más: la llamada que espera el PIN hace más de 3 minutos queda «bloqueada» (pin_sin_marcar).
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
  with x as (select id from masked_calls where status = 'pin' and claimed_at < now() - interval '3 minutes' order by claimed_at limit lim),
       u as (update masked_calls m set status = 'blocked', end_reason = 'pin_sin_marcar' from x where m.id = x.id returning 1)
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

-- ════════════════════ (2) La ida que esperó la verificación de su vuelta corre su ventana ════════════════════
-- Desde cuándo espera la ida programada (una fila por tramo, la escribe solo despacho_programados con su marca); al salir, cuánto se corrió y si ya se
-- avisó. Nada se borra.
create table if not exists delivery_leg_waits (
  leg_id       bigint primary key references delivery_legs (id),
  operation_id bigint not null references shipments (operation_id),
  city_id      text not null references cities (id),
  held_at      timestamptz not null default now(),
  released_at  timestamptz,
  shift_min    smallint check (shift_min between 0 and 60),
  notified_at  timestamptz,
  constraint delivery_leg_waits_salio check ((released_at is null) = (shift_min is null)),
  constraint delivery_leg_waits_aviso check (notified_at is null or (released_at is not null and shift_min > 0))
);
create index if not exists delivery_leg_waits_operacion on delivery_leg_waits (operation_id);
create index if not exists delivery_leg_waits_por_avisar on delivery_leg_waits (released_at, leg_id) where shift_min > 0 and notified_at is null;
create index if not exists delivery_leg_waits_ciudad on delivery_leg_waits (city_id, held_at desc);
create or replace function delivery_leg_waits_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'delivery_leg_waits: nada se borra'; end if;
  if current_setting('tl.despacho_espera', true) is distinct from '1' then raise exception 'delivery_leg_waits: la escribe el despacho (despacho_programados)'; end if;
  if tg_op = 'INSERT' then
    new.held_at := now(); new.released_at := null; new.shift_min := null; new.notified_at := null;
    select l.operation_id, l.city_id into new.operation_id, new.city_id from delivery_legs l where l.id = new.leg_id;
    return new;
  end if;
  if (new.leg_id, new.operation_id, new.city_id, new.held_at) is distinct from (old.leg_id, old.operation_id, old.city_id, old.held_at) then
    raise exception 'delivery_leg_waits: el tramo y desde cuándo no cambian';
  end if;
  if old.released_at is not null and (new.released_at, new.shift_min) is distinct from (old.released_at, old.shift_min) then raise exception 'delivery_leg_waits: la salida se anota una vez'; end if;
  if old.released_at is null and new.released_at is not null then new.released_at := now(); end if;
  if old.notified_at is not null and new.notified_at is distinct from old.notified_at then raise exception 'delivery_leg_waits: el aviso se anota una vez'; end if;
  if old.notified_at is null and new.notified_at is not null then new.notified_at := now(); end if;
  return new;
end $$;
drop trigger if exists delivery_leg_waits_antes on delivery_leg_waits;
create trigger delivery_leg_waits_antes before insert or update or delete on delivery_leg_waits for each row execute function delivery_leg_waits_antes();
drop trigger if exists delivery_leg_waits_sin_truncate on delivery_leg_waits;
create trigger delivery_leg_waits_sin_truncate before truncate on delivery_leg_waits for each statement execute function reparto_solo_insercion();

-- shipments_antes de 0291 igual, más UNA excepción (marcada 0304): la ventana de la ida que esperó la verificación de su vuelta se corre hacia
-- adelante, entera (inicio y fin lo mismo), hasta una hora, SOLO desde despacho_programados (su marca) y con su espera anotada sin salir.
create or replace function shipments_antes() returns trigger language plpgsql as $$
declare o operations; lista shipment_prohibited_lists; m media;
begin
  if tg_op = 'DELETE' then raise exception 'shipments: nada se borra (la operación se cancela)'; end if;
  if tg_op = 'INSERT' then
    select * into o from operations where id = new.operation_id;
    if o.id is null or o.kind <> (case new.service when 'envio' then 'shipment' else 'mandao' end) then raise exception 'envio: la operación no es un % (%)', new.service, o.kind; end if;
    if o.city_id <> new.city_id or o.user_id <> new.requested_by or o.business_id is distinct from new.business_id then raise exception 'envio: ciudad, quién pide o negocio distintos a los de la operación'; end if;
    if not flag_en_ciudad(case new.service when 'envio' then 'reparto.envios' else 'reparto.mandao' end, new.city_id) then
      raise exception 'envio: apagado en esta ciudad (%)', new.city_id;
    end if;
    -- Los prohibidos: se aceptan los de la versión VIGENTE (la más nueva), en este momento; el valor declarado, dentro de su tope.
    select * into lista from shipment_prohibited_lists order by id desc limit 1;
    if lista.id is null or new.prohibited_list_id is distinct from lista.id then raise exception 'envio: sin aceptar la lista de prohibidos vigente'; end if;
    if new.declared_cents > lista.declared_max_cents then raise exception 'envio: valor declarado de más (% > %)', new.declared_cents, lista.declared_max_cents; end if;
    new.prohibited_accepted_at := now();
    if new.photo_media_id is not null then
      select * into m from media where id = new.photo_media_id;
      if m.id is null or not m.private or m.url not like 'privado/e/%' or m.owner_kind <> 'delivery' or m.status <> 'visible' or m.uploaded_by is distinct from new.requested_by then
        raise exception 'envio: la foto de lo que se manda es privada (privado/e/) y de quien pide';
      end if;
    end if;
    if new.window_start is not null and new.window_start < now() - interval '5 minutes' then raise exception 'envio: la ventana ya pasó'; end if;
    new.ready_at := null; new.recurrence_id := null; new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  -- 0304 (9w-12o1) · La ida que esperó la verificación de su vuelta: SOLO desde despacho_programados (su marca), solo la ventana, hacia adelante, entera
  -- y hasta una hora, de un Mandao cuya espera está anotada y sin salir (delivery_leg_waits).
  if current_setting('tl.ventana_corrida', true) = '1' then
    if (to_jsonb(new) - 'window_start' - 'window_end' - 'updated_at') <> (to_jsonb(old) - 'window_start' - 'window_end' - 'updated_at') then
      raise exception 'shipments: lo pedido no se edita';
    end if;
    if old.service <> 'mandao' or old.window_start is null or old.window_end is null or new.window_start <= old.window_start
       or new.window_start > old.window_start + interval '1 hour' or new.window_end - new.window_start <> old.window_end - old.window_start then
      raise exception 'shipments: la ventana solo se corre hacia adelante, entera y hasta una hora';
    end if;
    if not exists (select 1 from delivery_leg_waits e where e.operation_id = old.operation_id and e.released_at is null) then
      raise exception 'shipments: solo se corre la ventana de la ida que esperó la verificación de su vuelta';
    end if;
    new.updated_at := now();
    return new;
  end if;
  -- 0291 (9w-12i2, plan §3.6) · «Programarlo» de un Mandao que nadie tomó: SOLO desde mandao_programar (su marca), solo el modo y la ventana, con la ida
  -- todavía en «nadie lo tomó». La hora, como al pedir: no pasada y hasta 6 días desde que se pidió (shipments_ventana_tope, 0289).
  if current_setting('tl.mandao_programar', true) = '1' then
    if (to_jsonb(new) - 'when_mode' - 'window_start' - 'window_end' - 'updated_at') <> (to_jsonb(old) - 'when_mode' - 'window_start' - 'window_end' - 'updated_at') then
      raise exception 'shipments: lo pedido no se edita';
    end if;
    if old.service <> 'mandao' or new.when_mode <> 'later' or new.window_start is null or new.window_end is null then raise exception 'shipments: se programa otra vez solo un Mandao, con su hora'; end if;
    if not exists (select 1 from delivery_legs l where l.operation_id = old.operation_id and l.seq = 1 and l.status = 'no_driver') then
      raise exception 'shipments: se programa otra vez solo lo que nadie tomó';
    end if;
    if new.window_start < now() - interval '5 minutes' then raise exception 'envio: la ventana ya pasó'; end if;
    new.updated_at := now();
    return new;
  end if;
  -- Lo pedido no se edita. Solo: la ventana que escoge la otra persona (when_mode 'counterpart', una vez), «Ya está listo» (Envío de ida y vuelta, una
  -- vez) y a qué «cada semana» pertenece (una vez).
  if (to_jsonb(new) - 'window_start' - 'window_end' - 'ready_at' - 'recurrence_id' - 'updated_at') <> (to_jsonb(old) - 'window_start' - 'window_end' - 'ready_at' - 'recurrence_id' - 'updated_at') then
    raise exception 'shipments: lo pedido no se edita';
  end if;
  if (new.window_start, new.window_end) is distinct from (old.window_start, old.window_end) then
    if old.when_mode <> 'counterpart' or old.window_start is not null or new.window_start is null then raise exception 'shipments: la ventana la escoge la otra persona, una vez'; end if;
    if new.window_start < now() - interval '5 minutes' then raise exception 'envio: la ventana ya pasó'; end if;
  end if;
  if new.ready_at is distinct from old.ready_at then
    if old.type <> 'round' or old.ready_at is not null or new.ready_at is null then raise exception 'shipments: «Ya está listo» es de un Envío de ida y vuelta, una vez'; end if;
    if not exists (select 1 from delivery_legs l where l.operation_id = old.operation_id and l.seq = 1 and l.status = 'delivered') then
      raise exception 'shipments: «Ya está listo» después de recoger (tramo 1 entregado)';
    end if;
    new.ready_at := now();
  end if;
  if new.recurrence_id is distinct from old.recurrence_id and old.recurrence_id is not null then raise exception 'shipments: el «cada semana» no cambia'; end if;
  new.updated_at := now();
  return new;
end $$;


-- despacho_programados de 0302 igual (la ida no sale mientras el banco verifica el pago de su vuelta), más: (a) la ida que espera queda anotada (desde
-- cuándo, una vez); (b) al salir, su ventana se corre lo que esperó, en minutos enteros, hasta despacho_espera_corre_max_min y sin pasar los 6 días
-- del pedido (shipments_ventana_tope), y el cambio de estado lo dice. El aviso a quien pidió lo manda la app (mandao-cliente › avisarIdasCorridas).
create or replace function despacho_programados() returns table (leg_id bigint, operation_id bigint) language plpgsql as $$
declare x record; w delivery_leg_waits; corre interval;
begin
  perform set_config('tl.despacho_espera', '1', true);
  insert into delivery_leg_waits (leg_id, operation_id, city_id)
  select l.id, l.operation_id, l.city_id from delivery_legs l join shipments s on s.operation_id = l.operation_id
   where l.status = 'scheduled' and l.seq = 1 and l.quote_id is not null and s.window_start is not null and s.when_mode in ('later', 'counterpart')
     and s.window_start <= now() + make_interval(mins => cfg_int('despacho_programado_min'))
     and exists (select 1 from delivery_legs v join leg_charges c on c.leg_id = v.id
                  where v.operation_id = l.operation_id and v.seq = 2 and v.status = 'scheduled'
                    and c.kind = 'leg' and not c.after_delivery and c.status = 'pending' and c.pi is not null
                    and exists (select 1 from payment_actions a where a.base_idem = 'tramo-' || c.id and a.expires_at > now() - interval '2 minutes'))
     and not exists (select 1 from delivery_leg_waits e where e.leg_id = l.id)
   order by s.window_start, l.id limit 200
  on conflict on constraint delivery_leg_waits_pkey do nothing;
  for x in select l.id, l.operation_id, s.service, s.window_start as ws, s.created_at as creada from delivery_legs l join shipments s on s.operation_id = l.operation_id
            where l.status = 'scheduled' and l.seq = 1 and l.quote_id is not null and s.window_start is not null and s.when_mode in ('later', 'counterpart')
              and s.window_start <= now() + make_interval(mins => cfg_int('despacho_programado_min'))
              -- 0302 · Mientras el banco verifica el pago de la vuelta (o hasta 2 minutos después de vencer, cuando el barrido la cancela), la ida espera.
              and not exists (select 1 from delivery_legs v join leg_charges c on c.leg_id = v.id
                               where v.operation_id = l.operation_id and v.seq = 2 and v.status = 'scheduled'
                                 and c.kind = 'leg' and not c.after_delivery and c.status = 'pending' and c.pi is not null
                                 and exists (select 1 from payment_actions a where a.base_idem = 'tramo-' || c.id and a.expires_at > now() - interval '2 minutes'))
              and not (s.service = 'mandao' and exists (select 1 from users u where u.id = s.requested_by and u.delete_at is not null))
            order by s.window_start, l.id limit 200 for update of l skip locked loop
    corre := interval '0';
    select * into w from delivery_leg_waits e where e.leg_id = x.id and e.released_at is null for update;
    if w.leg_id is not null then
      -- 0304 · Esperó: la ventana se corre lo que duró la espera (minutos enteros), con su tope y sin pasar los 6 días del pedido.
      corre := date_trunc('minute', least(now() - w.held_at, make_interval(mins => coalesce(cfg_int('despacho_espera_corre_max_min'), 30)), x.creada + interval '6 days' - x.ws));
      if x.service <> 'mandao' or corre < interval '1 minute' then corre := interval '0'; end if;
      if corre > interval '0' then
        perform set_config('tl.ventana_corrida', '1', true);
        update shipments s2 set window_start = s2.window_start + corre, window_end = s2.window_end + corre where s2.operation_id = x.operation_id;
        perform set_config('tl.ventana_corrida', '', true);
      end if;
      update delivery_leg_waits e set released_at = now(), shift_min = (extract(epoch from corre) / 60)::smallint where e.leg_id = x.id;
    end if;
    perform tramo_mover(x.id, 'searching', null, 'system', null,
      case when corre > interval '0' then format('Programado: buscamos repartidor; la ventana se corrió %s min porque esperó la verificación del pago de la vuelta', (extract(epoch from corre) / 60)::int)
           else 'Programado: buscamos repartidor antes de la ventana' end, null, null, null);
    leg_id := x.id; operation_id := x.operation_id;
    return next;
  end loop;
  perform set_config('tl.despacho_espera', '', true);
end $$;

-- Lo que falta avisar (la ida que salió con su ventana corrida) y anotarlo avisado: los llama la app después de avisar (mandao-cliente › avisarIdasCorridas).
create or replace function despacho_idas_corridas(lim integer default 200)
returns table (tramo bigint, operacion bigint, quien uuid, numero text, minutos integer, desde timestamptz, hasta timestamptz, zona text) language sql stable as $$
  select e.leg_id, e.operation_id, s.requested_by, o.number, e.shift_min::int, s.window_start, s.window_end, ci.timezone
    from delivery_leg_waits e join shipments s on s.operation_id = e.operation_id join operations o on o.id = e.operation_id join cities ci on ci.id = e.city_id
   where e.shift_min > 0 and e.notified_at is null and s.service = 'mandao'
   order by e.released_at, e.leg_id limit greatest(1, least(coalesce(lim, 200), 500))
$$;
create or replace function despacho_ida_corrida_avisada(p_leg bigint) returns boolean language plpgsql as $$
declare n integer;
begin
  perform set_config('tl.despacho_espera', '1', true);
  with u as (update delivery_leg_waits set notified_at = now() where leg_id = p_leg and shift_min > 0 and notified_at is null returning 1)
  select count(*) into n from u;
  perform set_config('tl.despacho_espera', '', true);
  return n > 0;
end $$;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('mandao_ida_corrida', 'tx', null, false, 'nunca', true, '{"es":"Tu Mandao sale un poco más tarde","en":"Your Mandao leaves a little later"}',
   '{"es":"Tu banco tardó en confirmar el pago de la vuelta del Mandao {numero}, así que la ida sale {min} minutos más tarde: ahora entre {desde} y {hasta}. No cambia el precio.","en":"Your bank took a while to confirm the payment for the return trip of Mandao {numero}, so the first trip leaves {min} minutes later: now between {desde} and {hasta}. The price does not change."}')
on conflict (key) do nothing;

commit;
