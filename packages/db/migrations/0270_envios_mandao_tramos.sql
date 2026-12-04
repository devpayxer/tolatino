-- 0270 · Bloque 9w-3 (decisiones AZ y BA, 3 dic; plan docs/diseno/plan/repartidor-envios-mandao.md §2.4, §3.6, §3.8 y §5): Envíos y Mandao como una
-- operación con tramos. Sin pantallas y sin despacho (9w-4); el dinero de cada tramo (retener, cobrar, libro) es de 9w-2: aquí no hay tablas de dinero,
-- y cada tramo tiene su id estable (delivery_legs.id) para que 9w-2 lo cite. Idempotente; solo expande; nada se borra (estados).
--
-- (0) Interruptores reparto.envios y reparto.mandao, por ciudad, APAGADOS de fábrica (también en producción): flag_en_ciudad. La base no deja crear un
--     Envío o un Mandao en una ciudad donde su interruptor está apagado.
-- (1) operations.kind suma 'shipment' (Envío) y 'mandao'. operations.business_id admite nulo SOLO en un Mandao (de persona a persona: no hay negocio).
--     Recibos, ayuda, soporte, disputas y conciliación siguen leyendo operations sin cambios; la app anterior siempre manda business_id.
-- (2) shipment_prohibited_lists (solo inserción): la lista de prohibidos con su versión y el valor declarado máximo (hasta $100, REVISION 0b: sin
--     seguro de la mercancía, sin recetas). shipments (1:1 con la operación): tipo, qué es, tamaño, marcas, valor declarado, cuándo, quién paga, quién
--     pone la dirección, el cobro del negocio que viaja en el link, la aceptación de los prohibidos (la versión VIGENTE, con la hora de la base) y la foto
--     de lo que se manda (privada). Lo que se pidió no se edita: solo la ventana que escoge la otra persona (una vez) y «Ya está listo» (una vez).
-- (3) shipment_parties: la otra persona (y el origen en «De una persona a otra», y el lugar de quien pide). El teléfono va CIFRADO (phone_enc) con su
--     huella y sus dos últimos dígitos; nunca en claro (guardián telefonoNuncaSale). La dirección la ve quien la escribió, el equipo y, la completa,
--     el repartidor que aceptó ese tramo (lo decide el servidor: lib/reparto-envios.ts).
-- (4) delivery_legs: el tramo (la unidad del despacho), con su máquina de estados EN LA BASE (tramo_paso_valido, delivery_legs_antes): solo
--     tramo_mover cambia el estado (su marca), cada paso válido y con lo que exige (cotización atada para buscar, la foto para «Recogí», el código o la
--     foto de la puerta para «Entregado», 5 minutos de espera para volver al origen, la foto al devolver). Cada cambio deja su evento
--     (delivery_leg_events, solo inserción). La vuelta (tramo 2) nace programada y se abre cuando toca: Mandao, al entregar el 1 (la base la abre sola);
--     Envío de ida y vuelta, cuando el negocio marca «Ya está listo». tramo_atar_cotizacion es la ÚNICA escritura de delivery_quotes de este bloque
--     (leg_id, una vez; 0268 lo impone).
-- (5) delivery_leg_codes: el código de quien recibe, por tramo (el repartidor lo escribe y nunca lo recibe del servidor); 5 intentos y se bloquea.
--     delivery_leg_proofs (solo inserción): la foto al recoger, el código o la foto en la puerta al entregar, la foto al devolver; las fotos, privadas
--     (privado/e/, guardián fotoDeEnvioPrivada). Tabla aparte de delivery_proofs (0144): la app anterior escribe ahí con «on conflict (operation_id,
--     kind)», y dos tramos de una operación necesitan dos fotos del mismo tipo.
-- (6) shipment_links: el link de la otra persona. Solo el hash del token (guardián linkSoloHash); vence (7 días sin terminar; 24 horas después de
--     terminar; nunca se alarga: guardián linkVence); se ata al primer dispositivo; la acción vale una vez (guardián linkUnaAccion); revocable.
-- (7) mandao_recurrences: «Repetir cada semana», solo de un Mandao programado de quien lo pide; activa, en pausa o terminada (nada se borra).
-- compatible: en operations solo se amplía el check de kind (con «not valid» y validación aparte) y se quita el «not null» de business_id con un check
-- que lo exige fuera de 'mandao': la app anterior no crea ningún kind nuevo y siempre manda business_id. Las tablas nuevas no las lee la app anterior.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (0) Interruptores ════════════════════
insert into feature_flags (key, enabled, scopable, note) values
  ('reparto.envios', false, true, '9w-3 · Envíos de los negocios (llevar, recoger, ida y vuelta). Apagado de fábrica; por ciudad. Espera el diseño del panel (9w-10).'),
  ('reparto.mandao', false, true, '9w-3 · Mandao de persona a persona. Apagado de fábrica; por ciudad. Lo enciende el fundador en 9w-12.')
on conflict (key) do nothing;

-- ¿Este interruptor está encendido en esta ciudad? Lo de una ciudad (un Envío, un Mandao) se decide por la ciudad de la operación, no por la de quien
-- pide. Un interruptor por porcentaje no aplica a una ciudad: cuenta como apagado.
create or replace function flag_en_ciudad(k text, ciudad text) returns boolean language sql stable as $$
  select coalesce((select f.enabled and case f.scope when 'all' then true when 'city' then ciudad = any (f.cities) else false end
                     from feature_flags f where f.key = k), false)
$$;

-- ════════════════════ (1) La operación ════════════════════
alter table operations drop constraint if exists operations_kind_check;
alter table operations add constraint operations_kind_check check (kind = any (array['order', 'market_order', 'hold', 'appointment', 'quote', 'party', 'private_event',
  'table', 'night', 'trip', 'enrollment', 'visit', 'tickets', 'rental', 'plan', 'shipment', 'mandao'])) not valid;
alter table operations validate constraint operations_kind_check;
alter table operations alter column business_id drop not null;
alter table operations drop constraint if exists operations_negocio_salvo_mandao;
alter table operations add constraint operations_negocio_salvo_mandao check (business_id is not null or kind = 'mandao') not valid;
alter table operations validate constraint operations_negocio_salvo_mandao;
create sequence if not exists shipment_seq start 1001;

