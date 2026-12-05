-- 0286 · Encargo 9w-12e (cierre de 9w-12; LAUNCH «Retención de lo de Envíos y Mandao» y plan repartidor-envios-mandao.md §9w-12 «retención de las
-- delivery_quotes atadas a un tramo»). Datos personales; regla 12: nada se borra, la purga vacía campos.
-- (0) Ya estaba (0276, 9w-9c): el punto de cada paso del tramo (delivery_leg_events.geom) se vacía a los ubic_retener_dias (posicion_indirecta_purgar,
--     desde el barrido). Aquí no cambia.
-- (1) Al borrar la cuenta (la purga de los 30 días, lib/datos/purgar.ts por el mapa de datos): el lugar de quien pidió un Mandao (shipment_parties con
--     role 'requester', la única fila con user_id) queda «Cuenta borrada» y sin dirección (calle, apto, ZIP, indicaciones, punto y quién la puso).
--     shipment_parties_antes deja ESE cambio con la marca de la purga (tl.purga = 'si') y nada más. Mientras un tramo del envío necesita la dirección
--     (tramo_necesita_direccion: con repartidor, buscándolo, o programado y cotizado, que el despacho abrirá), la fila espera: no cambia, la purga
--     queda incompleta y el barrido la repite (como cualquier purga incompleta).
-- (2) El viaje sigue a esa dirección (la retención del tramo): en la MISMA transacción, shipment_parties_purga → tramo_puntos_vaciar vacía los dos
--     puntos de sus tramos (delivery_legs.pickup/dropoff) y los de sus cotizaciones atadas (delivery_quotes.pickup/dropoff, con purged_at), con su
--     propia marca (tl.tramo_puntos_purga). Quedan los montos, las millas medidas, los estados, las horas y las pruebas (recibos y disputas). Un tramo
--     sin puntos ya no vuelve a buscar repartidor: la base no lo deja (delivery_legs_puntos).
-- (3) delivery_quotes_antes: lo de 0268 (atar el tramo una vez; vaciar las que nunca fueron tramo) igual, y UNA rama más: con la marca de
--     tramo_puntos_vaciar, vaciar recogida y entrega una vez de una cotización atada cuyo tramo es de un lugar de quien pidió ya vaciado. Sale el
--     check delivery_quotes_purga_sin_tramo (ahora también se purga una atada); delivery_quotes_puntos queda (los dos puntos, a la vez, con purged_at).
-- (4) delivery_legs_antes: la de 0270 igual, con UNA rama al principio (con la marca de tramo_puntos_vaciar: los dos puntos y nada más).
--     delivery_legs_puntos admite además un tramo entregado, devuelto o sin repartidor sin sus dos puntos.
-- (5) mandao_recurrences («cada semana»): la purga las termina (status 'ended'; su trigger pone ended_at). Lo dice el mapa de datos; aquí no cambia.
-- Al fusionar cuentas, shipments.requested_by sigue sin moverse (fusión «no»): decisión del fundador pendiente (LAUNCH).
-- compatible: la app anterior no actualiza shipment_parties fuera de poner la dirección una vez, ni delivery_quotes fuera de atar, ni los puntos de un
-- tramo; las ramas nuevas solo se abren con la marca de la purga o con la de tramo_puntos_vaciar (que pone solo esta migración). El check nuevo de
-- delivery_legs solo admite más filas. Lo que lee los puntos de un tramo (despacho, cotizar) solo mira tramos en curso o por cotizar.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ ¿El envío necesita todavía la dirección? ════════════════════
-- Sí mientras algún tramo tiene repartidor o lo está buscando, o está programado y cotizado (despacho_programados lo abrirá). Lo demás ya no sale:
-- terminado, sin repartidor (nadie lo vuelve a pedir: la cuenta ya no entra), esperando a la otra persona (su link venció hace semanas) o una vuelta
-- programada cuya ida no se entregó.
create or replace function tramo_necesita_direccion(p_op bigint) returns boolean language sql stable as $$
  select exists (select 1 from delivery_legs l where l.operation_id = p_op
                   and (l.status in ('searching', 'offered', 'accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning')
                        or (l.status = 'scheduled' and l.seq = 1 and l.quote_id is not null)))
