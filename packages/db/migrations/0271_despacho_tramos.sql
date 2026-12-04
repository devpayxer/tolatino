-- 0271 · Bloque 9w-4 (decisiones AZ y BA, 3 dic; plan docs/diseno/plan/repartidor-envios-mandao.md §4): el despacho por tramos, TODO en el servidor.
-- Sin pantallas (9w-7). Idempotente; solo expande; nada se borra (estados).
--
-- Decisión sobre lo de 0144 (la oferta al equipo de un pedido de comida o del mercado): el despacho de los TRAMOS es uno solo para todo lo que tiene
-- tramos (Envíos y Mandao, con fijos o independientes) y la misma tabla de ofertas (delivery_offers) sirve a los dos caminos. El pedido de comida y el
-- del mercado siguen con su oferta de 0144 al equipo (leg_id nulo) hasta que caigan a independientes, y eso espera dos decisiones del fundador (§10 #1
-- y #2: quién cobra la propina del fijo y qué paga el cliente con un independiente): su tramo es del bloque que las aplique (LAUNCH 9w-12). Mudarlos
-- hoy obligaría a rehacer la ruta, los códigos y la prueba de 9n (9w-7 rehace la app del repartidor sobre tramos). Lo que sí queda hecho: en una
-- operación con tramos, operations.driver_id es DERIVADO del tramo (trigger; nadie lo escribe a mano), así que lo que ya lee 0035/0144/0177 (el 360°,
-- incidencias, sanciones) lo ve igual.
--
-- (0) Interruptor reparto.independientes por ciudad (lo crea 0272, 9w-5; apagado de fábrica): sin él nadie ofrece un tramo a un independiente. Configuración › Repartidor:
--     minutos antes de una ventana programada (20, R-002), segundos que vale el último punto (120), ofertas vencidas seguidas que desconectan (3) y
--     cuántos a la vez cuando la ronda se agota (3).
-- (1) delivery_settings.fallback: si el equipo del negocio no puede, «independent» (a los independientes) o «wait» (espera a que uno se libere). Ningún
--     otro valor: sin flota externa (sinFlotaExterna).
-- (2) driver_puede_recibir_indep(persona): lo ÚNICO que el despacho mira de los papeles del independiente (independienteConPapeles). Hoy: aprobado
--     (indep_status 'active'), su cuenta de cobro habilitada y sin pausa, sin suspensión ni baneo, su fila de independiente viva, y
--     driver_indep_requisitos (0268/0269): el HUECO de 9w-5, que la redefine con licencia y seguro aprobados y vigentes y antecedentes «clear».
-- (3) delivery_searches: cada búsqueda de un tramo (nace al entrar a «searching» desde fuera de una oferta; vence a los minutos de búsqueda de la tarifa;
--     se cierra una vez: aceptado, nadie o cancelado). delivery_offers suma leg_id, search_id, audience, phase y round (la oferta de un tramo) y
--     delivery_offer_targets (a quién se le ofreció, con su resultado; solo se escribe el resultado, una vez).
-- (4) Las fases: los fijos del negocio primero (a todos los en línea a la vez, hasta rep_auto_intentos ofertas); luego independientes DE UNO EN UNO
--     (quien no la ha visto en esta búsqueda; el orden por llegada real lo pone el servidor con OSRM y la equidad con last_offer_at); si se agotan, a
--     los N más cercanos a la vez; al vencer la búsqueda, «no_driver» (nadie lo tomó: el servidor suelta el dinero, 9w-2). Quien rechaza no vuelve a ver
--     ese tramo; rechazar NO sanciona ni baja en la fila (rechazarNoSanciona); tres vencidas seguidas DE ESTA CONEXIÓN desconectan («¿Sigues ahí?»).
-- (5) Un solo dueño (tramoUnSoloDueno): aceptar es despacho_aceptar, una sentencia con candado sobre la oferta y el tramo; la base no deja aceptar un tramo
--     sin ella (delivery_legs_dueno) y un índice único deja UNA oferta aceptada por búsqueda. Vence EN EL SERVIDOR (ofertaVenceEnServidor): aceptar mira
--     expires_at contra el reloj de la base (clock_timestamp, después de tomar sus candados), y la oferta nace con ese mismo reloj; el teléfono solo
--     dibuja el anillo.
-- (6) La posición del conectado: solo el ÚLTIMO punto (driver_profiles.last_geom, 0268), nunca un historial (posicionSinHistorial); un punto de más de
--     despacho_punto_seg no es candidato.
-- (7) Programados: despacho_programados abre el tramo 1 de lo programado 20 minutos antes de su ventana. La vuelta (tramo 2) la abre 0270; el despacho
--     se la ofrece primero a quien llevó la ida si sigue libre.
-- (8) La vuelta de un Envío de ida y vuelta: «Ya está listo» (shipments.ready_at) la abre sola si ya tiene su cotización atada, como la de un Mandao al
--     entregar la ida (0270). Sin cotización sigue programada hasta que quien la cotiza la abra (buscarRepartidor).
-- (9) La foto de una prueba es de ESE envío: media.owner_id = la operación del tramo, tomada después de que este repartidor aceptó el tramo (no una
--     vieja de la galería) y una sola vez (una foto no prueba dos pasos: índice único). Lo demás de 0270 sigue igual (fotoDeEnvioPrivada).
-- (10) El cobro de un tramo es de quien LO LLEVA (leg_charges_dueno): al escribir su repartidor y al cobrarlo. Soltado o quitado antes de recoger, lo
--     retenido se queda sin repartidor (leg_charges_antes de 0269 con esa única excepción) y lo cobra quien lo lleve después (cobroAtadoAlDueno).
-- (11) Quien ya no puede (quitado, se salió, suspendido, baneado o su cuenta purgada) suelta sus tramos: lo aceptado vuelve a buscar y lo recogido abre
--     una incidencia para soporte; triggers en delivery_drivers y driver_sanctions, y el barrido de red (quienLiberaLiberaTramos).
-- compatible: delivery_offers solo SUMA columnas nulas (la app anterior las deja en null: leg_id nulo = una oferta de 0144, como hasta hoy) y su
-- business_id admite nulo solo con un tramo (check); la app anterior siempre lo manda. delivery_settings suma una columna con valor de fábrica. El
-- trigger nuevo de operations solo mira envíos y Mandaos (la app anterior no los crea). delivery_legs_dueno solo frena «accepted» y al repartidor que ya no puede, que la app anterior
-- no escribe (los tramos no los lee).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (0) Interruptor y Configuración › Repartidor ════════════════════
-- El interruptor reparto.independientes lo crea 0272 (9w-5), apagado de fábrica. Mientras no exista, flag_en_ciudad dice que no: nadie ofrece a independientes.
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('despacho_programado_min', 5, 120, 20, '{"es":"minutos","en":"minutes"}', 'repartidor', '{"es":"Envío o Mandao programado · se busca repartidor antes de la ventana","en":"Scheduled delivery · driver search starts before the window"}',
    '{"es":"Cuántos minutos antes de que empiece la ventana se empieza a buscar repartidor («Buscamos repartidor 20 minutos antes»).","en":"How many minutes before the window starts the driver search begins (\"We look for a driver 20 minutes before\")."}', true, null, null, 1010),
  ('despacho_punto_seg', 30, 600, 120, '{"es":"segundos","en":"seconds"}', 'repartidor', '{"es":"Independiente · cuánto vale su último punto","en":"Independent · how long their last point is valid"}',
    '{"es":"Un repartidor conectado cuyo último punto es más viejo que esto no recibe ofertas (no sabemos dónde está).","en":"A connected driver whose last point is older than this gets no offers (we do not know where they are)."}', true, null, null, 1011),
  ('despacho_vencidas_desconectan', 2, 10, 3, '{"es":"ofertas","en":"offers"}', 'repartidor', '{"es":"Independiente · ofertas vencidas seguidas que lo desconectan","en":"Independent · offers missed in a row that disconnect them"}',
    '{"es":"Si deja vencer tantas ofertas seguidas, se le desconecta con el aviso «¿Sigues ahí?». Rechazar no cuenta.","en":"If they let this many offers in a row expire, they are disconnected with the \"Still there?\" notice. Declining does not count."}', true, null, null, 1012),
  ('despacho_ronda_n', 2, 5, 3, '{"es":"repartidores","en":"drivers"}', 'repartidor', '{"es":"Independientes · a cuántos a la vez cuando la ronda se agota","en":"Independents · how many at once when the round runs out"}',
    '{"es":"Cuando ya se le ofreció de uno en uno a todos los que pueden, se abre a los más cercanos a la vez; el primero que acepta se lo lleva.","en":"Once everyone who can has been offered it one by one, it opens to the nearest at once; the first to accept takes it."}', true, null, null, 1013)
on conflict (key) do nothing;

-- ════════════════════ (1) Si el equipo no puede ════════════════════
alter table delivery_settings add column if not exists fallback text not null default 'wait';
alter table delivery_settings drop constraint if exists delivery_settings_fallback_check;
alter table delivery_settings add constraint delivery_settings_fallback_check check (fallback in ('independent', 'wait'));

-- ════════════════════ (2) Los papeles: lo único que el despacho mira ════════════════════
-- 9w-5: los documentos vigentes (licencia y seguro aprobados y sin vencer) y los antecedentes «clear» entran redefiniendo driver_indep_requisitos (el
-- hueco de 0268), NO aquí: esta función ya la llama. La cuenta de cobro se mira aquí también, por si la redefinición de 9w-5 la olvidara.
create or replace function driver_puede_recibir_indep(u uuid) returns boolean language sql stable as $$
  select u is not null
     and exists (select 1 from driver_profiles p where p.user_id = u and p.indep_status = 'active')
     and exists (select 1 from driver_stripe_accounts a where a.user_id = u and a.status = 'enabled' and a.payouts_enabled and not a.payouts_paused)
     and exists (select 1 from delivery_drivers d where d.user_id = u and d.kind = 'independent' and d.status = 'active')
     and repartidor_sancionado(u) is null
     and driver_indep_requisitos(u)            -- ← 9w-5: documentos vigentes y antecedentes
$$;

-- ¿Lleva ya algo esta persona (por cualquiera de sus filas)? Un tramo en curso o un pedido de comida o del mercado sin entregar. Sin lotes (plan §1.2).
create or replace function repartidor_ocupado(u uuid) returns boolean language sql stable as $$
  select exists (select 1 from delivery_drivers d join delivery_legs l on l.driver_id = d.id
                  where d.user_id = u and l.status in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning'))
      or exists (select 1 from delivery_drivers d join operations o on o.driver_id = d.id
                  where d.user_id = u and o.kind in ('order', 'market_order') and o.status = 'confirmed' and coalesce(o.stage, '') <> 'delivered')
$$;

-- ════════════════════ (3) La búsqueda y la oferta de un tramo ════════════════════
create table if not exists delivery_searches (
  id           bigint generated always as identity primary key,
  leg_id       bigint not null references delivery_legs (id),
  operation_id bigint not null references operations (id),
  city_id      text not null references cities (id),
  rate_id      bigint references delivery_rates (id),
  started_at   timestamptz not null default now(),
  deadline_at  timestamptz not null,
  ended_at     timestamptz,
  outcome      text check (outcome in ('accepted', 'no_driver', 'cancelled')),
  constraint delivery_searches_cierre check ((ended_at is null) = (outcome is null)),
  constraint delivery_searches_plazo check (deadline_at > started_at)
);
create unique index if not exists delivery_searches_una_abierta on delivery_searches (leg_id) where ended_at is null;
create index if not exists delivery_searches_tramo on delivery_searches (leg_id, id desc);
create index if not exists delivery_searches_vencen on delivery_searches (deadline_at) where ended_at is null;
create index if not exists delivery_searches_ciudad on delivery_searches (city_id, started_at desc);

create or replace function delivery_searches_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'delivery_searches: nada se borra'; end if;
  if current_setting('tl.despacho', true) is distinct from '1' then raise exception 'delivery_searches: la escribe el despacho'; end if;
  if tg_op = 'INSERT' then new.started_at := now(); new.ended_at := null; new.outcome := null; return new; end if;
  if (new.leg_id, new.operation_id, new.city_id, new.rate_id, new.started_at, new.deadline_at) is distinct from
     (old.leg_id, old.operation_id, old.city_id, old.rate_id, old.started_at, old.deadline_at) or old.ended_at is not null or new.ended_at is null then
    raise exception 'delivery_searches: solo se cierra, una vez';
  end if;
  new.ended_at := now();
  return new;
end $$;
drop trigger if exists delivery_searches_antes on delivery_searches;
create trigger delivery_searches_antes before insert or update or delete on delivery_searches for each row execute function delivery_searches_antes();
drop trigger if exists delivery_searches_sin_truncate on delivery_searches;
create trigger delivery_searches_sin_truncate before truncate on delivery_searches for each statement execute function envio_solo_insercion();

-- La oferta de 0144 sirve a los tramos: leg_id (y su búsqueda), a quién (fijos o independientes), la fase y la ronda. Una abierta por tramo y UNA
-- aceptada por búsqueda (un solo dueño). Un Mandao no tiene negocio: business_id nulo solo con tramo.
alter table delivery_offers alter column business_id drop not null;
alter table delivery_offers add column if not exists leg_id bigint references delivery_legs (id);
alter table delivery_offers add column if not exists search_id bigint references delivery_searches (id);
alter table delivery_offers add column if not exists audience text;
alter table delivery_offers add column if not exists phase text;
alter table delivery_offers add column if not exists round smallint;
alter table delivery_offers drop constraint if exists delivery_offers_tramo;
alter table delivery_offers add constraint delivery_offers_tramo check (
  ((leg_id is null) = (search_id is null)) and ((leg_id is null) = (audience is null)) and ((leg_id is null) = (phase is null)) and ((leg_id is null) = (round is null))
  and (leg_id is not null or business_id is not null)
  and (audience is null or audience in ('fixed', 'independent'))
  and (phase is null or phase in ('fijo', 'uno', 'tres', 'directa'))
  and (round is null or round >= 1)
  and (leg_id is null or driver_id is null));
create unique index if not exists delivery_offers_abierta_tramo on delivery_offers (leg_id) where status = 'open' and leg_id is not null;
create unique index if not exists delivery_offers_un_dueno on delivery_offers (search_id) where status = 'accepted' and search_id is not null;
create index if not exists delivery_offers_busqueda on delivery_offers (search_id, id) where search_id is not null;
create index if not exists delivery_offers_tramo_vencen on delivery_offers (expires_at) where status = 'open' and leg_id is not null;

-- Lo de un tramo no cambia, y solo el despacho crea, acepta o cierra la oferta de un tramo.
create or replace function delivery_offers_tramo_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.leg_id is not null and current_setting('tl.despacho', true) is distinct from '1' then raise exception 'despacho: la oferta de un tramo la crea el despacho'; end if;
    return new;
  end if;
  if (new.leg_id, new.search_id, new.audience, new.phase, new.round, new.driver_id) is distinct from (old.leg_id, old.search_id, old.audience, old.phase, old.round, old.driver_id) then
    raise exception 'despacho: lo de la oferta de un tramo no cambia';
  end if;
  if old.leg_id is not null and new.status is distinct from old.status and current_setting('tl.despacho', true) is distinct from '1' then
    raise exception 'despacho: la oferta de un tramo la cierra el despacho';
  end if;
  return new;
end $$;
drop trigger if exists delivery_offers_tramo_antes on delivery_offers;
create trigger delivery_offers_tramo_antes before insert or update on delivery_offers for each row execute function delivery_offers_tramo_antes();

-- A quién se le ofreció (una fila por repartidor) y qué pasó: aceptó, la rechazó, la dejó vencer, la tomó otro o se canceló. Solo el resultado, una vez.
create table if not exists delivery_offer_targets (
  offer_id   bigint not null references delivery_offers (id),
  driver_id  bigint not null references delivery_drivers (id),
  user_id    uuid not null references users (id),
  leg_id     bigint not null references delivery_legs (id),
  city_id    text not null references cities (id),
  eta_s      integer check (eta_s >= 0),
  created_at timestamptz not null default now(),
  outcome    text check (outcome in ('accepted', 'declined', 'expired', 'lost', 'cancelled')),
  reason     text check (char_length(reason) <= 120),
  decided_at timestamptz,
  primary key (offer_id, driver_id),
  constraint delivery_offer_targets_resultado check ((outcome is null) = (decided_at is null) and (reason is null or outcome = 'declined'))
);
create index if not exists delivery_offer_targets_persona on delivery_offer_targets (user_id, created_at desc);
create index if not exists delivery_offer_targets_tramo on delivery_offer_targets (leg_id, user_id);
create index if not exists delivery_offer_targets_ciudad on delivery_offer_targets (city_id, created_at desc);
create unique index if not exists delivery_offer_targets_una_persona on delivery_offer_targets (offer_id, user_id);

create or replace function delivery_offer_targets_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'delivery_offer_targets: nada se borra'; end if;
  if current_setting('tl.despacho', true) is distinct from '1' then raise exception 'delivery_offer_targets: lo escribe el despacho'; end if;
  if tg_op = 'INSERT' then new.created_at := now(); new.outcome := null; new.decided_at := null; new.reason := null; return new; end if;
  if (new.offer_id, new.driver_id, new.user_id, new.leg_id, new.city_id, new.eta_s, new.created_at) is distinct from
     (old.offer_id, old.driver_id, old.user_id, old.leg_id, old.city_id, old.eta_s, old.created_at) or old.outcome is not null or new.outcome is null then
    raise exception 'delivery_offer_targets: solo se anota el resultado, una vez';
  end if;
  new.decided_at := now();
  return new;
end $$;
drop trigger if exists delivery_offer_targets_antes on delivery_offer_targets;
create trigger delivery_offer_targets_antes before insert or update or delete on delivery_offer_targets for each row execute function delivery_offer_targets_antes();
drop trigger if exists delivery_offer_targets_sin_truncate on delivery_offer_targets;
create trigger delivery_offer_targets_sin_truncate before truncate on delivery_offer_targets for each statement execute function envio_solo_insercion();

-- ════════════════════ (4) Quién puede recibir y en qué fase ════════════════════
-- ¿Puede ir a independientes este tramo? El interruptor de la ciudad, que sea un Mandao o que el negocio no tenga equipo o lo mande a independientes, y el
-- dinero del tramo RETENIDO (9w-2): nadie lleva un tramo de un independiente sin el cobro retenido.
create or replace function despacho_indep_permitido(p_leg bigint) returns boolean language sql stable as $$
  select flag_en_ciudad('reparto.independientes', l.city_id)
     and (s.service = 'mandao'
          or coalesce((select ds.fallback from delivery_settings ds where ds.business_id = s.business_id), 'wait') = 'independent'
          or not exists (select 1 from delivery_drivers d where d.business_id = s.business_id and d.kind = 'fixed' and d.status = 'active' and d.user_id is not null))
     and exists (select 1 from leg_charges c where c.leg_id = l.id and c.kind = 'leg' and c.status = 'held')
    from delivery_legs l join shipments s on s.operation_id = l.operation_id where l.id = p_leg
$$;

-- Los candidatos de una fase, en el orden de la base (el servidor los reordena por llegada real, OSRM, y equidad). Nadie que haya rechazado ESTE tramo;
-- nadie ocupado; nadie suspendido.
--   fijo:    los fijos del negocio, activos, en línea (con «receiving»).
--   uno:     independientes con papeles (driver_puede_recibir_indep), en línea, de la ciudad, con su último punto fresco y dentro del radio de la tarifa,
--            que no la han visto en esta búsqueda.
--   tres:    lo mismo, aunque ya la hayan visto (no la rechazaron ni la soltaron): los más cercanos a la vez.
--   directa: el negocio o el equipo reasigna a alguien en concreto: un fijo del negocio o un independiente con papeles, en línea.
-- `primero`: en la vuelta (tramo 2), quien llevó la ida.
create or replace function despacho_candidatos(p_leg bigint, p_fase text)
returns table (driver_id bigint, user_id uuid, kind text, metros integer, ultima_oferta timestamptz, primero boolean) language sql stable as $$
  with l as (
    select x.id, x.city_id, x.operation_id, x.seq, x.pickup, s.business_id as neg,
           (select r.max_miles from reparto_tarifa_vigente(x.city_id) r) as maxmi,
           (select q.id from delivery_searches q where q.leg_id = x.id and q.ended_at is null) as busq,
           (select d1.user_id from delivery_legs u join delivery_drivers d1 on d1.id = u.driver_id
             where u.operation_id = x.operation_id and u.seq = 1 and x.seq = 2 and u.status = 'delivered') as ida
      from delivery_legs x join shipments s on s.operation_id = x.operation_id
     where x.id = p_leg and x.status = 'searching'),
  c as (
    select d.id, d.user_id, d.kind, case when p.last_geom is null then null else st_distance(p.last_geom, l.pickup)::integer end as metros, p.last_offer_at,
           coalesce(d.user_id = l.ida, false) as primero, l.id as leg, l.busq
      from l join delivery_drivers d on d.kind = 'fixed' and d.business_id = l.neg
      left join driver_profiles p on p.user_id = d.user_id
     where p_fase in ('fijo', 'directa') and d.status = 'active' and d.online and d.receiving and d.user_id is not null
    union all
    select d.id, d.user_id, d.kind, st_distance(p.last_geom, l.pickup)::integer, p.last_offer_at, coalesce(d.user_id = l.ida, false), l.id, l.busq
      from l join driver_profiles p on p.city_id = l.city_id and p.online and p.indep_receiving and p.last_geom is not null
      join delivery_drivers d on d.user_id = p.user_id and d.kind = 'independent' and d.status = 'active' and d.city_id = l.city_id
     where p_fase in ('uno', 'tres', 'directa') and d.online
       and (p_fase = 'directa' or (p.last_point_at > now() - make_interval(secs => cfg_int('despacho_punto_seg'))
                                   and st_dwithin(p.last_geom, l.pickup, coalesce(l.maxmi, 8) * 1609.344)))
       and driver_puede_recibir_indep(d.user_id))
  select c.id, c.user_id, c.kind, c.metros, c.last_offer_at, c.primero from c
   where repartidor_sancionado(c.user_id) is null and not repartidor_ocupado(c.user_id)
     and (p_fase = 'directa' or not exists (select 1 from delivery_offer_targets t where t.leg_id = c.leg and t.user_id = c.user_id and t.outcome = 'declined'))
     -- Quien lo soltó (antes de recoger) no lo vuelve a recibir solo: su evento de soltar lo dice (el negocio o el equipo sí se lo pueden reasignar).
     and (p_fase = 'directa' or not exists (select 1 from delivery_leg_events e where e.leg_id = c.leg and e.actor_id = c.user_id and e.actor_role = 'driver' and e.to_status = 'searching'))
     and (p_fase <> 'uno' or not exists (select 1 from delivery_offer_targets t join delivery_offers o on o.id = t.offer_id where o.search_id = c.busq and t.user_id = c.user_id))
   order by c.primero desc, c.metros nulls last, c.last_offer_at nulls first, c.id
   limit case when p_fase in ('uno', 'tres') then 10 else 100 end
$$;

-- La fase que toca ahora (o null si el tramo no está buscando). 'agotada' = pasaron los minutos de búsqueda; 'espera' = nadie puede por ahora.
create or replace function despacho_fase(p_leg bigint) returns text language plpgsql stable as $$
declare l delivery_legs; s shipments; q delivery_searches; equipo boolean := false; fijas integer; indep boolean;
begin
  select * into l from delivery_legs where id = p_leg;
  if l.id is null or l.status <> 'searching' then return null; end if;
  select * into q from delivery_searches where leg_id = l.id and ended_at is null;
  if q.id is null then return null; end if;
  if q.deadline_at <= now() then return 'agotada'; end if;
  select * into s from shipments where operation_id = l.operation_id;
  if s.business_id is not null then
    equipo := exists (select 1 from delivery_drivers d where d.business_id = s.business_id and d.kind = 'fixed' and d.status = 'active' and d.user_id is not null);
  end if;
  indep := coalesce(despacho_indep_permitido(l.id), false);
  if equipo then
    select count(*) into fijas from delivery_offers f where f.search_id = q.id and f.phase = 'fijo';
    if fijas < cfg_int('rep_auto_intentos') and exists (select 1 from despacho_candidatos(l.id, 'fijo')) then return 'fijo'; end if;
  end if;
  if indep then
    if exists (select 1 from despacho_candidatos(l.id, 'uno')) then return 'uno'; end if;
    if exists (select 1 from despacho_candidatos(l.id, 'tres')) then return 'tres'; end if;
  end if;
  -- «Espera» del negocio (o los independientes sin nadie): se le sigue ofreciendo a su equipo mientras dure la búsqueda.
  if equipo and exists (select 1 from despacho_candidatos(l.id, 'fijo')) then return 'fijo'; end if;
  return 'espera';
end $$;

-- ════════════════════ (5) Ofrecer, aceptar, rechazar, vencer, agotar ════════════════════
-- Ofrecer: el servidor elige a quién (el orden por llegada real lo pone él), la BASE comprueba que cada uno es candidato de la fase que toca AHORA y crea
-- la oferta con su vencimiento (los segundos de la tarifa para independientes, oferta_seg para el equipo). 'directa' es la reasignación del negocio (a
-- un fijo suyo) o del equipo (con motivo). Devuelve la oferta.
create or replace function despacho_ofrecer(p_leg bigint, p_fase text, p_drivers bigint[], p_etas integer[] default null, p_actor uuid default null,
                                            p_role text default 'system', p_reason text default null) returns bigint language plpgsql as $$
declare l delivery_legs; s shipments; q delivery_searches; r delivery_rates; f bigint; aud text; n integer; seg integer; d bigint; i integer := 0; k text;
        ahora timestamptz := clock_timestamp();
begin
  if p_fase not in ('fijo', 'uno', 'tres', 'directa') then raise exception 'despacho: fase %', p_fase; end if;
  select * into l from delivery_legs where id = p_leg for update;
  -- Reasignar mientras otra oferta está abierta: esa se cancela (sus repartidores ven «Ese pedido ya no está») y el tramo vuelve a buscar.
  if p_fase = 'directa' and l.status = 'offered' and p_role in ('business', 'admin') and p_actor is not null then
    perform set_config('tl.despacho', '1', true);
    update delivery_offer_targets t set outcome = 'cancelled' from delivery_offers o where o.id = t.offer_id and o.leg_id = l.id and o.status = 'open' and t.outcome is null;
    update delivery_offers o set status = 'cancelled' where o.leg_id = l.id and o.status = 'open';
    perform set_config('tl.despacho', '', true);
    perform tramo_mover(l.id, 'searching', p_actor, p_role, null, 'Reasignado', null, null, null);
    select * into l from delivery_legs where id = p_leg;
  end if;
  if l.id is null or l.status <> 'searching' then raise exception 'despacho: ese tramo no está buscando repartidor'; end if;
  select * into q from delivery_searches where leg_id = l.id and ended_at is null;
  if q.id is null then raise exception 'despacho: ese tramo no está buscando repartidor'; end if;
  if q.deadline_at <= now() then raise exception 'despacho: la búsqueda se agotó'; end if;
  select * into s from shipments where operation_id = l.operation_id;
  n := coalesce(cardinality(p_drivers), 0);
  if n = 0 or n <> (select count(distinct x) from unnest(p_drivers) x) then raise exception 'despacho: a quién'; end if;
  if p_fase = 'directa' then
    if p_role not in ('business', 'admin') or p_actor is null or char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'despacho: reasignar es del negocio o del equipo, con su motivo'; end if;
    if n <> 1 then raise exception 'despacho: se reasigna a una persona'; end if;
    if p_role = 'business' and not exists (select 1 from delivery_drivers x where x.id = p_drivers[1] and x.kind = 'fixed' and x.business_id = s.business_id) then
      raise exception 'despacho: el negocio reasigna a su equipo';
    end if;
  else
    if p_role <> 'system' then raise exception 'despacho: las rondas las da el sistema'; end if;
    k := despacho_fase(l.id);
    if k is distinct from p_fase then raise exception 'despacho: ahora toca % (no %)', coalesce(k, '—'), p_fase; end if;
    if p_fase = 'uno' and n <> 1 then raise exception 'despacho: de uno en uno'; end if;
    if p_fase = 'tres' and n > cfg_int('despacho_ronda_n') then raise exception 'despacho: a lo sumo % a la vez', cfg_int('despacho_ronda_n'); end if;
  end if;
  foreach d in array p_drivers loop
    if not exists (select 1 from despacho_candidatos(l.id, p_fase) c where c.driver_id = d) then raise exception 'despacho: % no puede recibir este tramo ahora', d; end if;
  end loop;
  aud := case when p_fase = 'fijo' then 'fixed' when p_fase in ('uno', 'tres') then 'independent'
              else (select x.kind from delivery_drivers x where x.id = p_drivers[1]) end;
  if p_fase = 'directa' and aud = 'independent' and not coalesce(despacho_indep_permitido(l.id), false) then raise exception 'despacho: este tramo no puede ir a un independiente'; end if;
  r := reparto_tarifa_vigente(l.city_id);
  seg := case when aud = 'fixed' then cfg_int('oferta_seg') else coalesce(r.accept_seconds, 40) end;
  perform set_config('tl.despacho', '1', true);
  -- La hora del reloj de la base (clock_timestamp), no la del comienzo de la transacción: aceptar la compara igual.
  insert into delivery_offers (operation_id, business_id, city_id, driver_id, expires_at, created_at, created_by, leg_id, search_id, audience, phase, round)
  values (l.operation_id, s.business_id, l.city_id, null, ahora + make_interval(secs => seg), ahora, p_actor, l.id, q.id, aud, p_fase,
          (select count(*) + 1 from delivery_offers o where o.search_id = q.id))
  returning id into f;
  foreach d in array p_drivers loop
    i := i + 1;
    insert into delivery_offer_targets (offer_id, driver_id, user_id, leg_id, city_id, eta_s)
    select f, x.id, x.user_id, l.id, l.city_id, case when p_etas is null or p_etas[i] is null or p_etas[i] < 0 then null else p_etas[i] end from delivery_drivers x where x.id = d;
  end loop;
  -- Equidad: quien recibe una oferta pasa al final entre los de llegada parecida (last_offer_at). Rechazarla no toca esto.
  update driver_profiles set last_offer_at = now() where user_id in (select x.user_id from delivery_drivers x where x.id = any (p_drivers));
  perform set_config('tl.despacho', '', true);
  perform tramo_mover(l.id, 'offered', p_actor, case when p_fase = 'directa' then p_role else 'system' end, null,
                      case when p_fase = 'directa' then p_reason else null end, null, null, null);
  return f;
end $$;

-- Aceptar: UNA sentencia con candado. La persona (candado por persona: no toma dos a la vez con dos filas), la oferta (FOR UPDATE: de cincuenta a la
-- vez gana una) y el tramo. La hora es la de la base: vencida es vencida, diga lo que diga el teléfono. Lo que exige se mira OTRA VEZ al aceptar (los
-- papeles pueden vencer entre la oferta y el toque). Devuelve el tramo.
create or replace function despacho_aceptar(p_offer bigint, p_user uuid) returns bigint language plpgsql as $$
declare f delivery_offers; t delivery_offer_targets; d delivery_drivers; l delivery_legs;
begin
  if p_user is null then raise exception 'despacho: quién acepta'; end if;
  perform pg_advisory_xact_lock(hashtextextended('despacho:' || p_user::text, 0));
  select * into f from delivery_offers where id = p_offer for update;
  if f.id is null or f.leg_id is null then raise exception 'despacho: esa oferta no existe'; end if;
  -- La que esta misma persona tomó y después se le quitó (reasignada) o soltó: «ya no está», no «la tomó otro».
  if f.status = 'accepted' and exists (select 1 from delivery_drivers x where x.id = f.accepted_driver and x.user_id = p_user) then raise exception 'despacho: ese pedido ya no está'; end if;
  if f.status = 'accepted' then raise exception 'despacho: ya la tomó otro repartidor'; end if;
  if f.status = 'cancelled' then raise exception 'despacho: ese pedido ya no está'; end if;
  if f.status <> 'open' then raise exception 'despacho: la oferta venció'; end if;
  select * into t from delivery_offer_targets where offer_id = f.id and user_id = p_user;
  if t.offer_id is null then raise exception 'despacho: esa oferta no es para ti'; end if;
  if t.outcome is not null then raise exception 'despacho: ya la rechazaste'; end if;
  select * into d from delivery_drivers where id = t.driver_id;
  if d.status <> 'active' or not d.online or repartidor_sancionado(p_user) is not null then raise exception 'despacho: no estás disponible para recibir'; end if;
  if d.kind = 'independent' and not driver_puede_recibir_indep(p_user) then raise exception 'despacho: tus papeles no están al día'; end if;
  if repartidor_ocupado(p_user) then raise exception 'despacho: ya llevas un viaje'; end if;
  select * into l from delivery_legs where id = f.leg_id for update;
  if l.status <> 'offered' then raise exception 'despacho: ese pedido ya no está'; end if;
  -- Con los candados ya tomados (esperar uno no alarga la oferta), el reloj de la base: vencida es vencida, diga lo que diga el teléfono.
  if f.expires_at <= clock_timestamp() then raise exception 'despacho: la oferta venció'; end if;
  perform set_config('tl.despacho', '1', true);
  update delivery_offers set status = 'accepted', accepted_driver = d.id where id = f.id;
  update delivery_offer_targets set outcome = case when driver_id = d.id then 'accepted' else 'lost' end where offer_id = f.id and outcome is null;
  perform set_config('tl.despacho', '', true);
  perform set_config('tl.despacho_aceptar', '1', true);
  perform tramo_mover(l.id, 'accepted', p_user, 'driver', null, null, null, d.id, null);
  perform set_config('tl.despacho_aceptar', '', true);
  return l.id;
end $$;

-- Rechazar: queda anotado (con su motivo) y ESE tramo no se le vuelve a ofrecer. No sanciona, no baja en la fila (last_offer_at no cambia) y no cuenta
-- para desconectar. Si todos los de la oferta la rechazaron, el tramo vuelve a buscar. Devuelve true si volvió a buscar.
create or replace function despacho_rechazar(p_offer bigint, p_user uuid, p_reason text default null) returns boolean language plpgsql as $$
declare f delivery_offers; t delivery_offer_targets;
begin
  select * into f from delivery_offers where id = p_offer for update;
  if f.id is null or f.leg_id is null then raise exception 'despacho: esa oferta no existe'; end if;
  select * into t from delivery_offer_targets where offer_id = f.id and user_id = p_user;
  if t.offer_id is null then raise exception 'despacho: esa oferta no es para ti'; end if;
  if f.status <> 'open' or t.outcome is not null then return false; end if;    -- ya venció, la tomó otro o ya la rechazó: nada que rechazar
  perform set_config('tl.despacho', '1', true);
  update delivery_offer_targets set outcome = 'declined', reason = nullif(left(btrim(coalesce(p_reason, '')), 120), '') where offer_id = f.id and driver_id = t.driver_id;
  if exists (select 1 from delivery_offer_targets x where x.offer_id = f.id and x.outcome is null) then perform set_config('tl.despacho', '', true); return false; end if;
  update delivery_offers set status = 'expired' where id = f.id;
  perform set_config('tl.despacho', '', true);
  perform tramo_mover(f.leg_id, 'searching', null, 'system', null, 'La rechazaron', null, null, null);
  return true;
end $$;

-- Vencer (el barrido, cada minuto; y antes de cada ronda): las ofertas de tramos que pasaron su hora se cierran EN LA BASE y el tramo vuelve a buscar.
-- Quien dejó vencer N ofertas de uno en uno seguidas se desconecta («¿Sigues ahí?»; rechazar corta la racha). La racha es de ESTA conexión (ofertas desde
-- driver_profiles.online_at): al volver a conectarse empieza de cero. Devuelve el tramo y a quién se desconectó.
create or replace function despacho_vencer() returns table (leg_id bigint, desconectado uuid) language plpgsql as $$
declare f delivery_offers; u uuid; n integer := cfg_int('despacho_vencidas_desconectan');
begin
  for f in select * from delivery_offers o where o.status = 'open' and o.leg_id is not null and o.expires_at <= now() order by o.id for update skip locked loop
    perform set_config('tl.despacho', '1', true);
    update delivery_offers set status = 'expired' where id = f.id;
    update delivery_offer_targets set outcome = 'expired' where offer_id = f.id and outcome is null;
    perform set_config('tl.despacho', '', true);
    if (select x.status from delivery_legs x where x.id = f.leg_id) = 'offered' then
      perform tramo_mover(f.leg_id, 'searching', null, 'system', null, 'La oferta venció', null, null, null);
    end if;
    leg_id := f.leg_id; desconectado := null;
    if f.phase = 'uno' then
      for u in select t.user_id from delivery_offer_targets t where t.offer_id = f.id and t.outcome = 'expired' loop
        if (select count(*) filter (where z.outcome = 'expired') from (select t2.outcome from delivery_offer_targets t2 join delivery_offers o2 on o2.id = t2.offer_id
              where t2.user_id = u and o2.phase = 'uno' and t2.outcome is not null
                and t2.created_at >= coalesce((select p.online_at from driver_profiles p where p.user_id = u), '-infinity')
              order by t2.created_at desc, t2.offer_id desc limit n) z) = n then
          update driver_profiles set online = false where user_id = u and online;
          if found then desconectado := u; return next; end if;
        end if;
      end loop;
    end if;
    if desconectado is null then return next; end if;
  end loop;
end $$;

-- Agotar: la búsqueda pasó sus minutos (los de la tarifa) → «no_driver»: la oferta abierta se cancela y el tramo queda sin repartidor. El servidor suelta
-- el dinero retenido (9w-2, sinRepartidor) y avisa. Devuelve los tramos.
create or replace function despacho_agotar() returns table (leg_id bigint, operation_id bigint) language plpgsql as $$
declare q delivery_searches; st text;
begin
  for q in select * from delivery_searches x where x.ended_at is null and x.deadline_at <= now() order by x.id for update skip locked loop
    select x.status into st from delivery_legs x where x.id = q.leg_id for update;
    if st not in ('searching', 'offered') then continue; end if;
    perform set_config('tl.despacho', '1', true);
    update delivery_offer_targets t set outcome = 'cancelled' from delivery_offers o where o.id = t.offer_id and o.leg_id = q.leg_id and o.status = 'open' and t.outcome is null;
    update delivery_offers o set status = 'cancelled' where o.leg_id = q.leg_id and o.status = 'open';
    perform set_config('tl.despacho', '', true);
    perform tramo_mover(q.leg_id, 'no_driver', null, 'system', null, 'Nadie lo tomó', null, null, null);
    leg_id := q.leg_id; operation_id := q.operation_id;
    return next;
  end loop;
end $$;

-- Programados: el tramo 1 de lo programado (ventana elegida) empieza a buscar despacho_programado_min antes de la ventana (y no antes). Ya cotizado.
-- Su índice: solo los tramos 1 programados y cotizados (pocos), no todos los tramos.
create index if not exists delivery_legs_programados on delivery_legs (operation_id) where status = 'scheduled' and seq = 1 and quote_id is not null;
create or replace function despacho_programados() returns table (leg_id bigint, operation_id bigint) language plpgsql as $$
declare x record;
begin
  for x in select l.id, l.operation_id from delivery_legs l join shipments s on s.operation_id = l.operation_id
            where l.status = 'scheduled' and l.seq = 1 and l.quote_id is not null and s.window_start is not null and s.when_mode in ('later', 'counterpart')
              and s.window_start <= now() + make_interval(mins => cfg_int('despacho_programado_min'))
            order by s.window_start, l.id for update of l skip locked loop
    perform tramo_mover(x.id, 'searching', null, 'system', null, 'Programado: buscamos repartidor antes de la ventana', null, null, null);
    leg_id := x.id; operation_id := x.operation_id;
    return next;
  end loop;
end $$;

-- ════════════════════ La base impone ════════════════════
-- Un tramo solo se acepta por despacho_aceptar (su marca). Sin ella, ni el sistema ni nadie pone un repartidor en un tramo.
-- Y el repartidor que ya no puede (su fila no está activa, o tiene una suspensión o un baneo vigente) no mueve su tramo: lo suelta el sistema
-- (tramos_soltar_de) o, si ya lo recogió, lo termina soporte (quienLiberaLiberaTramos).
create or replace function delivery_legs_dueno() returns trigger language plpgsql as $$
declare d delivery_drivers;
begin
  if new.status = 'accepted' and old.status is distinct from 'accepted' and current_setting('tl.despacho_aceptar', true) is distinct from '1' then
    raise exception 'despacho: un tramo se acepta solo desde su oferta (despacho_aceptar)';
  end if;
  if current_setting('tl.tramo_rol', true) = 'driver' and new.status <> 'accepted' and old.driver_id is not null then
    select * into d from delivery_drivers where id = old.driver_id;
    if d.status is distinct from 'active' or repartidor_sancionado(d.user_id) is not null then raise exception 'despacho: ya no puedes mover este viaje'; end if;
  end if;
  return new;
end $$;
drop trigger if exists delivery_legs_dueno on delivery_legs;
create trigger delivery_legs_dueno before update of status on delivery_legs for each row execute function delivery_legs_dueno();

-- El repartidor de una operación con tramos: el del tramo en curso o, si no hay, el último que llevó uno. Lo escribe solo este trigger.
create or replace function operacion_repartidor_de_tramos(p_op bigint) returns bigint language sql stable as $$
  select coalesce(
    (select l.driver_id from delivery_legs l where l.operation_id = p_op and l.status in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning') order by l.seq desc limit 1),
    (select l.driver_id from delivery_legs l where l.operation_id = p_op and l.driver_id is not null order by l.seq desc limit 1))
$$;

-- Después de cada paso del tramo: la búsqueda (nace al entrar a buscar desde fuera de una oferta; se cierra al aceptar, sin repartidor o cancelado), las
-- ofertas abiertas de un tramo que ya no busca, y operations.driver_id derivado.
create or replace function delivery_legs_despacho() returns trigger language plpgsql as $$
declare r delivery_rates; nuevo bigint;
begin
  if new.status is not distinct from old.status then return null; end if;
  perform set_config('tl.despacho', '1', true);
  if new.status = 'searching' and old.status <> 'offered' then
    r := reparto_tarifa_vigente(new.city_id);
    insert into delivery_searches (leg_id, operation_id, city_id, rate_id, deadline_at)
    select new.id, new.operation_id, new.city_id, r.id, now() + make_interval(mins => coalesce(r.search_minutes, 15))
     where not exists (select 1 from delivery_searches x where x.leg_id = new.id and x.ended_at is null);
  elsif new.status in ('accepted', 'no_driver', 'cancelled') then
    update delivery_searches set ended_at = now(), outcome = case new.status when 'accepted' then 'accepted' when 'no_driver' then 'no_driver' else 'cancelled' end
     where leg_id = new.id and ended_at is null;
  end if;
  if new.status in ('no_driver', 'cancelled', 'scheduled') then
    update delivery_offer_targets t set outcome = 'cancelled' from delivery_offers o where o.id = t.offer_id and o.leg_id = new.id and o.status = 'open' and t.outcome is null;
    update delivery_offers set status = 'cancelled' where leg_id = new.id and status = 'open';
  end if;
  perform set_config('tl.despacho', '', true);
  -- Soltado o quitado antes de recoger (vuelve a buscar o nadie lo tomó): lo retenido sigue retenido pero ya no es de quien lo soltó (cobrarTramo pudo
  -- escribirlo antes de que Stripe contestara); lo cobra quien lo lleve después. Si ya se cobró, no se suelta (soporte). cobroAtadoAlDueno.
  if old.status in ('accepted', 'at_pickup') and new.status in ('searching', 'no_driver') then
    if exists (select 1 from leg_charges c where c.leg_id = new.id and c.kind in ('leg', 'return', 'cancel') and c.status in ('captured', 'partially_refunded', 'refunded')) then
      raise exception 'despacho: ese viaje ya se cobró: no se suelta (soporte)';
    end if;
    perform set_config('tl.cobro_sin_dueno', '1', true);
    update leg_charges set driver_user = null where leg_id = new.id and status = 'held' and driver_user is not null;
    perform set_config('tl.cobro_sin_dueno', '', true);
  end if;
  if new.driver_id is distinct from old.driver_id then
    nuevo := operacion_repartidor_de_tramos(new.operation_id);
    perform set_config('tl.op_repartidor', '1', true);
    update operations set driver_id = nuevo, updated_at = now() where id = new.operation_id and driver_id is distinct from nuevo;
    perform set_config('tl.op_repartidor', '', true);
  end if;
  return null;
end $$;
drop trigger if exists delivery_legs_despacho on delivery_legs;
create trigger delivery_legs_despacho after update on delivery_legs for each row execute function delivery_legs_despacho();

-- En un Envío o un Mandao, operations.driver_id es el del tramo: nadie lo escribe a mano (el código de 0035/0144 lo LEE igual).
create or replace function operations_repartidor_tramo() returns trigger language plpgsql as $$
begin
  if new.driver_id is distinct from old.driver_id and current_setting('tl.op_repartidor', true) is distinct from '1' then
    raise exception 'operations: el repartidor de un envío sale de su tramo (despacho)';
  end if;
  return new;
end $$;
drop trigger if exists operations_repartidor_tramo on operations;
create trigger operations_repartidor_tramo before update of driver_id on operations for each row when (new.kind in ('shipment', 'mandao'))
  execute function operations_repartidor_tramo();

-- ════════════════════ (6) La posición del conectado ════════════════════
-- Solo el ÚLTIMO punto, y solo en línea (desconectado, driver_profiles_antes lo borra). Nunca un historial.
create or replace function repartidor_punto(u uuid, p_lat double precision, p_lng double precision) returns boolean language plpgsql as $$
begin
  if p_lat is null or p_lng is null or abs(p_lat) > 90 or abs(p_lng) > 180 or p_lat = 'NaN'::float8 or p_lng = 'NaN'::float8 then raise exception 'repartidor: punto inválido'; end if;
  update driver_profiles set last_geom = st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, last_point_at = now() where user_id = u and online;
  return found;
end $$;

-- ════════════════════ (10) El cobro es de quien lleva el tramo ════════════════════
-- leg_charges_antes (0269) con UNA excepción: soltar antes de recoger deja lo retenido sin repartidor (marca tl.cobro_sin_dueno, solo en
-- delivery_legs_despacho). Lo demás, igual que en 0269.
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
        if q.expires_at < now() then raise exception 'leg_charges: la cotización % venció', q.id; end if;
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

-- El repartidor de un cobro del tramo (el viaje, la vuelta, la cancelación) es el que LLEVA el tramo ahora: al escribirlo y al cobrarlo. Si no, uno que
-- soltó (o a quien le quitaron el tramo) se queda con lo que lleva otro, o se cobra un tramo que nadie lleva. La propina ya mira el cobro del tramo
-- (0269). cobroAtadoAlDueno.
create or replace function leg_charges_dueno() returns trigger language plpgsql as $$
declare l delivery_legs; quien uuid;
begin
  if new.kind not in ('leg', 'return', 'cancel') then return new; end if;
  if not ((new.driver_user is not null and new.driver_user is distinct from old.driver_user) or (new.status = 'captured' and old.status <> 'captured')) then return new; end if;
  select * into l from delivery_legs where id = new.leg_id;
  if l.id is null then return new; end if;     -- el cobro de algo que todavía no es un tramo de delivery_legs (leg_id sin llave foránea: 9w-12)
  select d.user_id into quien from delivery_drivers d where d.id = l.driver_id;
  if quien is null or new.driver_user is distinct from quien then raise exception 'leg_charges: el cobro es de quien lleva el tramo %', new.leg_id; end if;
  return new;
end $$;
drop trigger if exists leg_charges_dueno on leg_charges;
create trigger leg_charges_dueno before update on leg_charges for each row execute function leg_charges_dueno();

-- ════════════════════ (11) Quien ya no puede, suelta sus tramos ════════════════════
-- Quitar del equipo, salirse, el baneo, la purga de la cuenta (la fila deja de estar activa) o una suspensión: lo aceptado y lo que iba a recoger vuelve
-- a buscar (sin él); lo que ya recogió no se suelta solo: queda una incidencia abierta para soporte (la cola «entrega»). Lo llaman los triggers de
-- delivery_drivers y driver_sanctions (ningún camino lo olvida) y el barrido (despacho_sin_dueno), de red. quienLiberaLiberaTramos.
create or replace function tramos_soltar_de(p_driver bigint, p_motivo text) returns integer language plpgsql as $$
declare l delivery_legs; d delivery_drivers; n integer := 0;
begin
  select * into d from delivery_drivers where id = p_driver;
  if d.id is null then return 0; end if;
  for l in select * from delivery_legs x where x.driver_id = p_driver and x.status in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning') order by x.id for update loop
    if l.status in ('accepted', 'at_pickup') then
      perform tramo_mover(l.id, 'searching', null, 'system', null, p_motivo, null, null, null);
      n := n + 1;
    elsif d.user_id is not null then
      insert into delivery_incidents (operation_id, driver_user, driver_id, business_id, city_id, kind, note)
      select l.operation_id, d.user_id, d.id, s.business_id, l.city_id, 'otro',
             jsonb_build_object('es', 'El repartidor ya no puede seguir (' || p_motivo || ') y ya había recogido el envío ' || o.number || ': llámalo y ayuda a terminarlo.',
                                'en', 'The driver can no longer continue (' || p_motivo || ') and had already picked up delivery ' || o.number || ': call them and help finish it.')
        from shipments s join operations o on o.id = s.operation_id where s.operation_id = l.operation_id
      on conflict do nothing;
    end if;
  end loop;
  return n;
end $$;

create or replace function delivery_drivers_suelta_tramos() returns trigger language plpgsql as $$
begin
  perform tramos_soltar_de(new.id, case new.status when 'removed' then 'Ya no reparte con ese equipo' else 'Su cuenta de repartidor no está activa' end);
  return null;
end $$;
drop trigger if exists delivery_drivers_suelta_tramos on delivery_drivers;
create trigger delivery_drivers_suelta_tramos after update of status on delivery_drivers for each row
  when (old.status = 'active' and new.status <> 'active') execute function delivery_drivers_suelta_tramos();

create or replace function driver_sanctions_suelta_tramos() returns trigger language plpgsql as $$
declare d bigint;
begin
  for d in select x.id from delivery_drivers x where x.user_id = new.user_id order by x.id loop
    perform tramos_soltar_de(d, case new.kind when 'baneo' then 'Baneado' else 'Suspendido' end);
  end loop;
  return null;
end $$;
drop trigger if exists driver_sanctions_suelta_tramos on driver_sanctions;
create trigger driver_sanctions_suelta_tramos after insert on driver_sanctions for each row
  when (new.kind in ('suspension', 'baneo')) execute function driver_sanctions_suelta_tramos();

-- La red del barrido: un tramo en curso cuyo repartidor ya no puede (por un camino que no pasó por los triggers: datos viejos, una sanción que se
-- adelantó). Devuelve los tramos que volvieron a buscar.
create or replace function despacho_sin_dueno() returns table (leg_id bigint) language plpgsql as $$
declare x record;
begin
  for x in select distinct l.driver_id from delivery_legs l join delivery_drivers d on d.id = l.driver_id
            where l.status in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning') and (d.status <> 'active' or repartidor_sancionado(d.user_id) is not null) loop
    for leg_id in select y.id from delivery_legs y where y.driver_id = x.driver_id and y.status in ('accepted', 'at_pickup') loop return next; end loop;
    perform tramos_soltar_de(x.driver_id, 'Su cuenta de repartidor ya no puede llevarlo');
  end loop;
end $$;

-- ════════════════════ (8) La vuelta de un Envío: «Ya está listo» la abre ════════════════════
create or replace function shipments_listo_abre_vuelta() returns trigger language plpgsql as $$
declare dos delivery_legs;
begin
  select * into dos from delivery_legs where operation_id = new.operation_id and seq = 2 for update;
  if dos.id is not null and dos.status = 'scheduled' and dos.quote_id is not null then
    perform tramo_mover(dos.id, 'searching', null, 'system', null, 'Ya está listo: buscamos quien lo devuelva', null, null, null);
  end if;
  return null;
end $$;
drop trigger if exists shipments_listo_abre_vuelta on shipments;
create trigger shipments_listo_abre_vuelta after update of ready_at on shipments for each row
  when (old.ready_at is null and new.ready_at is not null and new.type = 'round') execute function shipments_listo_abre_vuelta();

-- ════════════════════ (9) La foto de la prueba es de ESE envío ════════════════════
create or replace function delivery_leg_proofs_antes() returns trigger language plpgsql as $$
declare l delivery_legs; m media; d delivery_drivers;
begin
  select * into l from delivery_legs where id = new.leg_id;
  if l.id is null or l.driver_id is distinct from new.driver_id then raise exception 'prueba: es del repartidor de ese tramo'; end if;
  select * into d from delivery_drivers where id = new.driver_id;
  if d.user_id is distinct from new.actor_id then raise exception 'prueba: la sube el repartidor del tramo'; end if;
  if l.status <> (case new.kind when 'recogida' then 'at_pickup' when 'devuelto' then 'returning' else 'at_dropoff' end) then
    raise exception 'prueba: % no va en el estado %', new.kind, l.status;
  end if;
  if new.kind = 'codigo' and not exists (select 1 from delivery_leg_codes c where c.leg_id = l.id and c.verified_at is not null and c.locked_at is null) then
    raise exception 'prueba: el código no se verificó';
  end if;
  if new.media_id is not null then
    select * into m from media where id = new.media_id;
    if m.id is null or not m.private or m.url not like 'privado/e/%' or m.owner_kind <> 'delivery' or m.status <> 'visible' or m.uploaded_by is distinct from new.actor_id then
      raise exception 'prueba: la foto es privada (privado/e/) y del repartidor';
    end if;
    if m.owner_id is distinct from l.operation_id::text then raise exception 'prueba: la foto es de este envío'; end if;
    if m.created_at < coalesce((select max(e.at) from delivery_leg_events e where e.leg_id = l.id and e.to_status = 'accepted'), now()) then
      raise exception 'prueba: la foto se toma en este viaje, no una vieja';
    end if;
    if exists (select 1 from delivery_leg_proofs p where p.media_id = new.media_id) then raise exception 'prueba: esa foto ya prueba otro paso'; end if;
  end if;
  new.operation_id := l.operation_id; new.city_id := l.city_id; new.at := now();
  return new;
end $$;
create unique index if not exists delivery_leg_proofs_una_foto on delivery_leg_proofs (media_id) where media_id is not null;

-- ════════════════════ Avisos ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_oferta_tramo', 'tx', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Nuevo viaje · {pago}","en":"New trip · {pago}"}',
    '{"es":"{millas} mi · {calle}. Tienes {seg} segundos para aceptarlo.","en":"{millas} mi · {calle}. You have {seg} seconds to accept it."}'),
  ('drv_sigues_ahi', 'tx', null, false, 'nunca', true, false, 'delivery', null, '{"es":"¿Sigues ahí?","en":"Still there?"}',
    '{"es":"Te desconectamos porque no respondiste {n} ofertas seguidas. Conéctate otra vez cuando quieras recibir.","en":"We disconnected you because you did not answer {n} offers in a row. Connect again when you want to receive."}'),
  ('env_nadie', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Nadie tomó tu envío","en":"Nobody took your delivery"}',
    '{"es":"No encontramos repartidor para {num}. No te cobramos: lo que se retuvo se soltó.","en":"We could not find a driver for {num}. You were not charged: the hold was released."}'),
  ('biz_env_nadie', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"Nadie tomó el envío","en":"Nobody took the delivery"}',
    '{"es":"No encontramos repartidor para el envío {num}. No se cobró nada.","en":"We could not find a driver for delivery {num}. Nothing was charged."}'),
  ('env_nadie_retenido', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Nadie tomó tu envío","en":"Nobody took your delivery"}',
    '{"es":"No encontramos repartidor para {num}. Lo que se retuvo en tu tarjeta todavía no se soltó: nuestro equipo ya lo está revisando.","en":"We could not find a driver for {num}. The hold on your card has not been released yet: our team is already looking into it."}'),
  ('biz_env_nadie_retenido', 'biz', null, false, 'nunca', true, false, 'negocio', 'pedidos', '{"es":"Nadie tomó el envío","en":"Nobody took the delivery"}',
    '{"es":"No encontramos repartidor para el envío {num}. Lo retenido todavía no se soltó: nuestro equipo ya lo está revisando.","en":"We could not find a driver for delivery {num}. The hold has not been released yet: our team is already looking into it."}'),
  ('env_buscando', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Buscamos repartidor","en":"Looking for a driver"}',
    '{"es":"Tu {num} sale pronto: ya buscamos repartidor.","en":"Your {num} leaves soon: we are looking for a driver."}')
on conflict (key) do nothing;

commit;
