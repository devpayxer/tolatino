-- 0291 · Encargo 9w-12i2 (cierre del reparto, lado de quien pide el Mandao). Solo expande; nada se borra (estados).
-- (1) «Nadie lo tomó» con salida (plan §3.6). Quien pidió puede «Intentar de nuevo» (la ida o la vuelta vuelven a buscar) o «Programarlo» (la ida, con
--     día y hora). mandao_reintentar y mandao_programar: con el candado del tramo, solo quien lo pidió, solo un Mandao en pie y solo desde «nadie lo
--     tomó»; si ya no está ahí, dicen dónde está (dos toques: el segundo no mueve nada). El dinero lo retiene la app DESPUÉS de mover el tramo
--     (lib/mandao-cliente.ts › reintentarMandao/programarMandao): así el barrido que suelta lo retenido de «nadie lo tomó» (tramosPorSoltar) no suelta la
--     retención nueva, y sin dinero retenido el despacho no ofrece el viaje a nadie (despacho_indep_permitido). shipments_antes: lo de 0270 igual, más la
--     rama de «Programarlo» (solo el modo y la ventana, con su marca).
-- (2) B5 · Cancelar cuesta solo cuando toca (revisión de seguridad 9w-12): gratis los primeros mandao_cancelar_gratis_min minutos tras aceptar y, después,
--     gratis mientras el repartidor no se acerca a la recogida (su último punto desde que aceptó, contra el de cuando aceptó: mandao_cancelar_acerco_m); en «llegué a
--     recoger», el cargo de la tarifa. mandao_cancel_cobra lo decide para la app (cargoCancelar) y para la base: delivery_legs_cancelar_con_cargo (lo de
--     0277 con esa regla) y leg_charges_cancelar_tramo (lo de 0278 igual, más: dentro de los minutos gratis no nace un cobro de cancelación).
-- compatible: las funciones y las claves de configuración son nuevas (la app anterior no las llama); leg_charges_antes solo acepta además las llaves mdo-otra
-- (que la app anterior no usa); shipments_antes solo agrega una rama con una marca que la
-- app anterior no pone; con la app anterior, cancelar dentro de los minutos gratis cobraría y la base ahora no deja nacer ese cobro: la app anterior dice
-- «el cargo cambió» y la persona cancela gratis al volver a tocar (lo de antes con un cargo que ya no toca se cancela sin cobrar).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (2) Las claves de Configuración › Repartidor ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('mandao_cancelar_gratis_min', 0, 15, 2, '{"es":"minutos","en":"minutes"}', 'repartidor', '{"es":"Mandao · cancelar gratis tras aceptar","en":"Mandao · free cancellation after accepting"}',
    '{"es":"Cuántos minutos después de que un repartidor acepta se puede cancelar un Mandao sin cargo. Después, el cargo de cancelar solo aplica si el repartidor ya va hacia la recogida.","en":"How many minutes after a driver accepts a Mandao can be canceled at no charge. After that, the cancellation fee only applies if the driver is already heading to the pickup."}',
    true, null, null, 1063),
  ('mandao_cancelar_acerco_m', 50, 2000, 150, '{"es":"metros","en":"meters"}', 'repartidor', '{"es":"Mandao · cuánto se acerca el repartidor para cobrar cancelar","en":"Mandao · how close the driver gets before canceling has a fee"}',
    '{"es":"Pasados los minutos gratis, cancelar cuesta solo si el repartidor está al menos esto más cerca de la recogida que cuando aceptó (o ya a esta distancia). Cuenta su última ubicación desde que aceptó; si no se movió o no hay ninguna, cancelar sigue gratis.","en":"After the free minutes, canceling has a fee only if the driver is at least this much closer to the pickup than when they accepted (or already within this distance). Their last location since accepting counts; if they have not moved or there is none, canceling stays free."}',
    true, null, null, 1064)
on conflict (key) do nothing;