$$;

-- ════════════════════ (1) El lugar de quien pidió ════════════════════
create or replace function shipment_parties_antes() returns trigger language plpgsql as $$
declare s shipments;
begin
  if tg_op = 'DELETE' then raise exception 'shipment_parties: nada se borra'; end if;
  -- 9w-12e (0286) · La purga de la cuenta de quien pidió (lib/datos/purgar.ts por el mapa de datos, marca tl.purga): su lugar queda «Cuenta borrada»
  -- y sin dirección (calle, apto, ZIP, indicaciones, punto y quién la puso), y nada más cambia. Mientras un tramo del envío necesita la dirección
  -- (tramo_necesita_direccion), la fila espera: no cambia, la purga queda incompleta y el barrido la repite.
  if tg_op = 'UPDATE' and current_setting('tl.purga', true) = 'si' and old.role = 'requester' then
    if (to_jsonb(new) - 'name' - 'street' - 'apt' - 'zip' - 'instructions' - 'geo' - 'address_by') <> (to_jsonb(old) - 'name' - 'street' - 'apt' - 'zip' - 'instructions' - 'geo' - 'address_by')
       or new.name is distinct from 'Cuenta borrada' or new.street is not null or new.apt is not null or new.zip is not null or new.instructions is not null
       or new.geo is not null or new.address_by is not null then
      raise exception 'shipment_parties: la purga solo vacía el lugar de quien pidió';
    end if;
    if tramo_necesita_direccion(old.operation_id) then return null; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    select * into s from shipments where operation_id = new.operation_id;
    if s.operation_id is null then raise exception 'shipment_parties: sin su envío'; end if;
    if new.role = 'requester' and new.user_id is distinct from s.requested_by then raise exception 'shipment_parties: el lugar de quien pide es de quien pide'; end if;
    if new.role = 'origin' and (s.type <> 'between' or new.geo is null) then raise exception 'envio: el origen es de «De una persona a otra» y con su dirección guardada'; end if;
    new.city_id := s.city_id; new.created_at := now();
    new.address_at := case when new.geo is null then null else now() end;
    return new;
  end if;
  -- Solo la dirección, UNA vez y cuando faltaba (la pone la otra persona desde su link, o quien pide antes de que la ponga). Nada más cambia.
  if (to_jsonb(new) - 'street' - 'apt' - 'zip' - 'instructions' - 'geo' - 'address_by' - 'address_at') <> (to_jsonb(old) - 'street' - 'apt' - 'zip' - 'instructions' - 'geo' - 'address_by' - 'address_at') then
    raise exception 'shipment_parties: la persona no se edita';
  end if;
  if (new.street, new.apt, new.zip, new.instructions, new.geo::text, new.address_by) is distinct from (old.street, old.apt, old.zip, old.instructions, old.geo::text, old.address_by) then
    if old.geo is not null or new.geo is null then raise exception 'shipment_parties: la dirección se pone una vez'; end if;
    new.address_at := now();
  end if;
  return new;
end $$;
drop trigger if exists shipment_parties_antes on shipment_parties;
create trigger shipment_parties_antes before insert or update or delete on shipment_parties for each row execute function shipment_parties_antes();