create or replace function envio_solo_insercion() returns trigger language plpgsql as $$
begin raise exception '% es solo de inserción', tg_table_name; end $$;

-- ════════════════════ (2) Prohibidos y el pedido ════════════════════
create table if not exists shipment_prohibited_lists (
  id                 bigint generated always as identity primary key,
  items              jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  -- REVISION 0b (c): hasta $100, sin seguro de la mercancía. Una versión nueva puede bajarlo, nunca subirlo de $100 (el abogado, A-57).
  declared_max_cents integer not null check (declared_max_cents between 0 and 10000),
  created_by         uuid references users (id),                 -- null = la versión de fábrica (esta migración)
  reason             text not null check (char_length(btrim(reason)) between 3 and 200),
  created_at         timestamptz not null default now()
);
drop trigger if exists shipment_prohibited_lists_inmutable on shipment_prohibited_lists;
create trigger shipment_prohibited_lists_inmutable before update or delete on shipment_prohibited_lists for each row execute function envio_solo_insercion();
drop trigger if exists shipment_prohibited_lists_sin_truncate on shipment_prohibited_lists;
create trigger shipment_prohibited_lists_sin_truncate before truncate on shipment_prohibited_lists for each statement execute function envio_solo_insercion();
-- La lista de R-002 (Mandao.dc.html, paso 3), versión 1.
insert into shipment_prohibited_lists (items, declared_max_cents, reason)
select '[{"k":"efectivo","es":"Dinero en efectivo","en":"Cash"},{"k":"armas","es":"Armas o municiones","en":"Weapons or ammunition"},
         {"k":"drogas","es":"Drogas","en":"Drugs"},{"k":"medicinas","es":"Medicinas controladas o con receta","en":"Controlled or prescription medicine"},
         {"k":"alcohol","es":"Alcohol o cigarrillos","en":"Alcohol or cigarettes"},{"k":"animales","es":"Animales","en":"Animals"},
         {"k":"peso","es":"Más de 25 lb o que no quepa en un carro","en":"Over 25 lb or anything that doesn''t fit in a car"}]'::jsonb,
       10000, 'Lista de R-002 (versión de fábrica, 9w-3)'
 where not exists (select 1 from shipment_prohibited_lists);

create table if not exists shipments (
  operation_id         bigint primary key references operations (id),
  city_id              text not null references cities (id),
  service              text not null check (service in ('envio', 'mandao')),
  requested_by         uuid not null references users (id),
  business_id          text references businesses (id),
  -- Envíos: deliver «Llevar» · collect «Recoger» · round «Ida y vuelta» (recoger y, cuando está listo, devolver). Mandao (R-002): send «Mandar algo» ·
  -- fetch «Que me traigan algo» · between «De una persona a otra».
  type                 text not null check (type in ('deliver', 'collect', 'round', 'send', 'fetch', 'between')),
  back                 boolean not null default false,          -- con vuelta (tramo 2)
  what                 text not null check (char_length(btrim(what)) between 2 and 80),
  category             text not null check (category in ('comida', 'llaves', 'documentos', 'ropa', 'regalo', 'otro')),
  size                 text not null check (size in ('envelope', 'bag', 'box', 'large')),  -- «grande» = hasta 25 lb
  marks                text[] not null default '{}' check (marks <@ array['hanger', 'fragile', 'no_fold', 'signature']::text[]),
  declared_cents       integer not null default 0 check (declared_cents between 0 and 10000),
  when_mode            text not null check (when_mode in ('asap', 'later', 'counterpart')),
  window_start         timestamptz,
  window_end           timestamptz,
  payer                text not null check (payer in ('business', 'counterpart', 'requester')),
  address_by           text not null check (address_by in ('requester', 'counterpart')),
  charge_cents         integer not null default 0 check (charge_cents between 0 and 100000),   -- el cobro del negocio que viaja en el link
  charge_label         text check (char_length(btrim(charge_label)) between 2 and 40),         -- «Arreglo $18»
  prohibited_list_id   bigint not null references shipment_prohibited_lists (id),
  prohibited_accepted_at timestamptz not null,
  photo_media_id       uuid references media (id),               -- lo que se manda desde la casa de quien pide (privada)
  recurrence_id        bigint,                                   -- «cada semana» (mandao_recurrences, abajo)
  ready_at             timestamptz,                              -- Envío de ida y vuelta: «Ya está listo» (abre el tramo 2)
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint shipments_servicio check ((service = 'mandao') = (business_id is null)
    and (service <> 'envio' or (type in ('deliver', 'collect', 'round') and payer in ('business', 'counterpart') and back = (type = 'round')))
    and (service <> 'mandao' or (type in ('send', 'fetch', 'between') and payer = 'requester' and charge_cents = 0))),
  constraint shipments_cobro check ((charge_cents > 0) = (charge_label is not null)),
  constraint shipments_ventana check (
    (when_mode = 'asap' and window_start is null and window_end is null)
    or (when_mode = 'later' and window_start is not null and window_end is not null)
    or (when_mode = 'counterpart' and (window_start is null) = (window_end is null))),
  constraint shipments_ventana_largo check (window_start is null or (window_end > window_start and window_end <= window_start + interval '2 hours')),
  -- La foto es obligatoria cuando se recoge en casa de quien pide (Mandao «Mandar algo»).
  constraint shipments_foto check (not (service = 'mandao' and type = 'send') or photo_media_id is not null)
);
create index if not exists shipments_ciudad on shipments (city_id, created_at desc, operation_id desc);
create index if not exists shipments_quien_pide on shipments (requested_by, created_at desc, operation_id desc);
create index if not exists shipments_negocio on shipments (business_id, created_at desc, operation_id desc) where business_id is not null;
create index if not exists shipments_cada_semana on shipments (recurrence_id) where recurrence_id is not null;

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
drop trigger if exists shipments_antes on shipments;
create trigger shipments_antes before insert or update or delete on shipments for each row execute function shipments_antes();
drop trigger if exists shipments_sin_truncate on shipments;
create trigger shipments_sin_truncate before truncate on shipments for each statement execute function envio_solo_insercion();

