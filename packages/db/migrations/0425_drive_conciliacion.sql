-- 0425 · 9dd-9 (BN; plan docs/diseno/plan/doordash-drive.md §4.9, §2.6, §6.2 «driveConciliado», §8 «0425») · DoorDash Drive: la CONCILIACIÓN DIARIA.
-- El libro con DoorDash (drive_ledger, 0423) contra el reporte de DoorDash (Reporting API DRIVE_INVOICE_TRANSACTIONS cuando den el acceso; mientras tanto, el
-- CSV del portal que el equipo sube en Super Admin › Transacciones › DoorDash › Conciliación), entrega por entrega (external_delivery_id), por día y ciudad.
-- Se toma de 0141 (la conciliación con Stripe): una CORRIDA por día y ciudad con sus diferencias escritas juntas (solo inserción; la base cuenta las
-- diferencias al confirmar), la llave estable de cada diferencia (la misma en otra corrida conserva su estado) y las notas de quién la explicó o la cerró.
-- (1) drive_report_uploads: cada carga del reporte (la de la API o un CSV del equipo, con su huella, quién, por qué y sus ciudades). SOLO INSERCIÓN. Un CSV
--     cubre hasta 31 días. Un CSV se ANULA con dos firmas (drive_report_upload_notes: pedir la anulación y otra persona la confirma, o se mantiene); lo que
--     trajo una carga anulada no cuenta.
-- (2) drive_report_rows: las filas del reporte, SOLO INSERCIÓN, una por CONTENIDO (id de DoorDash, tipo, entrega, día y montos): cargar el mismo reporte dos
--     veces no duplica nada; un reporte CORREGIDO (el mismo id con otro monto) es otra versión que no se descarta: vale la de la API sobre la del CSV y, entre
--     ellas, la más nueva, y el cambio es su propia diferencia (reporte_corregido). Con el día cubierto por la API, lo que solo trajo un CSV no cuenta,
--     pero tampoco se pierde: es su propia diferencia (solo_en_csv). drive_report_links: qué carga trajo cada fila (una fila la pueden traer
--     varias; cuenta si la trajo una carga no anulada). La BASE pone la entrega, la ciudad y el negocio (por external_delivery_id; una entrega que no existe
--     aquí toma la ciudad de su id, tl-<ciudad>-…, y se queda sin entrega: es la diferencia «falta en el libro»). Una fila de otra cuenta no entra.
-- (3) drive_reconciliations: la corrida por día y ciudad (cuadra · diferencias · sin_reporte), con lo que dice el libro y lo que dice el reporte. SOLO INSERCIÓN;
--     la última de un día y ciudad es la que vale. drive_reconciliation_diffs: sus diferencias (clase, entrega, montos). SOLO INSERCIÓN.
-- (4) drive_reconciliation_notes: el estado de cada diferencia (open · explained · closed) es su última nota: «explained» con motivo; «closed» con motivo; por
--     ENCIMA de drive_conciliacion_firma_cents la cierra OTRA persona después de que la primera pidió el cierre (close_requested) POR ESE MISMO MONTO, como la
--     segunda firma de las devoluciones grandes (0310); «reopened» la vuelve a abrir. Cada nota guarda el monto que firmó: si la diferencia cambia de monto
--     después de explicada o cerrada, la reabre el sistema (reopened_auto, la única nota sin persona: drive_dif_reabrir_sola). SOLO INSERCIÓN; la base exige
--     el orden. Una diferencia grande que desaparece porque llegó un CSV del equipo no se cierra sola: la corrida la arrastra (carried) hasta que la cierran
--     dos personas.
-- (4b) drive_report_requests: el pedido de cada día a la Reporting API (su report_id para retomarlo, los intentos y cuándo se vuelve a intentar; un día
--     listo se pide una vez más a las 48 h: rounds). Estado operativo del barrido, no un registro de dinero. Las filas de la API pueden venir a ±1 día de lo
--     pedido (zona horaria de DoorDash por confirmar).
-- (5) drive_conciliacion_del_dia(día, ciudad): el estado del día (sin_correr · cuadra · open · explained · closed) y sus cuentas. Derivado, nunca una columna.
-- (6) money_alerts: la clase nueva «drive_recon» (una por clase y entrega; se reabre si la diferencia vuelve o cambia). (7) El aviso «din_aviso» al equipo de dinero sin el «Míralo en Planes ›
--     Ingresos» de din_alerta (LAUNCH 9dd-9: el enlace del aviso lleva a su pantalla). (8) La clave del tope de la segunda firma.
-- compatible: todo es nuevo (tablas, función, clave, plantilla); el check de money_alerts solo SUMA una clase. Volver atrás: la app anterior no lee nada de
-- esto. Idempotente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- La ciudad de un external_delivery_id (tl-<ciudad>-<pedido>-<intento>, 0422): la ciudad cuyo id, escrito como lo escribe la base, es el prefijo más largo.
create or replace function drive_ciudad_de_externo(p_ext text) returns text language sql stable as $$
  select c.id from cities c
   where p_ext like 'tl-' || regexp_replace(lower(c.id), '[^a-z0-9]+', '-', 'g') || '-%'
   order by length(c.id) desc limit 1