-- ════════════════════ (2) Los puntos del viaje siguen a esa dirección ════════════════════
-- La ÚNICA que pone la marca tl.tramo_puntos_purga (guardián retencionDelViaje). Vacía los puntos de los tramos del lugar de quien pidió (si ya se vació)
-- y los de sus cotizaciones atadas; los triggers de cada tabla deciden si se puede (el envío ya no necesita la dirección).
create or replace function tramo_puntos_vaciar(p_party bigint) returns integer language plpgsql as $$
declare op bigint; n integer; m integer;
begin
  select operation_id into op from shipment_parties where id = p_party and role = 'requester' and geo is null;
  if op is null then return 0; end if;
  perform set_config('tl.tramo_puntos_purga', '1', true);
  with q as (update delivery_quotes q set pickup = null, dropoff = null, purged_at = now()
               from delivery_legs l where l.operation_id = op and (l.pickup_party_id = p_party or l.dropoff_party_id = p_party)
                and q.leg_id = l.id and q.purged_at is null returning 1)
  select count(*) into n from q;
  with u as (update delivery_legs l set pickup = null, dropoff = null
              where l.operation_id = op and (l.pickup_party_id = p_party or l.dropoff_party_id = p_party) and (l.pickup is not null or l.dropoff is not null) returning 1)
  select count(*) into m from u;
  perform set_config('tl.tramo_puntos_purga', '', true);
  return n + m;
end $$;

create or replace function shipment_parties_purga() returns trigger language plpgsql as $$
begin
  perform tramo_puntos_vaciar(new.id);
  return null;
end $$;
drop trigger if exists shipment_parties_purga on shipment_parties;
create trigger shipment_parties_purga after update of geo on shipment_parties for each row
  when (old.role = 'requester' and old.geo is not null and new.geo is null) execute function shipment_parties_purga();

-- ════════════════════ (3) La cotización atada ════════════════════
create or replace function delivery_quotes_antes() returns trigger language plpgsql as $$
begin
  -- Lo único que cambia: atar el tramo, una vez. Los montos y todo lo demás quedan como se cotizaron.
  if tg_op = 'UPDATE' and old.leg_id is null and new.leg_id is not null and old.purged_at is null
     and (to_jsonb(new) - 'leg_id') = (to_jsonb(old) - 'leg_id') then return new; end if;
  -- Y la purga, una vez y solo desde cotizacion_purgar (la marca tl.cotizacion_purga): una cotización que nunca fue tramo, vencida hace más de
  -- ubic_retener_dias, pierde recogida y entrega (los montos y la ruta medida quedan).
  if tg_op = 'UPDATE' and current_setting('tl.cotizacion_purga', true) = '1' and old.leg_id is null and new.leg_id is null
     and old.purged_at is null and new.pickup is null and new.dropoff is null and new.purged_at = now()
     and old.expires_at < now() - make_interval(days => coalesce(cfg_int('ubic_retener_dias'), 14))
     and (to_jsonb(new) - 'pickup' - 'dropoff' - 'purged_at') = (to_jsonb(old) - 'pickup' - 'dropoff' - 'purged_at') then return new; end if;
  -- 9w-12e (0286) · Y la de una cotización ATADA, que sigue a su tramo: una vez y solo desde tramo_puntos_vaciar (la marca tl.tramo_puntos_purga), si
  -- el lugar de quien pidió de su tramo ya se vació y el envío ya no necesita la dirección. Pierde recogida y entrega; el tramo, los montos y la ruta
  -- medida quedan.
  if tg_op = 'UPDATE' and current_setting('tl.tramo_puntos_purga', true) = '1' and old.leg_id is not null and new.leg_id = old.leg_id
     and old.purged_at is null and new.pickup is null and new.dropoff is null and new.purged_at = now()
     and (to_jsonb(new) - 'pickup' - 'dropoff' - 'purged_at') = (to_jsonb(old) - 'pickup' - 'dropoff' - 'purged_at')
     and exists (select 1 from delivery_legs l join shipment_parties p on p.id in (l.pickup_party_id, l.dropoff_party_id)
                  where l.id = old.leg_id and p.role = 'requester' and p.geo is null and not tramo_necesita_direccion(l.operation_id)) then return new; end if;
  raise exception 'delivery_quotes es solo de inserción (la cotización guardada manda)';
end $$;
alter table delivery_quotes drop constraint if exists delivery_quotes_purga_sin_tramo;

