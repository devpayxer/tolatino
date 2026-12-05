-- 0290 · Encargo 9w-12i1 (cierre del reparto, lado del repartidor; plan docs/diseno/plan/repartidor-envios-mandao.md §3.6; revisión de seguridad 9w-12,
-- B6). Solo expande; nada se borra (estados).
-- (1) Configuración › Repartidor: el radio de la geocerca de un paso (tramo_geocerca_m, 200 m de fábrica), cuán fresco tiene que ser el punto del
--     repartidor (tramo_punto_fresco_seg, 120 s) y cuántos mensajes fijos puede mandar en un viaje (tramo_mensajes_max, 6). Con límites.
-- (2) delivery_leg_contacts (solo inserción): cada mensaje fijo que el repartidor manda desde el viaje («Llegué, estoy afuera», «Nadie abre»…) a quien
--     tiene la app del otro lado: en un Mandao, quien lo pidió; en un Envío, el negocio. Sin texto libre (nada de teléfonos). tramo_escribir es la
--     única puerta: el repartidor de ESE tramo, en un paso donde tiene sentido y con su tope. Las llamadas con número oculto ya quedan en masked_calls
--     (0273). tramo_hubo_intento: ¿hubo un mensaje o una llamada pedida por el repartidor del tramo desde tal hora?
-- (3) tramo_mover (la de 0270 igual, con DOS reglas más para el repartidor):
--     · Geocerca (B6): «Llegué al lugar» (at_pickup), «Llegué» (at_dropoff), «Nadie recibe» (returning) y «Devuelto» (returned) exigen el punto del
--       repartidor en línea (driver_profiles.last_geom), fresco (last_point_at) y a menos del radio (st_dwithin sobre geography) del lugar del paso: la
--       recogida para at_pickup y returned, la entrega para at_dropoff y returning. Aplica al independiente (el que paga To'Latino y el único que lleva
--       un Mandao): el fijo de un negocio sin perfil de repartidor no manda punto (queda en LAUNCH → 9w-10).
--     · «Nadie recibe» (§3.6): además de los 5 minutos en la puerta (delivery_legs_antes, sin cambios), al menos un intento de contacto desde «Llegué».
-- (4) tramo_nadie_origen (§3.6): de vuelta en el origen y tampoco hay quien reciba. El repartidor deja el paquete en la puerta del lugar de recogida (de
--     donde salió) con la foto de «Devuelto» (la exige delivery_legs_antes), con un intento de contacto desde que empezó la vuelta y dentro de la
--     geocerca; el tramo queda «Devuelto» con la nota y el detalle {"nadie_origen": true}, y se abre la incidencia de la cola «entrega» para el equipo.
--     El dinero no cambia aquí: es el de cualquier «Devuelto» (lo que se cobró de la vuelta queda; una persona decide en la incidencia).
-- (5) Avisos: el mensaje del repartidor (mandao_rep_msg, biz_env_rep_msg), «Nadie en el origen» (mandao_nadie_origen, biz_env_nadie_origen) y «la
--     vuelta que nadie toma» (env_nadie_vuelta[_retenido], biz_env_nadie_vuelta[_retenido]: la ida ya se entregó y se cobró; habla solo de la vuelta).
-- compatible: tablas, funciones y claves nuevas; tramo_mover conserva su firma y sus reglas. La app anterior mueve los pasos del repartidor sin mandar
-- un punto fresco antes (lo manda cada 30 s): un paso lejos del lugar o sin punto se rechaza con su texto (lo ve en la pantalla y reintenta), y
-- «Nadie recibe» sin intento también. Nada de la app anterior lee las tablas nuevas.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) Configuración ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('tramo_geocerca_m', 50, 1000, 200, '{"es":"metros","en":"meters"}', 'repartidor', '{"es":"Viaje · distancia para «Llegué» y «Nadie recibe»","en":"Trip · distance for «I''m here» and «No one is there»"}',
    '{"es":"«Llegué al lugar», «Llegué», «Nadie recibe» y «Devuelto» solo se marcan si el repartidor está a menos de estos metros del lugar (su último punto). Más chico es más estricto; muy chico falla con un GPS impreciso.","en":"«I''m here», «No one is there» and «Returned» can only be marked if the driver is within this many meters of the place (their last point). Smaller is stricter; too small fails with an imprecise GPS."}',
    true, null, null, 1070),
  ('tramo_punto_fresco_seg', 30, 600, 120, '{"es":"segundos","en":"seconds"}', 'repartidor', '{"es":"Viaje · cuán reciente es la ubicación de un paso","en":"Trip · how recent a step''s location must be"}',
    '{"es":"El punto del repartidor que vale para un paso con distancia tiene que ser de hace menos de estos segundos. La app lo manda justo antes del paso.","en":"The driver''s point that counts for a step with a distance must be from less than this many seconds ago. The app sends it right before the step."}',
    true, null, null, 1071),
  ('tramo_mensajes_max', 1, 20, 6, '{"es":"mensajes","en":"messages"}', 'repartidor', '{"es":"Viaje · mensajes del repartidor por viaje","en":"Trip · driver messages per trip"}',
    '{"es":"Cuántos mensajes fijos («Llegué, estoy afuera», «Nadie abre»…) puede mandar el repartidor en un mismo viaje. Contra el abuso; después queda «Llamar» o «Problema».","en":"How many fixed messages («I''m here, I''m outside», «No one answers»…) the driver can send on the same trip. Against abuse; after that, «Call» or «Problem» remain."}',
    true, null, null, 1072)