$$;

-- ════════════════════ (1) Las cargas del reporte ════════════════════
create table if not exists drive_report_uploads (
  id           bigint generated always as identity primary key,
  source       text not null check (source in ('api', 'simulador', 'csv')),
  day_from     date not null,
  day_to       date not null,
  file_sha256  text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  rows_total   integer not null check (rows_total between 0 and 50000),
  created_by   uuid references users (id),
  reason       text check (reason is null or char_length(btrim(reason)) between 3 and 200),
  cities       text[],                                                               -- las ciudades que cubre (un CSV); null = toda la cuenta (la API)
  created_at   timestamptz not null default now(),
  check (day_to >= day_from and day_to - day_from <= 62),
  check ((source = 'csv') = (created_by is not null and reason is not null)),
  check ((source = 'csv') = (cities is not null) and (cities is null or cardinality(cities) between 1 and 50)),
  check (source <> 'csv' or day_to - day_from <= 30)
);
create index if not exists drive_report_uploads_dias on drive_report_uploads (day_to desc, day_from);
create or replace function drive_report_uploads_antes() returns trigger language plpgsql as $$
begin
  new.created_at := now();
  return new;
end $$;
drop trigger if exists drive_report_uploads_antes on drive_report_uploads;
create trigger drive_report_uploads_antes before insert on drive_report_uploads for each row execute function drive_report_uploads_antes();
drop trigger if exists drive_report_uploads_inmutable on drive_report_uploads;
create trigger drive_report_uploads_inmutable before update or delete on drive_report_uploads for each row execute function reparto_solo_insercion();
drop trigger if exists drive_report_uploads_sin_truncate on drive_report_uploads;
create trigger drive_report_uploads_sin_truncate before truncate on drive_report_uploads for each statement execute function reparto_solo_insercion();

-- ════════════════════ (2) Las filas del reporte ════════════════════
create table if not exists drive_report_rows (
  id                    bigint generated always as identity primary key,
  upload_id             bigint not null references drive_report_uploads (id),
  dd_id                 text not null check (dd_id ~ '^[A-Za-z0-9._:-]{1,100}$'),
  line_type             text not null check (line_type in ('delivery', 'refund', 'cancellation', 'adjustment')),
  external_delivery_id  text not null check (external_delivery_id ~ '^tl-[a-z0-9-]{3,80}$'),
  delivery_id           bigint references drive_deliveries (id),
  city_id               text not null references cities (id),
  business_id           text references businesses (id),
  report_day            date not null,
  fee_cents             integer not null default 0 check (fee_cents between -100000 and 100000),          -- drive_fee + drive_fee_tax (y los cargos por cancelar/devolver)
  tip_cents             integer not null default 0 check (tip_cents between -100000 and 100000),
  refund_cents          integer not null default 0 check (refund_cents between 0 and 1000000),            -- lo que DoorDash devuelve (reembolsos y créditos)
  adjustment_cents      integer not null default 0 check (adjustment_cents between -100000 and 100000),
  created_at            timestamptz not null default now(),
  unique (dd_id, line_type, external_delivery_id, report_day, fee_cents, tip_cents, refund_cents, adjustment_cents)
);
create index if not exists drive_report_rows_dia on drive_report_rows (city_id, report_day);
create index if not exists drive_report_rows_externo on drive_report_rows (external_delivery_id);
create index if not exists drive_report_rows_id_dd on drive_report_rows (dd_id, line_type);
-- El barrido busca los asientos del libro nuevos desde la última corrida de su día.
create index if not exists drive_ledger_creado on drive_ledger (created_at);
-- La conciliación lee las entregas aceptadas de un día y una ciudad (la hora del Este).
create index if not exists drive_deliveries_aceptadas on drive_deliveries (city_id, accepted_at) where accepted_at is not null;

