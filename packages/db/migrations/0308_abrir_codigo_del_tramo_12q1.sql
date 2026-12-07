-- 0308 · Encargo 9w-12q1. Solo expande; nada se borra (estados).
-- Auditoría del triángulo de 9w, hueco 1 «El código del tramo bloqueado, sin salida»: el código de entrega (delivery_leg_codes) se bloquea al quinto
-- equivocado y el trigger de 0270 dice «lo abre soporte», pero no había función ni botón que lo abriera. Ahora:
--   (1) delivery_leg_code_opens: cada apertura, una sola por tramo (leg_id único) y solo de inserción (sin update, delete ni truncate). Al insertar, la base
--       pone la hora (now(), la de la transacción) y exige que el código esté de verdad bloqueado y sin verificar, con esos intentos y ese bloqueo, y que
--       quien abre sea del equipo con «Transacciones › aprobar».
--   (2) tramo_codigo_abrir(tramo, quien, motivo): LA única vía que lo abre. La base decide: quien abre es del equipo, activo, con «Transacciones › aprobar»
--       (equipo_puede) y en las ciudades de su rol; no es la persona que pidió, ni la que lleva el tramo, ni de un negocio suyo (cuenta_que_queda y
--       es_su_negocio, como esSuPersona/esSuNegocio); motivo de 3 a 200 letras; candado del tramo y luego del código (el mismo orden que tramo_codigo: dos a la
--       vez no pasan); el tramo está en la entrega (at_dropoff: el único paso en que se escribe el código); el código está bloqueado y sin verificar; nunca se
--       abrió antes. Reinicia los intentos a 0 (el código no cambia), deja su renglón en delivery_leg_code_opens y en audit_entries en la misma transacción.
--   (3) El trigger de delivery_leg_codes deja reiniciar un código bloqueado SOLO si en esa misma transacción quedó su apertura (delivery_leg_code_opens con
--       esos intentos, ese bloqueo y la hora de la transacción): ni una bandera de sesión ni un UPDATE a mano lo abren.
--   (4) Aviso al repartidor (drv_codigo_abierto): ya puede escribirlo otra vez.
-- Si se vuelve a bloquear no se abre otra vez: el repartidor marca «Nadie recibe» y lo lleva de vuelta (la vuelta al origen de siempre).
-- compatible: una tabla, una función y un aviso nuevos y el trigger con una salida más; la app anterior sigue funcionando.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) Cada apertura: una sola vez por tramo, solo inserción.
create table if not exists delivery_leg_code_opens (
  id              bigint generated always as identity primary key,
  leg_id          bigint not null unique references delivery_legs (id),
  operation_id    bigint not null references shipments (operation_id),
  city_id         text not null references cities (id),
  opened_by       uuid not null references users (id),
  reason          text not null check (char_length(reason) between 3 and 200),
  attempts_before integer not null check (attempts_before between 1 and 5),
  locked_at       timestamptz not null,
  at              timestamptz not null default now()
);
create index if not exists delivery_leg_code_opens_ciudad on delivery_leg_code_opens (city_id, at desc);
drop trigger if exists delivery_leg_code_opens_inmutable on delivery_leg_code_opens;
create trigger delivery_leg_code_opens_inmutable before update or delete on delivery_leg_code_opens for each row execute function envio_solo_insercion();
drop trigger if exists delivery_leg_code_opens_sin_truncate on delivery_leg_code_opens;
create trigger delivery_leg_code_opens_sin_truncate before truncate on delivery_leg_code_opens for each statement execute function envio_solo_insercion();
create or replace function delivery_leg_code_opens_al_insertar() returns trigger language plpgsql as $$
begin
  new.at := now();
  if not exists (select 1 from delivery_leg_codes c where c.leg_id = new.leg_id and c.operation_id = new.operation_id and c.city_id = new.city_id
                   and c.locked_at = new.locked_at and c.attempts = new.attempts_before and c.verified_at is null) then
    raise exception 'delivery_leg_code_opens: solo se abre un código bloqueado y sin verificar';
  end if;
  if not equipo_puede(new.opened_by, 'tx', 'aprobar') then raise exception 'delivery_leg_code_opens: lo abre el equipo con «Transacciones › aprobar»'; end if;
  return new;
end $$;
drop trigger if exists delivery_leg_code_opens_al_insertar on delivery_leg_code_opens;
create trigger delivery_leg_code_opens_al_insertar before insert on delivery_leg_code_opens for each row execute function delivery_leg_code_opens_al_insertar();