on conflict (key) do nothing;

-- ════════════════════ (2) Los intentos de contacto ════════════════════
create table if not exists delivery_leg_contacts (
  id            bigint generated always as identity primary key,
  leg_id        bigint not null references delivery_legs (id),
  operation_id  bigint not null references shipments (operation_id),
  city_id       text not null references cities (id),
  driver_id     bigint not null references delivery_drivers (id),
  actor_id      uuid not null references users (id),
  leg_status    text not null check (leg_status in ('at_pickup', 'picked_up', 'at_dropoff', 'returning')),
  kind          text not null check (kind in ('afuera', 'puerta', 'direccion', 'cinco', 'nadie')),
  to_role       text not null check (to_role in ('requester', 'business')),
  at            timestamptz not null default now()
);
create index if not exists delivery_leg_contacts_tramo on delivery_leg_contacts (leg_id, at);
create index if not exists delivery_leg_contacts_ciudad on delivery_leg_contacts (city_id, at desc, id desc);
drop trigger if exists delivery_leg_contacts_inmutable on delivery_leg_contacts;
create trigger delivery_leg_contacts_inmutable before update or delete on delivery_leg_contacts for each row execute function envio_solo_insercion();
drop trigger if exists delivery_leg_contacts_sin_truncate on delivery_leg_contacts;
create trigger delivery_leg_contacts_sin_truncate before truncate on delivery_leg_contacts for each statement execute function envio_solo_insercion();

-- ¿Hubo un intento de contacto del repartidor del tramo desde p_desde? Un mensaje fijo (delivery_leg_contacts) o una llamada que pidió con «Llamar»
-- (masked_calls, como la deja llamada_intentar: aunque nadie conteste, el intento quedó).
create or replace function tramo_hubo_intento(p_leg bigint, p_desde timestamptz) returns boolean language sql stable as $$
  select p_desde is not null and exists (select 1 from delivery_legs l join delivery_drivers d on d.id = l.driver_id where l.id = p_leg and (
    exists (select 1 from delivery_leg_contacts c where c.leg_id = l.id and c.driver_id = l.driver_id and c.at >= p_desde)
    or exists (select 1 from masked_calls m where m.leg_id = l.id and m.caller_role = 'driver' and m.caller_user = d.user_id and m.created_at >= p_desde)))
$$;

