-- 0289 · Encargo 9w-12h2 (cierre de 9w-12; revisión de seguridad del Mandao, M1, M3 y M4). Solo expande; nada se borra (estados).
-- (1) M1 · El SMS con el link de la otra persona tiene tope por persona y por número (antes: 5 por Mandao y nada más; una cuenta con muchos Mandaos
--     «la pone la otra persona» mandaba SMS sin fin, con el nombre que quisiera, desde el número de To'Latino). La base lo impone al nacer el link de
--     la otra persona de un Mandao (shipment_links_cupo; cada SMS sale con un link nuevo: lib/mandao-cliente.ts › mandarLink): candado por quien lo
--     pide y por el número (su huella), y cuenta los links de las últimas 24 horas de esa persona y los de ese número en 24 horas y en 7 días, con los
--     topes de Configuración › Repartidor (mandao_sms_persona_dia, mandao_sms_destino_dia, mandao_sms_destino_semana). mandao_link_cupo dice si cabe
--     uno más (la app lo pregunta antes de crear el Mandao; el trigger lo vuelve a preguntar con los candados tomados). Sus índices.
-- (2) M3 · La hora que escoge la otra persona por el link no va más allá de 6 días desde que se pidió el Mandao (la retención de la tarjeta dura unos
--     7: si el «Recogí» llegara después, el cobro ya no existiría). Es el mismo tope de quien pide (PROGRAMA_DIAS de lib/mandao-cliente.ts).
--     shipments_ventana_tope, al lado de shipments_antes (0270, sin tocar).
-- (3) M4 · «La dirección la pone la otra persona»: el precio sale después, y se cobra sin la persona en la app. Al pedir ve «hasta $X» (el precio a la
--     distancia máxima de la ciudad, con todos los recargos) y ese tope queda en mandao_orders.cap_cents; lo que se retiene nunca pasa de ahí
--     (lib/mandao-cliente.ts › cobrarYAbrir; el link no acepta una dirección que lo pase: reparto-envios.ts › actuarLink). mandao_orders_antes: lo
--     de 0282 igual y el tope tampoco se edita.
-- compatible: la columna es nueva y nula (la app anterior no la escribe ni la lee); los topes de links son más altos que lo que una persona usa (la
-- app anterior ya tenía 5 por Mandao al día y su error sale como «no pudimos mandar el mensaje»); la ventana de la app anterior ya llegaba solo hasta
-- 6 días para quien pide y 3 días en el link; las claves de configuración y los índices son nuevos.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ (1) El tope de los SMS del link ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('mandao_sms_persona_dia', 1, 50, 10, '{"es":"links al día","en":"links per day"}', 'repartidor', '{"es":"Mandao · links por SMS de una persona al día","en":"Mandao · SMS links per person per day"}',
    '{"es":"Cuántos links para la otra persona (cada uno es un SMS pagado) puede mandar una persona en 24 horas, sumando sus Mandaos y «Reenviar link». Contra el abuso y el gasto.","en":"How many links for the other person (each one is a paid SMS) one person can send in 24 hours, across their Mandaos and «Resend link». Against abuse and spending."}',
    true, null, null, 1060),
  ('mandao_sms_destino_dia', 1, 10, 3, '{"es":"links al día","en":"links per day"}', 'repartidor', '{"es":"Mandao · links por SMS a un mismo número al día","en":"Mandao · SMS links to the same number per day"}',
    '{"es":"Cuántos links de Mandao recibe un mismo teléfono en 24 horas, de quien sea.","en":"How many Mandao links the same phone receives in 24 hours, from anyone."}',
    true, null, null, 1061),
  ('mandao_sms_destino_semana', 1, 30, 7, '{"es":"links a la semana","en":"links per week"}', 'repartidor', '{"es":"Mandao · links por SMS a un mismo número a la semana","en":"Mandao · SMS links to the same number per week"}',
    '{"es":"Cuántos links de Mandao recibe un mismo teléfono en 7 días, de quien sea.","en":"How many Mandao links the same phone receives in 7 days, from anyone."}',
    true, null, null, 1062)
on conflict (key) do nothing;

create index if not exists shipment_links_quien on shipment_links (created_by, created_at desc) where role = 'counterpart';
create index if not exists shipment_parties_telefono on shipment_parties (phone_hash) where phone_hash is not null;

-- ¿Cabe un link más de esta persona a este número? null = sí; si no, cuál tope se llenó ('persona', 'destino_dia' o 'destino_semana'). Con p_candado,
-- primero toma los candados (la persona y después el número: siempre en ese orden) hasta el fin de la transacción: dos links a la vez nunca ven la misma
-- cuenta. Cuenta los links de la otra persona de un Mandao (cada uno salió con su SMS).
-- Por índice: los de la persona por shipment_links_quien; los del número, de sus partes (shipment_parties_telefono) a los links de SU operación
-- (shipment_links_operacion, 0270: por eso el join lleva operation_id; solo con party_id recorrería todos los links).
create or replace function mandao_link_cupo(p_user uuid, p_hash text, p_candado boolean default false) returns text language plpgsql as $$
declare n_persona integer; n_dia integer; n_semana integer;
begin
  if p_candado then
    perform pg_advisory_xact_lock(hashtextextended('mdo-link-u:' || p_user::text, 0));
    if p_hash is not null then perform pg_advisory_xact_lock(hashtextextended('mdo-link-t:' || p_hash, 0)); end if;
  end if;
  select count(*) into n_persona from shipment_links k join shipments s on s.operation_id = k.operation_id
   where k.created_by = p_user and k.role = 'counterpart' and k.created_at > now() - interval '24 hours' and s.service = 'mandao';
  if n_persona >= cfg_int('mandao_sms_persona_dia') then return 'persona'; end if;
  if p_hash is null then return null; end if;
  select count(*) filter (where k.created_at > now() - interval '24 hours'), count(*) into n_dia, n_semana
    from shipment_parties p join shipment_links k on k.operation_id = p.operation_id and k.party_id = p.id join shipments s on s.operation_id = k.operation_id
   where p.phone_hash = p_hash and k.role = 'counterpart' and k.created_at > now() - interval '7 days' and s.service = 'mandao';
  if n_dia >= cfg_int('mandao_sms_destino_dia') then return 'destino_dia'; end if;
  if n_semana >= cfg_int('mandao_sms_destino_semana') then return 'destino_semana'; end if;
  return null;
end $$;

-- La base lo impone: el link de la otra persona de un Mandao no nace con un tope lleno (con los candados de mandao_link_cupo).
create or replace function shipment_links_cupo() returns trigger language plpgsql as $$
declare s shipments; h text; t text;
begin
  if new.role <> 'counterpart' then return new; end if;
  select * into s from shipments where operation_id = new.operation_id;
  if s.service is distinct from 'mandao' then return new; end if;
  if new.created_by is null or new.created_by <> s.requested_by then raise exception 'mandao: el link de la otra persona lo manda quien pidió el Mandao'; end if;
  select phone_hash into h from shipment_parties where id = new.party_id;
  t := mandao_link_cupo(new.created_by, h, true);
  if t is not null then raise exception 'mandao: tope de links (%)', t; end if;
  return new;
end $$;
drop trigger if exists shipment_links_cupo on shipment_links;
create trigger shipment_links_cupo before insert on shipment_links for each row execute function shipment_links_cupo();

-- ════════════════════ (2) La hora de la otra persona, con tope hacia adelante ════════════════════
create or replace function shipments_ventana_tope() returns trigger language plpgsql as $$
begin
  if new.service <> 'mandao' or new.window_start is null then return new; end if;
  if tg_op = 'UPDATE' and new.window_start is not distinct from old.window_start then return new; end if;
  -- Desde que se pidió (la retención nace al pedir, o después, nunca antes): la ventana empieza dentro de 6 días.
  if new.window_start > (case when tg_op = 'INSERT' then now() else old.created_at end) + interval '6 days' then
    raise exception 'envio: la ventana va hasta 6 días';
  end if;
  return new;
end $$;
drop trigger if exists shipments_ventana_tope on shipments;
create trigger shipments_ventana_tope before insert or update of window_start on shipments for each row execute function shipments_ventana_tope();

-- ════════════════════ (3) El tope que vio quien pide («hasta $X») ════════════════════
alter table mandao_orders add column if not exists cap_cents integer;
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'mandao_orders_tope') then
    alter table mandao_orders add constraint mandao_orders_tope check (cap_cents is null or cap_cents between 1 and 1000000);
  end if;