create or replace function drive_report_rows_antes() returns trigger language plpgsql as $$
declare d drive_deliveries;
begin
  -- La entrega la pone la base (nunca quien carga); sin entrega aquí, la ciudad sale del id. Sin ciudad, la fila no es de esta cuenta.
  select * into d from drive_deliveries where external_delivery_id = new.external_delivery_id;
  new.delivery_id := d.id; new.business_id := d.business_id;
  new.city_id := coalesce(d.city_id, drive_ciudad_de_externo(new.external_delivery_id));
  if new.city_id is null then raise exception 'drive: esa entrega no es de una ciudad de To''Latino (%)', new.external_delivery_id using errcode = '23514', hint = 'drive_reporte'; end if;
  -- La de la API se pide por día y DoorDash puede fecharla un día antes o después (su zona horaria, LAUNCH 9dd-10): ±1 día; un CSV, sus días exactos.
  if not exists (select 1 from drive_report_uploads u where u.id = new.upload_id
                   and new.report_day between u.day_from - (u.source <> 'csv')::int and u.day_to + (u.source <> 'csv')::int) then
    raise exception 'drive: la fila es de un día fuera de su carga' using errcode = '23514', hint = 'drive_reporte';
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists drive_report_rows_antes on drive_report_rows;
create trigger drive_report_rows_antes before insert on drive_report_rows for each row execute function drive_report_rows_antes();
drop trigger if exists drive_report_rows_inmutable on drive_report_rows;
create trigger drive_report_rows_inmutable before update or delete on drive_report_rows for each row execute function reparto_solo_insercion();
drop trigger if exists drive_report_rows_sin_truncate on drive_report_rows;
create trigger drive_report_rows_sin_truncate before truncate on drive_report_rows for each statement execute function reparto_solo_insercion();

-- Qué carga trajo cada fila (la primera la crea; las siguientes con el mismo contenido solo se enlazan). SOLO INSERCIÓN.
create table if not exists drive_report_links (
  row_id      bigint not null references drive_report_rows (id),
  upload_id   bigint not null references drive_report_uploads (id),
  created_at  timestamptz not null default now(),
  primary key (row_id, upload_id)
);
create index if not exists drive_report_links_carga on drive_report_links (upload_id);
-- El barrido busca los enlaces de los últimos días (filas que llegaron después de la última corrida de su día).
create index if not exists drive_report_links_creado on drive_report_links (created_at);
create or replace function drive_report_links_antes() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from drive_report_rows r join drive_report_uploads u on u.id = new.upload_id
                  where r.id = new.row_id and r.report_day between u.day_from - (u.source <> 'csv')::int and u.day_to + (u.source <> 'csv')::int) then
    raise exception 'drive: la fila es de un día fuera de su carga' using errcode = '23514', hint = 'drive_reporte';
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists drive_report_links_antes on drive_report_links;
create trigger drive_report_links_antes before insert on drive_report_links for each row execute function drive_report_links_antes();
drop trigger if exists drive_report_links_inmutable on drive_report_links;
create trigger drive_report_links_inmutable before update or delete on drive_report_links for each row execute function reparto_solo_insercion();
drop trigger if exists drive_report_links_sin_truncate on drive_report_links;
create trigger drive_report_links_sin_truncate before truncate on drive_report_links for each statement execute function reparto_solo_insercion();