-- Escribir desde el viaje: SOLO frases fijas, SOLO el repartidor de ESE tramo, en un paso con sentido (llegando, en el camino, en la puerta, de vuelta) y
-- con su tope por viaje (con el tramo bloqueado: dos toques a la vez no se pasan del tope; el intento que la base exige pasa siempre). Devuelve a quién le llega (quien pidió el Mandao o el
-- negocio del Envío) para que la app le avise.
create or replace function tramo_escribir(p_leg bigint, p_user uuid, p_kind text)
returns table (to_role text, uid uuid, negocio text, numero text) language plpgsql as $$
declare l delivery_legs; d delivery_drivers; s shipments; n integer; rol text;
begin
  if p_kind is null or p_kind not in ('afuera', 'puerta', 'direccion', 'cinco', 'nadie') then raise exception 'tramo: mensaje %', p_kind; end if;
  select * into l from delivery_legs x where x.id = p_leg for update;
  if l.id is null then raise exception 'tramo: no existe'; end if;
  select * into d from delivery_drivers x where x.id = l.driver_id;
  if p_user is null or d.user_id is distinct from p_user then raise exception 'tramo: ese viaje no es tuyo'; end if;
  if l.status not in ('at_pickup', 'picked_up', 'at_dropoff', 'returning') then raise exception 'tramo: ahora no se escribe'; end if;
  select count(*) into n from delivery_leg_contacts c where c.leg_id = l.id;
  -- El tope nunca deja al repartidor sin poder cumplir la regla: en la puerta o de vuelta, si todavía no hay intento de contacto desde que llegó (o desde
  -- que empezó la vuelta), ESE mensaje pasa aunque el tope esté lleno (sin «Llamar» —sin proveedor de voz, apagada o con su tope— es su único intento
  -- posible; sin esto no podría marcar «Nadie recibe» ni «Nadie en el origen» y se quedaría con el paquete). A lo sumo dos de más por viaje.
  if n >= coalesce(cfg_int('tramo_mensajes_max'), 6)
     and not (l.status in ('at_dropoff', 'returning') and not tramo_hubo_intento(l.id, case l.status when 'at_dropoff' then l.at_dropoff_at else l.status_at end)) then
    raise exception 'tramo: tope de mensajes';
  end if;
  select * into s from shipments x where x.operation_id = l.operation_id;
  rol := case when s.service = 'mandao' then 'requester' else 'business' end;
  insert into delivery_leg_contacts (leg_id, operation_id, city_id, driver_id, actor_id, leg_status, kind, to_role)
    values (l.id, l.operation_id, l.city_id, l.driver_id, p_user, l.status, p_kind, rol);
  return query select rol, case when rol = 'requester' then s.requested_by end, case when rol = 'business' then s.business_id end,
                      (select o.number from operations o where o.id = l.operation_id);
end $$;

-- ════════════════════ (3) Mover el tramo: la geocerca y el intento ════════════════════
-- La de 0270 (la ÚNICA puerta del estado; guardián tramoConEstadoValido) con dos reglas más para el repartidor (ver arriba). El punto del evento sigue
-- siendo el último del repartidor en línea que guarda la base (nunca uno que mande el teléfono en el paso).
create or replace function tramo_mover(p_leg bigint, p_to text, p_actor uuid, p_role text, p_device_at timestamptz default null,
                                       p_note text default null, p_detail jsonb default null, p_driver bigint default null, p_mode text default null)
