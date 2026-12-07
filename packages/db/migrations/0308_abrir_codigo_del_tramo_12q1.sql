-- 0308 · Encargo 9w-12q1. Solo expande; nada se borra (estados).
-- Auditoría del triángulo de 9w, hueco 1 «El código del tramo bloqueado, sin salida»: el código de entrega (delivery_leg_codes) se bloquea al quinto
-- equivocado y el trigger de 0270 dice «lo abre soporte», pero no había función ni botón que lo abriera. Ahora:
--   (1) tramo_codigo_apertura_valida(tramo, quien, motivo): LA regla, una sola, que deciden la función y la tabla (no divergen). Quien abre es del equipo,
--       activo, con «Transacciones › aprobar» (equipo_puede) y en las ciudades de su rol; no es la persona que pidió, ni la que lleva el tramo, ni de un
--       negocio suyo (cuenta_que_queda y es_su_negocio, como esSuPersona/esSuNegocio); motivo de 3 a 200 letras (limpio); candado del tramo y luego del
--       código (el orden de tramo_codigo: dos a la vez no pasan); el tramo en la entrega (at_dropoff, el único paso en que se escribe el código); el código
--       bloqueado y sin verificar; nunca abierto antes. Devuelve el motivo limpio.
--   (2) delivery_leg_code_opens: cada apertura, una por tramo (leg_id único) y solo de inserción. Al insertar —por la función o a mano— la tabla vuelve a
--       llamar a la regla (1) con su quien y su motivo, exige el motivo ya limpio, que el código y la operación sean los del tramo con esos intentos y ese
--       bloqueo, y pone la hora (now()). Después de insertar, la auditoría (audit_entries) la escribe la tabla: toda apertura queda auditada, venga de donde venga.
--   (3) tramo_codigo_abrir(tramo, quien, motivo): la vía de la app. Llama a la regla, deja la apertura y reinicia los intentos a 0 (el código no cambia).
--   (4) El trigger de delivery_leg_codes deja reiniciar un código bloqueado SOLO si en esa misma transacción quedó su apertura (con esos intentos, ese
--       bloqueo y la hora de la transacción): ni una bandera de sesión ni un UPDATE a mano lo abren, y la apertura ya pasó la regla entera.
--   (5) Aviso al repartidor (drv_codigo_abierto): ya puede escribirlo otra vez.
-- Este repo no usa grants por rol (la app escribe con el dueño de las tablas): por eso la regla vive en el trigger de la tabla, no en un revoke.
-- Si se vuelve a bloquear no se abre otra vez: el repartidor marca «Nadie recibe» y lo lleva de vuelta (la vuelta al origen de siempre).
-- compatible: una tabla, una función y un aviso nuevos y el trigger con una salida más; la app anterior sigue funcionando.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (2) Cada apertura: una sola vez por tramo, solo inserción.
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
-- (1) La regla de la apertura: la llaman tramo_codigo_abrir y el trigger de la tabla.
create or replace function tramo_codigo_apertura_valida(p_leg bigint, p_actor uuid, p_reason text) returns text language plpgsql as $$
declare l delivery_legs; c delivery_leg_codes; s shipments; drv uuid; ciudades text[];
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
  return m;
end $$;

-- (2) La tabla vuelve a exigir la regla entera al insertar, y audita después.
create or replace function delivery_leg_code_opens_al_insertar() returns trigger language plpgsql as $$
begin
  if new.reason is distinct from tramo_codigo_apertura_valida(new.leg_id, new.opened_by, new.reason) then
    raise exception 'delivery_leg_code_opens: el motivo va limpio (sin espacios de más)';
  end if;
  new.at := now();
  if not exists (select 1 from delivery_leg_codes c where c.leg_id = new.leg_id and c.operation_id = new.operation_id and c.city_id = new.city_id
                   and c.locked_at = new.locked_at and c.attempts = new.attempts_before and c.verified_at is null) then
    raise exception 'delivery_leg_code_opens: solo se abre un código bloqueado y sin verificar';
  end if;
  return new;
end $$;
drop trigger if exists delivery_leg_code_opens_al_insertar on delivery_leg_code_opens;
create trigger delivery_leg_code_opens_al_insertar before insert on delivery_leg_code_opens for each row execute function delivery_leg_code_opens_al_insertar();
create or replace function delivery_leg_code_opens_auditar() returns trigger language plpgsql as $$
begin
  insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason)
    values ('staff', new.opened_by::text, 'reparto.codigo.abrir', 'delivery_leg', new.leg_id::text, new.city_id,
            jsonb_build_object('intentos', new.attempts_before, 'bloqueado', true, 'bloqueado_en', new.locked_at, 'envio', (select o.number from operations o where o.id = new.operation_id)),
            jsonb_build_object('intentos', 0, 'bloqueado', false), new.reason);
  return null;
end $$;
drop trigger if exists delivery_leg_code_opens_auditar on delivery_leg_code_opens;
create trigger delivery_leg_code_opens_auditar after insert on delivery_leg_code_opens for each row execute function delivery_leg_code_opens_auditar();

-- (4) El trigger del código: igual que 0270, más UNA salida: reiniciar a 0 un código bloqueado con su apertura de esta misma transacción.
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

-- (4b) El código del repartidor, igual que 0270 salvo la hora del bloqueo: clock_timestamp(), no now(). Así cada bloqueo tiene su hora propia aunque
--      pase en la misma transacción que una apertura anterior, y una apertura (que guarda la hora del bloqueo que abrió) sirve para ESE bloqueo y no otro.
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
  update delivery_leg_codes set attempts = attempts + 1, locked_at = case when attempts + 1 >= 5 then clock_timestamp() end where leg_id = p_leg;
  return case when c.attempts + 1 >= 5 then 'bloqueado' else 'mal' end;
end $$;

-- (3) Abrir el código bloqueado. Devuelve el número del envío y la persona del repartidor (para su aviso); si no se puede, falla con un mensaje claro.
create or replace function tramo_codigo_abrir(p_leg bigint, p_actor uuid, p_reason text) returns jsonb language plpgsql as $$
declare l delivery_legs; c delivery_leg_codes; drv uuid; num text; m text;
begin
  m := tramo_codigo_apertura_valida(p_leg, p_actor, p_reason);
  select * into l from delivery_legs where id = p_leg for update;
  select * into c from delivery_leg_codes where leg_id = p_leg for update;
  select d.user_id into drv from delivery_drivers d where d.id = l.driver_id and (d.business_id is not null or d.kind = 'independent');
  select o.number into num from operations o where o.id = l.operation_id;
  insert into delivery_leg_code_opens (leg_id, operation_id, city_id, opened_by, reason, attempts_before, locked_at) values (l.id, l.operation_id, l.city_id, p_actor, m, c.attempts, c.locked_at);
  update delivery_leg_codes set attempts = 0, locked_at = null where leg_id = p_leg;
  return jsonb_build_object('numero', num, 'repartidor', drv::text, 'ciudad', l.city_id);
end $$;

-- (5) El aviso al repartidor.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('drv_codigo_abierto', 'tx', null, false, 'nunca', true, false, 'delivery', null, '{"es":"Ya puedes escribir el código","en":"You can enter the code again"}',
    '{"es":"El equipo abrió el código del envío {num}. Pídeselo otra vez a quien recibe y escríbelo en la puerta.","en":"The team opened the code for delivery {num}. Ask the recipient for it again and enter it at the door."}')
on conflict (key) do nothing;

commit;
