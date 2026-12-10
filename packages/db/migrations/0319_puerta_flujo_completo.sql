-- 0319 · La Puerta, flujo completo: base y concurrencia (docs/diseno/plan/puerta-flujo-completo.md §7 puntos 1–11, §2 y §5; pasos 2 y 3 de §9).
-- Lo que ya existía y se respeta (0112, 0113, 0165): door_staff, door_sessions, ticket_scans (at_device / at_server / at_eff, offline, manual_reason),
-- ticket_entries (la fila que se bloquea por boleto y fecha), door_counts (contadores por puerta), door_incidents, ticket_scan_fixes, ticket_scans_ef.
-- · door_incidents: escalado a To'Latino (escalated_at/by, escalation_reason), estados del Super Admin (admin_state nueva · en_revision ·
--   esperando_negocio · resuelta), dueño, prioridad, plazo (due_at: 24 h; seguridad 4 h; Configuración), resolución con motivo, source (portero ·
--   negocio · sistema) y el tipo nuevo «serie» (intentos en serie con el mismo QR). Escala el NEGOCIO (puerta_escalar); el sistema escala solo los
--   duplicados sin conexión y los intentos en serie (al nacer, en el trigger). Lo del Super Admin lo cambia solo la base (puerta_incidencia_admin).
-- · door_incident_events (SOLO INSERCIÓN): la línea de tiempo (creada, escalada, estado, dueño, cerrada, nota interna, mensaje al negocio, respuesta del
--   negocio). La nota interna (internal) nunca sale por el panel: el panel lee la vista door_incident_events_negocio, que no la trae.
-- · event_door_rules: aviso de aforo (capacity_alert_pct, 90), freno al 100 % (capacity_stop, encendido de fábrica), aforo del negocio (capacity) y
--   hora de cerrar la puerta (door_close_at, hora local). Se cambia SOLO con puerta_reglas_poner, que deja el antes y el después en audit_entries
--   (subir el aforo queda en el registro del negocio). puerta_cierre_at(fecha): la hora de cerrar (door_close_at o, si no, door_close_after_min).
-- · event_handout_types: qué se entrega en la puerta por evento (pulsera, paquete…), por persona o por mesa, a qué mesas o tipos; estados, no se borra.
-- · table_arrivals: la llegada de una mesa (una viva por boleto y fecha; se deshace con motivo, nunca se borra).
-- · table_handouts (SOLO INSERCIÓN, con contramovimiento: delta negativo) y table_handout_totals (derivado cacheado por boleto y tipo: lo lleva la base
--   con la marca; nunca se edita; el check impide pasar de lo esperado o bajar de 0, con la fila bloqueada).
-- · door_sessions: revoked_at, revoked_by, revoke_reason (puerta_revocar). El desfase del reloj ya existe: door_sessions.clock_offset_ms (0113).
-- · ticket_scans: first_scan_id (el escaneo que ganó, para «ya entró» y los repetidos; en las correcciones también) e índices para el cursor
--   (event_id, at_server desc, id), por puerta (event_id, door_name), por sesión (event_id, session_id) y por huella (event_date_id, code_hash).
-- · door_counts_hourly: entradas, salidas, rechazos y repetidos por fecha, puerta y hora (derivado, lo lleva el trigger de ticket_scans y el de las
--   correcciones). El monitor lee door_counts + door_counts_hourly + event_dates: nunca cuenta escaneos al cargar.
-- · door_exports (SOLO INSERCIÓN): quién exportó qué, cuándo, con qué motivo (el Super Admin siempre con motivo y con evt:exportar) y cuántas filas.
-- · Concurrencia (en la base): mismo QR en dos puertas → la fila del boleto (for update) decide, uno entra y el otro «ya entró» con first_scan_id;
--   aforo al 100 % → puerta_registrar bloquea el contador de la puerta y la fecha (for no key update) y compara con el aforo vigente antes de
--   escribir. «no key update» y no «update»: cada escaneo ya tomó un candado «key share» de la fecha al insertar filas que la referencian
--   (ticket_entries); subirlo a «for update» con dos puertas a la vez era un abrazo mortal (lo cazó pta9a; 0112 lo tenía igual).
--   repetido al subir la cola → puerta_rehacer lo marca «duplicate» con first_scan_id y su incidencia nace escalada (source sistema).
-- Permisos (el «RLS» de §7.11 en el patrón del proyecto: lo decide la base en cada función, no el cliente): el portero solo con su sesión viva
-- (puerta_sesion); el negocio solo sus eventos (p_business = events.business_id); el Super Admin solo un miembro activo del equipo, y exportar exige
-- evt:exportar. Nada de dinero (D1, guardián sinVentaEnLaPuerta). Idempotente: if not exists, checks que se reemplazan, funciones y triggers que se
-- recrean, catálogos on conflict. Nada se borra.
-- compatible: todo se agrega (columnas nulas o con valor por omisión, tablas nuevas, checks que se ensanchan, índices nuevos); las funciones de la
-- puerta que cambian (puerta_registrar, puerta_entrada, puerta_rsvp, puerta_contar, puerta_aforo, puerta_rehacer, door_sessions_antes, door_incidents_antes,
-- ticket_scans_antes, ticket_scans_despues, ticket_scan_fixes_despues, ticket_scans_ef) conservan su firma y lo que la app anterior escribe y lee: sin
-- reglas nuevas guardadas (event_door_rules vacía) deciden igual que antes; la app anterior nunca escribe las columnas nuevas.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── Configuración › Eventos ──
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('puerta_serie_n', 2, 20, 3, '{"es":"intentos","en":"attempts"}', 'eventos', '{"es":"Intentos en serie con el mismo QR","en":"Repeated attempts with the same QR"}',
    '{"es":"Cuántos rechazos del mismo boleto o código en la misma fecha, dentro del tiempo de abajo, abren una incidencia escalada a To''Latino.","en":"How many rejections of the same ticket or code on the same date, within the time below, open an incident escalated to To''Latino."}', true, null, null, 120),
  ('puerta_serie_min', 1, 60, 10, '{"es":"min","en":"min"}', 'eventos', '{"es":"Ventana de los intentos en serie","en":"Repeated attempts window"}',
    '{"es":"Minutos en que se cuentan los intentos con el mismo QR.","en":"Minutes in which attempts with the same QR are counted."}', true, null, null, 121),
  ('puerta_inc_plazo_h', 1, 168, 24, '{"es":"h","en":"h"}', 'eventos', '{"es":"Plazo de una incidencia escalada","en":"Escalated incident deadline"}',
    '{"es":"Horas que tiene el equipo de To''Latino para resolver una incidencia de la puerta escalada.","en":"Hours the To''Latino team has to resolve an escalated door incident."}', true, null, null, 122),
  ('puerta_inc_plazo_seg_h', 1, 24, 4, '{"es":"h","en":"h"}', 'eventos', '{"es":"Plazo de una incidencia de seguridad","en":"Security incident deadline"}',
    '{"es":"Horas para resolver una incidencia de seguridad escalada.","en":"Hours to resolve an escalated security incident."}', true, null, null, 123),
  ('puerta_reenvio_dia_max', 1, 10, 3, '{"es":"envíos","en":"sends"}', 'eventos', '{"es":"Reenvíos del código de un portero al día","en":"Door staff code resends per day"}',
    '{"es":"Cuántas veces al día el negocio puede mandar otra vez el código a un portero invitado. Cada envío es un SMS.","en":"How many times a day the business can send the code again to an invited door staffer. Each send is a text."}', true, null, null, 124)
on conflict (key) do update set min = excluded.min, max = excluded.max, def = excluded.def, unit = excluded.unit, section = excluded.section, label = excluded.label,
  help = excluded.help, editable = excluded.editable, bloqueo = excluded.bloqueo, edit_in = excluded.edit_in, sort = excluded.sort;

-- ══ 3 · Reglas de aforo y de cierre del evento ══
create table if not exists event_door_rules (
  event_id           bigint primary key references events (id),
  business_id        text not null references businesses (id),
  city_id            text not null references cities (id),
  capacity           integer check (capacity is null or capacity between 1 and 100000),
  capacity_alert_pct smallint not null default 90 check (capacity_alert_pct between 50 and 100),
  capacity_alert     boolean not null default true,   -- apagado = no hay aviso (ni ámbar en la puerta ni push al dueño); el % queda para cuando se encienda
  capacity_stop      boolean not null default true,
  door_close_at      time,
  updated_at         timestamptz not null default now(),
  updated_by         uuid references users (id)
);
alter table event_door_rules add column if not exists capacity_alert boolean not null default true;
create or replace function event_door_rules_antes() returns trigger language plpgsql as $$
declare e events;
begin
  if tg_op = 'DELETE' then raise exception 'las reglas de la puerta no se borran'; end if;
  if coalesce(current_setting('tl.puerta_reglas', true), '') <> 'si' then raise exception 'las reglas de la puerta se cambian con puerta_reglas_poner (queda en el registro)'; end if;
  if tg_op = 'UPDATE' and new.event_id <> old.event_id then raise exception 'las reglas no cambian de evento'; end if;
  select * into e from events where id = new.event_id;
  new.business_id := e.business_id; new.city_id := e.city_id; new.updated_at := now();
  return new;
end $$;
drop trigger if exists event_door_rules_antes on event_door_rules;
create trigger event_door_rules_antes before insert or update or delete on event_door_rules for each row execute function event_door_rules_antes();

-- Poner las reglas (el negocio, con su motivo): antes y después en audit_entries en la MISMA transacción. Subir o bajar el aforo es «puerta.aforo».
create or replace function puerta_reglas_poner(p_event bigint, p_business text, p_user uuid, p_capacity integer, p_alert integer, p_stop boolean, p_close time, p_reason text, p_alert_on boolean)
returns event_door_rules language plpgsql as $$
declare e events; a event_door_rules; n event_door_rules; m text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
begin
  select * into e from events where id = p_event for no key update;
  if not found or e.business_id is distinct from p_business then raise exception 'puerta_evento_ajeno: ese evento no es de tu negocio'; end if;
  select * into a from event_door_rules where event_id = p_event;
  if p_capacity is distinct from a.capacity and (m is null or char_length(m) < 3) then raise exception 'puerta_motivo: cambiar el aforo pide un motivo'; end if;
  perform set_config('tl.puerta_reglas', 'si', true);
  insert into event_door_rules (event_id, business_id, city_id, capacity, capacity_alert_pct, capacity_alert, capacity_stop, door_close_at, updated_by)
  values (p_event, e.business_id, e.city_id, p_capacity, coalesce(p_alert, 90), coalesce(p_alert_on, true), coalesce(p_stop, true), p_close, p_user)
  on conflict (event_id) do update set capacity = excluded.capacity, capacity_alert_pct = excluded.capacity_alert_pct, capacity_alert = excluded.capacity_alert, capacity_stop = excluded.capacity_stop,
    door_close_at = excluded.door_close_at, updated_by = excluded.updated_by
  returning * into n;
  perform set_config('tl.puerta_reglas', '', true);
  insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason)
  values ('user', p_user::text, case when n.capacity is distinct from a.capacity then 'puerta.aforo' else 'puerta.reglas' end, 'event', p_event::text, e.city_id,
          case when a.event_id is null then null else jsonb_build_object('aforo', a.capacity, 'aviso', case when a.capacity_alert then a.capacity_alert_pct end, 'freno', a.capacity_stop, 'cierre', a.door_close_at) end,
          jsonb_build_object('aforo', n.capacity, 'aviso', case when n.capacity_alert then n.capacity_alert_pct end, 'freno', n.capacity_stop, 'cierre', n.door_close_at), left(m, 300));
  return n;
end $$;

-- La hora de cerrar la puerta de una fecha: door_close_at (hora local; si cae antes del inicio, es del día siguiente) o, sin ella, la de 0112
-- (door_close_after_min minutos después de empezar). Null = no cierra.
create or replace function puerta_cierre_at(fid bigint) returns timestamptz language sql stable as $$
  select case
           when r.door_close_at is not null then
             case when (((d.starts_at at time zone ci.timezone)::date + r.door_close_at) at time zone ci.timezone) > d.starts_at
                  then (((d.starts_at at time zone ci.timezone)::date + r.door_close_at) at time zone ci.timezone)
                  else ((((d.starts_at at time zone ci.timezone)::date + 1) + r.door_close_at) at time zone ci.timezone) end
           when e.door_close_after_min is not null then d.starts_at + make_interval(mins => e.door_close_after_min)
         end
    from event_dates d join events e on e.id = d.event_id join cities ci on ci.id = d.city_id
    left join event_door_rules r on r.event_id = e.id
   where d.id = fid