returns delivery_legs language plpgsql as $$
declare l delivery_legs; punto geography; punto_at timestamptz; lugar geography; radio integer;
begin
  if p_role not in ('requester', 'counterpart', 'driver', 'business', 'admin', 'system') then raise exception 'tramo: papel %', p_role; end if;
  if p_role not in ('system', 'counterpart') and p_actor is null then raise exception 'tramo: quién lo mueve'; end if;
  if p_role = 'driver' then select pr.last_geom, pr.last_point_at into punto, punto_at from driver_profiles pr where pr.user_id = p_actor and pr.online; end if;
  if p_device_at is not null and (p_device_at > now() + interval '5 minutes' or p_device_at < now() - interval '24 hours') then raise exception 'tramo: hora del teléfono fuera de rango'; end if;
  if p_to <> 'accepted' and p_driver is not null then raise exception 'tramo: el repartidor llega al aceptar'; end if;
  -- El modo de entrega (en mano con el código, o en la puerta con foto) lo elige quien pide o recibe; nunca el repartidor ni el sistema (si no, el
  -- repartidor se salta el código).
  if p_mode is not null and p_role not in ('requester', 'counterpart', 'business', 'admin') then raise exception 'tramo: el modo de entrega lo elige quien pide o recibe'; end if;
  select * into l from delivery_legs where id = p_leg for update;
  if l.id is null then raise exception 'tramo: no existe'; end if;
  -- El repartidor: solo el de ESTE tramo (al aceptar, el que llega). Uno que lo soltó no lo mueve aunque otro lo haya tomado en medio.
  if p_role = 'driver' and p_actor is distinct from (select dd.user_id from delivery_drivers dd where dd.id = case when p_to = 'accepted' then p_driver else l.driver_id end) then
    raise exception 'tramo: ese viaje no es tuyo';
  end if;
  -- El repartidor no cancela el envío: lo suelta (vuelve a buscar). Solo se niega al recoger, con su motivo (algo prohibido o abierto; plan §3.8).
  if p_role = 'driver' and p_to = 'cancelled' and l.status <> 'at_pickup' then raise exception 'tramo: el repartidor solo se niega al recoger'; end if;
  -- 9w-12i1 (B6) · La geocerca: el independiente marca que llegó, que nadie recibe o que lo devolvió SOLO estando ahí (su punto fresco, a menos del
  -- radio del lugar del paso). Un paso que no es el siguiente lo rechaza la máquina de estados (abajo) con su propio texto, y quien ya no puede
  -- repartir (fila no activa, suspensión o baneo) recibe el suyo (delivery_legs_dueno: «ya no puedes mover este viaje»), no «acércate».
  if p_role = 'driver' and p_to in ('at_pickup', 'at_dropoff', 'returning', 'returned') and tramo_paso_valido(l.status, p_to)
     and exists (select 1 from delivery_drivers dd where dd.id = l.driver_id and dd.kind = 'independent' and dd.status = 'active'
                 and repartidor_sancionado(dd.user_id) is null) then
    if punto is null or punto_at is null or punto_at < now() - make_interval(secs => coalesce(cfg_int('tramo_punto_fresco_seg'), 120)) then
      raise exception 'tramo: sin tu ubicación';
    end if;
    lugar := case when p_to in ('at_pickup', 'returned') then l.pickup else l.dropoff end;
    radio := coalesce(cfg_int('tramo_geocerca_m'), 200);
    if lugar is null or not st_dwithin(punto, lugar, radio) then raise exception 'tramo: lejos del lugar (% m)', radio; end if;
  end if;
  -- 9w-12i1 (§3.6) · «Nadie recibe»: 5 minutos en la puerta (también lo exige delivery_legs_antes) y al menos un intento de contacto desde «Llegué»
  -- (un mensaje fijo o «Llamar»).
  if p_role = 'driver' and p_to = 'returning' and l.status = 'at_dropoff' then
    if l.at_dropoff_at > now() - interval '5 minutes' then raise exception 'tramo: se espera 5 minutos antes de volver al origen'; end if;
    if not tramo_hubo_intento(l.id, l.at_dropoff_at) then raise exception 'tramo: falta un intento de contacto'; end if;
  end if;
  perform set_config('tl.tramo_modo', case when p_mode is null then '' else '1' end, true);
  perform set_config('tl.tramo_mover', '1', true);
  perform set_config('tl.tramo_actor', coalesce(p_actor::text, ''), true);
  perform set_config('tl.tramo_rol', p_role, true);
  perform set_config('tl.tramo_device_at', coalesce(p_device_at::text, ''), true);
  perform set_config('tl.tramo_punto', coalesce(st_astext(punto), ''), true);
  perform set_config('tl.tramo_nota', coalesce(left(btrim(p_note), 200), ''), true);
  perform set_config('tl.tramo_detalle', coalesce(p_detail::text, ''), true);
  update delivery_legs set status = p_to, driver_id = case when p_to = 'accepted' then p_driver else driver_id end,
                           delivery_mode = coalesce(p_mode, delivery_mode)
   where id = p_leg returning * into l;
  perform set_config('tl.tramo_mover', '', true);
  perform set_config('tl.tramo_modo', '', true);
  return l;
end $$;

-- ════════════════════ (4) Nadie en el origen ════════════════════
-- El repartidor del tramo, de vuelta en el origen, con la foto de «Devuelto» ya tomada (delivery_legs_antes la exige), un intento de contacto desde que
-- empezó la vuelta y dentro de la geocerca de la recogida (tramo_mover): el tramo queda «Devuelto» con su nota y su detalle, y se abre la incidencia
-- para el equipo (una abierta por operación y tipo: si ya había una, esa). Devuelve el id de la incidencia. El tramo bloqueado: dos toques (o «Devuelto»
-- en otra pestaña) no pasan los dos; el segundo lo rechaza la máquina de estados (ya terminó).
create or replace function tramo_nadie_origen(p_leg bigint, p_user uuid) returns bigint language plpgsql as $$
declare l delivery_legs; d delivery_drivers; s shipments; num text; inc bigint;
begin
  select * into l from delivery_legs where id = p_leg for update;
  if l.id is null then raise exception 'tramo: no existe'; end if;
  select * into d from delivery_drivers where id = l.driver_id;
  if p_user is null or d.user_id is distinct from p_user then raise exception 'tramo: ese viaje no es tuyo'; end if;
  if tramo_terminado(l.status) then raise exception 'tramo: ya terminó (%)', l.status; end if;
  if l.status <> 'returning' then raise exception 'tramo: paso inválido (% → returned)', l.status; end if;
  if not tramo_hubo_intento(l.id, l.status_at) then raise exception 'tramo: falta un intento de contacto'; end if;
  perform tramo_mover(p_leg, 'returned', p_user, 'driver', null, 'Nadie en el origen: se dejó en la puerta con la foto', '{"nadie_origen": true}'::jsonb, null, null);
  select * into s from shipments where operation_id = l.operation_id;
  select o.number into num from operations o where o.id = l.operation_id;
  insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
  values (l.operation_id, p_user, d.id, s.business_id, l.city_id, 'otro',
          jsonb_build_object('es', 'Nadie recibió en la entrega ni en el origen del envío ' || num || ': el repartidor lo dejó en la puerta del lugar de recogida, con la foto. Llama a quien lo pidió y decide qué sigue (lo cobrado de la vuelta no se tocó).',
                             'en', 'No one received delivery ' || num || ' at the drop-off or back at the origin: the driver left it at the pickup place''s door, with the photo. Call the requester and decide what comes next (the return charge was not touched).'))
  on conflict (operation_id, kind) where operation_id is not null and status = 'open' do nothing
  returning id into inc;
  if inc is null then select i.id into inc from delivery_incidents i where i.operation_id = l.operation_id and i.kind = 'otro' and i.status = 'open'; end if;
  return inc;