-- ¿El repartidor del tramo fue hacia la recogida? Su último punto, reportado DESPUÉS de aceptar este tramo, contra el de cuando aceptó (el evento
-- «accepted», que la base escribe con su punto y quién aceptó: tramo_mover, 0270). La persona sale de ese evento (fijo o independiente, la misma). Sin
-- alguno de los dos, no se sabe: false (cancelar sigue gratis).
-- Revisión de 9w-12i2 · El punto vale por ser de este viaje (posterior a aceptar), no por ser de ahora mismo: exigirlo «vivo» (despacho_punto_seg) dejaba
-- a quien pidió cancelar gratis en cuanto el teléfono del repartidor perdía señal dos minutos, aunque ya hubiera llegado casi a la recogida. Un punto de
-- antes de aceptar no cuenta (no dice nada de este viaje); desconectado no hay punto (driver_profiles lo vacía).
create or replace function mandao_repartidor_se_acerco(p_leg bigint) returns boolean language sql stable as $$
  select coalesce((
    select st_distance(p.last_geom, l.pickup) <= greatest(st_distance(e.geom, l.pickup) - cfg_int('mandao_cancelar_acerco_m'), cfg_int('mandao_cancelar_acerco_m'))
      from delivery_legs l
      cross join lateral (select v.geom, v.actor_id from delivery_leg_events v where v.leg_id = l.id and v.to_status = 'accepted' order by v.id desc limit 1) e
      join driver_profiles p on p.user_id = e.actor_id
     where l.id = p_leg and l.pickup is not null and e.geom is not null and p.last_geom is not null
       and l.accepted_at is not null and p.last_point_at > l.accepted_at), false)
$$;

-- Lo que cuesta cancelar ESTE tramo ahora (0 = gratis): el cargo de su tarifa (cancel_cents) solo con el repartidor en camino, pasados los minutos gratis
-- desde que aceptó, y en «llegué a recoger» o acercándose a la recogida.
create or replace function mandao_cancel_cobra(p_leg bigint) returns integer language sql stable as $$
  select coalesce((
    select case
             when l.status not in ('accepted', 'at_pickup') or coalesce(r.cancel_cents, 0) <= 0 then 0
             when l.accepted_at is null or l.accepted_at > now() - make_interval(mins => cfg_int('mandao_cancelar_gratis_min')) then 0
             when l.status = 'at_pickup' then r.cancel_cents
             when mandao_repartidor_se_acerco(l.id) then r.cancel_cents
             else 0 end
      from delivery_legs l join delivery_quotes q on q.id = l.quote_id join delivery_rates r on r.id = q.rate_id
     where l.id = p_leg), 0)
$$;

-- (4) de 0277, con la regla de cuándo toca el cargo.
create or replace function delivery_legs_cancelar_con_cargo() returns trigger language plpgsql as $$
begin
  if new.status is not distinct from old.status or new.status <> 'cancelled' or old.status not in ('accepted', 'at_pickup') then return new; end if;
  if coalesce(current_setting('tl.tramo_rol', true), '') <> 'requester' then return new; end if;
  if not exists (select 1 from shipments s where s.operation_id = new.operation_id and s.service = 'mandao') then return new; end if;
  -- 0291 (B5) · Solo cuando toca (mandao_cancel_cobra lee el tramo como estaba: este trigger corre antes de cambiarlo).
  if mandao_cancel_cobra(new.id) > 0 and not exists (select 1 from leg_charges c where c.leg_id = new.id and c.kind = 'cancel' and c.status in ('captured', 'partially_refunded', 'refunded')) then
    raise exception 'mandao: cancelar con el repartidor en camino cobra la cancelación';
  end if;
  return new;
end $$;
drop trigger if exists delivery_legs_cancelar_con_cargo on delivery_legs;
create trigger delivery_legs_cancelar_con_cargo before update of status on delivery_legs for each row execute function delivery_legs_cancelar_con_cargo();