-- Anular un CSV del equipo: una persona lo pide y OTRA lo confirma (cuenta_que_queda), o alguien lo mantiene. SOLO INSERCIÓN; la base exige el orden.
create table if not exists drive_report_upload_notes (
  id          bigint generated always as identity primary key,
  upload_id   bigint not null references drive_report_uploads (id),
  action      text not null check (action in ('annul_requested', 'annulled', 'kept')),
  staff_id    uuid not null references users (id),
  reason      text not null check (char_length(btrim(reason)) between 3 and 300),
  created_at  timestamptz not null default now()
);
create index if not exists drive_report_upload_notes_carga on drive_report_upload_notes (upload_id, id desc);
create index if not exists drive_report_upload_notes_creado on drive_report_upload_notes (created_at);
create or replace function drive_carga_anulada(p_upload bigint) returns boolean language sql stable as $$
  select coalesce((select n.action = 'annulled' from drive_report_upload_notes n where n.upload_id = p_upload order by n.id desc limit 1), false)
$$;
create or replace function drive_report_upload_notes_antes() returns trigger language plpgsql as $$
declare ult drive_report_upload_notes; src text;
begin
  perform pg_advisory_xact_lock(hashtext('drive_carga:' || new.upload_id::text));
  select source into src from drive_report_uploads where id = new.upload_id;
  if src is distinct from 'csv' then raise exception 'drive: solo se anula un CSV del equipo' using errcode = '23514', hint = 'drive_carga'; end if;
  select * into ult from drive_report_upload_notes n where n.upload_id = new.upload_id order by n.id desc limit 1;
  if ult.action = 'annulled' then raise exception 'drive: esa carga ya está anulada' using errcode = '23514', hint = 'drive_carga'; end if;
  if new.action = 'annul_requested' and ult.action is not distinct from 'annul_requested' then
    raise exception 'drive: la anulación ya está pedida' using errcode = '23514', hint = 'drive_carga';
  elsif new.action in ('annulled', 'kept') and ult.action is distinct from 'annul_requested' then
    raise exception 'drive: primero se pide la anulación' using errcode = '23514', hint = 'drive_carga';
  elsif new.action = 'annulled' and cuenta_que_queda(ult.staff_id) = cuenta_que_queda(new.staff_id) then
    raise exception 'drive: la anulación la confirma otra persona del equipo' using errcode = '23514', hint = 'drive_firma';
  end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists drive_report_upload_notes_antes on drive_report_upload_notes;
create trigger drive_report_upload_notes_antes before insert on drive_report_upload_notes for each row execute function drive_report_upload_notes_antes();
drop trigger if exists drive_report_upload_notes_inmutable on drive_report_upload_notes;
create trigger drive_report_upload_notes_inmutable before update or delete on drive_report_upload_notes for each row execute function reparto_solo_insercion();
drop trigger if exists drive_report_upload_notes_sin_truncate on drive_report_upload_notes;
create trigger drive_report_upload_notes_sin_truncate before truncate on drive_report_upload_notes for each statement execute function reparto_solo_insercion();

-- Si un día y una ciudad tienen un reporte que los cubre (una carga no anulada de toda la cuenta o de esa ciudad).
create or replace function drive_dia_cubierto(p_day date, p_city text) returns boolean language sql stable as $$
  select exists (select 1 from drive_report_uploads u where p_day between u.day_from and u.day_to and (u.cities is null or p_city = any(u.cities)) and not drive_carga_anulada(u.id))
$$;