-- ════════════════════ (3) Las personas y los lugares ════════════════════
create table if not exists shipment_parties (
  id            bigint generated always as identity primary key,
  operation_id  bigint not null references shipments (operation_id),
  city_id       text not null references cities (id),
  role          text not null check (role in ('requester', 'counterpart', 'origin')),
  user_id       uuid references users (id),                       -- si tiene cuenta (quien pide, siempre)
  name          text not null check (char_length(btrim(name)) between 2 and 40),
  -- El teléfono de la otra persona: cifrado (lib/cifrado.ts), su huella (para «no me escriban más») y los dos últimos dígitos (lo único que se enseña).
  -- Quien pide no lo guarda aquí (es su cuenta).
  phone_enc     bytea check (octet_length(phone_enc) between 20 and 200),
  phone_hash    text check (phone_hash ~ '^[a-f0-9]{64}$'),
  phone_last2   text check (phone_last2 ~ '^[0-9]{2}$'),
  street        text check (char_length(street) between 4 and 120),
  apt           text check (char_length(apt) <= 20),
  zip           text check (zip ~ '^\d{5}$'),
  instructions  text check (char_length(instructions) <= 160),
  geo           geography(point, 4326),
  address_by    text check (address_by in ('requester', 'counterpart')),
  address_at    timestamptz,
  created_at    timestamptz not null default now(),
  unique (operation_id, role),
  constraint shipment_parties_telefono check ((role = 'requester') = (phone_enc is null) and (phone_enc is null) = (phone_hash is null) and (phone_hash is null) = (phone_last2 is null)),
  constraint shipment_parties_quien_pide check (role <> 'requester' or user_id is not null),
  constraint shipment_parties_direccion check ((street is null) = (geo is null) and (geo is null) = (address_by is null) and (zip is null or street is not null))
);
create index if not exists shipment_parties_lugar on shipment_parties using gist (geo);
create index if not exists shipment_parties_ciudad on shipment_parties (city_id, created_at desc);
create index if not exists shipment_parties_persona on shipment_parties (user_id) where user_id is not null;

create or replace function shipment_parties_antes() returns trigger language plpgsql as $$
declare s shipments;
begin
  if tg_op = 'DELETE' then raise exception 'shipment_parties: nada se borra'; end if;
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

-- ════════════════════ (4) El tramo ════════════════════
create table if not exists delivery_legs (
  id               bigint generated always as identity primary key,
  operation_id     bigint not null references shipments (operation_id),
  seq              smallint not null check (seq in (1, 2)),
  city_id          text not null references cities (id),
  -- De dónde a dónde: el negocio (su dirección) o una persona del envío (shipment_parties).
  pickup_kind      text not null check (pickup_kind in ('business', 'party')),
  pickup_party_id  bigint references shipment_parties (id),
  dropoff_kind     text not null check (dropoff_kind in ('business', 'party')),
  dropoff_party_id bigint references shipment_parties (id),
  pickup           geography(point, 4326),
  dropoff          geography(point, 4326),
  status           text not null default 'scheduled' check (status in ('scheduled', 'waiting_counterpart', 'searching', 'offered', 'accepted', 'at_pickup',
                     'picked_up', 'at_dropoff', 'delivered', 'returning', 'returned', 'no_driver', 'cancelled')),
  driver_id        bigint references delivery_drivers (id),
  quote_id         bigint unique references delivery_quotes (id),
  delivery_mode    text not null default 'hand' check (delivery_mode in ('hand', 'door')),
  status_at        timestamptz not null default now(),
  searching_at     timestamptz,
  accepted_at      timestamptz,
  at_pickup_at     timestamptz,
  picked_up_at     timestamptz,
  at_dropoff_at    timestamptz,
  delivered_at     timestamptz,
  returned_at      timestamptz,
  no_driver_at     timestamptz,
  cancelled_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (operation_id, seq),
  constraint delivery_legs_lugares check ((pickup_kind = 'party') = (pickup_party_id is not null) and (dropoff_kind = 'party') = (dropoff_party_id is not null)
    and not (pickup_kind = 'business' and dropoff_kind = 'business')),
  constraint delivery_legs_puntos check (status in ('scheduled', 'waiting_counterpart', 'cancelled') or (pickup is not null and dropoff is not null)),
  constraint delivery_legs_con_repartidor check ((status in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'delivered', 'returning', 'returned')) <= (driver_id is not null)),
  constraint delivery_legs_sin_repartidor check (status not in ('scheduled', 'waiting_counterpart', 'searching', 'offered', 'no_driver') or driver_id is null)
);
create index if not exists delivery_legs_estado on delivery_legs (city_id, status);
create index if not exists delivery_legs_repartidor on delivery_legs (driver_id, status) where driver_id is not null;
create index if not exists delivery_legs_buscando on delivery_legs (city_id, searching_at) where status = 'searching';
create index if not exists delivery_legs_recogida on delivery_legs using gist (pickup);
create index if not exists delivery_legs_entrega on delivery_legs using gist (dropoff);
-- Un repartidor lleva un tramo a la vez (sin lotes, plan §1.2).
create unique index if not exists delivery_legs_uno_en_curso on delivery_legs (driver_id) where status in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning');

-- Dónde queda un lugar del tramo: la dirección de la persona del envío o la del negocio. Los puntos del tramo SON estos (derivados, no se escriben):
-- cambian solos cuando la otra persona pone su dirección, y quedan fijos al atar la cotización.
create or replace function tramo_lugar(p_kind text, p_party bigint, p_op bigint) returns geography language sql stable as $$
  select case p_kind when 'party' then (select p.geo from shipment_parties p where p.id = p_party)
                     else (select b.geo from shipments s join businesses b on b.id = s.business_id where s.operation_id = p_op) end
$$;

-- La máquina de estados: los únicos pasos que existen. tramo_mover los da; delivery_legs_antes los exige.
create or replace function tramo_paso_valido(de text, a text) returns boolean language sql immutable as $$
  select (de, a) in (
    ('scheduled', 'searching'), ('scheduled', 'cancelled'),
    ('waiting_counterpart', 'scheduled'), ('waiting_counterpart', 'searching'), ('waiting_counterpart', 'cancelled'),
    ('searching', 'offered'), ('searching', 'accepted'), ('searching', 'no_driver'), ('searching', 'cancelled'),
    ('offered', 'accepted'), ('offered', 'searching'), ('offered', 'no_driver'), ('offered', 'cancelled'),
    ('accepted', 'at_pickup'), ('accepted', 'searching'), ('accepted', 'cancelled'),
    ('at_pickup', 'picked_up'), ('at_pickup', 'searching'), ('at_pickup', 'cancelled'),
    ('picked_up', 'at_dropoff'),
    ('at_dropoff', 'delivered'), ('at_dropoff', 'returning'),
    ('returning', 'returned'),
    ('no_driver', 'searching'), ('no_driver', 'scheduled'), ('no_driver', 'cancelled'))