$$;

-- El aforo de una fecha (0112) + el que puso el negocio en sus reglas, que manda si existe.
create or replace function puerta_aforo(fid bigint) returns integer language sql stable as $$
  select case when r.capacity is not null then r.capacity
              when d.day_capacity > 0 then d.day_capacity
              when e.entry = 'rsvp' then e.rsvp_capacity
              when e.entry = 'tickets' then coalesce((select sum(s.quantity) from ticket_stock s where s.event_date_id = coalesce(evt_ancla(e.id), d.id)), 0)
                                          + coalesce((select sum(s.quantity * t.seats) from table_stock s join event_tables t on t.id = s.table_id where s.event_date_id = coalesce(evt_ancla(e.id), d.id)), 0)
              else 0 end
    from event_dates d join events e on e.id = d.event_id left join event_door_rules r on r.event_id = e.id where d.id = fid
$$;

-- ══ 10 · Contadores por hora (derivados; los lleva la base) ══
create table if not exists door_counts_hourly (
  event_date_id bigint not null references event_dates (id),
  door_name     text not null check (char_length(door_name) between 1 and 30),
  hour_at       timestamptz not null,
  city_id       text not null references cities (id),
  entered_n     integer not null default 0 check (entered_n >= 0),
  exited_n      integer not null default 0 check (exited_n >= 0),
  rejected_n    integer not null default 0 check (rejected_n >= 0),
  dup_n         integer not null default 0 check (dup_n >= 0),
  scans_n       integer not null default 0 check (scans_n >= 0),
  updated_at    timestamptz not null default now(),
  primary key (event_date_id, door_name, hour_at),
  check (hour_at = date_trunc('hour', hour_at))
);
create or replace function door_counts_hourly_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'los contadores por hora no se borran'; end if;
  if coalesce(current_setting('tl.puerta', true), '') <> 'si' then raise exception 'los contadores por hora los lleva la base'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists door_counts_hourly_antes on door_counts_hourly;
create trigger door_counts_hourly_antes before insert or update or delete on door_counts_hourly for each row execute function door_counts_hourly_antes();

-- ══ 8 · Escaneos: el que ganó (first_scan_id) e índices para el cursor ══
alter table ticket_scans add column if not exists first_scan_id uuid references ticket_scans (id) deferrable initially deferred;
alter table ticket_scan_fixes add column if not exists first_scan_id uuid references ticket_scans (id) deferrable initially deferred;
create index if not exists ticket_scans_evento_cursor_idx on ticket_scans (event_id, at_server desc, id);
create index if not exists ticket_scans_evento_puerta_idx on ticket_scans (event_id, door_name);
create index if not exists ticket_scans_evento_sesion_idx on ticket_scans (event_id, session_id);
create index if not exists ticket_scans_huella_idx on ticket_scans (event_date_id, code_hash, at_server) where code_hash is not null;

-- ticket_scans_antes (la de 0134, que manda sobre la de 0113: con la retención) + el que ganó: un «ya entró» o un «duplicate» de un boleto apunta
-- al primer escaneo que lo dejó entrar (la resolución vigente, por la hora que cuenta). Sigue siendo de solo inserción y solo desde puerta_registrar /
-- puerta_registrar_offline (marca); la única excepción sigue siendo la de 0134 (el barrido de retención deja el escaneo en cifras, una vez).
create or replace function ticket_scans_antes() returns trigger language plpgsql as $$
declare g uuid;
begin
  -- 9d · Retención (solo el barrido, retener_escaneos_meses): el escaneo queda en cifras (fecha, puerta, resultado, cuántos), sin boleto, sin
  -- código y sin dispositivo, una vez. Todo lo demás de un escaneo sigue siendo de solo inserción (first_scan_id incluido).
  if tg_op = 'UPDATE' and coalesce(current_setting('tl.retencion', true), '') = 'escaneos' and old.purged_at is null and new.purged_at is not null
     and new.ticket_id is null and new.rsvp_id is null and new.noche_res_id is null and new.code_hash is null and new.device is null
     and (to_jsonb(new) - array['ticket_id', 'rsvp_id', 'noche_res_id', 'code_hash', 'device', 'manual_reason', 'purged_at'])
       = (to_jsonb(old) - array['ticket_id', 'rsvp_id', 'noche_res_id', 'code_hash', 'device', 'manual_reason', 'purged_at']) then
    return new;
  end if;
  if tg_op <> 'INSERT' then raise exception 'ticket_scans es solo de inserción'; end if;
  if coalesce(current_setting('tl.puerta', true), '') <> 'si' then raise exception 'un escaneo lo registra solo la puerta (puerta_registrar)'; end if;
  new.at_server := now(); new.created_at := now(); new.purged_at := null;
  -- En línea, la hora que cuenta es la del servidor; sin conexión, la del teléfono corregida (nunca después de llegar al servidor).
  new.at_eff := case when new.offline and new.at_eff is not null then least(new.at_eff, new.at_server) else new.at_server end;
  if not new.offline then new.local_in := null; new.local_res := null; new.sync_id := null; end if;
  new.first_scan_id := null;
  if new.ticket_id is not null and (new.result = 'already_used' or new.resolution = 'duplicate') then
    select ef.id into g from ticket_scans_ef ef
     where ef.ticket_id = new.ticket_id and ef.event_date_id = new.event_date_id and ef.resolution = 'accepted' and ef.direction = 'in' and ef.first_n > 0
     order by ef.at_eff, ef.at_server, ef.id limit 1;
    new.first_scan_id := g;
  end if;
  return new;
end $$;

-- Cada escaneo con su resolución vigente (0113) + el que ganó vigente (la corrección manda).
create or replace view ticket_scans_ef as
  select s.id, s.event_date_id, s.event_id, s.city_id, s.session_id, s.user_id, s.door_name, s.device, s.ticket_id, s.rsvp_id, s.noche_res_id, s.code_hash, s.kind, s.direction,
         coalesce(f.result, s.result) as result, coalesce(f.resolution, s.resolution) as resolution, coalesce(f.admits_n, s.admits_n) as admits_n, coalesce(f.first_n, s.first_n) as first_n,
         s.result as orig_result, s.resolution as orig_resolution, s.admits_n as orig_admits, s.manual_reason, s.table_no, s.at_device, s.at_server,
         coalesce(s.at_eff, s.at_server) as at_eff, s.offline, s.clock_offset_ms, s.skew, s.asked_n, s.local_in, s.local_res, s.sync_id, f.id is not null as corrected, s.created_at,
         case when f.id is not null then f.first_scan_id else s.first_scan_id end as first_scan_id
    from ticket_scans s
    left join lateral (select x.id, x.result, x.resolution, x.admits_n, x.first_n, x.first_scan_id from ticket_scan_fixes x where x.scan_id = s.id order by x.id desc limit 1) f on true;

-- ══ 1 · Incidencias: escalado, estados del Super Admin, plazo, origen, «serie» ══
alter table door_incidents add column if not exists source text not null default 'portero';
alter table door_incidents add column if not exists escalated_at timestamptz;
alter table door_incidents add column if not exists escalated_by uuid references users (id);
alter table door_incidents add column if not exists escalation_reason text;
alter table door_incidents add column if not exists admin_state text;
alter table door_incidents add column if not exists admin_owner_id uuid references users (id);
alter table door_incidents add column if not exists priority text;
alter table door_incidents add column if not exists due_at timestamptz;
alter table door_incidents add column if not exists resolved_at timestamptz;
alter table door_incidents add column if not exists resolved_by uuid references users (id);
alter table door_incidents add column if not exists resolution_reason text;
alter table door_incidents add column if not exists code_hash text;
alter table door_incidents drop constraint if exists door_incidents_source_check;
alter table door_incidents add constraint door_incidents_source_check check (source in ('portero', 'negocio', 'sistema'));
alter table door_incidents drop constraint if exists door_incidents_kind_check;
alter table door_incidents add constraint door_incidents_kind_check check (kind in ('duplicado', 'edad', 'seguridad', 'devolucion', 'otro', 'sin_valor', 'serie'));
alter table door_incidents drop constraint if exists door_incidents_auto_check;
alter table door_incidents add constraint door_incidents_auto_check check (not auto or (scan_id is not null and kind in ('duplicado', 'sin_valor', 'serie')));
create index if not exists door_incidents_cola_idx on door_incidents (due_at, id) where escalated_at is not null and admin_state <> 'resuelta';
create index if not exists door_incidents_cola_estado_idx on door_incidents (admin_state, due_at, id) where escalated_at is not null;
create index if not exists door_incidents_resueltas_idx on door_incidents (resolved_at) where admin_state = 'resuelta';
create index if not exists door_incidents_negocio_escaladas_idx on door_incidents (business_id, escalated_at desc) where escalated_at is not null;
create unique index if not exists door_incidents_serie_idx on door_incidents (event_date_id, coalesce(ticket_id::text, code_hash)) where kind = 'serie';

-- door_incidents_antes (0113) + escalado. Al nacer: el origen (una automática es «sistema»), y el sistema escala SOLO los duplicados sin conexión y
-- los intentos en serie. Después: el cierre del negocio (una vez); lo del Super Admin y el escalado SOLO con la marca de sus funciones; escalada
-- no se des-escala; resuelta no cambia más. Lo demás no cambia nunca.
create or replace function door_incidents_antes() returns trigger language plpgsql as $$
declare d event_dates; e events;
begin
  if tg_op = 'DELETE' then raise exception 'una incidencia no se borra: se cierra'; end if;
  if tg_op = 'INSERT' then
    select * into d from event_dates where id = new.event_date_id;
    select * into e from events where id = d.event_id;
    new.event_id := e.id; new.business_id := e.business_id; new.city_id := d.city_id; new.at := now(); new.status := 'open'; new.closed_at := null; new.closed_by := null; new.closed_note := null;
    if new.ticket_id is not null and not exists (select 1 from tickets t where t.id = new.ticket_id and t.event_id = e.id) then raise exception 'ese boleto no es de este evento'; end if;
    if new.kind in ('sin_valor', 'serie') and not new.auto then raise exception 'esa incidencia la abre solo la base'; end if;
    if new.auto and coalesce(current_setting('tl.puerta', true), '') <> 'si' then raise exception 'una incidencia automática la abre solo la base de la puerta'; end if;
    if new.scan_id is not null and not exists (select 1 from ticket_scans s where s.id = new.scan_id and s.event_date_id = new.event_date_id) then raise exception 'ese escaneo no es de esta fecha'; end if;
    new.source := case when new.auto then 'sistema' when new.source = 'negocio' then 'negocio' else 'portero' end;
    new.escalated_at := null; new.escalated_by := null; new.escalation_reason := null; new.admin_state := null; new.admin_owner_id := null; new.priority := null; new.due_at := null;
    new.resolved_at := null; new.resolved_by := null; new.resolution_reason := null;
    if new.kind <> 'serie' then new.code_hash := null; end if;
    if new.auto and new.kind in ('duplicado', 'serie') then
      new.escalated_at := now(); new.admin_state := 'nueva'; new.priority := case when new.kind = 'serie' then 'alta' else 'normal' end;
      new.due_at := now() + make_interval(hours => cfg_int('puerta_inc_plazo_h'));
    end if;
    return new;
  end if;
  if (new.event_date_id, new.event_id, new.business_id, new.city_id, new.session_id, new.ticket_id, new.kind, new.note, new.by_user, new.at, new.scan_id, new.other_scan_id, new.auto, new.code_hash)
     is distinct from (old.event_date_id, old.event_id, old.business_id, old.city_id, old.session_id, old.ticket_id, old.kind, old.note, old.by_user, old.at, old.scan_id, old.other_scan_id, old.auto, old.code_hash)
     or (new.source is distinct from old.source and not (old.source = 'portero' and new.source = 'sistema' and new.auto)) then
    raise exception 'de una incidencia solo cambia el cierre y lo del Super Admin';
  end if;
  if old.status = 'closed' and (new.status, new.closed_at, new.closed_by, new.closed_note) is distinct from (old.status, old.closed_at, old.closed_by, old.closed_note) then
    raise exception 'de una incidencia solo cambia el cierre (una vez)';
  end if;
  if (new.escalated_at, new.escalated_by, new.escalation_reason, new.admin_state, new.admin_owner_id, new.priority, new.due_at, new.resolved_at, new.resolved_by, new.resolution_reason)
     is distinct from (old.escalated_at, old.escalated_by, old.escalation_reason, old.admin_state, old.admin_owner_id, old.priority, old.due_at, old.resolved_at, old.resolved_by, old.resolution_reason) then
    if coalesce(current_setting('tl.puerta_inc', true), '') <> 'si' then raise exception 'puerta_inc_marca: el escalado y los estados del Super Admin los cambia solo la base de la puerta'; end if;
    if old.escalated_at is not null and (new.escalated_at, new.escalated_by, new.escalation_reason) is distinct from (old.escalated_at, old.escalated_by, old.escalation_reason) then raise exception 'una incidencia escalada no se des-escala'; end if;
    if old.admin_state = 'resuelta' then raise exception 'una incidencia resuelta no cambia más'; end if;
  end if;
  return new;