-- ════════════════════ (4b) El pedido de cada día a la Reporting API ════════════════════
create table if not exists drive_report_requests (
  id          bigint generated always as identity primary key,
  report_day  date not null unique,
  report_id   text check (report_id ~ '^[A-Za-z0-9-]{1,80}$'),
  status      text not null default 'pendiente' check (status in ('pendiente', 'lista')),
  attempts    integer not null default 0 check (attempts between 0 and 1000),
  next_at     timestamptz not null default now(),
  last_error  text check (last_error ~ '^[a-z0-9_]{1,60}$'),
  upload_id   bigint references drive_report_uploads (id),
  -- Vuelta 1: el primer reporte del día; pasadas 48 h de listo se pide una vez más (vuelta 2) para recoger las filas que DoorDash anota tarde.
  rounds      smallint not null default 1 check (rounds in (1, 2)),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check ((status = 'lista') = (upload_id is not null))
);
create index if not exists drive_report_requests_toca on drive_report_requests (next_at) where status = 'pendiente';

-- ════════════════════ (3) La corrida y sus diferencias ════════════════════
create table if not exists drive_reconciliations (
  id            bigint generated always as identity primary key,
  day           date not null,
  city_id       text not null references cities (id),
  status        text not null check (status in ('cuadra', 'diferencias', 'sin_reporte')),
  por           text not null check (por in ('barrido', 'equipo')),
  actor_id      uuid references users (id),
  ledger_n      integer not null default 0 check (ledger_n >= 0),
  report_n      integer not null default 0 check (report_n >= 0),
  ledger_cents  bigint not null default 0,
  report_cents  bigint not null default 0,
  diffs         integer not null default 0 check (diffs >= 0),
  diff_cents    bigint not null default 0,
  started_at    timestamptz not null,
  finished_at   timestamptz not null default now(),
  check ((status = 'cuadra' and diffs = 0) or (status = 'diferencias' and diffs > 0) or (status = 'sin_reporte' and report_n = 0)),
  check ((por = 'equipo') = (actor_id is not null))
);
create index if not exists drive_reconciliations_dia on drive_reconciliations (city_id, day desc, id desc);
create index if not exists drive_reconciliations_dias on drive_reconciliations (day desc, id desc);

create table if not exists drive_reconciliation_diffs (
  id                    bigint generated always as identity primary key,
  run_id                bigint not null references drive_reconciliations (id),
  day                   date not null,
  city_id               text not null references cities (id),
  -- clase:external_delivery_id — la misma diferencia en otra corrida del mismo día y ciudad conserva su estado (sus notas).
  diff_key              text not null check (diff_key ~ '^[a-z_]+:tl-[a-z0-9-]{3,80}$'),
  clase                 text not null check (clase in ('falta_en_libro', 'falta_en_reporte', 'fee', 'tip', 'credit', 'ajuste', 'libro_incompleto', 'recobro', 'reporte_corregido', 'solo_en_csv')),
  external_delivery_id  text not null,
  delivery_id           bigint references drive_deliveries (id),
  business_id           text references businesses (id),
  ledger_cents          bigint not null default 0,
  report_cents          bigint not null default 0,
  diff_cents            bigint not null,
  carried               boolean not null default false,                         -- desapareció con un CSV del equipo y espera las dos firmas
  check (split_part(diff_key, ':', 1) = clase and split_part(diff_key, ':', 2) = external_delivery_id),
  unique (run_id, diff_key)
);
create index if not exists drive_reconciliation_diffs_llave on drive_reconciliation_diffs (city_id, day, diff_key, run_id desc);

create or replace function drive_reconciliation_diffs_antes() returns trigger language plpgsql as $$
declare r drive_reconciliations;
begin
  select * into r from drive_reconciliations where id = new.run_id;
  new.day := r.day; new.city_id := r.city_id;
  return new;
end $$;
drop trigger if exists drive_reconciliation_diffs_antes on drive_reconciliation_diffs;
create trigger drive_reconciliation_diffs_antes before insert on drive_reconciliation_diffs for each row execute function drive_reconciliation_diffs_antes();

-- Al confirmar: la corrida dice exactamente cuántas diferencias tiene y su suma (derivados que no se editan), como recon_runs_cuadra (0141).
create or replace function drive_reconciliations_cuadra() returns trigger language plpgsql as $$
declare n integer; s bigint;
begin
  select count(*)::int, coalesce(sum(diff_cents), 0) into n, s from drive_reconciliation_diffs where run_id = new.id;
  if n <> new.diffs or s <> new.diff_cents then
    raise exception 'drive_conciliacion: la corrida % dice % diferencias por % y tiene % por %', new.id, new.diffs, new.diff_cents, n, s using errcode = '23514', hint = 'drive_conciliacion';
  end if;
  return null;