$$;
-- Terminados: no cambian más.
create or replace function tramo_terminado(s text) returns boolean language sql immutable as $$ select s in ('delivered', 'returned', 'cancelled') $$;

create or replace function delivery_legs_antes() returns trigger language plpgsql as $$
declare s shipments; d delivery_drivers; uno delivery_legs; nota text;
begin
  if tg_op = 'DELETE' then raise exception 'delivery_legs: nada se borra (el tramo se cancela)'; end if;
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
drop trigger if exists delivery_legs_sin_truncate on delivery_legs;
create trigger delivery_legs_sin_truncate before truncate on delivery_legs for each statement execute function envio_solo_insercion();

-- La línea de tiempo (solo inserción): cada cambio de estado con quién, cuándo en el servidor, cuándo en el teléfono (sin conexión) y el punto del
-- repartidor. Es lo que ven el panel, el link y el Super Admin, y la evidencia de una disputa. «Revisa la bolsa» («3 de 3») va en detail al recoger.
create table if not exists delivery_leg_events (
  id            bigint generated always as identity primary key,
  leg_id        bigint not null references delivery_legs (id),
  operation_id  bigint not null references shipments (operation_id),
  city_id       text not null references cities (id),
  from_status   text,
  to_status     text not null,
  actor_id      uuid references users (id),
  actor_role    text not null check (actor_role in ('requester', 'counterpart', 'driver', 'business', 'admin', 'system')),
  at            timestamptz not null default now(),
  device_at     timestamptz,
  geom          geography(point, 4326),
  note          text check (char_length(note) <= 200),
  detail        jsonb check (detail is null or octet_length(detail::text) <= 2000),
  constraint delivery_leg_events_punto check (geom is null or actor_role = 'driver')
);
create index if not exists delivery_leg_events_tramo on delivery_leg_events (leg_id, id);
create index if not exists delivery_leg_events_operacion on delivery_leg_events (operation_id, id);
create index if not exists delivery_leg_events_ciudad on delivery_leg_events (city_id, at desc, id desc);
drop trigger if exists delivery_leg_events_inmutable on delivery_leg_events;
create trigger delivery_leg_events_inmutable before update or delete on delivery_leg_events for each row execute function envio_solo_insercion();
drop trigger if exists delivery_leg_events_sin_truncate on delivery_leg_events;
create trigger delivery_leg_events_sin_truncate before truncate on delivery_leg_events for each statement execute function envio_solo_insercion();

-- ════════════════════ (5) Códigos y pruebas por tramo ════════════════════
-- El código de quien recibe: lo ve SOLO quien recibe (su app, su link o el negocio en el mostrador); el repartidor lo escribe y nunca lo recibe.
create table if not exists delivery_leg_codes (
  leg_id        bigint primary key references delivery_legs (id),
  operation_id  bigint not null references shipments (operation_id),
  city_id       text not null references cities (id),
  code          text not null check (code ~ '^\d{4}$'),
  attempts      integer not null default 0 check (attempts between 0 and 5),
  locked_at     timestamptz,                         -- al quinto equivocado: se bloquea (lo abre soporte)
  verified_at   timestamptz,
  created_at    timestamptz not null default now(),
  check (locked_at is null or attempts = 5)
);
create or replace function delivery_leg_codes_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'delivery_leg_codes: nada se borra'; end if;
  if (new.leg_id, new.operation_id, new.city_id, new.code, new.created_at) is distinct from (old.leg_id, old.operation_id, old.city_id, old.code, old.created_at) then
    raise exception 'delivery_leg_codes: el código no cambia';
  end if;
  if new.attempts < old.attempts or new.attempts > old.attempts + 1 then raise exception 'delivery_leg_codes: los intentos solo suben de uno en uno'; end if;
  if old.locked_at is not null and (new.locked_at is distinct from old.locked_at or new.verified_at is distinct from old.verified_at or new.attempts <> old.attempts) then
    raise exception 'delivery_leg_codes: bloqueado (lo abre soporte)';
  end if;
  if old.verified_at is not null and new.verified_at is distinct from old.verified_at then raise exception 'delivery_leg_codes: ya se verificó'; end if;
  return new;
end $$;
drop trigger if exists delivery_leg_codes_antes on delivery_leg_codes;
create trigger delivery_leg_codes_antes before update or delete on delivery_leg_codes for each row execute function delivery_leg_codes_antes();

create table if not exists delivery_leg_proofs (
  id            bigint generated always as identity primary key,
  leg_id        bigint not null references delivery_legs (id),
  operation_id  bigint not null references shipments (operation_id),
  city_id       text not null references cities (id),
  kind          text not null check (kind in ('recogida', 'codigo', 'puerta', 'devuelto')),
  media_id      uuid references media (id),
  driver_id     bigint not null references delivery_drivers (id),
  actor_id      uuid not null references users (id),
  at            timestamptz not null default now(),
  unique (leg_id, kind),
  check ((kind = 'codigo') = (media_id is null))
);
create index if not exists delivery_leg_proofs_operacion on delivery_leg_proofs (operation_id);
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
  end if;
  new.operation_id := l.operation_id; new.city_id := l.city_id; new.at := now();
  return new;
end $$;
drop trigger if exists delivery_leg_proofs_antes on delivery_leg_proofs;
create trigger delivery_leg_proofs_antes before insert on delivery_leg_proofs for each row execute function delivery_leg_proofs_antes();
drop trigger if exists delivery_leg_proofs_inmutable on delivery_leg_proofs;
create trigger delivery_leg_proofs_inmutable before update or delete on delivery_leg_proofs for each row execute function envio_solo_insercion();
drop trigger if exists delivery_leg_proofs_sin_truncate on delivery_leg_proofs;
create trigger delivery_leg_proofs_sin_truncate before truncate on delivery_leg_proofs for each statement execute function envio_solo_insercion();