end $c$;

-- El tope de UN tramo de Mandao en la tarifa vigente de la ciudad: el precio a la distancia máxima, con la hora pico, la zona más cara, el mal tiempo y
-- 6 minutos por milla (la misma cuenta de la cotización: cotizacion_calcular, 0268). null = la ciudad no tiene tarifa.
create or replace function mandao_tope_tramo(p_city text) returns integer language sql stable as $$
  select ((cotizacion_calcular(r, r.max_miles, ceil(r.max_miles * 6)::integer, true,
            (select max(z.extra_cents) from delivery_rate_zones z where z.rate_id = r.id)::integer, true, 0) ->> 'total')::integer + r.mandao_fee_cents)
    from reparto_tarifa_vigente(p_city) r where r.id is not null
$$;

create or replace function mandao_orders_antes() returns trigger language plpgsql as $$
declare s shipments; l delivery_legs;
begin
  if tg_op = 'DELETE' then raise exception 'mandao_orders: nada se borra'; end if;
  if tg_op = 'INSERT' then
    select * into s from shipments where operation_id = new.operation_id;
    if s.operation_id is null or s.service <> 'mandao' or s.requested_by <> new.user_id then raise exception 'mandao: el pago es de un Mandao de quien lo pide'; end if;
    -- 0289 · El tope que vio quien pide es solo de «la dirección la pone la otra persona».
    if new.cap_cents is not null and s.address_by <> 'counterpart' then raise exception 'mandao: el tope es de la dirección que pone la otra persona'; end if;
    new.city_id := s.city_id; new.created_at := now();
    new.stars := null; new.note := null; new.rated_leg_id := null; new.rated_driver := null; new.rated_at := null;
    return new;
  end if;
  -- La purga de una cuenta borrada (tl.purga = 'si'; mapa de datos: mandao_orders.user_id → seudonimizar, set note = null y driver_note = null) solo
  -- vacía las dos notas.
  if coalesce(current_setting('tl.purga', true), '') = 'si' and new.note is null and new.driver_note is null
     and (new.operation_id, new.city_id, new.user_id, new.pm, new.customer, new.tip_cents, new.seen_cents, new.cap_cents, new.stars, new.rated_leg_id, new.rated_driver, new.rated_at, new.created_at)
         is not distinct from (old.operation_id, old.city_id, old.user_id, old.pm, old.customer, old.tip_cents, old.seen_cents, old.cap_cents, old.stars, old.rated_leg_id, old.rated_driver, old.rated_at, old.created_at) then
    return new;
  end if;
  -- Lo pagado, el tope y la nota para el repartidor no cambian. Solo la calificación, UNA vez.
  if (new.operation_id, new.city_id, new.user_id, new.pm, new.customer, new.tip_cents, new.seen_cents, new.cap_cents, new.driver_note, new.created_at)
     is distinct from (old.operation_id, old.city_id, old.user_id, old.pm, old.customer, old.tip_cents, old.seen_cents, old.cap_cents, old.driver_note, old.created_at) then
    raise exception 'mandao_orders: lo pagado no se edita';
  end if;
  if old.stars is not null then raise exception 'mandao: ya calificaste este Mandao'; end if;
  if new.stars is null then return new; end if;
  -- El tramo calificado: el último entregado del Mandao, y su repartidor.
  select * into l from delivery_legs x where x.operation_id = new.operation_id and x.status = 'delivered' order by x.seq desc limit 1;
  if l.id is null then raise exception 'mandao: se califica un Mandao entregado'; end if;
  if (select status from operations where id = new.operation_id) <> 'done' then raise exception 'mandao: se califica cuando termina'; end if;
  new.rated_leg_id := l.id;
  new.rated_driver := (select d.user_id from delivery_drivers d where d.id = l.driver_id);
  new.rated_at := now();
  return new;
end $$;

commit;