end $$;

-- ══ 2 · La línea de tiempo de una incidencia (SOLO INSERCIÓN) ══
create table if not exists door_incident_events (
  id            bigint generated always as identity primary key,
  incident_id   bigint not null references door_incidents (id),
  event_date_id bigint not null references event_dates (id),
  business_id   text not null references businesses (id),
  city_id       text not null references cities (id),
  kind          text not null check (kind in ('creada', 'escalada', 'estado', 'dueno', 'cerrada', 'nota_interna', 'mensaje_negocio', 'respuesta_negocio')),
  from_state    text,
  to_state      text,
  body          text not null default '' check (char_length(body) <= 1000),
  internal      boolean not null default false,
  by_user       uuid references users (id),
  by_role       text not null check (by_role in ('portero', 'negocio', 'admin', 'sistema')),
  at            timestamptz not null default now(),
  check (internal = (kind = 'nota_interna')),
  check (kind <> 'nota_interna' or by_role = 'admin')
);
create index if not exists door_incident_events_inc_idx on door_incident_events (incident_id, id);
create or replace function door_incident_events_antes() returns trigger language plpgsql as $$
declare i door_incidents;
begin
  if tg_op <> 'INSERT' then raise exception 'door_incident_events es solo de inserción'; end if;
  if coalesce(current_setting('tl.puerta_inc', true), '') <> 'si' then raise exception 'la línea de tiempo de una incidencia la escribe solo la base de la puerta'; end if;
  select * into i from door_incidents where id = new.incident_id;
  if not found then raise exception 'esa incidencia no existe'; end if;
  new.event_date_id := i.event_date_id; new.business_id := i.business_id; new.city_id := i.city_id; new.at := now(); new.internal := new.kind = 'nota_interna';
  return new;
end $$;
drop trigger if exists door_incident_events_antes on door_incident_events;
create trigger door_incident_events_antes before insert or update or delete on door_incident_events for each row execute function door_incident_events_antes();

-- Lo que el PANEL puede leer de la línea de tiempo: nunca la nota interna (ni su fila).
create or replace view door_incident_events_negocio as
  select x.id, x.incident_id, x.event_date_id, x.business_id, x.city_id, x.kind, x.from_state, x.to_state, x.body, x.by_role, x.at
    from door_incident_events x where not x.internal;

-- Escribe en la línea de tiempo (con la marca, restaurando la que había).
create or replace function puerta_inc_evento(p_inc bigint, p_kind text, p_from text, p_to text, p_body text, p_user uuid, p_role text) returns void language plpgsql as $$
declare antes text := coalesce(current_setting('tl.puerta_inc', true), '');
begin
  perform set_config('tl.puerta_inc', 'si', true);
  insert into door_incident_events (incident_id, event_date_id, business_id, city_id, kind, from_state, to_state, body, by_user, by_role)
  select i.id, i.event_date_id, i.business_id, i.city_id, p_kind, p_from, p_to, left(coalesce(p_body, ''), 1000), p_user, p_role from door_incidents i where i.id = p_inc;
  perform set_config('tl.puerta_inc', antes, true);
end $$;

-- Después de cada cambio de una incidencia: su renglón en la línea de tiempo (lo escribe la base, sea cual sea el camino).
create or replace function door_incidents_despues() returns trigger language plpgsql as $$
declare quien uuid := nullif(current_setting('tl.puerta_quien', true), '')::uuid;
begin
  if tg_op = 'INSERT' then
    perform puerta_inc_evento(new.id, 'creada', null, null, new.note, case when new.auto then null else new.by_user end, new.source);
    if new.escalated_at is not null then perform puerta_inc_evento(new.id, 'escalada', null, new.admin_state, '', null, 'sistema'); end if;
    return null;
  end if;
  if old.status = 'open' and new.status = 'closed' then perform puerta_inc_evento(new.id, 'cerrada', 'open', 'closed', coalesce(new.closed_note, ''), new.closed_by, 'negocio'); end if;
  if old.escalated_at is null and new.escalated_at is not null then perform puerta_inc_evento(new.id, 'escalada', null, new.admin_state, coalesce(new.escalation_reason, ''), new.escalated_by, 'negocio');
  elsif new.admin_state is distinct from old.admin_state then
    perform puerta_inc_evento(new.id, 'estado', old.admin_state, new.admin_state, case when new.admin_state = 'resuelta' then coalesce(new.resolution_reason, '') else '' end, quien, 'admin');
  end if;
  if new.admin_owner_id is distinct from old.admin_owner_id then perform puerta_inc_evento(new.id, 'dueno', null, null, '', quien, 'admin'); end if;
  return null;
end $$;
drop trigger if exists door_incidents_despues on door_incidents;
create trigger door_incidents_despues after insert or update on door_incidents for each row execute function door_incidents_despues();

-- Las incidencias automáticas que ya existían: su origen (sistema) y su renglón «creada».
update door_incidents set source = 'sistema' where auto and source <> 'sistema';
alter table door_incidents drop constraint if exists door_incidents_admin_check;
alter table door_incidents add constraint door_incidents_admin_check check (
  (escalated_at is null) = (admin_state is null) and (escalated_at is null) = (due_at is null) and (escalated_at is null) = (priority is null)
  and (admin_state is null or admin_state in ('nueva', 'en_revision', 'esperando_negocio', 'resuelta'))
  and (priority is null or priority in ('normal', 'alta'))
  and ((admin_state = 'resuelta') = (resolved_at is not null)) and (resolved_at is null or char_length(btrim(coalesce(resolution_reason, ''))) between 3 and 300)
  and (escalation_reason is null or char_length(escalation_reason) <= 300)
  and (code_hash is null or code_hash ~ '^[a-f0-9]{64}$')
  and (source = 'sistema') = auto);
select puerta_inc_evento(i.id, 'creada', null, null, i.note, case when i.auto then null else i.by_user end, i.source)
  from door_incidents i where not exists (select 1 from door_incident_events x where x.incident_id = i.id);

-- Escalar a To'Latino (el NEGOCIO, con motivo): una vez, solo una abierta y de su negocio. Plazo: seguridad puerta_inc_plazo_seg_h; el resto puerta_inc_plazo_h.
create or replace function puerta_escalar(p_inc bigint, p_business text, p_user uuid, p_reason text) returns door_incidents language plpgsql as $$
declare i door_incidents; m text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
begin
  select * into i from door_incidents where id = p_inc for no key update;
  if not found or i.business_id is distinct from p_business then raise exception 'puerta_inc_ajena: esa incidencia no es de tu negocio'; end if;
  if i.escalated_at is not null then raise exception 'puerta_inc_escalada: esa incidencia ya está con To''Latino'; end if;
  if i.status = 'closed' then raise exception 'puerta_inc_cerrada: esa incidencia ya se cerró'; end if;
  if char_length(m) < 3 then raise exception 'puerta_motivo: escalar pide un motivo'; end if;
  perform set_config('tl.puerta_inc', 'si', true);
  update door_incidents set escalated_at = now(), escalated_by = p_user, escalation_reason = left(m, 300), admin_state = 'nueva',
         priority = case when kind = 'seguridad' then 'alta' else 'normal' end,
         due_at = now() + make_interval(hours => case when kind = 'seguridad' then cfg_int('puerta_inc_plazo_seg_h') else cfg_int('puerta_inc_plazo_h') end)
   where id = p_inc returning * into i;
  perform set_config('tl.puerta_inc', '', true);
  return i;
end $$;

-- ¿Es del equipo de To'Latino ahora? (lo de arriba solo lo hace un miembro activo; el permiso de cada acción lo revisa además el servidor).
create or replace function puerta_es_equipo(p_user uuid) returns boolean language sql stable as $$
  select exists (select 1 from staff_members m where m.user_id = p_user and m.status = 'active')
$$;

-- Quién decide una incidencia escalada (y a quién se le pasa): un miembro activo del equipo con evt:aprobar, con alcance sobre la ciudad de la incidencia
-- (sus ciudades; vacío = todas) y que no sea de ese negocio (es_su_negocio, 0260: el equipo no decide lo suyo). La base lo exige al que actúa y al nuevo dueño.
create or replace function puerta_puede_decidir(p_user uuid, p_city text, p_business text) returns boolean language sql stable as $$
  select p_user is not null
     and exists (select 1 from staff_members m where m.user_id = p_user and m.status = 'active' and (cardinality(m.cities) = 0 or p_city = any(m.cities))
                    and exists (select 1 from role_permissions p where p.role = m.role and p.section = 'evt' and p.action = 'aprobar' and p.allowed))
     and not es_su_negocio(p_user, array[p_business])
$$;

-- El Super Admin cambia el estado y/o el dueño de una incidencia escalada. Resolver pide motivo; resuelta no cambia más.
create or replace function puerta_incidencia_admin(p_inc bigint, p_user uuid, p_state text, p_owner uuid, p_reason text) returns door_incidents language plpgsql as $$
declare i door_incidents; m text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
begin
  if not puerta_es_equipo(p_user) then raise exception 'puerta_no_equipo: solo el equipo de To''Latino'; end if;
  select * into i from door_incidents where id = p_inc for no key update;
  if not found or i.escalated_at is null then raise exception 'puerta_inc_no_escalada: esa incidencia no está escalada'; end if;
  if i.admin_state = 'resuelta' then raise exception 'puerta_inc_resuelta: esa incidencia ya se resolvió'; end if;
  if p_state is not null and p_state not in ('en_revision', 'esperando_negocio', 'resuelta') then raise exception 'puerta_estado: ese estado no existe'; end if;
  if p_state = 'resuelta' and char_length(m) < 3 then raise exception 'puerta_motivo: resolver pide un motivo'; end if;
  if not puerta_puede_decidir(p_user, i.city_id, i.business_id) then raise exception 'puerta_inc_decide: no decides incidencias de esa ciudad o de ese negocio'; end if;
  if p_owner is not null and not puerta_puede_decidir(p_owner, i.city_id, i.business_id) then raise exception 'puerta_inc_dueno: esa persona no decide incidencias de esa ciudad o de ese negocio'; end if;
  perform set_config('tl.puerta_inc', 'si', true);
  perform set_config('tl.puerta_quien', p_user::text, true);
  update door_incidents set admin_state = coalesce(p_state, admin_state), admin_owner_id = coalesce(p_owner, admin_owner_id),
         resolved_at = case when p_state = 'resuelta' then now() end, resolved_by = case when p_state = 'resuelta' then p_user end,
         resolution_reason = case when p_state = 'resuelta' then left(m, 300) end
   where id = p_inc returning * into i;
  perform set_config('tl.puerta_quien', '', true);
  perform set_config('tl.puerta_inc', '', true);
  return i;
end $$;