-- ════════════════════ (6) El link de la otra persona ════════════════════
create table if not exists shipment_links (
  id             bigint generated always as identity primary key,
  operation_id   bigint not null references shipments (operation_id),
  city_id        text not null references cities (id),
  role           text not null check (role in ('counterpart', 'origin', 'follow')),   -- follow = «Compartir»: solo sigue, sin acción
  party_id       bigint references shipment_parties (id),
  token_hash     text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),             -- sha256 del token; el token solo viaja en el mensaje
  created_by     uuid references users (id),
  created_at     timestamptz not null default now(),
  expires_at     timestamptz not null,
  device_hash    text check (device_hash ~ '^[a-f0-9]{64}$'),                            -- el primer dispositivo que lo abre
  first_opened_at timestamptz,
  last_opened_at timestamptz,
  opens          integer not null default 0 check (opens >= 0),
  acted_at       timestamptz,
  action         text check (action in ('address', 'time', 'address_time', 'confirm')),
  revoked_at     timestamptz,
  revoked_by     uuid references users (id),
  constraint shipment_links_persona check ((role = 'follow') = (party_id is null)),
  constraint shipment_links_accion check ((acted_at is null) = (action is null) and (acted_at is null or role = 'counterpart')),
  constraint shipment_links_tope check (expires_at > created_at and expires_at <= created_at + interval '7 days'),
  constraint shipment_links_dispositivo check ((device_hash is null) = (first_opened_at is null))
);
create index if not exists shipment_links_operacion on shipment_links (operation_id, created_at desc);
create unique index if not exists shipment_links_uno_vivo on shipment_links (operation_id, role) where revoked_at is null and role <> 'follow';
create index if not exists shipment_links_vencen on shipment_links (expires_at) where revoked_at is null;

create or replace function shipment_links_antes() returns trigger language plpgsql as $$
declare p shipment_parties;
begin
  if tg_op = 'DELETE' then raise exception 'shipment_links: nada se borra (se revoca)'; end if;
  if tg_op = 'INSERT' then
    if new.party_id is not null then
      select * into p from shipment_parties where id = new.party_id;
      if p.operation_id is distinct from new.operation_id or p.role::text is distinct from new.role then raise exception 'link: es de una persona de ese envío, con su papel'; end if;
    end if;
    new.city_id := (select city_id from shipments where operation_id = new.operation_id);
    new.created_at := now();
    if new.expires_at is null or new.expires_at <= now() or new.expires_at > now() + interval '7 days' then raise exception 'link: vence en 7 días como mucho'; end if;
    new.device_hash := null; new.first_opened_at := null; new.last_opened_at := null; new.opens := 0;
    new.acted_at := null; new.action := null; new.revoked_at := null; new.revoked_by := null;
    return new;
  end if;
  if (new.operation_id, new.city_id, new.role, new.party_id, new.token_hash, new.created_by, new.created_at)
     is distinct from (old.operation_id, old.city_id, old.role, old.party_id, old.token_hash, old.created_by, old.created_at) then
    raise exception 'shipment_links: el link no se edita';
  end if;
  -- Vence: nunca se alarga.
  if new.expires_at > old.expires_at then raise exception 'link: el vencimiento no se alarga'; end if;
  -- El dispositivo: el primero que lo abre, una vez.
  if old.device_hash is not null and new.device_hash is distinct from old.device_hash then raise exception 'link: está atado a otro dispositivo'; end if;
  if new.opens < old.opens then raise exception 'link: las aperturas no bajan'; end if;
  -- La acción: una vez, del dispositivo atado, vivo y sin revocar.
  if new.acted_at is distinct from old.acted_at or new.action is distinct from old.action then
    if old.acted_at is not null then raise exception 'link: la acción ya se hizo (una vez)'; end if;
    if old.revoked_at is not null or old.expires_at <= now() then raise exception 'link: vencido o revocado'; end if;
    if old.device_hash is null then raise exception 'link: sin dispositivo atado'; end if;
    new.acted_at := now();
  end if;
  if new.revoked_at is distinct from old.revoked_at then
    if old.revoked_at is not null then raise exception 'link: ya revocado'; end if;
    new.revoked_at := now();
  end if;
  return new;
end $$;
drop trigger if exists shipment_links_antes on shipment_links;
create trigger shipment_links_antes before insert or update or delete on shipment_links for each row execute function shipment_links_antes();
drop trigger if exists shipment_links_sin_truncate on shipment_links;
create trigger shipment_links_sin_truncate before truncate on shipment_links for each statement execute function envio_solo_insercion();

-- Abrir un link (por su hash): vivo (sin revocar y sin vencer) y atado al PRIMER dispositivo que lo abre; otro dispositivo no lo abre. Cuenta la
-- apertura. Devuelve la fila, o null si no abre.
create or replace function link_abrir(p_hash text, p_device text) returns shipment_links language plpgsql as $$
declare k shipment_links;
begin
  if p_hash is null or p_device is null or p_hash !~ '^[a-f0-9]{64}$' or p_device !~ '^[a-f0-9]{64}$' then return null; end if;
  select * into k from shipment_links where token_hash = p_hash for update;
  if k.id is null or k.revoked_at is not null or k.expires_at <= now() then return null; end if;
  if k.device_hash is not null and k.device_hash <> p_device then return null; end if;
  update shipment_links set device_hash = coalesce(device_hash, p_device), first_opened_at = coalesce(first_opened_at, now()), last_opened_at = now(), opens = opens + 1
   where id = k.id returning * into k;
  return k;
end $$;
-- La acción del link (poner dirección y hora; confirmar): UNA vez, desde el dispositivo atado, con el link vivo. Devuelve la fila o lanza.
create or replace function link_actuar(p_hash text, p_device text, p_action text) returns shipment_links language plpgsql as $$
declare k shipment_links;
begin
  if p_action is null or p_action not in ('address', 'time', 'address_time', 'confirm') then raise exception 'link: acción %', p_action; end if;
  select * into k from shipment_links where token_hash = p_hash for update;
  if k.id is null or k.revoked_at is not null or k.expires_at <= now() then raise exception 'link: vencido o revocado'; end if;
  if k.device_hash is distinct from p_device then raise exception 'link: está atado a otro dispositivo'; end if;
  if k.role <> 'counterpart' then raise exception 'link: este link solo sigue el envío'; end if;
  if k.acted_at is not null then raise exception 'link: la acción ya se hizo (una vez)'; end if;
  update shipment_links set acted_at = now(), action = p_action where id = k.id returning * into k;
  return k;