end $$;
drop trigger if exists drive_reconciliations_cuadra on drive_reconciliations;
create constraint trigger drive_reconciliations_cuadra after insert on drive_reconciliations deferrable initially deferred for each row execute function drive_reconciliations_cuadra();
create or replace function drive_reconciliations_antes() returns trigger language plpgsql as $$
begin
  new.finished_at := now();
  return new;
end $$;
drop trigger if exists drive_reconciliations_antes on drive_reconciliations;
create trigger drive_reconciliations_antes before insert on drive_reconciliations for each row execute function drive_reconciliations_antes();

drop trigger if exists drive_reconciliations_inmutable on drive_reconciliations;
create trigger drive_reconciliations_inmutable before update or delete on drive_reconciliations for each row execute function reparto_solo_insercion();
drop trigger if exists drive_reconciliations_sin_truncate on drive_reconciliations;
create trigger drive_reconciliations_sin_truncate before truncate on drive_reconciliations for each statement execute function reparto_solo_insercion();
drop trigger if exists drive_reconciliation_diffs_inmutable on drive_reconciliation_diffs;
create trigger drive_reconciliation_diffs_inmutable before update or delete on drive_reconciliation_diffs for each row execute function reparto_solo_insercion();
drop trigger if exists drive_reconciliation_diffs_sin_truncate on drive_reconciliation_diffs;
create trigger drive_reconciliation_diffs_sin_truncate before truncate on drive_reconciliation_diffs for each statement execute function reparto_solo_insercion();

-- ════════════════════ (4) Quién la explicó o la cerró ════════════════════
create table if not exists drive_reconciliation_notes (
  id          bigint generated always as identity primary key,
  day         date not null,
  city_id     text not null references cities (id),
  diff_key    text not null check (diff_key ~ '^[a-z_]+:tl-[a-z0-9-]{3,80}$'),
  action      text not null check (action in ('explained', 'close_requested', 'closed', 'reopened', 'reopened_auto')),
  staff_id    uuid references users (id),
  reason      text not null check (char_length(btrim(reason)) between 3 and 300),
  diff_cents  bigint not null,                                                   -- el monto de la diferencia que firmó (el vigente al escribirla)
  created_at  timestamptz not null default now(),
  check ((action = 'reopened_auto') = (staff_id is null))
);
create index if not exists drive_reconciliation_notes_llave on drive_reconciliation_notes (city_id, day, diff_key, id desc);

-- El estado de una diferencia: su última nota (sin notas o reabierta, por alguien o sola: open; explicada o con el cierre pedido: explained; cerrada: closed).
create or replace function drive_dif_estado(p_day date, p_city text, p_key text) returns text language sql stable as $$
  select case coalesce((select n.action from drive_reconciliation_notes n where n.city_id = p_city and n.day = p_day and n.diff_key = p_key order by n.id desc limit 1), 'reopened')
           when 'closed' then 'closed' when 'explained' then 'explained' when 'close_requested' then 'explained' else 'open' end
$$;