-- Nota interna o mensaje al negocio (el Super Admin) y respuesta del negocio (solo a una escalada suya). La nota interna nunca la ve el negocio.
create or replace function puerta_incidencia_nota(p_inc bigint, p_user uuid, p_kind text, p_body text) returns void language plpgsql as $$
declare i door_incidents; m text := btrim(coalesce(p_body, ''));
begin
  if not puerta_es_equipo(p_user) then raise exception 'puerta_no_equipo: solo el equipo de To''Latino'; end if;
  if p_kind not in ('nota_interna', 'mensaje_negocio') then raise exception 'puerta_nota: ese tipo no existe'; end if;
  select * into i from door_incidents where id = p_inc;
  if not found or i.escalated_at is null then raise exception 'puerta_inc_no_escalada: esa incidencia no está escalada'; end if;
  if not puerta_puede_decidir(p_user, i.city_id, i.business_id) then raise exception 'puerta_inc_decide: no decides incidencias de esa ciudad o de ese negocio'; end if;
  if char_length(m) < 2 then raise exception 'puerta_nota: escribe algo'; end if;
  perform puerta_inc_evento(p_inc, p_kind, null, null, left(m, 1000), p_user, 'admin');
end $$;
create or replace function puerta_incidencia_responder(p_inc bigint, p_business text, p_user uuid, p_body text) returns void language plpgsql as $$
declare i door_incidents; m text := btrim(coalesce(p_body, ''));
begin
  select * into i from door_incidents where id = p_inc;
  if not found or i.business_id is distinct from p_business then raise exception 'puerta_inc_ajena: esa incidencia no es de tu negocio'; end if;
  if i.escalated_at is null or i.admin_state = 'resuelta' then raise exception 'puerta_inc_no_escalada: esa incidencia no está abierta con To''Latino'; end if;
  if char_length(m) < 2 then raise exception 'puerta_nota: escribe algo'; end if;
  perform puerta_inc_evento(p_inc, 'respuesta_negocio', null, null, left(m, 1000), p_user, 'negocio');
end $$;

-- ══ 7 · Sesiones: quién revocó y por qué ══
alter table door_sessions add column if not exists revoked_at timestamptz;
alter table door_sessions add column if not exists revoked_by uuid references users (id);
alter table door_sessions add column if not exists revoke_reason text;
alter table door_sessions drop constraint if exists door_sessions_revoke_reason_check;
alter table door_sessions add constraint door_sessions_revoke_reason_check check (revoke_reason is null or char_length(revoke_reason) <= 200);

-- door_sessions_antes (0113) + revocación: al pasar a 'revoked' queda revoked_at (ahora) y, si los trae, quién y por qué. Una vez; nada más cambia.
create or replace function door_sessions_antes() returns trigger language plpgsql as $$
declare d event_dates; e events;
begin
  if tg_op = 'DELETE' then raise exception 'una sesión de puerta no se borra: se cierra'; end if;
  if tg_op = 'INSERT' then
    select * into d from event_dates where id = new.event_date_id;
    if not found then raise exception 'esa fecha no existe'; end if;
    select * into e from events where id = d.event_id;
    new.event_id := e.id; new.business_id := e.business_id; new.city_id := d.city_id; new.started_at := now(); new.ended_at := null; new.ended_by := null;
    new.revoked_at := null; new.revoked_by := null; new.revoke_reason := null;
    if not puerta_puede(new.event_date_id, new.user_id, new.door_staff_id) then raise exception 'puerta_sin_acceso: no puedes abrir esta puerta ahora'; end if;
    return new;
  end if;
  if (new.event_date_id, new.event_id, new.business_id, new.city_id, new.door_staff_id, new.member_user_id, new.user_id, new.door_name, new.device, new.started_at)
     is distinct from (old.event_date_id, old.event_id, old.business_id, old.city_id, old.door_staff_id, old.member_user_id, old.user_id, old.door_name, old.device, old.started_at) then
    raise exception 'de una sesión de puerta solo cambia el cierre';
  end if;
  if old.ended_at is not null and (new.ended_at, new.ended_by) is distinct from (old.ended_at, old.ended_by)
     and not (new.ended_at = old.ended_at and new.ended_by = 'revoked' and old.ended_by in ('self', 'business', 'system')) then
    raise exception 'una sesión cerrada no se vuelve a abrir';
  end if;
  if new.ended_by = 'revoked' and old.ended_by is distinct from 'revoked' then
    new.revoked_at := now();
  elsif old.revoked_at is not null and (new.revoked_at, new.revoked_by, new.revoke_reason) is distinct from (old.revoked_at, old.revoked_by, old.revoke_reason) then
    raise exception 'la revocación de una sesión no cambia';
  elsif old.revoked_at is null and old.ended_by = 'revoked' and new.revoked_at is not null then
    new.revoked_at := coalesce(old.ended_at, now());   -- las revocadas antes de 0319: su hora es la del cierre
  elsif new.ended_by is distinct from 'revoked' and (new.revoked_at, new.revoked_by, new.revoke_reason) is distinct from (null::timestamptz, null::uuid, null::text) then
    raise exception 'solo una sesión revocada lleva revocación';
  end if;
  return new;
end $$;
update door_sessions set revoked_at = ended_at where ended_by = 'revoked' and revoked_at is null;
alter table door_sessions drop constraint if exists door_sessions_revocada_check;
alter table door_sessions add constraint door_sessions_revocada_check check ((ended_by = 'revoked') = (revoked_at is not null));

-- «Revocar este teléfono» (el negocio): abierta o cerrada por la persona, el panel o el barrido; queda quién y por qué.
create or replace function puerta_revocar(p_session bigint, p_business text, p_user uuid, p_reason text) returns door_sessions language plpgsql as $$
declare s door_sessions;
begin
  update door_sessions set ended_at = coalesce(ended_at, now()), ended_by = 'revoked', revoked_by = p_user,
         revoke_reason = nullif(left(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), 200), '')
   where id = p_session and business_id = p_business and (ended_by is null or ended_by in ('self', 'business', 'system'))
  returning * into s;
  if not found then raise exception 'puerta_revocar: esa sesión no es de tu negocio o ya estaba revocada'; end if;
  return s;
end $$;