end $$;

-- ════════════════════ (7) «Repetir cada semana» ════════════════════
create table if not exists mandao_recurrences (
  id                  bigint generated always as identity primary key,
  city_id             text not null references cities (id),
  user_id             uuid not null references users (id),
  source_operation_id bigint not null unique references shipments (operation_id),   -- la plantilla: el Mandao programado del que nace
  weekday             smallint not null check (weekday between 0 and 6),             -- 0 = domingo
  window_start        time not null,
  window_end          time not null,
  status              text not null default 'active' check (status in ('active', 'paused', 'ended')),
  next_on             date,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  ended_at            timestamptz,
  ended_reason        text check (char_length(ended_reason) <= 200),
  -- La ventana (hasta 2 horas, en la hora de la ciudad) puede cruzar la medianoche: 23:00–00:30 termina al día siguiente (el barrido de 9w-11 lo sabe).
  constraint mandao_recurrences_ventana check (window_end <> window_start
    and (case when window_end > window_start then window_end - window_start else window_end - window_start + interval '24 hours' end) <= interval '2 hours'),
  check ((status = 'ended') = (ended_at is not null)),
  check (status <> 'active' or next_on is not null)
);
create index if not exists mandao_recurrences_persona on mandao_recurrences (user_id, created_at desc);
create index if not exists mandao_recurrences_toca on mandao_recurrences (next_on) where status = 'active';
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'shipments_recurrence_fk') then
    alter table shipments add constraint shipments_recurrence_fk foreign key (recurrence_id) references mandao_recurrences (id);
  end if;
end $c$;

create or replace function mandao_recurrences_antes() returns trigger language plpgsql as $$
declare s shipments;
begin
  if tg_op = 'DELETE' then raise exception 'mandao_recurrences: nada se borra (status = ended)'; end if;
  if tg_op = 'INSERT' then
    select * into s from shipments where operation_id = new.source_operation_id;
    -- Solo de un Mandao PROGRAMADO de quien lo pide (no de uno «ahora» ni de un Envío).
    if s.operation_id is null or s.service <> 'mandao' or s.when_mode <> 'later' or s.requested_by <> new.user_id then
      raise exception 'mandao: «cada semana» nace de un Mandao programado tuyo';
    end if;
    new.city_id := s.city_id; new.status := 'active'; new.created_at := now(); new.updated_at := now(); new.ended_at := null;
    return new;
  end if;
  if (new.city_id, new.user_id, new.source_operation_id, new.weekday, new.window_start, new.window_end, new.created_at)
     is distinct from (old.city_id, old.user_id, old.source_operation_id, old.weekday, old.window_start, old.window_end, old.created_at) then
    raise exception 'mandao_recurrences: lo programado no se edita (se quita y se pide otro)';
  end if;
  if old.status = 'ended' then raise exception 'mandao_recurrences: ya terminó'; end if;
  if new.status = 'ended' and old.status <> 'ended' then new.ended_at := now(); end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists mandao_recurrences_antes on mandao_recurrences;
create trigger mandao_recurrences_antes before insert or update or delete on mandao_recurrences for each row execute function mandao_recurrences_antes();

-- ════════════════════ Lo que tiene que estar completo al terminar la transacción ════════════════════
-- Cuando la otra persona pone su dirección, los tramos que todavía no se cotizaron toman sus puntos (son derivados).
create or replace function shipment_parties_despues() returns trigger language plpgsql as $$
begin
  update delivery_legs set updated_at = now() where (pickup_party_id = new.id or dropoff_party_id = new.id) and quote_id is null and status in ('scheduled', 'waiting_counterpart');
  return null;
end $$;
drop trigger if exists shipment_parties_despues on shipment_parties;
create trigger shipment_parties_despues after update of geo on shipment_parties for each row when (old.geo is null and new.geo is not null) execute function shipment_parties_despues();

-- Un envío nace COMPLETO (se comprueba al terminar la transacción que lo crea): sus personas y sus tramos son los de su tipo, con la vuelta si la pidió.
--   Envío  deliver: negocio → otra persona · collect: otra persona → negocio · round: otra persona → negocio y, cuando está listo, negocio → otra persona.
--   Mandao send: quien pide → otra persona · fetch: otra persona → quien pide · between: origen → otra persona; con vuelta, el camino al revés.
-- El tramo 1 espera a la otra persona si ella pone la dirección o la hora; «entre dos» no va y viene al mismo lugar.
create or replace function shipments_completo() returns trigger language plpgsql as $$
declare s shipments; uno delivery_legs; dos delivery_legs; cp shipment_parties; rq shipment_parties; og shipment_parties; ida text[]; espera boolean; n integer;
begin
  select * into s from shipments where operation_id = new.operation_id;
  select * into cp from shipment_parties where operation_id = s.operation_id and role = 'counterpart';
  select * into rq from shipment_parties where operation_id = s.operation_id and role = 'requester';
  select * into og from shipment_parties where operation_id = s.operation_id and role = 'origin';
  if cp.id is null then raise exception 'envio: falta la otra persona'; end if;
  if (rq.id is not null) <> (s.type in ('send', 'fetch')) or (rq.id is not null and rq.geo is null) then raise exception 'envio: el lugar de quien pide (con su dirección) es de «Mandar» y «Traer»'; end if;
  if (og.id is not null) <> (s.type = 'between') then raise exception 'envio: el origen es de «De una persona a otra»'; end if;
  if s.type = 'between' and cp.geo is not null and st_dwithin(og.geo, cp.geo, 50) then raise exception 'envio: el origen y el destino son el mismo lugar'; end if;
  if (s.address_by = 'counterpart') <> (cp.geo is null) then raise exception 'envio: la dirección de la otra persona la pone quien dice address_by'; end if;
  select count(*) into n from delivery_legs where operation_id = s.operation_id;
  if n <> (case when s.back then 2 else 1 end) then raise exception 'envio: % tramo(s) para un envío %', n, case when s.back then 'con vuelta' else 'sin vuelta' end; end if;
  select * into uno from delivery_legs where operation_id = s.operation_id and seq = 1;
  select * into dos from delivery_legs where operation_id = s.operation_id and seq = 2;
  -- [kind de recogida, persona de recogida, kind de entrega, persona de entrega] del tramo 1.
  ida := case s.type when 'deliver' then array['business', null, 'party', cp.id::text] when 'collect' then array['party', cp.id::text, 'business', null]
                     when 'round' then array['party', cp.id::text, 'business', null] when 'send' then array['party', rq.id::text, 'party', cp.id::text]
                     when 'fetch' then array['party', cp.id::text, 'party', rq.id::text] else array['party', og.id::text, 'party', cp.id::text] end;
  if array[uno.pickup_kind, uno.pickup_party_id::text, uno.dropoff_kind, uno.dropoff_party_id::text] is distinct from ida then raise exception 'envio: el tramo 1 no es el de un %', s.type; end if;
  if dos.id is not null and array[dos.pickup_kind, dos.pickup_party_id::text, dos.dropoff_kind, dos.dropoff_party_id::text] is distinct from array[ida[3], ida[4], ida[1], ida[2]] then
    raise exception 'envio: la vuelta es el camino de la ida al revés';
  end if;
  espera := cp.geo is null or (s.when_mode = 'counterpart' and s.window_start is null);
  if uno.created_at = now() and (uno.status = 'waiting_counterpart') <> espera then raise exception 'envio: el tramo 1 espera a la otra persona si y solo si le toca poner la dirección o la hora'; end if;
  return null;