end $$;

-- ════════════════════ (5) Avisos ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('mandao_rep_msg', 'tx', null, false, 'nunca', true, '{"es":"Tu repartidor te escribió","en":"Your driver wrote to you"}',
    '{"es":"{repartidor}, de tu Mandao {numero}: {texto}","en":"{repartidor}, from your Mandao {numero}: {texto_en}"}'),
  ('mandao_nadie_origen', 'tx', null, false, 'nunca', true, '{"es":"Tu Mandao quedó en la puerta","en":"Your Mandao was left at the door"}',
    '{"es":"Tampoco había nadie en el lugar de recogida de tu Mandao {numero}: el repartidor lo dejó en la puerta y tomó una foto. Nuestro equipo ya lo está revisando.","en":"No one was at the pickup place of your Mandao {numero} either: the driver left it at the door and took a photo. Our team is already looking into it."}')
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_env_rep_msg', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"El repartidor escribió","en":"The driver wrote"}',
    '{"es":"{repartidor}, del envío {numero}: {texto}","en":"{repartidor}, from delivery {numero}: {texto_en}"}'),
  ('biz_env_nadie_origen', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"El envío quedó en la puerta","en":"The delivery was left at the door"}',
    '{"es":"Nadie recibió el envío {numero} ni en la entrega ni de vuelta: el repartidor lo dejó en la puerta del lugar de recogida, con foto. Nuestro equipo ya lo está revisando.","en":"No one received delivery {numero} at the drop-off or back: the driver left it at the pickup place''s door, with a photo. Our team is already looking into it."}')
on conflict (key) do nothing;
-- «La vuelta que nadie toma» (§3.6): la ida ya se entregó y se cobró; el aviso habla solo de la vuelta (env_nadie diría «No te cobramos»).
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('env_nadie_vuelta', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Nadie tomó la vuelta","en":"Nobody took the return trip"}',
    '{"es":"No encontramos repartidor para la vuelta de {num}. La ida ya se entregó y se cobró; la vuelta no te la cobramos: lo que se retuvo para ella se soltó.","en":"We could not find a driver for the return trip of {num}. The first trip was delivered and charged; you were not charged for the return: its hold was released."}'),
  ('env_nadie_vuelta_retenido', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Nadie tomó la vuelta","en":"Nobody took the return trip"}',
    '{"es":"No encontramos repartidor para la vuelta de {num}. La ida ya se entregó y se cobró; lo retenido para la vuelta todavía no se soltó: nuestro equipo ya lo está revisando.","en":"We could not find a driver for the return trip of {num}. The first trip was delivered and charged; the hold for the return has not been released yet: our team is already looking into it."}'),
  ('biz_env_nadie_vuelta', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"Nadie tomó la vuelta","en":"Nobody took the return trip"}',
    '{"es":"No encontramos repartidor para la vuelta del envío {num}. La ida ya se entregó y se cobró; la vuelta no se cobró.","en":"We could not find a driver for the return trip of delivery {num}. The first trip was delivered and charged; the return was not charged."}'),
  ('biz_env_nadie_vuelta_retenido', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"Nadie tomó la vuelta","en":"Nobody took the return trip"}',
    '{"es":"No encontramos repartidor para la vuelta del envío {num}. La ida ya se entregó y se cobró; lo retenido para la vuelta todavía no se soltó: nuestro equipo ya lo está revisando.","en":"We could not find a driver for the return trip of delivery {num}. The first trip was delivered and charged; the hold for the return has not been released yet: our team is already looking into it."}')
on conflict (key) do nothing;

commit;