-- ══ 4 · Lo que se entrega en la puerta ══
create table if not exists event_handout_types (
  id              bigint generated always as identity primary key,
  event_id        bigint not null references events (id),
  business_id     text not null references businesses (id),
  city_id         text not null references cities (id),
  name            jsonb not null check (char_length(btrim(coalesce(name->>'es', ''))) between 1 and 30 and char_length(coalesce(name->>'en', '')) <= 30),
  per             text not null check (per in ('persona', 'mesa')),
  qty             smallint not null default 1 check (qty between 1 and 20),
  table_ids       bigint[] not null default '{}',
  ticket_type_ids bigint[] not null default '{}',
  status          text not null default 'active' check (status in ('active', 'inactive')),
  sort            smallint not null default 0,
  created_by      uuid references users (id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (cardinality(table_ids) <= 30 and cardinality(ticket_type_ids) <= 30)
);
create index if not exists event_handout_types_evento_idx on event_handout_types (event_id, sort, id);
create unique index if not exists event_handout_types_nombre_idx on event_handout_types (event_id, lower(btrim(name->>'es'))) where status = 'active';
create or replace function event_handout_types_antes() returns trigger language plpgsql as $$
declare e events;
begin
  if tg_op = 'DELETE' then raise exception 'lo que se entrega no se borra: se apaga (inactive)'; end if;
  if tg_op = 'UPDATE' and (new.event_id, new.created_at, new.created_by) is distinct from (old.event_id, old.created_at, old.created_by) then raise exception 'lo que se entrega no cambia de evento'; end if;
  select * into e from events where id = new.event_id;
  new.business_id := e.business_id; new.city_id := e.city_id; new.updated_at := now();
  if tg_op = 'INSERT' then new.created_at := now(); end if;
  if exists (select 1 from unnest(new.table_ids) x where not exists (select 1 from event_tables t where t.id = x and t.event_id = new.event_id))
     or exists (select 1 from unnest(new.ticket_type_ids) x where not exists (select 1 from ticket_types t where t.id = x and t.event_id = new.event_id)) then
    raise exception 'puerta_entrega_ajena: esas mesas o tipos no son de este evento';
  end if;
  if new.status = 'active' and (select count(*) from event_handout_types h where h.event_id = new.event_id and h.status = 'active' and h.id is distinct from new.id) >= 10 then
    raise exception 'puerta_entrega_tope: hasta 10 cosas que se entregan por evento';
  end if;
  return new;
end $$;
drop trigger if exists event_handout_types_antes on event_handout_types;
create trigger event_handout_types_antes before insert or update or delete on event_handout_types for each row execute function event_handout_types_antes();

-- Cuántas de esa cosa le tocan a ese boleto (0 = no aplica). Sin mesas ni tipos elegidos: todas las mesas.
create or replace function puerta_entrega_esperada(p_type bigint, p_ticket bigint) returns integer language sql stable as $$
  select case when h.status = 'active' and t.event_id = h.event_id
               and ((cardinality(h.table_ids) = 0 and cardinality(h.ticket_type_ids) = 0 and t.table_id is not null)
                    or t.table_id = any(h.table_ids) or t.ticket_type_id = any(h.ticket_type_ids))
              then h.qty * case when h.per = 'persona' then t.admits else 1 end else 0 end
    from event_handout_types h, tickets t where h.id = p_type and t.id = p_ticket
$$;

-- ══ 5 · Llegada de la mesa ══
create table if not exists table_arrivals (
  id            bigint generated always as identity primary key,
  event_date_id bigint not null references event_dates (id),
  event_id      bigint not null references events (id),
  business_id   text not null references businesses (id),
  city_id       text not null references cities (id),
  ticket_id     bigint not null references tickets (id),
  table_id      bigint not null references event_tables (id),
  table_no      smallint check (table_no between 1 and 60),
  door_name     text check (char_length(door_name) <= 30),
  session_id    bigint references door_sessions (id),
  source        text not null check (source in ('puerta', 'panel')),
  by_user       uuid not null references users (id),
  arrived_at    timestamptz not null default now(),
  undone_at     timestamptz,
  undone_by     uuid references users (id),
  undo_reason   text check (char_length(undo_reason) <= 200),
  check ((undone_at is null) = (undone_by is null)),
  check ((source = 'puerta') = (session_id is not null))
);
create unique index if not exists table_arrivals_viva_idx on table_arrivals (event_date_id, ticket_id) where undone_at is null;
create index if not exists table_arrivals_fecha_idx on table_arrivals (event_date_id, arrived_at desc);
create or replace function table_arrivals_antes() returns trigger language plpgsql as $$
declare t tickets; d event_dates; e events;
begin
  if tg_op = 'DELETE' then raise exception 'una llegada no se borra: se deshace'; end if;
  if coalesce(current_setting('tl.puerta', true), '') <> 'si' then raise exception 'la llegada de una mesa la marca la base de la puerta (puerta_llegada_mesa)'; end if;
  if tg_op = 'UPDATE' then
    if (new.event_date_id, new.event_id, new.business_id, new.city_id, new.ticket_id, new.table_id, new.table_no, new.door_name, new.session_id, new.source, new.by_user, new.arrived_at)
       is distinct from (old.event_date_id, old.event_id, old.business_id, old.city_id, old.ticket_id, old.table_id, old.table_no, old.door_name, old.session_id, old.source, old.by_user, old.arrived_at)
       or old.undone_at is not null then raise exception 'una llegada solo se deshace (una vez)'; end if;
    return new;
  end if;
  select * into t from tickets where id = new.ticket_id;
  select * into d from event_dates where id = new.event_date_id;
  select * into e from events where id = d.event_id;
  -- La misma regla que la entrada (bol_vale_en): en un evento de varios días, la mesa vale en las fechas que cubre su boleto.
  if t.table_id is null or t.event_id <> e.id or not bol_vale_en(t.id, d.id) or t.status not in ('valid', 'used') then raise exception 'puerta_mesa: ese boleto no es una mesa de esta fecha'; end if;
  new.event_id := e.id; new.business_id := e.business_id; new.city_id := d.city_id; new.table_id := t.table_id; new.arrived_at := now(); new.undone_at := null; new.undone_by := null; new.undo_reason := null;
  if new.table_no is null then select n.table_no into new.table_no from door_table_numbers n where n.ticket_id = t.id and n.event_date_id = d.id and n.released_at is null; end if;
  return new;
end $$;
drop trigger if exists table_arrivals_antes on table_arrivals;
create trigger table_arrivals_antes before insert or update or delete on table_arrivals for each row execute function table_arrivals_antes();

-- Quién marca: la puerta (su sesión viva: puerta_sesion) o el negocio (p_business = el del evento). Devuelve la llegada viva (marcar dos veces = la misma).
-- puerta_sesion (0112) con la sesión leída «for share»: es el PRIMER candado de cada escaneo (antes del boleto, la fecha y los contadores), así que no
-- arma ciclos; revocar o cerrar la sesión (update de door_sessions) espera a que terminen los escaneos que ya la tomaron y ninguno pasa después.
create or replace function puerta_sesion(p_session bigint, p_user uuid) returns door_sessions language plpgsql as $$
declare s door_sessions;
begin
  select * into s from door_sessions where id = p_session for share;
  if not found or s.user_id <> p_user or s.ended_at is not null then raise exception 'puerta_cerrada: esta puerta ya no está abierta para ti'; end if;
  if not puerta_acceso(p_session, p_user) then raise exception 'puerta_sin_acceso: ya no tienes acceso a esta puerta'; end if;
  return s;
end $$;

-- puerta_noche (0112) con la hora de cerrar la puerta (puerta_cierre_at): la lista de la Noche tampoco entra después del cierre.
create or replace function puerta_noche(p_scan uuid, p_session bigint, p_user uuid, p_op bigint, p_k int, p_at_device timestamptz default null, p_offline boolean default false)
returns ticket_scans language plpgsql as $$
declare sc ticket_scans; s door_sessions; o operations;
begin
  sc := puerta_repetido(p_scan);
  if sc.id is not null then return sc; end if;
  s := puerta_sesion(p_session, p_user);
  select * into o from operations where id = p_op and kind = 'night';
  if not found or o.business_id <> s.business_id then return puerta_registrar(p_scan, s, 'unknown', null, null, null, null, 'in', 0, 0, 'not_found', null, p_at_device, p_offline); end if;
  if coalesce(p_k, 0) < 1 then return puerta_registrar(p_scan, s, 'noche', null, null, o.id, null, 'in', 0, 0, 'already_used', null, p_at_device, p_offline); end if;
  if now() > coalesce(puerta_cierre_at(s.event_date_id), 'infinity'::timestamptz) then
    return puerta_registrar(p_scan, s, 'noche', null, null, o.id, null, 'in', 0, 0, 'door_closed', null, p_at_device, p_offline);
  end if;
  return puerta_registrar(p_scan, s, 'noche', null, null, o.id, null, 'in', p_k, p_k, 'valid', null, p_at_device, p_offline);
end $$;

create or replace function puerta_quien(p_fecha bigint, p_session bigint, p_user uuid, p_business text) returns door_sessions language plpgsql as $$
declare s door_sessions;
begin
  if p_session is not null then
    s := puerta_sesion(p_session, p_user);
    if s.event_date_id <> p_fecha then raise exception 'puerta_sin_acceso: esa fecha no es la de tu puerta'; end if;
    return s;
  end if;
  if p_business is null or not exists (select 1 from event_dates d join events e on e.id = d.event_id where d.id = p_fecha and e.business_id = p_business) then
    raise exception 'puerta_evento_ajeno: ese evento no es de tu negocio';
  end if;
  return null;
end $$;
create or replace function puerta_llegada_mesa(p_fecha bigint, p_ticket bigint, p_user uuid, p_session bigint, p_business text, p_table_no smallint)
returns table_arrivals language plpgsql as $$
declare s door_sessions; a table_arrivals;
begin
  s := puerta_quien(p_fecha, p_session, p_user, p_business);
  perform 1 from tickets where id = p_ticket for update;
  select * into a from table_arrivals where event_date_id = p_fecha and ticket_id = p_ticket and undone_at is null;
  if found then return a; end if;
  perform set_config('tl.puerta', 'si', true);
  insert into table_arrivals (event_date_id, event_id, business_id, city_id, ticket_id, table_id, table_no, door_name, session_id, source, by_user)
  select p_fecha, d.event_id, '', d.city_id, p_ticket, 0, p_table_no, s.door_name, s.id, case when s.id is null then 'panel' else 'puerta' end, p_user
    from event_dates d where d.id = p_fecha
  returning * into a;
  perform set_config('tl.puerta', '', true);
  return a;
end $$;
create or replace function puerta_llegada_deshacer(p_fecha bigint, p_ticket bigint, p_user uuid, p_session bigint, p_business text, p_reason text)
returns table_arrivals language plpgsql as $$
declare s door_sessions; a table_arrivals; m text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
begin
  s := puerta_quien(p_fecha, p_session, p_user, p_business);
  if char_length(m) < 3 then raise exception 'puerta_motivo: deshacer una llegada pide un motivo'; end if;
  perform set_config('tl.puerta', 'si', true);
  update table_arrivals set undone_at = now(), undone_by = p_user, undo_reason = left(m, 200) where event_date_id = p_fecha and ticket_id = p_ticket and undone_at is null returning * into a;
  perform set_config('tl.puerta', '', true);
  if not found then raise exception 'puerta_mesa: esa mesa no había llegado'; end if;
  return a;
end $$;

-- ══ 5b · Nota para el equipo por mesa (pantalla 30; SOLO INSERCIÓN: cada cambio es una fila nueva y la vigente es la última) ══
-- Opcional, hasta 120 caracteres, sin teléfonos (la base rechaza 7 o más dígitos seguidos, con o sin separadores), con city_id, quién y desde qué
-- puerta: la historia entera queda (auditada por diseño). La escribe la puerta (su sesión viva) o el negocio dueño (puerta_quien).
create table if not exists table_notes (
  id            bigint generated always as identity primary key,
  event_date_id bigint not null references event_dates (id),
  event_id      bigint not null references events (id),
  business_id   text not null references businesses (id),
  city_id       text not null references cities (id),
  ticket_id     bigint not null references tickets (id),
  body          text not null check (char_length(body) <= 120),
  door_name     text check (char_length(door_name) <= 30),
  session_id    bigint references door_sessions (id),
  source        text not null check (source in ('puerta', 'panel')),
  by_user       uuid not null references users (id),
  at            timestamptz not null default now(),
  check (body !~ '([0-9][ ().+-]*){7,}'),
  check ((source = 'puerta') = (session_id is not null))
);
create index if not exists table_notes_boleto_idx on table_notes (event_date_id, ticket_id, id desc);
create index if not exists table_notes_ciudad_idx on table_notes (city_id, at desc);
create or replace function table_notes_antes() returns trigger language plpgsql as $$
declare t tickets; d event_dates; e events;
begin
  if tg_op <> 'INSERT' then raise exception 'table_notes es solo de inserción (una nota nueva reemplaza a la anterior)'; end if;
  if coalesce(current_setting('tl.puerta', true), '') <> 'si' then raise exception 'la nota de una mesa la escribe la base de la puerta (puerta_mesa_nota)'; end if;
  select * into t from tickets where id = new.ticket_id;
  select * into d from event_dates where id = new.event_date_id;
  select * into e from events where id = d.event_id;
  if t.id is null or d.id is null or t.event_id <> d.event_id or t.table_id is null or not bol_vale_en(t.id, d.id) then raise exception 'puerta_mesa: ese boleto no es de una mesa de esta fecha'; end if;
  new.event_id := e.id; new.business_id := e.business_id; new.city_id := d.city_id; new.at := now();
  return new;
end $$;
drop trigger if exists table_notes_antes on table_notes;
create trigger table_notes_antes before insert or update or delete on table_notes for each row execute function table_notes_antes();
create or replace function puerta_mesa_nota(p_fecha bigint, p_ticket bigint, p_user uuid, p_session bigint, p_business text, p_body text)
returns table_notes language plpgsql as $$
declare s door_sessions; n table_notes; m text := btrim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
begin
  s := puerta_quien(p_fecha, p_session, p_user, p_business);
  if char_length(m) > 120 then raise exception 'puerta_nota: la nota va hasta 120 caracteres'; end if;
  if m ~ '([0-9][ ().+-]*){7,}' then raise exception 'puerta_nota_telefono: la nota no lleva teléfonos'; end if;
  perform 1 from tickets where id = p_ticket for update;
  select * into n from table_notes where event_date_id = p_fecha and ticket_id = p_ticket order by id desc limit 1;
  if found and n.body = m then return n; end if;   -- la misma nota otra vez no deja otra fila
  perform set_config('tl.puerta', 'si', true);
  insert into table_notes (event_date_id, event_id, business_id, city_id, ticket_id, body, door_name, session_id, source, by_user)
  values (p_fecha, 0, '', '', p_ticket, m, s.door_name, s.id, case when s.id is null then 'panel' else 'puerta' end, p_user)
  returning * into n;
  perform set_config('tl.puerta', '', true);
  return n;
end $$;

-- ══ 6 · Entregas (SOLO INSERCIÓN, con contramovimiento) y su total (derivado cacheado, nunca editable) ══
create table if not exists table_handouts (
  id              bigint generated always as identity primary key,
  op_id           uuid not null unique,                   -- lo genera quien marca: repetir no cuenta dos veces
  event_date_id   bigint not null references event_dates (id),
  city_id         text not null references cities (id),
  ticket_id       bigint not null references tickets (id),
  handout_type_id bigint not null references event_handout_types (id),
  delta           smallint not null check (delta <> 0 and delta between -50 and 50),
  session_id      bigint references door_sessions (id),
  source          text not null check (source in ('puerta', 'panel')),
  by_user         uuid not null references users (id),
  at              timestamptz not null default now(),
  check ((source = 'puerta') = (session_id is not null))
);
create index if not exists table_handouts_boleto_idx on table_handouts (event_date_id, ticket_id, handout_type_id, id);
create table if not exists table_handout_totals (
  event_date_id   bigint not null references event_dates (id),
  ticket_id       bigint not null references tickets (id),
  handout_type_id bigint not null references event_handout_types (id),
  city_id         text not null references cities (id),
  expected_n      integer not null check (expected_n >= 0),
  given_n         integer not null default 0,
  updated_at      timestamptz not null default now(),
  primary key (event_date_id, ticket_id, handout_type_id),
  constraint table_handout_totals_tope check (given_n between 0 and expected_n)
);
create or replace function table_handouts_antes() returns trigger language plpgsql as $$
begin
  if tg_op <> 'INSERT' then raise exception 'table_handouts es solo de inserción (se corrige con un contramovimiento)'; end if;
  if coalesce(current_setting('tl.puerta', true), '') <> 'si' then raise exception 'una entrega la registra solo la base de la puerta (puerta_entrega)'; end if;
  new.at := now();
  return new;
end $$;
drop trigger if exists table_handouts_antes on table_handouts;
create trigger table_handouts_antes before insert or update or delete on table_handouts for each row execute function table_handouts_antes();
create or replace function table_handouts_despues() returns trigger language plpgsql as $$
begin
  update table_handout_totals set given_n = given_n + new.delta, updated_at = now()
   where event_date_id = new.event_date_id and ticket_id = new.ticket_id and handout_type_id = new.handout_type_id;
  if not found then raise exception 'puerta_entrega: sin total (lo abre puerta_entrega)'; end if;
  return null;
end $$;
drop trigger if exists table_handouts_despues on table_handouts;
create trigger table_handouts_despues after insert on table_handouts for each row execute function table_handouts_despues();
create or replace function table_handout_totals_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'el total de lo entregado no se borra'; end if;
  if coalesce(current_setting('tl.puerta', true), '') <> 'si' then raise exception 'el total de lo entregado es derivado: lo lleva la base'; end if;
  if tg_op = 'UPDATE' and (new.event_date_id, new.ticket_id, new.handout_type_id, new.city_id) is distinct from (old.event_date_id, old.ticket_id, old.handout_type_id, old.city_id) then raise exception 'el total no cambia de boleto'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists table_handout_totals_antes on table_handout_totals;
create trigger table_handout_totals_antes before insert or update or delete on table_handout_totals for each row execute function table_handout_totals_antes();

-- Una entrega (+N) o un contramovimiento (−N): idempotente por op_id; la fila del total bloqueada; nunca pasa de lo esperado ni baja de 0.
create or replace function puerta_entrega(p_op uuid, p_fecha bigint, p_ticket bigint, p_type bigint, p_delta integer, p_user uuid, p_session bigint, p_business text)
returns table_handout_totals language plpgsql as $$
declare s door_sessions; x table_handout_totals; t tickets; esp int; h table_handouts;
begin
  -- Primero quién marca (sesión viva de ESA fecha o negocio dueño): ni la respuesta de un op repetido sale sin permiso.
  s := puerta_quien(p_fecha, p_session, p_user, p_business);
  perform pg_advisory_xact_lock(hashtextextended('puerta-entrega:' || p_op::text, 0));
  select * into h from table_handouts where op_id = p_op;
  if found then
    if h.event_date_id <> p_fecha or h.ticket_id <> p_ticket or h.handout_type_id <> p_type then raise exception 'puerta_entrega: ese id de entrega es de otra'; end if;
    select * into x from table_handout_totals where event_date_id = h.event_date_id and ticket_id = h.ticket_id and handout_type_id = h.handout_type_id;
    return x;
  end if;
  if p_delta is null or p_delta = 0 or p_delta not between -50 and 50 then raise exception 'puerta_entrega: cantidad no válida'; end if;
  select * into t from tickets where id = p_ticket;
  -- La misma regla que la entrada (bol_vale_en): en un evento de varios días, el boleto vale en las fechas que cubre.
  if not found or not bol_vale_en(t.id, p_fecha) or t.status not in ('valid', 'used') then raise exception 'puerta_mesa: ese boleto no es de esta fecha'; end if;
  esp := coalesce(puerta_entrega_esperada(p_type, p_ticket), 0);
  if esp = 0 then raise exception 'puerta_entrega_no_aplica: eso no se le entrega a este boleto'; end if;
  perform set_config('tl.puerta', 'si', true);
  insert into table_handout_totals (event_date_id, ticket_id, handout_type_id, city_id, expected_n) values (p_fecha, p_ticket, p_type, t.city_id, esp) on conflict do nothing;
  select * into x from table_handout_totals where event_date_id = p_fecha and ticket_id = p_ticket and handout_type_id = p_type for update;
  -- Lo esperado se refresca (el negocio cambió la cantidad o el boleto): nunca por debajo de lo ya entregado.
  if x.expected_n <> greatest(esp, x.given_n) then
    update table_handout_totals set expected_n = greatest(esp, x.given_n) where event_date_id = p_fecha and ticket_id = p_ticket and handout_type_id = p_type returning * into x;
  end if;
  if x.given_n + p_delta < 0 or x.given_n + p_delta > x.expected_n then
    perform set_config('tl.puerta', '', true);
    raise exception 'puerta_entrega_tope: lleva % de %', x.given_n, x.expected_n;
  end if;
  insert into table_handouts (op_id, event_date_id, city_id, ticket_id, handout_type_id, delta, session_id, source, by_user)
  values (p_op, p_fecha, t.city_id, p_ticket, p_type, p_delta, s.id, case when s.id is null then 'panel' else 'puerta' end, p_user);
  select * into x from table_handout_totals where event_date_id = p_fecha and ticket_id = p_ticket and handout_type_id = p_type;
  perform set_config('tl.puerta', '', true);
  return x;
end $$;

-- ══ 9 · Exportaciones (SOLO INSERCIÓN) ══
create table if not exists door_exports (
  id            bigint generated always as identity primary key,
  event_id      bigint not null references events (id),
  event_date_id bigint references event_dates (id),
  business_id   text not null references businesses (id),
  city_id       text not null references cities (id),
  kind          text not null check (kind in ('asistencia', 'cierre', 'historial', 'auditoria_escaneos', 'auditoria_sesiones', 'auditoria_negocio')),
  by_user       uuid not null references users (id),
  by_role       text not null check (by_role in ('negocio', 'admin')),
  reason        text check (char_length(reason) <= 300),
  rows_n        integer not null check (rows_n >= 0),
  capped        boolean not null default false,            -- se llegó al tope de filas (el CSV lo dice; nunca se recorta en silencio)
  filters       jsonb not null default '{}'::jsonb,
  at            timestamptz not null default now(),
  check (by_role <> 'admin' or char_length(btrim(coalesce(reason, ''))) >= 5),
  check (by_role = 'admin' or kind in ('asistencia', 'cierre', 'historial'))
);
create index if not exists door_exports_evento_idx on door_exports (event_id, at desc);
create or replace function door_exports_antes() returns trigger language plpgsql as $$
declare e events;
begin
  if tg_op <> 'INSERT' then raise exception 'door_exports es solo de inserción'; end if;
  select * into e from events where id = new.event_id;
  if not found then raise exception 'ese evento no existe'; end if;
  if new.event_date_id is not null and not exists (select 1 from event_dates d where d.id = new.event_date_id and d.event_id = new.event_id) then raise exception 'esa fecha no es de ese evento'; end if;
  new.business_id := e.business_id; new.city_id := e.city_id; new.at := now();
  if new.by_role = 'admin' and not exists (select 1 from staff_members m join role_permissions p on p.role = m.role
                                            where m.user_id = new.by_user and m.status = 'active' and p.section = 'evt' and p.action = 'exportar' and p.allowed) then
    raise exception 'puerta_exportar: exportar desde el Super Admin pide evt:exportar';
  end if;
  if new.by_role = 'negocio' and not exists (select 1 from business_members m where m.business_id = e.business_id and m.user_id = new.by_user and m.status = 'active'
                                                and (m.kind = 'owner' or m.panel_access && array['all', 'evt']::text[])) then
    raise exception 'puerta_exportar: exportar pide la parte «evt» del negocio';
  end if;
  return new;
end $$;
drop trigger if exists door_exports_antes on door_exports;
create trigger door_exports_antes before insert or update or delete on door_exports for each row execute function door_exports_antes();

-- ══ Concurrencia del escaneo ══
-- puerta_registrar (0112) + las reglas del negocio: con el freno al 100 % (capacity_stop, encendido si no hay reglas) el aforo que manda es el del
-- negocio (capacity) o el de 0112 (del día / cupo del RSVP). La fila de la fecha y después el contador de la puerta se bloquean (for no key update)
-- ANTES de comparar: dos escaneos a la vez con un lugar libre → uno entra, el otro «aforo lleno». Sin freno, solo frena el aforo por puerta (door_caps).
-- ORDEN ÚNICO DE CANDADOS en todos los caminos de la puerta: event_dates → door_counts → door_counts_hourly (aquí, en ticket_scans_despues y en
-- ticket_scan_fixes_despues). Con el orden al revés, subir una cola (puerta_rehacer: la corrección toma el contador de OTRA puerta y la fecha, y el
-- escaneo nuevo el de la suya) y un escaneo en línea en esa puerta se abrazaban (guardián puertaCandadosEnOrden).
-- La Noche (lista de reservas) también cuenta para el aforo: el aforo nunca se pasa. Lo de SIN CONEXIÓN (puerta_registrar_offline) no frena: la persona
-- ya entró cuando el teléfono lo decidió sin señal; se registra tal cual y se ve en el monitor.
create or replace function puerta_registrar(p_scan uuid, s door_sessions, p_kind text, p_ticket bigint, p_rsvp bigint, p_noche bigint, p_code_hash text, p_dir text,
                                            p_k int, p_first int, p_result text, p_manual text, p_at_device timestamptz, p_offline boolean) returns ticket_scans language plpgsql as $$
declare sc ticket_scans; d event_dates; e events; rg event_door_rules; cap int; dcap int; dentro int; r text := p_result; k int := coalesce(p_k, 0); f int := coalesce(p_first, 0);
begin
  if r in ('valid', 'manual', 'count') and p_dir = 'in' and k > 0 then
    perform set_config('tl.puerta', 'si', true);
    select * into d from event_dates where id = s.event_date_id for no key update;
    insert into door_counts (event_date_id, door_name, city_id) values (s.event_date_id, s.door_name, s.city_id) on conflict do nothing;
    select inside_n into dentro from door_counts where event_date_id = s.event_date_id and door_name = s.door_name for no key update;
    select * into e from events where id = d.event_id;
    select * into rg from event_door_rules where event_id = e.id;
    -- El freno (encendido si no hay reglas) usa EL aforo de la fecha (puerta_aforo: el del negocio, el del día, el de RSVP o, con boletos, lo que se puede
    -- vender: boletos (las cortesías salen del mismo cupo) y asientos de mesas). Antes, un evento con boletos sin aforo puesto quedaba sin tope (cap 0)
    -- mientras el panel decía que la puerta no deja entrar al 100 %.
    cap := case when not coalesce(rg.capacity_stop, true) then 0
                else coalesce(puerta_aforo(d.id), 0) end;
    dcap := coalesce((e.door_caps ->> s.door_name)::int, 0);
    if (cap > 0 and d.inside_n + k > cap) or (dcap > 0 and dentro + k > dcap) then r := 'over_capacity'; k := 0; f := 0; end if;
  end if;
  if r not in ('valid', 'manual', 'count') then k := 0; f := 0; end if;
  perform set_config('tl.puerta', 'si', true);
  insert into ticket_scans (id, event_date_id, event_id, city_id, session_id, user_id, door_name, device, ticket_id, rsvp_id, noche_res_id, code_hash, kind, direction,
                            admits_n, first_n, result, manual_reason, at_device, offline, resolution)
  values (p_scan, s.event_date_id, s.event_id, s.city_id, s.id, s.user_id, s.door_name, s.device, p_ticket, p_rsvp, p_noche, p_code_hash, p_kind, p_dir,
          k, f, r, case when r = 'manual' then coalesce(p_manual, 'manual') end, p_at_device, coalesce(p_offline, false),
          case when r in ('valid', 'manual', 'count') then 'accepted' else 'rejected' end)
  returning * into sc;
  perform set_config('tl.puerta', '', true);
  return sc;
end $$;

-- puerta_entrada (0112) con la hora de cerrar de puerta_cierre_at (door_close_at o door_close_after_min). Lo demás, igual.
create or replace function puerta_entrada(p_scan uuid, p_session bigint, p_user uuid, p_ticket bigint, p_ver int, p_code_hash text, p_dir text, p_n int, p_manual text,
                                          p_at_device timestamptz default null, p_offline boolean default false, p_forged boolean default false) returns ticket_scans language plpgsql as $$
declare sc ticket_scans; s door_sessions; d event_dates; e events; t tickets; x ticket_entries; r text; k int := 0; f int := 0; quedan int;
begin
  sc := puerta_repetido(p_scan);
  if sc.id is not null then return sc; end if;
  s := puerta_sesion(p_session, p_user);
  if p_dir not in ('in', 'out') then raise exception 'puerta_direccion'; end if;
  select * into d from event_dates where id = s.event_date_id;
  select * into e from events where id = d.event_id;
  if p_ticket is null then
    -- Un QR que no es de To'Latino (firma mala, llave de otro entorno) o un código que no existe: queda su huella, nunca el texto.
    return puerta_registrar(p_scan, s, 'unknown', null, null, null, p_code_hash, p_dir, 0, 0, case when p_forged then 'forged' else 'not_found' end, null, p_at_device, p_offline);
  end if;
  select * into t from tickets where id = p_ticket for update;
  if not found then return puerta_registrar(p_scan, s, 'unknown', null, null, null, p_code_hash, p_dir, 0, 0, 'not_found', null, p_at_device, p_offline); end if;
  if t.event_id <> d.event_id then r := 'wrong_event';
  elsif t.status = 'void' then r := 'void';
  elsif t.status = 'refunded' then r := 'refunded';
  elsif t.status = 'replaced' or (p_ver is not null and p_ver <> t.qr_ver) then r := 'replaced';
  elsif exists (select 1 from ticket_transfers z where z.ticket_id = t.id and z.status = 'pending' and z.kind = 'transfer') then r := 'pending_transfer';
  elsif not bol_vale_en(t.id, d.id) then r := 'wrong_day';
  elsif t.status not in ('valid', 'used') then r := 'void';
  end if;
  if r is not null then
    return puerta_registrar(p_scan, s, 'ticket', case when r = 'wrong_event' then null else t.id end, null, null, case when r = 'wrong_event' then p_code_hash end, p_dir, 0, 0, r, null, p_at_device, p_offline);
  end if;
  perform set_config('tl.puerta', 'si', true);
  insert into ticket_entries (ticket_id, event_date_id, city_id, admits) values (t.id, d.id, d.city_id, t.admits) on conflict do nothing;
  select * into x from ticket_entries where ticket_id = t.id and event_date_id = d.id for update;
  if p_dir = 'out' then
    if not e.reentry then r := 'no_reentry';
    elsif x.inside_n = 0 then r := 'not_inside';
    else k := least(greatest(coalesce(p_n, x.inside_n), 1), x.inside_n); r := 'valid';
    end if;
  elsif x.entered_n < x.admits then
    quedan := x.admits - x.entered_n;
    k := least(greatest(coalesce(p_n, quedan), 1), quedan); f := k;
    if now() > coalesce(puerta_cierre_at(d.id), 'infinity'::timestamptz) then r := 'door_closed'; k := 0; f := 0;
    else r := case when p_manual is not null then 'manual' else 'valid' end; end if;
  elsif e.reentry and x.inside_n < x.entered_n then
    quedan := x.entered_n - x.inside_n;
    k := least(greatest(coalesce(p_n, quedan), 1), quedan); r := case when p_manual is not null then 'manual' else 'valid' end;
  else r := 'already_used';
  end if;
  sc := puerta_registrar(p_scan, s, 'ticket', t.id, null, null, null, p_dir, k, f, r, p_manual, p_at_device, p_offline);
  if sc.resolution = 'accepted' then
    perform set_config('tl.puerta', 'si', true);
    update ticket_entries set entered_n = entered_n + sc.first_n,
                              inside_n = case when p_dir = 'in' then inside_n + sc.admits_n else inside_n - sc.admits_n end,
                              first_at = coalesce(first_at, now()), first_door = coalesce(first_door, s.door_name), last_at = now(), last_door = s.door_name
     where ticket_id = t.id and event_date_id = d.id;
    perform set_config('tl.puerta', '', true);
    -- La primera entrada aceptada deja el boleto «usado» (no se transfiere ni se cancela; un pase sigue entrando cada día por ticket_entries).
    if t.status = 'valid' and sc.first_n > 0 then update tickets set status = 'used' where id = t.id; end if;
  end if;
  return sc;
end $$;

create or replace function puerta_rsvp(p_scan uuid, p_session bigint, p_user uuid, p_rsvp bigint, p_n int, p_at_device timestamptz default null, p_offline boolean default false)
returns ticket_scans language plpgsql as $$
declare sc ticket_scans; s door_sessions; d event_dates; e events; v rsvps; r text; k int := 0; quedan int;
begin
  sc := puerta_repetido(p_scan);
  if sc.id is not null then return sc; end if;
  s := puerta_sesion(p_session, p_user);
  select * into d from event_dates where id = s.event_date_id;
  select * into e from events where id = d.event_id;
  select * into v from rsvps where id = p_rsvp for update;
  if not found then return puerta_registrar(p_scan, s, 'unknown', null, null, null, null, 'in', 0, 0, 'not_found', null, p_at_device, p_offline); end if;
  if v.event_id <> d.event_id then return puerta_registrar(p_scan, s, 'rsvp', null, null, null, null, 'in', 0, 0, 'wrong_event', null, p_at_device, p_offline); end if;
  if v.event_date_id <> d.id then r := 'wrong_day';
  elsif v.status = 'cancelled' then r := 'void';
  elsif v.arrived_n >= v.party then r := 'already_used';
  elsif now() > coalesce(puerta_cierre_at(d.id), 'infinity'::timestamptz) then r := 'door_closed';
  else quedan := v.party - v.arrived_n; k := least(greatest(coalesce(p_n, quedan), 1), quedan); r := 'valid';
  end if;
  sc := puerta_registrar(p_scan, s, 'rsvp', null, v.id, null, null, 'in', k, k, r, null, p_at_device, p_offline);
  if sc.resolution = 'accepted' then
    perform set_config('tl.puerta', 'si', true);
    update rsvps set arrived_n = arrived_n + sc.admits_n, status = 'attended' where id = v.id;
    perform set_config('tl.puerta', '', true);
  end if;
  return sc;
end $$;

create or replace function puerta_contar(p_scan uuid, p_session bigint, p_user uuid, p_n int, p_dir text, p_at_device timestamptz default null, p_offline boolean default false)
returns ticket_scans language plpgsql as $$
declare sc ticket_scans; s door_sessions; d event_dates; e events; k int := least(greatest(coalesce(p_n, 1), 1), 20); dentro int;
begin
  sc := puerta_repetido(p_scan);
  if sc.id is not null then return sc; end if;
  s := puerta_sesion(p_session, p_user);
  if p_dir not in ('in', 'out') then raise exception 'puerta_direccion'; end if;
  select * into d from event_dates where id = s.event_date_id;
  select * into e from events where id = d.event_id;
  if e.entry <> 'free' then raise exception 'puerta_no_cuenta: este evento entra con boleto o RSVP'; end if;
  if p_dir = 'out' then
    select inside_n into dentro from door_counts where event_date_id = d.id and door_name = s.door_name;
    k := least(k, coalesce(dentro, 0));
    if k = 0 then return puerta_registrar(p_scan, s, 'count', null, null, null, null, 'out', 0, 0, 'not_inside', null, p_at_device, p_offline); end if;
    return puerta_registrar(p_scan, s, 'count', null, null, null, null, 'out', k, 0, 'count', null, p_at_device, p_offline);
  end if;
  if now() > coalesce(puerta_cierre_at(d.id), 'infinity'::timestamptz) then
    return puerta_registrar(p_scan, s, 'count', null, null, null, null, 'in', 0, 0, 'door_closed', null, p_at_device, p_offline);
  end if;
  return puerta_registrar(p_scan, s, 'count', null, null, null, null, 'in', k, k, 'count', null, p_at_device, p_offline);
end $$;

-- Después de cada escaneo (0112): los derivados por puerta y de la fecha, el aviso en vivo, y ahora también los contadores por hora (por la hora que
-- cuenta) y los intentos en serie: con puerta_serie_n rechazos del mismo boleto (o de la misma huella de código) en puerta_serie_min minutos se abre UNA
-- incidencia «serie» escalada (source sistema; candado por fecha y clave, y el índice único lo asegura).
create or replace function ticket_scans_despues() returns trigger language plpgsql as $$
declare dentro int := case when new.resolution <> 'accepted' then 0 when new.direction = 'in' then new.admits_n else -new.admits_n end;
        clave text; n int;
begin
  perform 1 from event_dates where id = new.event_date_id for no key update;   -- orden único: la fecha, después el contador de la puerta y el de la hora
  insert into door_counts (event_date_id, door_name, city_id) values (new.event_date_id, new.door_name, new.city_id) on conflict do nothing;
  update door_counts set inside_n = greatest(0, inside_n + dentro), entered_n = entered_n + new.first_n, scans_n = scans_n + 1,
                         rejected_n = rejected_n + case when new.resolution = 'rejected' then 1 else 0 end,
                         dup_n = dup_n + case when new.resolution = 'duplicate' or new.result = 'already_used' then 1 else 0 end
   where event_date_id = new.event_date_id and door_name = new.door_name;
  insert into door_counts_hourly as h (event_date_id, door_name, hour_at, city_id, entered_n, exited_n, rejected_n, dup_n, scans_n)
  values (new.event_date_id, new.door_name, date_trunc('hour', coalesce(new.at_eff, new.at_server)), new.city_id, new.first_n,
          case when new.resolution = 'accepted' and new.direction = 'out' then new.admits_n else 0 end,
          case when new.resolution = 'rejected' then 1 else 0 end, case when new.resolution = 'duplicate' or new.result = 'already_used' then 1 else 0 end, 1)
  on conflict (event_date_id, door_name, hour_at) do update set entered_n = h.entered_n + excluded.entered_n, exited_n = h.exited_n + excluded.exited_n,
     rejected_n = h.rejected_n + excluded.rejected_n, dup_n = h.dup_n + excluded.dup_n, scans_n = h.scans_n + 1;
  if dentro <> 0 or new.first_n > 0 then
    perform set_config('tl.evt_derivado', 'si', true);
    update event_dates set inside_n = greatest(0, inside_n + dentro), entered_n = entered_n + new.first_n where id = new.event_date_id;
    perform set_config('tl.evt_derivado', '', true);
  end if;
  if not new.offline and new.resolution <> 'accepted' and new.result in ('already_used', 'void', 'refunded', 'replaced', 'pending_transfer', 'forged', 'not_found', 'wrong_event', 'wrong_day')
     and (new.ticket_id is not null or new.code_hash is not null) then
    clave := coalesce(new.ticket_id::text, new.code_hash);
    perform pg_advisory_xact_lock(hashtextextended('puerta-serie:' || new.event_date_id::text || ':' || clave, 0));
    if not exists (select 1 from door_incidents i where i.event_date_id = new.event_date_id and i.kind = 'serie' and coalesce(i.ticket_id::text, i.code_hash) = clave) then
      select count(*) into n from ticket_scans x
       where x.event_date_id = new.event_date_id and not x.offline and x.resolution <> 'accepted'
         and x.result in ('already_used', 'void', 'refunded', 'replaced', 'pending_transfer', 'forged', 'not_found', 'wrong_event', 'wrong_day')
         and (case when new.ticket_id is not null then x.ticket_id = new.ticket_id else x.code_hash = new.code_hash end)
         and x.at_server > now() - make_interval(mins => cfg_int('puerta_serie_min'));
      if n >= cfg_int('puerta_serie_n') then
        insert into door_incidents (event_date_id, event_id, business_id, city_id, session_id, ticket_id, kind, note, by_user, scan_id, auto, code_hash)
        values (new.event_date_id, new.event_id, '', new.city_id, new.session_id, new.ticket_id, 'serie', '', new.user_id, new.id, true, case when new.ticket_id is null then new.code_hash end);
      end if;
    end if;
  end if;
  perform pg_notify('puerta', new.event_date_id::text);
  return null;
end $$;

-- Después de una corrección (0113): mueve también el contador de la hora de ese escaneo.
create or replace function ticket_scan_fixes_despues() returns trigger language plpgsql as $$
declare sc ticket_scans; p record; dd int; df int; dp int; dr int; dx int;
begin
  select * into sc from ticket_scans where id = new.scan_id;
  select x.result, x.resolution, x.admits_n, x.first_n into p from ticket_scan_fixes x where x.scan_id = new.scan_id and x.id < new.id order by x.id desc limit 1;
  if not found then select sc.result, sc.resolution, sc.admits_n, sc.first_n into p; end if;
  perform 1 from event_dates where id = sc.event_date_id for no key update;   -- orden único: la fecha, después el contador de la puerta y el de la hora
  dd := (case when new.resolution = 'accepted' then case when sc.direction = 'in' then new.admits_n else -new.admits_n end else 0 end)
      - (case when p.resolution = 'accepted' then case when sc.direction = 'in' then p.admits_n else -p.admits_n end else 0 end);
  df := new.first_n - p.first_n;
  dp := (case when new.resolution = 'duplicate' or new.result = 'already_used' then 1 else 0 end) - (case when p.resolution = 'duplicate' or p.result = 'already_used' then 1 else 0 end);
  dr := (case when new.resolution = 'rejected' then 1 else 0 end) - (case when p.resolution = 'rejected' then 1 else 0 end);
  dx := case when sc.direction = 'out' then (case when new.resolution = 'accepted' then new.admits_n else 0 end) - (case when p.resolution = 'accepted' then p.admits_n else 0 end) else 0 end;
  update door_counts set inside_n = greatest(0, inside_n + dd), entered_n = greatest(0, entered_n + df), dup_n = greatest(0, dup_n + dp), rejected_n = greatest(0, rejected_n + dr)
   where event_date_id = sc.event_date_id and door_name = sc.door_name;
  update door_counts_hourly set entered_n = greatest(0, entered_n + df), exited_n = greatest(0, exited_n + dx), dup_n = greatest(0, dup_n + dp), rejected_n = greatest(0, rejected_n + dr)
   where event_date_id = sc.event_date_id and door_name = sc.door_name and hour_at = date_trunc('hour', coalesce(sc.at_eff, sc.at_server));
  if dd <> 0 or df <> 0 then
    perform set_config('tl.evt_derivado', 'si', true);
    update event_dates set inside_n = greatest(0, inside_n + dd), entered_n = greatest(0, entered_n + df) where id = sc.event_date_id;
    perform set_config('tl.evt_derivado', '', true);
  end if;
  perform pg_notify('puerta', sc.event_date_id::text);
  return null;
end $$;

-- puerta_rehacer (0113) + el que ganó en cada corrección que deja un escaneo como «duplicate» (first_scan_id; el nuevo lo pone ticket_scans_antes).
create or replace function puerta_rehacer(t tickets, d event_dates, e events, s door_sessions, p_scan uuid, p_dir text, p_asked int, p_eff timestamptz, p_manual text,
                                          p_at_device timestamptz, p_offset int, p_skew boolean, p_local_res text, p_sync bigint) returns ticket_scans language plpgsql as $$
declare c record; ent int := 0; dentro int := 0; k int; f int; res text; resl text; nres text := 'already_used'; nresl text := 'duplicate'; nk int := 0; nf int := 0;
        pa timestamptz; pd text; ua timestamptz; ud text; gana uuid; gana_door text; gana_at timestamptz; pierden uuid[] := '{}'; x ticket_entries; nsc ticket_scans; z uuid;
begin
  perform set_config('tl.puerta', 'si', true);
  insert into ticket_entries (ticket_id, event_date_id, city_id, admits) values (t.id, d.id, d.city_id, t.admits) on conflict do nothing;
  select * into x from ticket_entries where ticket_id = t.id and event_date_id = d.id for update;
  for c in
    select q.* from (
      select ef.id, ef.direction as dir, greatest(1, coalesce(ef.asked_n, nullif(ef.orig_admits, 0), 1))::int as asked, ef.at_eff as eff, ef.at_server as srv, ef.door_name as door,
             ef.result, ef.resolution, ef.admits_n::int as admits_n, ef.first_n::int as first_n, ef.manual_reason as manual, false as nuevo
        from ticket_scans_ef ef
       where ef.ticket_id = t.id and ef.event_date_id = d.id and ef.kind = 'ticket'
         and ((not ef.offline and ef.orig_resolution = 'accepted') or (ef.offline and ef.local_in and ef.orig_result in ('valid', 'manual', 'already_used', 'not_inside')))
      union all
      select p_scan, p_dir, p_asked, p_eff, clock_timestamp(), s.door_name, null, null, null, null, p_manual, true
    ) q order by q.eff, q.srv, q.id
  loop
    if c.dir = 'in' then
      if ent < t.admits then k := least(c.asked, t.admits - ent); f := k; ent := ent + k; dentro := dentro + k; res := case when c.manual is not null then 'manual' else 'valid' end; resl := 'accepted';
      elsif e.reentry and dentro < ent then k := least(c.asked, ent - dentro); f := 0; dentro := dentro + k; res := case when c.manual is not null then 'manual' else 'valid' end; resl := 'accepted';
      else k := 0; f := 0; res := 'already_used'; resl := 'duplicate';
      end if;
    elsif dentro > 0 then k := least(c.asked, dentro); f := 0; dentro := dentro - k; res := 'valid'; resl := 'accepted';
    else k := 0; f := 0; res := 'not_inside'; resl := 'rejected';
    end if;
    if resl = 'accepted' and c.dir = 'in' then
      if pa is null then pa := c.eff; pd := c.door; gana := c.id; gana_door := c.door; gana_at := c.eff; end if;
      ua := c.eff; ud := c.door;
    end if;
    if resl = 'duplicate' then pierden := pierden || c.id; end if;
    if c.nuevo then nres := res; nresl := resl; nk := k; nf := f;
    elsif (c.result, c.resolution, c.admits_n, c.first_n) is distinct from (res, resl, k, f) then
      perform set_config('tl.puerta', 'si', true);
      insert into ticket_scan_fixes (scan_id, event_date_id, city_id, ticket_id, result, resolution, admits_n, first_n, sync_id, first_scan_id)
      values (c.id, d.id, d.city_id, t.id, res, resl, k, f, p_sync, case when resl = 'duplicate' then gana end);
    end if;
  end loop;
  nsc := puerta_registrar_offline(p_scan, s, 'ticket', t.id, null, null, p_dir, nk, nf, nres, nresl, p_manual, p_at_device, p_eff, p_offset, p_skew, p_asked, true, p_local_res, p_sync);
  perform set_config('tl.puerta', 'si', true);
  update ticket_entries set entered_n = greatest(entered_n, ent), inside_n = least(greatest(dentro, 0), greatest(entered_n, ent)),
                            first_at = coalesce(pa, first_at), first_door = coalesce(pd, first_door), last_at = coalesce(ua, last_at), last_door = coalesce(ud, last_door)
   where ticket_id = t.id and event_date_id = d.id;
  if t.status = 'valid' and ent > 0 then update tickets set status = 'used' where id = t.id; end if;
  -- Un duplicado no deshace nada (la persona ya entró): una incidencia por escaneo de más, con quién ganó (puerta y hora). Nace escalada (0319).
  foreach z in array pierden loop
    insert into door_incidents (event_date_id, event_id, business_id, city_id, session_id, ticket_id, kind, note, by_user, scan_id, other_scan_id, auto)
    select d.id, e.id, e.business_id, d.city_id, x2.session_id, t.id, 'duplicado', '', s.user_id, z, gana, true from ticket_scans x2 where x2.id = z
    on conflict (scan_id, kind) where auto do nothing;
  end loop;
  perform set_config('tl.puerta', '', true);
  return nsc;
end $$;

-- ══ 12 · El aviso al dueño al llegar al % del aforo (una vez por fecha; push y campana, sin SMS) ══
-- door_capacity_alerts (nada se borra; solo se marca sent_at una vez): un aviso por fecha y aforo. puerta_aviso_aforo la pone en una sola sentencia solo si el aviso
-- está encendido, hay aforo y adentro ya está en el % (on conflict: dos puertas a la vez → un aviso). El servidor manda el aviso con lo que devuelve.
create table if not exists door_capacity_alerts (
  event_date_id bigint not null references event_dates (id),
  event_id      bigint not null references events (id),
  business_id   text not null references businesses (id),
  city_id       text not null references cities (id),
  pct           smallint not null check (pct between 50 and 100),
  inside_n      integer not null check (inside_n >= 0),
  capacity      integer not null check (capacity >= 1),
  at            timestamptz not null default now(),
  sent_at       timestamptz,                          -- cuando el aviso quedó mandado; sin él, la próxima entrada lo vuelve a intentar
  primary key (event_date_id, capacity)               -- un aviso por fecha y aforo: si el dueño sube el aforo, el % del nuevo avisa otra vez
);
create or replace function door_capacity_alerts_antes() returns trigger language plpgsql as $$
declare d event_dates; e events;
begin
  if tg_op = 'DELETE' then raise exception 'el aviso de aforo no se borra'; end if;
  if tg_op = 'UPDATE' then
    -- Lo único que cambia: la marca de que el aviso salió (una vez). Lo demás queda como pasó.
    if old.sent_at is null and new.sent_at is not null and (new.event_date_id, new.event_id, new.business_id, new.city_id, new.pct, new.inside_n, new.capacity, new.at)
       is not distinct from (old.event_date_id, old.event_id, old.business_id, old.city_id, old.pct, old.inside_n, old.capacity, old.at) then
      new.sent_at := now();
      return new;
    end if;
    raise exception 'el aviso de aforo queda como salió (solo se marca una vez que se mandó)';
  end if;
  select * into d from event_dates where id = new.event_date_id;
  select * into e from events where id = d.event_id;
  new.event_id := e.id; new.business_id := e.business_id; new.city_id := d.city_id; new.at := now(); new.sent_at := null;
  return new;
end $$;
drop trigger if exists door_capacity_alerts_antes on door_capacity_alerts;
create trigger door_capacity_alerts_antes before insert or update or delete on door_capacity_alerts for each row execute function door_capacity_alerts_antes();
create or replace function puerta_aviso_aforo(p_fecha bigint) returns door_capacity_alerts language plpgsql as $$
declare d event_dates; r event_door_rules; a int; p int; x door_capacity_alerts;
begin
  select * into d from event_dates where id = p_fecha;
  if not found then return null; end if;
  select * into r from event_door_rules where event_id = d.event_id;
  if r.event_id is not null and not r.capacity_alert then return null; end if;
  a := puerta_aforo(p_fecha);
  p := coalesce(r.capacity_alert_pct, cfg_int('puerta_aforo_alerta_pct'));
  if a is null or a <= 0 or d.inside_n * 100 < a * p then return null; end if;
  insert into door_capacity_alerts (event_date_id, event_id, business_id, city_id, pct, inside_n, capacity)
  values (p_fecha, d.event_id, '', d.city_id, p, d.inside_n, a) on conflict (event_date_id, capacity) do nothing returning * into x;
  -- Ya estaba: si su aviso no quedó mandado (falló la vez anterior), se intenta otra vez; el aviso al dueño no se repite (notif_once por fecha y aforo).
  if x.event_date_id is null then select * into x from door_capacity_alerts where event_date_id = p_fecha and capacity = a and sent_at is null; end if;
  return x;
end $$;
-- El servidor marca que el aviso salió (solo esa columna, una vez: door_capacity_alerts_antes).
create or replace function puerta_aviso_aforo_enviado(p_fecha bigint, p_cap integer) returns void language sql as $$
  update door_capacity_alerts set sent_at = now() where event_date_id = p_fecha and capacity = p_cap and sent_at is null
$$;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, app, biz_pref, title, body) values
  ('puerta_aforo', 'biz', null, false, 'nunca', true, 'negocio', 'eventos', '{"es":"{evento} va en el {pct} % del aforo","en":"{evento} is at {pct}% of capacity"}',
   '{"es":"Adentro: {adentro} de {aforo}. Al 100 % la puerta no deja entrar a más. Si abriste otra zona, sube el aforo desde el panel con su motivo.","en":"Inside: {adentro} of {aforo}. At 100% the door lets no one else in. If you opened another area, raise the capacity from the dashboard with a reason."}')
