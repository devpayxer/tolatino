-- 0295 · Encargo 9w-12j3 (cierre del reparto: el límite por conexión de los links y los ajustes al saldo que vencen). Solo expande; nada de una persona se borra.
-- (1) LAUNCH «Límite por IP para abrir y actuar sobre links de Envíos y Mandao (9w-12c)». Los links /envio/<token> no piden cuenta: además del tope por
--     link y por dispositivo, ahora hay un tope por CONEXIÓN (la IP) que la base cuenta en link_ip_counts:
--     · intentos fallidos (un token que no existe, vencido, revocado o de otro teléfono) en la última hora: con el tope lleno (Configuración › Repartidor,
--       link_ip_fallos_hora) esa conexión no abre ni actúa sobre ningún link hasta que baje;
--     · acciones (abrir, confirmar, llamar) por minuto (link_ip_acciones_min).
--     La IP es un dato personal: NUNCA se guarda en claro. Se guarda su huella con la llave del entorno (HMAC-SHA256: lib/cifrado.ts › huella; sin la llave
--     no se puede adivinar) y de IPv6 solo la red /64 (una casa o un teléfono cambian el resto). Sin cuenta ni teléfono al lado. Se purga sola a las 2 horas
--     (link_ip_purgar, en el barrido): la ventana más larga es de 1 hora. La IP real sale de nginx (X-Real-IP = CF-Connecting-IP solo si la conexión viene
--     de un rango publicado de Cloudflare: infra/pruebas/deploy.sh › origen_https), la misma que lee lib/cuenta.ts › ipCliente.
-- (2) LAUNCH «Los ajustes de saldo por aprobar no vencen (9w-12i3)». Un pedido de ajuste (0292) que nadie decide en reparto_ajuste_vence_dias días
--     (Configuración › Repartidor, 7 de fábrica) queda «vencido»: estado nuevo 'expired', nunca se aplica ni se aprueba después (la base lo impide aunque el
--     barrido todavía no haya pasado), nada se borra. Lo vence el barrido (ajustes_vencer) o, antes, quien intenta decidirlo.
-- compatible: la app anterior no lee link_ip_counts ni el estado 'expired' (su lista de pendientes filtra status = 'pending'); un pedido viejo que ella
-- intente aprobar ya no pasa (la base dice «el pedido venció» y la app anterior lo enseña con sus palabras de error).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ (1) El tope por conexión de los links ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('link_ip_fallos_hora', 5, 200, 30, '{"es":"intentos por hora","en":"tries per hour"}', 'repartidor', '{"es":"Links de Envíos y Mandao · intentos fallidos por conexión en una hora","en":"Delivery and Mandao links · failed tries per connection per hour"}',
    '{"es":"Cuántos links que no abren (no existen, vencieron, se quitaron o son de otro teléfono) puede intentar una misma conexión en una hora. Con el tope lleno, esa conexión no abre ningún link hasta que pase la hora. Solo se guarda una huella de la conexión, nunca la IP, y se borra a las 2 horas.","en":"How many links that do not open (they do not exist, expired, were removed or belong to another phone) one connection can try in an hour. Once the cap is reached, that connection opens no link until the hour passes. Only a fingerprint of the connection is kept, never the IP, and it is deleted after 2 hours."}',
    true, null, null, 1095),
  ('link_ip_acciones_min', 5, 120, 30, '{"es":"acciones por minuto","en":"actions per minute"}', 'repartidor', '{"es":"Links de Envíos y Mandao · acciones por conexión en un minuto","en":"Delivery and Mandao links · actions per connection per minute"}',
    '{"es":"Cuántas veces una misma conexión puede abrir, confirmar o llamar desde los links en un minuto. Varias personas pueden compartir una conexión (la de un trabajo o la del celular): no lo pongas muy bajo.","en":"How many times one connection can open, confirm or call from the links in a minute. Several people can share a connection (a workplace or a cell carrier): do not set it too low."}',
    true, null, null, 1096)
on conflict (key) do nothing;

-- Sin persona: la huella (HMAC con la llave del entorno) de la conexión, nunca la IP. UNLOGGED como rate_counters: un contador, no un registro.
create unlogged table if not exists link_ip_counts (
  ip_hash      text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  kind         text not null check (kind in ('accion', 'fallo')),
  window_start timestamptz not null,
  n            integer not null default 0 check (n >= 0),
  primary key (kind, ip_hash, window_start)
);
create index if not exists link_ip_counts_purga on link_ip_counts (window_start);

-- ¿Pasa esta conexión? 'fallos' = ya llenó los intentos fallidos de la última hora (no suma nada); con p_accion suma una acción al minuto actual
-- ('acciones' si pasa del tope: lo que se pasa también cuenta). Una sola sentencia para sumar: dos procesos nunca leen la misma cuenta.
create or replace function link_ip_pasa(p_ip text, p_accion boolean) returns text language plpgsql as $$
declare f integer; k integer;
begin
  if p_ip is null or p_ip !~ '^[0-9a-f]{64}$' then raise exception 'link_ip: huella inválida'; end if;
  select coalesce(sum(n), 0)::integer into f from link_ip_counts where kind = 'fallo' and ip_hash = p_ip and window_start > clock_timestamp() - interval '1 hour';
  if f >= cfg_int('link_ip_fallos_hora') then return 'fallos'; end if;
  if p_accion then
    insert into link_ip_counts as r (ip_hash, kind, window_start, n) values (p_ip, 'accion', date_trunc('minute', clock_timestamp()), 1)
      on conflict (kind, ip_hash, window_start) do update set n = r.n + 1 returning n into k;
    if k > cfg_int('link_ip_acciones_min') then return 'acciones'; end if;
  end if;
  return 'ok';