create or replace function drive_reconciliation_notes_antes() returns trigger language plpgsql as $$
declare dif bigint; ult drive_reconciliation_notes; estado text; tope integer;
begin
  -- Una nota a la vez por diferencia (dos personas, o una persona y la corrida, a la vez no saltan el orden).
  perform pg_advisory_xact_lock(hashtext('drive_dif:' || new.city_id || ':' || new.day::text || ':' || new.diff_key));
  -- El monto VIGENTE: el de la última corrida que la vio.
  select d.diff_cents into dif from drive_reconciliation_diffs d where d.city_id = new.city_id and d.day = new.day and d.diff_key = new.diff_key order by d.run_id desc limit 1;
  if dif is null then raise exception 'drive: esa diferencia no existe' using errcode = '23514', hint = 'drive_nota'; end if;
  select * into ult from drive_reconciliation_notes n where n.city_id = new.city_id and n.day = new.day and n.diff_key = new.diff_key order by n.id desc limit 1;
  estado := drive_dif_estado(new.day, new.city_id, new.diff_key);
  tope := cfg_int('drive_conciliacion_firma_cents');
  if new.action = 'reopened_auto' then
    -- Solo el sistema, y solo cuando el monto cambió respecto a lo que se firmó.
    if estado = 'open' or ult.id is null or ult.diff_cents = dif then raise exception 'drive: reabrir sola es solo cuando cambió el monto' using errcode = '23514', hint = 'drive_nota'; end if;
    new.diff_cents := dif;
  -- Quien firma, firma el monto que vio: si la corrida lo cambió mientras miraba, no se firma a ciegas.
  elsif new.diff_cents is distinct from dif then
    raise exception 'drive: la diferencia cambió de monto (ahora %)', dif using errcode = '23514', hint = 'drive_nota';
  elsif new.action = 'explained' and estado <> 'open' then
    raise exception 'drive: solo se explica una diferencia abierta' using errcode = '23514', hint = 'drive_nota';
  elsif new.action = 'reopened' and estado = 'open' then
    raise exception 'drive: esa diferencia ya está abierta' using errcode = '23514', hint = 'drive_nota';
  elsif new.action = 'close_requested' and (estado = 'closed' or abs(dif) <= tope or ult.action = 'close_requested') then
    raise exception 'drive: el cierre con segunda firma es solo para una diferencia grande sin cerrar' using errcode = '23514', hint = 'drive_nota';
  elsif new.action = 'closed' then
    if estado = 'closed' then raise exception 'drive: esa diferencia ya está cerrada' using errcode = '23514', hint = 'drive_nota'; end if;
    -- Segunda firma: por encima del tope (con el monto vigente), la cierra OTRA persona (no otra cuenta de la misma: cuenta_que_queda, 0246) después de que la
    -- primera pidió el cierre de ESE monto.
    if abs(dif) > tope and (ult.action is distinct from 'close_requested' or ult.diff_cents is distinct from dif or cuenta_que_queda(ult.staff_id) = cuenta_que_queda(new.staff_id)) then
      raise exception 'drive: una diferencia de más de % centavos la cierra otra persona del equipo', tope using errcode = '23514', hint = 'drive_firma';
    end if;
  end if;
  new.created_at := now();
  return new;
end $$;
-- La corrida reabre sola las diferencias explicadas o cerradas cuyo monto cambió (bajo el candado de cada una). true = la reabrió.
create or replace function drive_dif_reabrir_sola(p_day date, p_city text, p_key text) returns boolean language plpgsql as $$
declare dif bigint; ult drive_reconciliation_notes;
begin
  perform pg_advisory_xact_lock(hashtext('drive_dif:' || p_city || ':' || p_day::text || ':' || p_key));
  select d.diff_cents into dif from drive_reconciliation_diffs d where d.city_id = p_city and d.day = p_day and d.diff_key = p_key order by d.run_id desc limit 1;
  select * into ult from drive_reconciliation_notes n where n.city_id = p_city and n.day = p_day and n.diff_key = p_key order by n.id desc limit 1;
  if dif is null or ult.id is null or drive_dif_estado(p_day, p_city, p_key) = 'open' or ult.diff_cents = dif then return false; end if;
  insert into drive_reconciliation_notes (day, city_id, diff_key, action, staff_id, reason, diff_cents)
  values (p_day, p_city, p_key, 'reopened_auto', null, format('Cambió de monto: de %s a %s centavos', ult.diff_cents, dif), dif);
  return true;
end $$;
drop trigger if exists drive_reconciliation_notes_antes on drive_reconciliation_notes;
create trigger drive_reconciliation_notes_antes before insert on drive_reconciliation_notes for each row execute function drive_reconciliation_notes_antes();
drop trigger if exists drive_reconciliation_notes_inmutable on drive_reconciliation_notes;
create trigger drive_reconciliation_notes_inmutable before update or delete on drive_reconciliation_notes for each row execute function reparto_solo_insercion();
drop trigger if exists drive_reconciliation_notes_sin_truncate on drive_reconciliation_notes;
create trigger drive_reconciliation_notes_sin_truncate before truncate on drive_reconciliation_notes for each statement execute function reparto_solo_insercion();