-- (4b) de 0277/0278 igual; 0291 (B5): dentro de los minutos gratis tras aceptar, un Mandao no cobra cancelación (la regla que solo avanza con el reloj; la de
-- acercarse la mira la app y delivery_legs_cancelar_con_cargo).
create or replace function leg_charges_cancelar_tramo() returns trigger language plpgsql as $$
declare st text; acc timestamptz;
begin
  if new.kind <> 'cancel' then return new; end if;
  select l.status into st from delivery_legs l where l.id = new.leg_id for update;
  if st is null or st not in ('accepted', 'at_pickup') then raise exception 'leg_charges: la cancelación se cobra con el repartidor en camino (%)', coalesce(st, 'sin tramo'); end if;
  select l.accepted_at into acc from delivery_legs l join shipments s on s.operation_id = l.operation_id where l.id = new.leg_id and s.service = 'mandao';
  if acc is not null and acc > now() - make_interval(mins => cfg_int('mandao_cancelar_gratis_min')) then raise exception 'leg_charges: cancelar todavía es gratis'; end if;
  return new;
end $$;
drop trigger if exists leg_charges_cancelar_tramo on leg_charges;
create trigger leg_charges_cancelar_tramo before insert on leg_charges for each row execute function leg_charges_cancelar_tramo();

-- ════════════════════ (1) «Nadie lo tomó»: Intentar de nuevo y Programarlo ════════════════════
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

-- El tramo de un Mandao de quien pregunta, bajo candado (el tramo y después su envío, como todos). Lo de otra persona «no existe».
create or replace function mandao_tramo_de(p_leg bigint, p_user uuid) returns delivery_legs language plpgsql as $$
declare l delivery_legs; s shipments; st text;
begin
  select * into l from delivery_legs where id = p_leg for update;
  if l.id is null then raise exception 'mandao: ese Mandao no existe'; end if;
  select * into s from shipments where operation_id = l.operation_id for update;
  if s.service is distinct from 'mandao' or s.business_id is not null or s.requested_by is distinct from p_user then raise exception 'mandao: ese Mandao no existe'; end if;
  select o.status into st from operations o where o.id = l.operation_id;
  if st is distinct from 'confirmed' then raise exception 'mandao: ese Mandao ya terminó'; end if;
  return l;
end $$;

-- «Intentar de nuevo»: de «nadie lo tomó» a buscar (una búsqueda nueva, con su plazo: delivery_legs_despacho, 0271). Devuelve el estado del tramo.
create or replace function mandao_reintentar(p_leg bigint, p_user uuid) returns text language plpgsql as $$
declare l delivery_legs;
begin
  l := mandao_tramo_de(p_leg, p_user);
  if l.status <> 'no_driver' then return l.status; end if;
  perform tramo_mover(l.id, 'searching', p_user, 'requester', null, 'Intentar de nuevo (quien lo pidió)', null, null, null);
  return 'searching';
end $$;

-- «Programarlo»: la ida que nadie tomó, con día y hora (when_mode «later»; el despacho la abre antes de la ventana: despacho_programados). No con la cuenta
-- en borrado (lo programado de esa cuenta no sale: 0287). Devuelve el estado del tramo.
create or replace function mandao_programar(p_leg bigint, p_user uuid, p_desde timestamptz, p_hasta timestamptz) returns text language plpgsql as $$
declare l delivery_legs;
begin
  l := mandao_tramo_de(p_leg, p_user);
  if l.status <> 'no_driver' then return l.status; end if;
  if l.seq <> 1 then raise exception 'mandao: solo la ida se programa otra vez'; end if;
  if exists (select 1 from users u where u.id = p_user and u.delete_at is not null) then raise exception 'mandao: la cuenta se está borrando'; end if;
  if p_desde is null or p_hasta is null or p_hasta <= p_desde or p_desde < now() + interval '15 minutes' then raise exception 'mandao: esa hora ya no sirve'; end if;
  perform set_config('tl.mandao_programar', '1', true);
  update shipments set when_mode = 'later', window_start = p_desde, window_end = p_hasta where operation_id = l.operation_id;
  perform set_config('tl.mandao_programar', '', true);
  perform tramo_mover(l.id, 'scheduled', p_user, 'requester', null, 'Programado otra vez (quien lo pidió)', null, null, null);
  return 'scheduled';
