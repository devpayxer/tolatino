-- 0292 · Encargo 9w-12i3 (cierre del reparto: seguridad de links, llamadas y saldos; revisión de seguridad 9w-12, B2 y B9). Solo expande; nada se borra.
-- (1) B2 · «Compartir» (el link que solo sigue un envío, role 'follow') tenía una fila de shipment_links por toque, sin tope. Ahora hay tope por envío
--     en 24 horas (Configuración › Repartidor, envio_compartir_dia): la base lo impone al nacer el link (shipment_links_seguir_cupo, con un candado
--     por envío: dos toques a la vez no lo pasan) y lib/reparto-envios.ts › nuevoLink lo dice en palabras. No se reusa el token: un link se ata al
--     primer dispositivo que lo abre, así que el mismo link compartido a dos personas solo le abriría a una (y para reusarlo habría que guardar el token).
-- (2) B9 · Una sola persona del equipo subía saldos de repartidores sin tope (ajustes positivos de hasta $1,000 cada uno, los que quisiera). Ahora cada
--     persona tiene un tope de ajustes positivos en 24 horas (Configuración › Repartidor, reparto_ajuste_dia_cents). Lo que lo pasa no entra al libro:
--     queda como pedido (driver_adjust_requests) y lo aprueba OTRA persona del equipo (la base exige decided_by <> requested_by); al aprobarlo entra al
--     libro con la llave aprobado:<pedido>. La base lo impone en el libro (driver_ledger_ajuste_tope, con un candado por persona del equipo: dos
--     ajustes a la vez no pasan el tope) aunque alguien se salte lib/repartidor-dinero.ts › asientoDelEquipo.
-- (3) B3 · Del negocio llama solo quien tiene en su panel «Hoy» (ord) o «Entrega» (dlv), o es su dueño (llamada_quien_es).
-- compatible: la app anterior no crea links «follow» de más de 10 al día por envío en uso normal (su error sale como «no se pudo»); sus ajustes de hasta
-- el tope siguen igual (el tope de fábrica es más alto que lo que se usa en una jornada) y la tabla y las claves son nuevas.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ (1) El tope de «Compartir» ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('envio_compartir_dia', 1, 30, 10, '{"es":"links al día","en":"links per day"}', 'repartidor', '{"es":"Envíos y Mandao · links de «Compartir» por envío al día","en":"Deliveries and Mandao · «Share» links per delivery per day"}',
    '{"es":"Cuántos links para seguir un mismo envío o Mandao se pueden crear en 24 horas con «Compartir». Cada link abre en un solo teléfono.","en":"How many links to follow the same delivery or Mandao can be created in 24 hours with «Share». Each link opens on one phone only."}',
    true, null, null, 1063)
on conflict (key) do nothing;

create index if not exists shipment_links_seguir on shipment_links (operation_id, created_at desc) where role = 'follow';

create or replace function shipment_links_seguir_cupo() returns trigger language plpgsql as $$
declare n integer;
begin
  if new.role <> 'follow' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('envio-seguir:' || new.operation_id::text, 0));
  select count(*) into n from shipment_links where operation_id = new.operation_id and role = 'follow' and created_at > now() - interval '24 hours';
  if n >= cfg_int('envio_compartir_dia') then raise exception 'envio: tope de links para seguir'; end if;
  return new;
end $$;
drop trigger if exists shipment_links_seguir_cupo on shipment_links;
create trigger shipment_links_seguir_cupo before insert on shipment_links for each row execute function shipment_links_seguir_cupo();

-- ════════════════════ (2) El tope de los ajustes del equipo y la segunda firma ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('reparto_ajuste_dia_cents', 0, 500000, 20000, '{"es":"centavos","en":"cents"}', 'repartidor', '{"es":"Ajustes al saldo · tope por persona del equipo al día","en":"Balance adjustments · cap per team member per day"}',
    '{"es":"Cuánto puede sumar una misma persona del equipo a saldos de repartidores en 24 horas con ajustes positivos. Lo que pase de aquí lo aprueba otra persona del equipo. 0 = todo ajuste positivo pide la aprobación de otra persona.","en":"How much one team member can add to driver balances in 24 hours with positive adjustments. Anything above this is approved by another team member. 0 = every positive adjustment needs another person''s approval."}',
    true, null, null, 1064)
