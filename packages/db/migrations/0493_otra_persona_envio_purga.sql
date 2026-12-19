-- 0493 · 19 dic · La otra persona de un Mandao al borrar la cuenta de quien lo pidió (decisión del fundador, 19 dic). Datos personales; regla 12: nada
-- se borra, la purga vacía campos.
-- En un Mandao (un envío personal: shipments.business_id null), quien lo pide escribe el nombre, el teléfono y la dirección de la otra persona
-- (shipment_parties con role 'counterpart' u 'origin'). Al borrar su cuenta quien lo pidió (shipments.requested_by), esos datos se vacían en los
-- envíos ya terminados: la fila queda «Cuenta borrada», sin teléfono (cifrado, huella y dos dígitos) ni dirección. Es la misma regla que la 0286 aplica
-- al lugar de quien pidió. Un Envío de negocio es del negocio: su otra persona no cambia al borrar la cuenta del empleado que lo creó.
-- - shipment_parties.de_quien ('persona' | 'negocio'): de quién es el envío de esa fila; la pone la base al insertarla (por shipments.business_id) y
--   no cambia; aquí se rellena la de las filas que ya están (repetible: solo las que no la tienen). Con la base ya grande, ese relleno iría por lotes
--   en su propia migración; hoy la tabla solo tiene datos de ejemplo y producción nace vacía;
-- - el mapa de datos (packages/db/mapa-de-datos.json) añade la regla «por padre» shipment_parties.operation_id (por shipments.requested_by, solo
--   counterpart y origin con de_quien 'persona'); la aplica la purga de la app (lib/datos/purgar.ts, 0490);
-- - shipment_parties_antes deja ese cambio con la marca tl.purga y nada más, y nunca en la otra persona de un Envío de negocio; mientras el envío sigue
--   en curso (tramo_necesita_direccion, como en la 0286) la fila espera: no cambia, la purga queda incompleta y el barrido la repite;
-- - en la misma transacción, shipment_parties_purga → tramo_puntos_vaciar vacía los puntos de sus tramos y de sus cotizaciones atadas (ahora en los
--   tres roles: «lugar ya vaciado por la purga» = sin punto y sin teléfono); delivery_legs_antes y delivery_quotes_antes lo admiten igual;
-- - el check del teléfono pasa a shipment_parties_tel: la otra persona lleva teléfono, salvo ya vaciada por la purga; y al insertarla, con teléfono
--   y sin cuenta.
-- compatible: la app que sirve aplica la regla nueva solo después de la semilla (su «si» tiene la forma cerrada de siempre: dos condiciones «in»); la
-- anterior a la 0490 no aplica las filas de rol equipo; el check nuevo admite todo lo que inserta la app anterior (la otra persona siempre con teléfono
-- y sin user_id; de_quien la pone la base); los lectores (reparto-envios.ts) muestran 'Cuenta borrada' y '••' || null = null. Orden: 0493 y después
-- la semilla.
-- Vuelta atrás: (a) volver a sembrar el mapa anterior (quita shipment_parties.operation_id); (b) los cuatro cuerpos y el when del trigger a los de
-- la 0286; (c) alter table shipment_parties drop constraint shipment_parties_de_quien, drop column de_quien; (d) el check del teléfono se queda (el
-- viejo no valida con filas ya vaciadas).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ De quién es el envío ════════════════════
-- 'persona' (un Mandao) o 'negocio' (un Envío de negocio). La pone la base al insertar (shipment_parties_antes) y no cambia («la persona no se edita»).
-- El relleno de las filas que ya están: la regla de siempre no deja cambiar la fila, así que dentro de esta transacción (nadie más la ve) la función
-- deja pasar SOLO ese dato y, más abajo, queda su cuerpo definitivo. Ningún disparador se apaga. Toca solo las filas que no la tienen.
-- El check admite la fila sin el dato (una fila sembrada sin disparadores por una prueba): esa fila nunca se trata como de un Mandao (la purga no la
-- vacía y el disparador lo niega), que es lo seguro.
alter table shipment_parties add column if not exists de_quien text;
create or replace function shipment_parties_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and old.de_quien is null and (to_jsonb(new) - 'de_quien') = (to_jsonb(old) - 'de_quien') then return new; end if;
  raise exception 'shipment_parties: en migración (0493)';
end $$;
update shipment_parties p set de_quien = case when s.business_id is null then 'persona' else 'negocio' end
  from shipments s
 where s.operation_id = p.operation_id and p.de_quien is null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'shipment_parties_de_quien' and conrelid = 'shipment_parties'::regclass) then
    alter table shipment_parties add constraint shipment_parties_de_quien check (de_quien in ('persona', 'negocio')) not valid;
  end if;
end $$;
alter table shipment_parties validate constraint shipment_parties_de_quien;