end $$;

-- ════════════════════ (1b) El precio de «otra vez» ════════════════════
-- leg_charges_antes de 0271 igual, más UNA excepción (marcada 0291): la retención de «Intentar de nuevo» / «Programarlo» usa la cotización atada al tramo
-- (el precio que pagó) aunque ya venció (vive 15 minutos y la búsqueda dura más), solo con su tarifa vigente y con el tramo recién movido por quien lo pidió.
create or replace function leg_charges_antes() returns trigger language plpgsql as $$
declare q delivery_quotes; base leg_charges; cancel integer;
begin
  if tg_op = 'DELETE' then raise exception 'leg_charges: nada se borra (estados)'; end if;
  if tg_op = 'INSERT' then
    -- El mismo cobro pedido otra vez (la misma llave): no es otro ni se vuelve a revisar (la cotización pudo vencer); la fila no se escribe y quien
    -- pidió lee la que quedó («on conflict do nothing» no alcanza: este trigger corre antes de mirar la llave).
    if exists (select 1 from leg_charges x where x.idem_key = new.idem_key) then return null; end if;
    if not repartidor_dinero_on(new.payer_user) then raise exception 'leg_charges: el dinero de los repartidores está apagado (repartidor.dinero)'; end if;
    if new.status <> 'pending' or new.pi is not null or new.driver_user is not null or new.refunded_cents <> 0 then
      raise exception 'leg_charges: un cobro nace pendiente, sin intento, sin repartidor y sin devoluciones';
    end if;
    if new.kind = 'tip' then
      -- La propina cuelga del cobro vivo del tramo y de quien lo pagó; entera al repartidor.
      select * into base from leg_charges b where b.leg_id = new.leg_id and b.kind = 'leg' and b.status not in ('released', 'failed') order by b.id desc limit 1;
      if base.id is null then raise exception 'leg_charges: propina sin el cobro de su tramo %', new.leg_id; end if;
      if base.payer_user <> new.payer_user then raise exception 'leg_charges: la propina la paga quien pagó el tramo'; end if;
      new.city_id := base.city_id; new.operation_id := base.operation_id; new.driver_cents := new.amount_cents;
    else
      select * into q from delivery_quotes x where x.id = new.quote_id;
      if q.id is null then raise exception 'leg_charges: cotización % no existe', new.quote_id; end if;
      if q.leg_id is not null and q.leg_id <> new.leg_id then raise exception 'leg_charges: la cotización % es de otro tramo', q.id; end if;
      new.city_id := q.city_id;
      if new.kind = 'leg' then
        -- 0291 (9w-12i2) · «Intentar de nuevo» / «Programarlo» de un Mandao que nadie tomó: el MISMO precio de la cotización atada a su tramo, aunque ya
        -- venció, solo si su tarifa sigue vigente, con la llave de «otra vez» (mdo-otra), de quien lo pidió y con el tramo recién movido por esa persona
        -- (mandao_reintentar / mandao_programar: su último paso es suyo). Cualquier otro cobro sigue exigiendo una cotización viva.
        if q.expires_at < now() and not (new.idem_key like 'tramo:mdo-otra:%' and q.leg_id = new.leg_id and q.rate_id = (reparto_tarifa_vigente(q.city_id)).id
             and exists (select 1 from delivery_legs l join shipments s on s.operation_id = l.operation_id
                          where l.id = new.leg_id and s.service = 'mandao' and s.business_id is null and s.requested_by = new.payer_user and l.status in ('searching', 'scheduled')
                            and (select e.actor_role from delivery_leg_events e where e.leg_id = l.id order by e.id desc limit 1) = 'requester')) then
          raise exception 'leg_charges: la cotización % venció', q.id;
        end if;
        new.amount_cents := q.customer_price_cents; new.driver_cents := q.driver_pay_cents;
      elsif new.kind = 'return' then
        -- La vuelta (lo que no se pudo entregar regresa): el pago del repartidor de su cotización, sin comisión de To'Latino.
        new.amount_cents := q.driver_pay_cents; new.driver_cents := q.driver_pay_cents;
      else
        -- Cancelación con el repartidor en camino: lo de la tarifa de ESA cotización, entero al repartidor.
        select r.cancel_cents into cancel from delivery_rates r where r.id = q.rate_id;
        if coalesce(cancel, 0) <= 0 then raise exception 'leg_charges: la tarifa de la cotización % no cobra cancelación', q.id; end if;
        new.amount_cents := cancel; new.driver_cents := cancel;
      end if;
    end if;
    new.platform_cents := new.amount_cents - new.driver_cents;
    new.transfer_group := 'leg-' || new.leg_id;
    new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  -- UPDATE: lo que se cobró, a quién y de qué no cambia; el intento y el repartidor se escriben una vez; el estado solo avanza.
  if (new.id, new.leg_id, new.kind, new.city_id, new.operation_id, new.payer_user, new.quote_id, new.amount_cents, new.driver_cents, new.platform_cents,
      new.transfer_group, new.idem_key, new.created_at, new.simulated)
     is distinct from (old.id, old.leg_id, old.kind, old.city_id, old.operation_id, old.payer_user, old.quote_id, old.amount_cents, old.driver_cents, old.platform_cents,
      old.transfer_group, old.idem_key, old.created_at, old.simulated) then
    raise exception 'leg_charges: de un cobro solo cambian su intento, su repartidor y su estado';
  end if;
  if old.pi is not null and new.pi is distinct from old.pi then raise exception 'leg_charges: el intento se escribe una vez'; end if;
  -- 9w-4: una excepción, la del despacho: soltado o quitado antes de recoger, lo RETENIDO (nunca lo cobrado) se queda sin repartidor
  -- (delivery_legs_despacho, con su marca tl.cobro_sin_dueno); lo cobra quien lleve el tramo después.
  if old.driver_user is not null and new.driver_user is distinct from old.driver_user
     and not (new.driver_user is null and old.status = 'held' and new.status = 'held' and current_setting('tl.cobro_sin_dueno', true) = '1') then
    raise exception 'leg_charges: el repartidor se escribe una vez';
  end if;
  if new.refunded_cents < old.refunded_cents then raise exception 'leg_charges: lo devuelto solo crece'; end if;
  if new.status <> old.status and not (
       (old.status = 'pending' and new.status in ('held', 'failed'))
    or (old.status = 'held' and new.status in ('captured', 'released', 'failed'))
    or (old.status = 'captured' and new.status in ('partially_refunded', 'refunded'))
    or (old.status = 'partially_refunded' and new.status = 'refunded')) then
    raise exception 'leg_charges: de % no se pasa a %', old.status, new.status;
  end if;
  if new.status in ('refunded', 'partially_refunded') then
    new.status := case when new.refunded_cents >= new.amount_cents then 'refunded' else 'partially_refunded' end;
    if new.refunded_cents = 0 then raise exception 'leg_charges: devuelto sin monto'; end if;
  end if;
  if new.status = 'held' and old.status <> 'held' then
    if new.pi is null then raise exception 'leg_charges: retenido sin intento'; end if;
    new.held_at := now();
  end if;
  if new.status = 'captured' and old.status <> 'captured' then
    if new.driver_user is null then raise exception 'leg_charges: sin repartidor no se cobra (tramo %)', new.leg_id; end if;
    if new.kind = 'tip' then
      -- La propina va al repartidor que llevó el tramo (el del cobro capturado del tramo).
      if not exists (select 1 from leg_charges b where b.leg_id = new.leg_id and b.kind = 'leg' and b.driver_user = new.driver_user and b.status in ('captured', 'partially_refunded', 'refunded')) then
        raise exception 'leg_charges: la propina es del repartidor que llevó el tramo %', new.leg_id;
      end if;
    end if;
    new.captured_at := now();
  end if;
  if new.status = 'released' and old.status <> 'released' then new.released_at := now(); end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists leg_charges_antes on leg_charges;
create trigger leg_charges_antes before insert or update or delete on leg_charges for each row execute function leg_charges_antes();

commit;