on conflict (key) do nothing;

create table if not exists driver_adjust_requests (
  id              bigint generated always as identity primary key,
  user_id         uuid not null references users (id),                -- el repartidor
  city_id         text not null references cities (id),
  amount_cents    integer not null check (amount_cents > 0 and amount_cents <= 100000),
  note            text not null check (char_length(btrim(note)) between 3 and 300),
  idempotency_key text not null unique check (char_length(idempotency_key) between 3 and 200),
  requested_by    uuid not null references users (id),
  status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by      uuid references users (id),
  decided_at      timestamptz,
  decision_note   text check (decision_note is null or char_length(btrim(decision_note)) between 3 and 300),
  ledger_id       bigint references driver_ledger (id),
  created_at      timestamptz not null default now(),
  constraint driver_adjust_requests_decidido check ((status = 'pending') = (decided_by is null and decided_at is null and decision_note is null)),
  constraint driver_adjust_requests_otra_persona check (decided_by is null or decided_by <> requested_by),
  constraint driver_adjust_requests_libro check (ledger_id is null or status = 'approved')
);
create index if not exists driver_adjust_requests_persona on driver_adjust_requests (user_id, created_at desc) where status = 'pending';
create index if not exists driver_ledger_ajustes_equipo on driver_ledger (created_by, created_at desc) where kind = 'adjustment' and amount_cents > 0;

-- Un pedido no se edita: solo pasa de «pendiente» a aprobado o rechazado, una vez, por otra persona; el asiento se ata después en la misma transacción.
create or replace function driver_adjust_requests_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pending' then raise exception 'ajuste: un pedido nace pendiente'; end if;
    new.created_at := now();
    return new;
  end if;
  if (new.id, new.user_id, new.city_id, new.amount_cents, new.note, new.idempotency_key, new.requested_by, new.created_at)
     is distinct from (old.id, old.user_id, old.city_id, old.amount_cents, old.note, old.idempotency_key, old.requested_by, old.created_at) then
    raise exception 'ajuste: el pedido no se edita';
  end if;
  if old.status <> 'pending' then
    -- Ya decidido: solo se ata el asiento (una vez) a un pedido aprobado.
    if new.status is distinct from old.status or new.decided_by is distinct from old.decided_by or new.decided_at is distinct from old.decided_at
       or new.decision_note is distinct from old.decision_note or old.ledger_id is not null or old.status <> 'approved' then
      raise exception 'ajuste: el pedido ya se decidió';
    end if;
    return new;
  end if;
  if new.status = 'pending' then raise exception 'ajuste: el pedido no se edita'; end if;
  if new.decided_by is null or new.decided_by = old.requested_by then raise exception 'ajuste: lo aprueba otra persona del equipo'; end if;
  if new.ledger_id is not null then raise exception 'ajuste: el asiento se ata después de decidir'; end if;
  new.decided_at := now();
  return new;
end $$;
drop trigger if exists driver_adjust_requests_antes on driver_adjust_requests;
create trigger driver_adjust_requests_antes before insert or update on driver_adjust_requests for each row execute function driver_adjust_requests_antes();
create or replace function driver_adjust_requests_no_se_borra() returns trigger language plpgsql as $$
begin raise exception 'ajuste: nada se borra'; end $$;
drop trigger if exists driver_adjust_requests_no_se_borra on driver_adjust_requests;
create trigger driver_adjust_requests_no_se_borra before delete on driver_adjust_requests for each row execute function driver_adjust_requests_no_se_borra();

-- Lo que una persona del equipo ya sumó en 24 horas con ajustes positivos propios (los aprobados por otra persona no cuentan): lo leen el libro y
-- lib/repartidor-dinero.ts › asientoDelEquipo (el servidor no suma el libro: guardián saldoEsElLibro).
create or replace function ajuste_equipo_usado(p_staff uuid) returns bigint language sql stable as $$
  select coalesce(sum(amount_cents), 0)::bigint from driver_ledger
   where created_by = p_staff and kind = 'adjustment' and amount_cents > 0 and created_at > now() - interval '24 hours' and idempotency_key not like 'aprobado:%'