end $$;
drop trigger if exists shipments_completo on shipments;
create constraint trigger shipments_completo after insert on shipments deferrable initially deferred for each row execute function shipments_completo();

-- ════════════════════ Los movimientos (la única puerta) ════════════════════
-- Atar la cotización al tramo: la ÚNICA escritura de delivery_quotes de este bloque (leg_id, una vez; 0268 lo impone). La cotización es de ese viaje
-- (mismo tipo, misma ciudad, recogida y entrega a menos de 100 m de las del tramo), viva y sin atar.
create or replace function tramo_atar_cotizacion(p_leg bigint, p_quote bigint) returns delivery_legs language plpgsql as $$
declare l delivery_legs; q delivery_quotes; s shipments;
begin
  select * into l from delivery_legs where id = p_leg for update;
  if l.id is null then raise exception 'tramo: no existe'; end if;
  if l.quote_id is not null then raise exception 'tramo: ya tiene su cotización'; end if;
  if l.status not in ('scheduled', 'waiting_counterpart') then raise exception 'tramo: ya no se cotiza (%)', l.status; end if;
  if l.pickup is null or l.dropoff is null then raise exception 'tramo: sin recogida o entrega'; end if;
  select * into q from delivery_quotes where id = p_quote for update;
  if q.id is null or q.leg_id is not null or q.purged_at is not null then raise exception 'tramo: esa cotización no se puede atar'; end if;
  if q.expires_at <= now() then raise exception 'tramo: la cotización venció'; end if;
  select * into s from shipments where operation_id = l.operation_id;
  if q.city_id <> l.city_id or q.kind <> s.service then raise exception 'tramo: la cotización es de otro tipo o de otra ciudad'; end if;
  if not st_dwithin(q.pickup, l.pickup, 100) or not st_dwithin(q.dropoff, l.dropoff, 100) then raise exception 'tramo: la cotización es de otro viaje'; end if;
  update delivery_quotes set leg_id = l.id where id = q.id;
  perform set_config('tl.tramo_atar', '1', true);
  update delivery_legs set quote_id = q.id where id = l.id returning * into l;
  perform set_config('tl.tramo_atar', '', true);
  return l;
end $$;

-- Mover el tramo: la ÚNICA puerta del estado (guardián tramoConEstadoValido). Quién (actor y su papel), cuándo en el teléfono (sin conexión: hasta
-- 24 h atrás, nunca adelantado más de 5 min), una nota (motivo) y el detalle (la bolsa). El punto del evento lo pone la base: el último del repartidor
-- en línea (driver_profiles.last_geom), nunca uno que mande el teléfono. El repartidor llega con «accepted» (p_driver). El evento lo escribe la base
-- (delivery_legs_despues) con estos mismos datos.
create or replace function tramo_mover(p_leg bigint, p_to text, p_actor uuid, p_role text, p_device_at timestamptz default null,
                                       p_note text default null, p_detail jsonb default null, p_driver bigint default null, p_mode text default null)
returns delivery_legs language plpgsql as $$
declare l delivery_legs; punto geography;
begin
  if p_role not in ('requester', 'counterpart', 'driver', 'business', 'admin', 'system') then raise exception 'tramo: papel %', p_role; end if;
  if p_role not in ('system', 'counterpart') and p_actor is null then raise exception 'tramo: quién lo mueve'; end if;
  if p_role = 'driver' then select pr.last_geom into punto from driver_profiles pr where pr.user_id = p_actor and pr.online; end if;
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

-- Cambiar solo el modo de entrega, sin cambiar de paso: quien pide, la otra persona (su link), el negocio o el equipo. Pasa por tramo_mover con el
-- mismo estado (no deja evento: el estado no cambió).
create or replace function tramo_modo(p_leg bigint, p_mode text, p_actor uuid, p_role text, p_note text default null)
returns delivery_legs language plpgsql as $$
declare l delivery_legs;
begin
  if p_mode is null or p_mode not in ('hand', 'door') then raise exception 'tramo: modo de entrega %', p_mode; end if;
  select * into l from delivery_legs where id = p_leg for update;
  if l.id is null then raise exception 'tramo: no existe'; end if;
  return tramo_mover(p_leg, l.status, p_actor, p_role, null, p_note, null, null, p_mode);
end $$;