end $$;

-- Un intento fallido de esta conexión (por minuto; la cuenta es de la última hora, corrida).
create or replace function link_ip_fallo(p_ip text) returns void language plpgsql as $$
begin
  if p_ip is null or p_ip !~ '^[0-9a-f]{64}$' then raise exception 'link_ip: huella inválida'; end if;
  insert into link_ip_counts as r (ip_hash, kind, window_start, n) values (p_ip, 'fallo', date_trunc('minute', clock_timestamp()), 1)
    on conflict (kind, ip_hash, window_start) do update set n = r.n + 1;
end $$;

-- La purga (el barrido): la ventana más larga es de una hora; a las 2 horas no queda nada.
create or replace function link_ip_purgar() returns integer language plpgsql as $$
declare n integer;
begin
  with x as (delete from link_ip_counts where window_start < clock_timestamp() - interval '2 hours' returning 1) select count(*) into n from x;
  return n;
end $$;

-- ════════════════════ (2) Los ajustes por aprobar vencen ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('reparto_ajuste_vence_dias', 1, 30, 7, '{"es":"días","en":"days"}', 'repartidor', '{"es":"Ajustes al saldo · días para aprobar un ajuste","en":"Balance adjustments · days to approve an adjustment"}',
    '{"es":"Un ajuste que pasó el tope del día de quien lo pidió espera a que otra persona del equipo lo apruebe. Si nadie lo decide en estos días, queda vencido: no entra al libro y, si hace falta, se pide otra vez.","en":"An adjustment over the requester''s daily cap waits for another team member to approve it. If nobody decides it within these days, it expires: it does not go into the ledger and, if needed, it is requested again."}',
    true, null, null, 1097)
on conflict (key) do nothing;

alter table driver_adjust_requests drop constraint if exists driver_adjust_requests_status_check;
alter table driver_adjust_requests add constraint driver_adjust_requests_status_check check (status in ('pending', 'approved', 'rejected', 'expired'));
-- Pendiente: sin decidir. Vencido: sin nadie que lo decida, con la hora en que venció (decided_at) y sin nota. Aprobado o rechazado: quién y cuándo.
alter table driver_adjust_requests drop constraint if exists driver_adjust_requests_decidido;
alter table driver_adjust_requests add constraint driver_adjust_requests_decidido check (case status
  when 'pending' then decided_by is null and decided_at is null and decision_note is null
  when 'expired' then decided_by is null and decided_at is not null and decision_note is null
  else decided_by is not null and decided_at is not null end);
create index if not exists driver_adjust_requests_cola on driver_adjust_requests (status, id desc);

-- ¿Ya pasó su plazo? (lo usan el trigger, el barrido y lib/repartidor-dinero.ts: un solo lugar para la regla).
create or replace function ajuste_vencido(p_creado timestamptz) returns boolean language sql stable as $$
  select p_creado <= now() - make_interval(days => cfg_int('reparto_ajuste_vence_dias'))
$$;

-- 0292 con dos cambios: (a) pendiente → vencido solo si ya pasó su plazo, sin nadie que lo decida; (b) un pendiente que ya pasó su plazo no se aprueba ni
-- se rechaza (vence): nada viejo entra al libro aunque el barrido no haya pasado.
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
  if new.status = 'expired' then
    if not ajuste_vencido(old.created_at) then raise exception 'ajuste: todavía no vence'; end if;
    if new.decided_by is not null or new.decision_note is not null or new.ledger_id is not null then raise exception 'ajuste: un pedido vencido no lo decide nadie'; end if;
    new.decided_at := now();
    return new;
  end if;
  if ajuste_vencido(old.created_at) then raise exception 'ajuste: el pedido venció'; end if;
  if new.decided_by is null or new.decided_by = old.requested_by then raise exception 'ajuste: lo aprueba otra persona del equipo'; end if;
  if new.ledger_id is not null then raise exception 'ajuste: el asiento se ata después de decidir'; end if;
  new.decided_at := now();
  return new;
end $$;

-- El barrido: los pendientes que pasaron su plazo quedan vencidos (con su renglón de auditoría del sistema). Devuelve cuántos.
create or replace function ajustes_vencer() returns integer language plpgsql as $$
declare n integer;
begin
  with v as (
    update driver_adjust_requests set status = 'expired' where status = 'pending' and ajuste_vencido(created_at)
    returning id, user_id, city_id, amount_cents, requested_by
  ), a as (
    insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after)
    select 'system', null, 'repartidor.ajuste_vencido', 'user', v.user_id::text, v.city_id,
           jsonb_build_object('pedido', v.id::text, 'monto_cents', v.amount_cents, 'pidio', v.requested_by::text) from v
    returning 1
  ) select count(*) into n from a;
  return n;
end $$;

commit;