-- ════════════════════ (5) El estado del día ════════════════════
-- La última corrida del día y la ciudad: si corrió, su estado de corrida y el de sus diferencias (open si alguna sigue abierta; explained si ninguna abierta
-- y alguna explicada; closed si todas cerradas; cuadra si no tiene).
create or replace function drive_conciliacion_del_dia(p_day date, p_city text)
returns table (dia date, ciudad text, corrio boolean, estado text, run_id bigint, corrio_at timestamptz, diferencias integer, abiertas integer, explicadas integer,
               cerradas integer, diferencia_cents bigint, libro_n integer, reporte_n integer, libro_cents bigint, reporte_cents bigint)
language sql stable as $$
  with r as (select * from drive_reconciliations x where x.city_id = p_city and x.day = p_day order by x.id desc limit 1),
       e as (select drive_dif_estado(d.day, d.city_id, d.diff_key) as st from drive_reconciliation_diffs d join r on d.run_id = r.id)
  select p_day, p_city, r.id is not null,
         case when r.id is null then 'sin_correr'
              when (select count(*) from e) = 0 then (case when r.status = 'sin_reporte' then 'sin_reporte' else 'cuadra' end)
              when exists (select 1 from e where st = 'open') then 'open'
              when exists (select 1 from e where st = 'explained') then 'explained' else 'closed' end,
         r.id, r.finished_at, coalesce(r.diffs, 0),
         (select count(*)::int from e where st = 'open'), (select count(*)::int from e where st = 'explained'), (select count(*)::int from e where st = 'closed'),
         coalesce(r.diff_cents, 0), coalesce(r.ledger_n, 0), coalesce(r.report_n, 0), coalesce(r.ledger_cents, 0), coalesce(r.report_cents, 0)
    from (select 1) uno left join r on true
$$;

-- ════════════════════ (6) La alerta del dinero ════════════════════
alter table money_alerts drop constraint if exists money_alerts_kind_check;
alter table money_alerts add constraint money_alerts_kind_check
  check (kind in ('refund_stuck', 'transfer_reversal_stuck', 'dispute_due', 'recon_diff', 'recon_no_corrio', 'payout_failed', 'refund_failed', 'charge_unapplied',
                  'transfer_stuck', 'charge_stuck', 'offsession_stuck', 'offsession_unapplied', 'gateway_review', 'hold_stuck', 'extra_refund_stuck', 'notice_stuck',
                  'account_missing', 'webhook_stuck', 'connect_cost', 'voz_cost', 'connected_negative', 'dispute_unlinked', 'drive_recon')) not valid;
alter table money_alerts validate constraint money_alerts_kind_check;

-- ════════════════════ (7) El aviso al equipo de dinero que no dice dónde mirar (lo dice su enlace) ════════════════════
insert into notif_templates (key, grp, pref, sms, title, body) values
  ('din_aviso', 'mod', null, false, '{"es":"Dinero: {que}","en":"Money: {que}"}', '{"es":"{detalle}.","en":"{detalle}."}')
on conflict (key) do nothing;

-- ════════════════════ (8) El tope de la segunda firma ════════════════════
insert into config_keys (key, min, max, def, unit, section, label, help, editable, bloqueo, edit_in, sort) values
  ('drive_conciliacion_firma_cents', 0, 100000, 2500, '{"es":"centavos","en":"cents"}', 'dinero', '{"es":"Conciliación de DoorDash · segunda firma desde","en":"DoorDash reconciliation · second signature from"}',
    '{"es":"Una diferencia con DoorDash por encima de este monto la cierra otra persona del equipo, después de que la primera pide el cierre.","en":"A DoorDash difference above this amount is closed by another team member, after the first one asks to close it."}',
    true, null, null, 958)
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