$$;

-- El libro: un ajuste positivo de una persona del equipo entra solo dentro de su tope de 24 horas (con el candado de esa persona); uno aprobado
-- (llave aprobado:<pedido>) entra solo si el pedido está aprobado por OTRA persona, es de ese repartidor y de ese monto, y lo escribe quien lo aprobó.
create or replace function driver_ledger_ajuste_tope() returns trigger language plpgsql as $$
declare usado bigint; r driver_adjust_requests;
begin
  if new.kind <> 'adjustment' or new.amount_cents <= 0 then return new; end if;
  if new.idempotency_key like 'aprobado:%' then
    select * into r from driver_adjust_requests where id = nullif(substring(new.idempotency_key from '^aprobado:([0-9]{1,18})$'), '')::bigint for update;
    if r.id is null or r.status <> 'approved' or r.ledger_id is not null or r.user_id <> new.user_id or r.amount_cents <> new.amount_cents
       or r.decided_by is distinct from new.created_by or r.decided_by = r.requested_by then
      raise exception 'ajuste: sin la aprobación de otra persona del equipo';
    end if;
    return new;
  end if;
  if new.created_by is null then return new; end if;   -- driver_ledger_de_persona ya lo rechaza
  perform pg_advisory_xact_lock(hashtextextended('ajuste-equipo:' || new.created_by::text, 0));
  -- Revisión (5 dic) · Un reintento con la MISMA llave no es otro ajuste (el insert no hará nada: on conflict; o lo para la llave única): no cuenta
  -- otra vez. Antes, repetir un ajuste ya anotado con el tope casi lleno salía como «pasa el tope» y la persona lo volvía a pedir (un pedido duplicado).
  if exists (select 1 from driver_ledger where idempotency_key = new.idempotency_key) then return new; end if;
  usado := ajuste_equipo_usado(new.created_by);
  if usado + new.amount_cents > cfg_int('reparto_ajuste_dia_cents') then raise exception 'ajuste: pasa el tope del día'; end if;
  return new;
end $$;
drop trigger if exists driver_ledger_ajuste_tope on driver_ledger;
create trigger driver_ledger_ajuste_tope before insert on driver_ledger for each row execute function driver_ledger_ajuste_tope();

-- ════════════════════ (3) B3 · Del negocio llama quien lleva su panel de pedidos o de entrega ════════════════════
-- llamada_quien_es (0273) con UN cambio: del negocio, solo su dueño o quien tiene en su panel «Hoy» (ord) o «Entrega» (dlv) — la regla de accesoPanel
-- que lib/llamada.ts y /api/llamada ya piden. Antes bastaba ser miembro activo. La miran llamada_intentar y, otra vez, llamada_tomar (un intento vivo de
-- alguien a quien le quitan esas partes ya no se puentea).
create or replace function llamada_quien_es(p_leg bigint, p_de text, p_user uuid, p_hash text) returns boolean language sql stable as $$
  select coalesce((select case p_de
      when 'driver' then p_user is not null and d.user_id is not distinct from p_user
      when 'requester' then p_user is not null and s.requested_by is not distinct from p_user
      when 'business' then p_user is not null and exists (select 1 from business_members m where m.business_id = s.business_id and m.user_id = p_user and m.status = 'active' and m.panel_off_at is null
                                                   and (m.kind = 'owner' or m.panel_access && array['all', 'ord', 'dlv']::text[]))
      when 'counterpart' then p_hash is not null and exists (select 1 from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = p_de and p.phone_hash = p_hash)
      when 'origin' then p_hash is not null and exists (select 1 from shipment_parties p where p.id in (l.pickup_party_id, l.dropoff_party_id) and p.role = p_de and p.phone_hash = p_hash)
      else false end
    from delivery_legs l join shipments s on s.operation_id = l.operation_id left join delivery_drivers d on d.id = l.driver_id where l.id = p_leg), false)
$$;

commit;
