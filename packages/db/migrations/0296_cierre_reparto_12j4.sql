-- 0296 · Encargo 9w-12j4 (cierre del reparto: lo bajo que dejaron las revisiones 9w-12i1 y 9w-12i4). Solo expande; nada se borra (estados).
-- (1) Super Admin › Pagos y costos (lib/admin-reparto-9w.ts › corridasYCobros): cada página agregaba TODA la ventana de 400 días (lectura secuencial de driver_payouts
--     entera: el costo crecía con los datos). Dos índices parciales ordenados como la consulta (la semana de la corrida; el día de «Cobrar ahora» en la hora de
--     las ciudades): el agrupado sale en orden y se detiene en la fila de más de la página, así que el costo es el de la página, no el de la tabla.
-- (2) Aviso al negocio cuando el equipo cancela un Envío suyo (biz_env_cancelado_equipo): el aviso de siempre (con su ES/EN) que ya tienen los demás pasos del reparto.
-- (3) El intento de contacto (§3.6) cuenta SOLO la llamada que de verdad se marcó (masked_calls con claimed_at: el webhook la reconoció) y SOLO a quien recibe en ese
--     lugar (la entrega al «Llegué», el origen al volver). Antes bastaba tocar «Llamar» (llamada_intentar deja la fila «intent» aunque nadie marque), y valía llamar al
--     negocio o a quien lo pidió. tramo_intentos cuenta; tramo_hubo_intento (la que miran tramo_mover y tramo_nadie_origen) es «hay alguno». Un mensaje fijo sigue
--     contando como hoy (en un Envío le llega al negocio, que es quien tiene la app: la persona que recibe no la tiene; queda en LAUNCH).
-- (4) «Nadie en el origen» con una incidencia «otro» ya abierta de esa operación: su nota se AGREGA a la que está (antes se perdía: on conflict do nothing). Una
--     incidencia abierta solo puede crecer en su nota (delivery_incidents_antes); resuelta no cambia, y la nota nunca se borra ni se reescribe.
-- compatible: índices, función y clave de aviso nuevos; tramo_hubo_intento conserva su firma (la app anterior la llama igual y solo ve más estricta la regla);
-- tramo_nadie_origen conserva su firma. Nada de la app anterior lee lo nuevo.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ (1) Pagos y costos sin recorrer la tabla ════════════════════
create index if not exists driver_payouts_corrida_semana on driver_payouts (week desc) where kind = 'weekly';
create index if not exists driver_payouts_instante_dia on driver_payouts (((created_at at time zone 'America/New_York')::date) desc) where kind = 'instant';

-- ════════════════════ (2) El aviso al negocio ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_env_cancelado_equipo', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"El equipo canceló un envío","en":"The team canceled a delivery"}',
    '{"es":"El equipo de To''Latino canceló el envío {numero}. Si todavía lo necesitas, pídelo otra vez desde tu panel.","en":"The To''Latino team canceled delivery {numero}. If you still need it, order it again from your panel."}')
on conflict (key) do nothing;

-- ════════════════════ (3) El intento de contacto: la llamada que se marcó, a quien recibe ════════════════════
-- ¿Cuántos intentos de contacto hizo el repartidor del tramo desde p_desde? Mensajes fijos (delivery_leg_contacts) más llamadas MARCADAS (masked_calls con
-- claimed_at: el intento «intent» que deja tocar «Llamar» y nadie marcó no cuenta) a la persona que recibe en ese lugar: la entrega mientras está en la puerta
-- (at_dropoff), el origen de vuelta (returning). El lugar es el negocio (callee «business») o la persona de ese lugar (su papel en shipment_parties).
create or replace function tramo_intentos(p_leg bigint, p_desde timestamptz) returns integer language sql stable as $$
  select case when p_desde is null then 0 else coalesce((
    select (select count(*) from delivery_leg_contacts c where c.leg_id = l.id and c.driver_id = l.driver_id and c.at >= p_desde)::int
         + (select count(*) from masked_calls m
             where m.leg_id = l.id and m.caller_role = 'driver' and m.caller_user = d.user_id and m.created_at >= p_desde and m.claimed_at is not null
               and m.callee_role = case when l.status = 'at_dropoff'
                                        then case l.dropoff_kind when 'business' then 'business' else (select p.role from shipment_parties p where p.id = l.dropoff_party_id) end
                                        else case l.pickup_kind when 'business' then 'business' else (select p.role from shipment_parties p where p.id = l.pickup_party_id) end end)::int
      from delivery_legs l join delivery_drivers d on d.id = l.driver_id where l.id = p_leg), 0) end
$$;
create or replace function tramo_hubo_intento(p_leg bigint, p_desde timestamptz) returns boolean language sql stable as $$
  select tramo_intentos(p_leg, p_desde) > 0
$$;

-- ════════════════════ (4) «Nadie en el origen»: la nota no se pierde ════════════════════
create or replace function delivery_incidents_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'delivery_incidents no se borra'; end if;
  if old.status = 'resolved' then raise exception 'una incidencia resuelta no cambia'; end if;
  if new.driver_user <> old.driver_user or new.kind <> old.kind or new.created_at <> old.created_at then raise exception 'la incidencia solo se resuelve'; end if;
  -- Abierta, su nota solo crece (se agrega al final: lo escrito no se quita ni se cambia). Revisión de Opus (9w-12j4): un nulo nunca la deja pasar (antes una nota
  -- sin «es» o sin «en», o '{}', hacía nulo el starts_with y el cambio entraba), las dos siguen siendo objetos y nada más que «es» y «en» cambia.
  if new.note is distinct from old.note
     and not coalesce(case when old.status = 'open' and new.status = 'open' and jsonb_typeof(old.note) = 'object' and jsonb_typeof(new.note) = 'object'
                           then (new.note - 'es' - 'en') = (old.note - 'es' - 'en') and new.note ? 'es' and new.note ? 'en'
                                and starts_with(new.note->>'es', coalesce(old.note->>'es', '')) and starts_with(new.note->>'en', coalesce(old.note->>'en', ''))
                           else false end, false) then
    raise exception 'la incidencia solo se resuelve (su nota solo crece mientras está abierta)';
  end if;
  return new;
end $$;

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
  -- Una incidencia «otro» abierta por operación: si ya había una (otro problema del mismo envío), esta nota se agrega a la suya y la cola ya la tiene.
  insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
  values (l.operation_id, p_user, d.id, s.business_id, l.city_id, 'otro',
          jsonb_build_object('es', 'Nadie recibió en la entrega ni en el origen del envío ' || num || ': el repartidor lo dejó en la puerta del lugar de recogida, con la foto. Llama a quien lo pidió y decide qué sigue (lo cobrado de la vuelta no se tocó).',
                             'en', 'No one received delivery ' || num || ' at the drop-off or back at the origin: the driver left it at the pickup place''s door, with the photo. Call the requester and decide what comes next (the return charge was not touched).'))
  on conflict (operation_id, kind) where operation_id is not null and status = 'open' do update
    set note = delivery_incidents.note || jsonb_build_object('es', coalesce(delivery_incidents.note->>'es' || E'\n', '') || (excluded.note->>'es'), 'en', coalesce(delivery_incidents.note->>'en' || E'\n', '') || (excluded.note->>'en'))
  returning id into inc;
  return inc;
end $$;

commit;