-- La calle sin el número, para quien no debe ver la dirección (el repartidor antes de aceptar, el link, la otra parte): fuera todo pedazo con un
-- dígito o «#» y las palabras de apartamento; de lo que separan las comas, el primer pedazo que queda con letras. Si no queda una calle limpia, nada.
create or replace function calle_sin_numero(p text) returns text language plpgsql immutable parallel safe as $$
declare seg text; tok text; quedan text[]; limpia text;
begin
  if p is null then return null; end if;
  foreach seg in array regexp_split_to_array(p, '[,;\n]') loop
    quedan := '{}';
    foreach tok in array regexp_split_to_array(btrim(seg), '\s+') loop
      tok := regexp_replace(tok, '^[.,;:()''"-]+|[,;:()''"-]+$', '', 'g');
      if tok = '' or tok ~ '[0-9#]' or lower(rtrim(tok, '.')) in ('apt', 'apto', 'apartment', 'apartamento', 'unit', 'unidad', 'ste', 'suite', 'no', 'num',
                                                                 'lot', 'bldg', 'piso', 'fl', 'floor', 'rm', 'room', 'po', 'box') then
        continue;
      end if;
      quedan := quedan || tok;
    end loop;
    limpia := btrim(array_to_string(quedan, ' '));
    if limpia ~ '[A-Za-zÀ-ÿ]{2}' then return left(limpia, 80); end if;
  end loop;
  return null;
end $$;

-- Después de cada tramo nuevo o de cada paso: el código de quien recibe (al nacer), el evento, y lo que sigue. La vuelta de un Mandao se abre sola al
-- entregar la ida (ya está cotizada y pagada al pedir); si la ida no se entregó (devuelta o cancelada), la vuelta se cancela. Cuando todos los tramos
-- terminaron, la operación queda hecha (o cancelada) y sus links vencen en 24 horas.
create or replace function delivery_legs_despues() returns trigger language plpgsql as $$
declare s shipments; dos delivery_legs; quedan integer; algo integer; pto text; dev text; quien text;
begin
  if tg_op = 'INSERT' then
    insert into delivery_leg_codes (leg_id, operation_id, city_id, code) values (new.id, new.operation_id, new.city_id, codigo4());
    insert into delivery_leg_events (leg_id, operation_id, city_id, from_status, to_status, actor_id, actor_role)
    values (new.id, new.operation_id, new.city_id, null, new.status, (select requested_by from shipments where operation_id = new.operation_id),
            case when exists (select 1 from shipments x where x.operation_id = new.operation_id and x.service = 'envio') then 'business' else 'requester' end);
    return null;
  end if;
  if new.status is not distinct from old.status then return null; end if;
  pto := nullif(current_setting('tl.tramo_punto', true), ''); dev := nullif(current_setting('tl.tramo_device_at', true), ''); quien := nullif(current_setting('tl.tramo_actor', true), '');
  insert into delivery_leg_events (leg_id, operation_id, city_id, from_status, to_status, actor_id, actor_role, device_at, geom, note, detail)
  values (new.id, new.operation_id, new.city_id, old.status, new.status, quien::uuid, coalesce(nullif(current_setting('tl.tramo_rol', true), ''), 'system'),
          dev::timestamptz, case when pto is null then null else st_geogfromtext('SRID=4326;' || pto) end,
          nullif(current_setting('tl.tramo_nota', true), ''), nullif(current_setting('tl.tramo_detalle', true), '')::jsonb);
  if new.seq = 1 and tramo_terminado(new.status) then
    select * into dos from delivery_legs where operation_id = new.operation_id and seq = 2;
    select * into s from shipments where operation_id = new.operation_id;
    if dos.id is not null and dos.status = 'scheduled' then
      if new.status <> 'delivered' then
        perform tramo_mover(dos.id, 'cancelled', null, 'system', null, 'La ida no se entregó', null, null, null);
      elsif s.service = 'mandao' and dos.quote_id is not null then
        perform tramo_mover(dos.id, 'searching', null, 'system', null, null, null, null, null);
      end if;
    end if;
  end if;
  if tramo_terminado(new.status) then
    select count(*) filter (where not tramo_terminado(l.status)), count(*) filter (where l.status in ('delivered', 'returned'))
      into quedan, algo from delivery_legs l where l.operation_id = new.operation_id;
    if quedan = 0 then
      update operations set status = case when algo > 0 then 'done' else 'cancelled' end,
                            done_at = case when algo > 0 then now() else done_at end,
                            cancelled_at = case when algo > 0 then cancelled_at else now() end,
                            cancelled_by = case when algo > 0 then cancelled_by else 'system' end,
                            updated_at = now()
       where id = new.operation_id and status not in ('done', 'cancelled');
      update shipment_links set expires_at = least(expires_at, now() + interval '24 hours') where operation_id = new.operation_id and revoked_at is null;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists delivery_legs_despues on delivery_legs;
create trigger delivery_legs_despues after insert or update on delivery_legs for each row execute function delivery_legs_despues();

-- El código de quien recibe: el repartidor del tramo lo escribe en la puerta. Bien: queda verificado y su prueba. Mal: un intento más; al quinto se bloquea
-- (lo abre soporte). Nunca devuelve el código. 'ok' · 'mal' · 'bloqueado'.
create or replace function tramo_codigo(p_leg bigint, p_user uuid, p_code text) returns text language plpgsql as $$
declare l delivery_legs; c delivery_leg_codes; d delivery_drivers;
begin
  select * into l from delivery_legs where id = p_leg for update;
  select * into d from delivery_drivers where id = l.driver_id;
  if l.id is null or l.status <> 'at_dropoff' or d.user_id is distinct from p_user then raise exception 'tramo: el código lo escribe el repartidor del tramo, en la entrega'; end if;
  select * into c from delivery_leg_codes where leg_id = p_leg for update;
  if c.locked_at is not null then return 'bloqueado'; end if;
  if c.verified_at is not null then return 'ok'; end if;
  if coalesce(p_code, '') = c.code then
    update delivery_leg_codes set verified_at = now() where leg_id = p_leg;
    insert into delivery_leg_proofs (leg_id, operation_id, city_id, kind, driver_id, actor_id) values (l.id, l.operation_id, l.city_id, 'codigo', l.driver_id, p_user);
    return 'ok';
  end if;
  update delivery_leg_codes set attempts = attempts + 1, locked_at = case when attempts + 1 >= 5 then now() end where leg_id = p_leg;
  return case when c.attempts + 1 >= 5 then 'bloqueado' else 'mal' end;
end $$;

commit;