-- ════════════════════ El teléfono de la otra persona ════════════════════
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'shipment_parties_tel' and conrelid = 'shipment_parties'::regclass) then
    alter table shipment_parties add constraint shipment_parties_tel check (
      (role <> 'requester' or phone_enc is null)
      and (role = 'requester' or phone_enc is not null or (name = 'Cuenta borrada' and geo is null))
      and (phone_enc is null) = (phone_hash is null) and (phone_hash is null) = (phone_last2 is null)) not valid;
  end if;
end $$;
alter table shipment_parties validate constraint shipment_parties_tel;
alter table shipment_parties drop constraint if exists shipment_parties_telefono;

-- ════════════════════ (1) Quien pidió y la otra persona ════════════════════
create or replace function shipment_parties_antes() returns trigger language plpgsql as $$
declare s shipments;
begin
  if tg_op = 'DELETE' then raise exception 'shipment_parties: nada se borra'; end if;
  -- 9w-12e (0286) y 0493 · La purga de la cuenta de quien pidió (lib/datos/purgar.ts por el mapa de datos, marca tl.purga): su lugar y el de la otra
  -- persona de sus Mandaos (counterpart, origin; de_quien 'persona') quedan «Cuenta borrada» y sin teléfono ni dirección (calle, apto, ZIP,
  -- indicaciones, punto y quién la puso), y nada más cambia. La otra persona de un Envío de negocio es del negocio: no cambia. Mientras el envío sigue
  -- en curso (tramo_necesita_direccion), la fila espera: no cambia, la purga queda incompleta y el barrido la repite.
  if tg_op = 'UPDATE' and current_setting('tl.purga', true) = 'si' then
    if (to_jsonb(new) - 'name' - 'phone_enc' - 'phone_hash' - 'phone_last2' - 'street' - 'apt' - 'zip' - 'instructions' - 'geo' - 'address_by') <> (to_jsonb(old) - 'name' - 'phone_enc' - 'phone_hash' - 'phone_last2' - 'street' - 'apt' - 'zip' - 'instructions' - 'geo' - 'address_by')
       or new.name is distinct from 'Cuenta borrada' or new.street is not null or new.apt is not null or new.zip is not null or new.instructions is not null
       or new.geo is not null or new.address_by is not null or new.phone_enc is not null or new.phone_hash is not null or new.phone_last2 is not null then
      raise exception 'shipment_parties: la purga solo vacía el nombre, el teléfono y el lugar';
    end if;
    if old.role <> 'requester' and old.de_quien is distinct from 'persona' then raise exception 'shipment_parties: la otra persona de un Envío de negocio es del negocio'; end if;
    if tramo_necesita_direccion(old.operation_id) then return null; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    select * into s from shipments where operation_id = new.operation_id;
    if s.operation_id is null then raise exception 'shipment_parties: sin su envío'; end if;
    -- 0493 · La otra persona va con su teléfono y sin cuenta (la purga la vacía por el envío de quien pidió).
    if new.role <> 'requester' and new.phone_enc is null then raise exception 'shipment_parties: la otra persona va con su teléfono'; end if;
    if new.role <> 'requester' and new.user_id is not null then raise exception 'shipment_parties: la otra persona va sin cuenta'; end if;
    if new.role = 'requester' and new.user_id is distinct from s.requested_by then raise exception 'shipment_parties: el lugar de quien pide es de quien pide'; end if;
    if new.role = 'origin' and (s.type <> 'between' or new.geo is null) then raise exception 'envio: el origen es de «De una persona a otra» y con su dirección guardada'; end if;
    new.city_id := s.city_id; new.created_at := now();
    new.de_quien := case when s.business_id is null then 'persona' else 'negocio' end;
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
-- La ÚNICA que pone la marca tl.tramo_puntos_purga (guardián retencionDelViaje). Vacía los puntos de los tramos de un lugar ya vaciado por la purga
-- (sin punto y sin teléfono: quien pidió o la otra persona) y los de sus cotizaciones atadas; los triggers de cada tabla deciden si se puede.
create or replace function tramo_puntos_vaciar(p_party bigint) returns integer language plpgsql as $$
declare op bigint; n integer; m integer;
begin
  select operation_id into op from shipment_parties where id = p_party and geo is null and phone_enc is null;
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
  when (old.geo is not null and new.geo is null) execute function shipment_parties_purga();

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
                  where l.id = old.leg_id and p.geo is null and p.phone_enc is null and not tramo_necesita_direccion(l.operation_id)) then return new; end if;
  raise exception 'delivery_quotes es solo de inserción (la cotización guardada manda)';
end $$;

-- ════════════════════ (4) El tramo ════════════════════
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
       and exists (select 1 from shipment_parties p where p.id in (old.pickup_party_id, old.dropoff_party_id) and p.geo is null and p.phone_enc is null) then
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

select tolatino_privilegios();
commit;