-- (3) El trigger del código: igual que 0270, más UNA salida: reiniciar a 0 un código bloqueado con su apertura de esta misma transacción.
create or replace function delivery_leg_codes_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'delivery_leg_codes: nada se borra'; end if;
  if (new.leg_id, new.operation_id, new.city_id, new.code, new.created_at) is distinct from (old.leg_id, old.operation_id, old.city_id, old.code, old.created_at) then
    raise exception 'delivery_leg_codes: el código no cambia';
  end if;
  if old.locked_at is not null and old.verified_at is null and new.attempts = 0 and new.locked_at is null and new.verified_at is null
     and exists (select 1 from delivery_leg_code_opens o where o.leg_id = old.leg_id and o.at = now() and o.attempts_before = old.attempts and o.locked_at = old.locked_at) then
    return new;
  end if;
  if old.locked_at is not null and (new.locked_at is distinct from old.locked_at or new.verified_at is distinct from old.verified_at or new.attempts <> old.attempts) then
    raise exception 'delivery_leg_codes: bloqueado (lo abre el equipo con tramo_codigo_abrir)';
  end if;
  if new.attempts < old.attempts or new.attempts > old.attempts + 1 then raise exception 'delivery_leg_codes: los intentos solo suben de uno en uno'; end if;
  if old.verified_at is not null and new.verified_at is distinct from old.verified_at then raise exception 'delivery_leg_codes: ya se verificó'; end if;
  return new;
end $$;

-- (2) Abrir el código bloqueado. Devuelve el número del envío y la persona del repartidor (para su aviso); si no se puede, falla con un mensaje claro.
create or replace function tramo_codigo_abrir(p_leg bigint, p_actor uuid, p_reason text) returns jsonb language plpgsql as $$
declare l delivery_legs; c delivery_leg_codes; s shipments; drv uuid; num text; ciudades text[];
  m text := regexp_replace(btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]', ' ', 'g')), '\s+', ' ', 'g');
begin
  if char_length(m) < 3 or char_length(m) > 200 then raise exception 'tramo_codigo_abrir: el motivo va de 3 a 200 letras'; end if;
  select x.cities into ciudades from staff_members x where x.user_id = p_actor and x.status = 'active';
  if not found or not equipo_puede(p_actor, 'tx', 'aprobar') then raise exception 'tramo_codigo_abrir: lo abre el equipo con «Transacciones › aprobar»'; end if;
  select * into l from delivery_legs where id = p_leg for update;
  if l.id is null or (cardinality(coalesce(ciudades, '{}')) > 0 and not l.city_id = any(ciudades)) then raise exception 'tramo_codigo_abrir: ese tramo no existe'; end if;
  select * into s from shipments where operation_id = l.operation_id;
  select d.user_id into drv from delivery_drivers d where d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent');
  if cuenta_que_queda(p_actor) = any (array(select cuenta_que_queda(x) from unnest(array[s.requested_by, drv]) x where x is not null))
     or (s.business_id is not null and es_su_negocio(p_actor, array[s.business_id])) then
    raise exception 'tramo_codigo_abrir: en ese viaje está tu cuenta o tu negocio: lo decide otra persona';
  end if;
  if l.status <> 'at_dropoff' then raise exception 'tramo_codigo_abrir: ese tramo no está en la entrega'; end if;
  select * into c from delivery_leg_codes where leg_id = p_leg for update;
  if c.leg_id is null or c.locked_at is null or c.verified_at is not null then raise exception 'tramo_codigo_abrir: ese código no está bloqueado'; end if;
  if exists (select 1 from delivery_leg_code_opens o where o.leg_id = p_leg) then raise exception 'tramo_codigo_abrir: ese código ya se abrió una vez'; end if;
  select o.number into num from operations o where o.id = l.operation_id;
  insert into delivery_leg_code_opens (leg_id, operation_id, city_id, opened_by, reason, attempts_before, locked_at) values (l.id, l.operation_id, l.city_id, p_actor, m, c.attempts, c.locked_at);
  update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = p_leg;
  insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason)
    values ('staff', p_actor::text, 'reparto.codigo.abrir', 'delivery_leg', p_leg::text, l.city_id,
            jsonb_build_object('intentos', c.attempts, 'bloqueado', true, 'bloqueado_en', c.locked_at, 'envio', num), jsonb_build_object('intentos', 0, 'bloqueado', false), m);
  return jsonb_build_object('numero', num, 'repartidor', drv::text, 'ciudad', l.city_id);
end $$;

-- (4) El aviso al repartidor.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_codigo_abierto', 'tx', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Ya puedes escribir el código","en":"You can enter the code again"}',
    '{"es":"El equipo abrió el código del envío {num}. Pídeselo otra vez a quien recibe y escríbelo en la puerta.","en":"The team opened the code for delivery {num}. Ask the recipient for it again and enter it at the door."}')
on conflict (key) do nothing;

commit;