on conflict (key) do update set grp = excluded.grp, pref = excluded.pref, sms = excluded.sms, sms_mode = excluded.sms_mode, push = excluded.push, app = excluded.app, biz_pref = excluded.biz_pref, title = excluded.title, body = excluded.body;

-- ══ 13 · «Mandar el código otra vez» a un portero invitado (con tope diario por portero; SOLO INSERCIÓN) ══
-- El teléfono nunca sale: lo descifra el servidor y el aviso va por el mismo canal de la invitación (puerta_invitado). Un código vencido se renueva (7 días).
create table if not exists door_staff_resends (
  id            bigint generated always as identity primary key,
  door_staff_id bigint not null references door_staff (id),
  business_id   text not null references businesses (id),
  city_id       text not null references cities (id),
  renewed       boolean not null default false,     -- el código estaba vencido y se dio uno nuevo
  by_user       uuid not null references users (id),
  at            timestamptz not null default now()
);
create index if not exists door_staff_resends_portero_idx on door_staff_resends (door_staff_id, at desc);
create or replace function door_staff_resends_antes() returns trigger language plpgsql as $$
declare f door_staff; n int;
begin
  if tg_op <> 'INSERT' then raise exception 'un reenvío queda como pasó (solo inserción)'; end if;
  select * into f from door_staff where id = new.door_staff_id for update;
  if not found or f.business_id is distinct from new.business_id or f.status <> 'invited' then raise exception 'puerta_reenvio: ese portero no está invitado en tu negocio'; end if;
  select count(*) into n from door_staff_resends where door_staff_id = new.door_staff_id and at > now() - interval '1 day';
  if n >= cfg_int('puerta_reenvio_dia_max') then raise exception 'puerta_reenvio_tope: ya se mandó % veces hoy', n; end if;
  new.city_id := f.city_id; new.at := now();
  return new;
end $$;
drop trigger if exists door_staff_resends_antes on door_staff_resends;
create trigger door_staff_resends_antes before insert or update or delete on door_staff_resends for each row execute function door_staff_resends_antes();

-- Los contadores por hora de lo que ya se escaneó (una vez; las corrientes los lleva el trigger).
select set_config('tl.puerta', 'si', true);
insert into door_counts_hourly (event_date_id, door_name, hour_at, city_id, entered_n, exited_n, rejected_n, dup_n, scans_n)
select ef.event_date_id, ef.door_name, date_trunc('hour', ef.at_eff), min(ef.city_id),
       sum(ef.first_n)::int, sum(case when ef.resolution = 'accepted' and ef.direction = 'out' then ef.admits_n else 0 end)::int,
       count(*) filter (where ef.resolution = 'rejected')::int, count(*) filter (where ef.resolution = 'duplicate' or ef.result = 'already_used')::int, count(*)::int
  from ticket_scans_ef ef
 group by ef.event_date_id, ef.door_name, date_trunc('hour', ef.at_eff)
on conflict (event_date_id, door_name, hour_at) do nothing;
select set_config('tl.puerta', '', true);

commit;