-- ════════════════════ (4) El tramo ════════════════════
alter table delivery_legs drop constraint if exists delivery_legs_puntos;
alter table delivery_legs add constraint delivery_legs_puntos check (status in ('scheduled', 'waiting_counterpart', 'cancelled') or (pickup is not null and dropoff is not null)
  or (status in ('delivered', 'returned', 'no_driver') and pickup is null and dropoff is null)) not valid;
alter table delivery_legs validate constraint delivery_legs_puntos;
create or replace function delivery_legs_antes() returns trigger language plpgsql as $$
declare s shipments; d delivery_drivers; uno delivery_legs; nota text;
begin
  if tg_op = 'DELETE' then raise exception 'delivery_legs: nada se borra (el tramo se cancela)'; end if;
  -- 9w-12e (0286) · La retención del viaje: con la marca de tramo_puntos_vaciar (la purga de la cuenta de quien pidió), vaciar los DOS puntos del
  -- tramo y nada más, si su lugar de quien pidió ya se vació y el envío ya no necesita la dirección. Va antes que todo: también un tramo terminado.
  if tg_op = 'UPDATE' and current_setting('tl.tramo_puntos_purga', true) = '1' then
    if new.pickup is null and new.dropoff is null and (old.pickup is not null or old.dropoff is not null)
       and (to_jsonb(new) - 'pickup' - 'dropoff') = (to_jsonb(old) - 'pickup' - 'dropoff')
       and not tramo_necesita_direccion(old.operation_id)
       and exists (select 1 from shipment_parties p where p.id in (old.pickup_party_id, old.dropoff_party_id) and p.role = 'requester' and p.geo is null) then
      return new;
    end if;
    raise exception 'tramo: la purga solo vacía los dos puntos de un tramo de quien borró su cuenta';
  end if;
  if tg_op = 'INSERT' then
    select * into s from shipments where operation_id = new.operation_id;
    if s.operation_id is null then raise exception 'delivery_legs: sin su envío'; end if;
    if new.status not in ('scheduled', 'waiting_counterpart') or (new.seq = 2 and new.status <> 'scheduled') then raise exception 'tramo: nace programado o esperando a la otra persona'; end if;
    if new.seq = 2 and not (s.back) then raise exception 'tramo: el tramo 2 es la vuelta'; end if;
    if (new.pickup_party_id is not null and not exists (select 1 from shipment_parties p where p.id = new.pickup_party_id and p.operation_id = new.operation_id))
       or (new.dropoff_party_id is not null and not exists (select 1 from shipment_parties p where p.id = new.dropoff_party_id and p.operation_id = new.operation_id)) then
      raise exception 'tramo: los lugares son de su envío';
    end if;
    if (new.pickup_kind = 'business' or new.dropoff_kind = 'business') and s.business_id is null then raise exception 'tramo: un Mandao no pasa por un negocio'; end if;
    new.city_id := s.city_id; new.driver_id := null; new.quote_id := null;
    new.pickup := tramo_lugar(new.pickup_kind, new.pickup_party_id, new.operation_id);
    new.dropoff := tramo_lugar(new.dropoff_kind, new.dropoff_party_id, new.operation_id);
    new.created_at := now(); new.updated_at := now(); new.status_at := now();
    new.searching_at := null; new.accepted_at := null; new.at_pickup_at := null; new.picked_up_at := null; new.at_dropoff_at := null;
    new.delivered_at := null; new.returned_at := null; new.no_driver_at := null; new.cancelled_at := null;
    return new;
  end if;
  -- ── UPDATE ──
  if (new.id, new.operation_id, new.seq, new.city_id, new.pickup_kind, new.pickup_party_id, new.dropoff_kind, new.dropoff_party_id, new.created_at)
     is distinct from (old.id, old.operation_id, old.seq, old.city_id, old.pickup_kind, old.pickup_party_id, old.dropoff_kind, old.dropoff_party_id, old.created_at) then
    raise exception 'delivery_legs: de dónde a dónde no cambia';
  end if;
  if tramo_terminado(old.status) then raise exception 'tramo: ya terminó (%)', old.status; end if;
  -- Las horas de cada estado las pone la base al cambiar de estado (abajo); nadie las escribe (los 5 minutos en la puerta, la evidencia de una disputa).
  if (new.status_at, new.searching_at, new.accepted_at, new.at_pickup_at, new.picked_up_at, new.at_dropoff_at, new.delivered_at, new.returned_at, new.no_driver_at, new.cancelled_at)
     is distinct from (old.status_at, old.searching_at, old.accepted_at, old.at_pickup_at, old.picked_up_at, old.at_dropoff_at, old.delivered_at, old.returned_at, old.no_driver_at, old.cancelled_at) then
    raise exception 'tramo: las horas las pone la base';
  end if;
  -- La cotización: se ata una vez y solo desde tramo_atar_cotizacion (su marca).
  if new.quote_id is distinct from old.quote_id then
    if old.quote_id is not null or new.quote_id is null or current_setting('tl.tramo_atar', true) is distinct from '1' then raise exception 'tramo: la cotización se ata una vez (tramo_atar_cotizacion)'; end if;
  end if;
  -- Los puntos: derivados de los lugares mientras falta la cotización; después, fijos (la cotización es de esos puntos).
  if old.quote_id is null and old.status in ('scheduled', 'waiting_counterpart') then
    new.pickup := tramo_lugar(old.pickup_kind, old.pickup_party_id, old.operation_id);
    new.dropoff := tramo_lugar(old.dropoff_kind, old.dropoff_party_id, old.operation_id);
  elsif (new.pickup::text, new.dropoff::text) is distinct from (old.pickup::text, old.dropoff::text) then
    raise exception 'tramo: los puntos no cambian después de cotizar';
  end if;
  if new.delivery_mode is distinct from old.delivery_mode and current_setting('tl.tramo_modo', true) is distinct from '1' then
    raise exception 'tramo: el modo de entrega lo elige quien pide o recibe (tramo_mover)';
  end if;
  if new.delivery_mode is distinct from old.delivery_mode and old.status not in ('scheduled', 'waiting_counterpart', 'searching', 'offered', 'accepted', 'at_pickup', 'picked_up', 'at_dropoff') then
    raise exception 'tramo: el modo de entrega ya no cambia';
  end if;
  if new.delivery_mode = 'door' and exists (select 1 from shipments x where x.operation_id = old.operation_id and 'signature' = any (x.marks)) then
    raise exception 'tramo: con firma se entrega en mano (con el código)';
  end if;
  if new.status is not distinct from old.status then
    if new.driver_id is distinct from old.driver_id then raise exception 'tramo: el repartidor cambia solo con el estado (tramo_mover)'; end if;
    if new.status_at is distinct from old.status_at then raise exception 'tramo: la hora del estado la pone la base'; end if;
    new.updated_at := now();
    return new;
  end if;
  -- ── Cambio de estado: solo tramo_mover, solo pasos válidos y con lo que exige cada uno ──
  if current_setting('tl.tramo_mover', true) is distinct from '1' then raise exception 'tramo: el estado lo cambia tramo_mover'; end if;
  if not tramo_paso_valido(old.status, new.status) then raise exception 'tramo: paso inválido (% → %)', old.status, new.status; end if;
  nota := nullif(btrim(coalesce(current_setting('tl.tramo_nota', true), '')), '');
  -- El repartidor: llega al aceptar (de buscar u ofrecido) y se va al soltarlo antes de recoger; en los demás pasos es el mismo.
  if new.status = 'accepted' then
    if old.driver_id is not null or new.driver_id is null then raise exception 'tramo: aceptar es de un repartidor'; end if;
    select * into d from delivery_drivers where id = new.driver_id;
    if d.id is null or d.status <> 'active' or d.user_id is null then raise exception 'tramo: ese repartidor no está activo'; end if;
    if d.kind = 'fixed' and not exists (select 1 from shipments x where x.operation_id = old.operation_id and x.business_id = d.business_id) then
      raise exception 'tramo: un fijo solo lleva los de su negocio';
    end if;
    if d.kind = 'independent' and d.city_id is distinct from old.city_id then raise exception 'tramo: un independiente lleva los de su ciudad'; end if;
  elsif new.status in ('searching', 'no_driver', 'scheduled', 'offered') then
    if old.status in ('accepted', 'at_pickup') and nota is null then raise exception 'tramo: soltarlo antes de recoger lleva su motivo'; end if;
    new.driver_id := null;
  elsif new.driver_id is distinct from old.driver_id then raise exception 'tramo: el repartidor no cambia en ese paso';
  end if;
  if new.status = 'cancelled' and old.status in ('accepted', 'at_pickup') and nota is null then raise exception 'tramo: cancelar con el repartidor en camino lleva su motivo'; end if;
  if old.status = 'waiting_counterpart' then
    select * into s from shipments where operation_id = old.operation_id;
    if new.status <> 'cancelled' and (new.pickup is null or new.dropoff is null or (s.when_mode = 'counterpart' and s.window_start is null)) then
      raise exception 'tramo: espera la dirección o la hora de la otra persona';
    end if;
  end if;
  if new.status = 'searching' then
    if old.quote_id is null then raise exception 'tramo: sin cotización no se busca repartidor'; end if;
    if old.seq = 2 then
      select * into uno from delivery_legs where operation_id = old.operation_id and seq = 1;
      if uno.status is distinct from 'delivered' then raise exception 'tramo: la vuelta se abre después de entregar la ida'; end if;
      select * into s from shipments where operation_id = old.operation_id;
      if s.type = 'round' and s.ready_at is null then raise exception 'tramo: la vuelta del Envío espera «Ya está listo»'; end if;
    end if;
  end if;
  if new.status = 'picked_up' and not exists (select 1 from delivery_leg_proofs p where p.leg_id = old.id and p.kind = 'recogida' and p.driver_id = old.driver_id) then
    raise exception 'tramo: «Recogí» exige la foto al recoger';
  end if;
  if new.status = 'delivered' and not exists (select 1 from delivery_leg_proofs p where p.leg_id = old.id and p.driver_id = old.driver_id
                                                and p.kind = case new.delivery_mode when 'hand' then 'codigo' else 'puerta' end) then
    raise exception 'tramo: «Entregado» exige % (prueba)', case new.delivery_mode when 'hand' then 'el código de quien recibe' else 'la foto en la puerta' end;
  end if;
  if new.status = 'returning' and old.at_dropoff_at > now() - interval '5 minutes' then raise exception 'tramo: se espera 5 minutos antes de volver al origen'; end if;
  if new.status = 'returned' and not exists (select 1 from delivery_leg_proofs p where p.leg_id = old.id and p.kind = 'devuelto' and p.driver_id = old.driver_id) then
    raise exception 'tramo: «Devuelto» exige la foto al devolver';
  end if;
  new.status_at := now(); new.updated_at := now();
  case new.status
    when 'searching' then new.searching_at := now();
    when 'accepted' then new.accepted_at := now();
    when 'at_pickup' then new.at_pickup_at := now();
    when 'picked_up' then new.picked_up_at := now();
    when 'at_dropoff' then new.at_dropoff_at := now();
    when 'delivered' then new.delivered_at := now();
    when 'returned' then new.returned_at := now();
    when 'no_driver' then new.no_driver_at := now();
    when 'cancelled' then new.cancelled_at := now();
    else null;
  end case;
  return new;
end $$;
drop trigger if exists delivery_legs_antes on delivery_legs;
create trigger delivery_legs_antes before insert or update or delete on delivery_legs for each row execute function delivery_legs_antes();

commit;
