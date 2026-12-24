-- 1226 · 24 dic (carril Confianza, pieza 2; docs/diseno/plan/carril-confianza.md §2 y sus ajustes) · Derechos de autor: el aviso que manda cualquiera (con o sin
-- cuenta), lo que señala, la contranotificación de quien lo publicó y, aparte y cifrados, los datos de las personas que firman.
-- Los datos (nombre, dirección, teléfono, correo y firma) viven SOLO en dmca_private: cifrados por la app (lib/cifrado.ts) y con RLS (solo el equipo y el
-- sistema, declarados). dmca_notices guarda del correo una huella (HMAC con la llave del entorno), para el tope por correo.
-- compatible: todo es nuevo (tablas, secuencia y funciones); la app anterior no las lee ni las escribe.
-- Vuelta atrás: drop table dmca_items, dmca_counters, dmca_private, dmca_notices; drop sequence dmca_seq; drop function derechos_mas_habiles, derechos_dia_habil,
--   dmca_counters_antes, dmca_notices_antes (antes, 1227 y 1228).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create sequence if not exists dmca_seq start 1001;
create table if not exists dmca_notices (
  id                 bigint generated always as identity primary key,
  number             text not null unique default ('DA-' || nextval('dmca_seq')),
  city_id            text not null references cities (id),
  source             text not null default 'formulario' check (source in ('formulario', 'carta', 'correo')),
  lang               text not null default 'es' check (lang in ('es', 'en')),
  work               text check (char_length(work) between 1 and 1000), -- la obra; se vacía con los datos
  email_hash         text check (char_length(email_hash) = 64),
  signed_at          timestamptz not null default now(),                -- cuándo se marcaron las tres frases y se firmó
  email_confirmed_at timestamptz,
  confirm_hash       text check (char_length(confirm_hash) = 64),
  confirm_expires_at timestamptz,
  status             text not null default 'received' check (status in ('received', 'accepted', 'incomplete', 'rejected')),
  received_at        timestamptz not null default now(),
  entered_by         uuid references users (id),                        -- quien dio de alta uno que llegó por carta o correo
  decided_by         uuid references users (id),
  decided_at         timestamptz,
  reason             text check (char_length(reason) between 1 and 500),
  closed_at          timestamptz,                                       -- el caso ya no vive: la purga puede seguir (lo oculto sigue oculto)
  purged_at          timestamptz,
  created_at         timestamptz not null default now(),
  check ((source = 'formulario') = (entered_by is null)),
  check ((status = 'received') = (decided_at is null)),
  check (status = 'received' or (decided_by is not null and reason is not null)),
  check (closed_at is null or status <> 'received'),
  check (purged_at is null or closed_at is not null),
  check (work is not null or purged_at is not null)
);
create unique index if not exists dmca_notices_confirmar on dmca_notices (confirm_hash) where confirm_hash is not null;
create index if not exists dmca_notices_correo on dmca_notices (email_hash, created_at desc) where email_hash is not null;
create index if not exists dmca_notices_creado on dmca_notices (created_at desc);
create index if not exists dmca_notices_ciudad on dmca_notices (city_id, created_at desc);
create index if not exists dmca_notices_vivos on dmca_notices (decided_at) where status = 'accepted' and closed_at is null;
create index if not exists dmca_notices_por_purgar on dmca_notices (closed_at) where closed_at is not null and purged_at is null;

create table if not exists dmca_counters (
  id              bigint generated always as identity primary key,
  notice_id       bigint not null references dmca_notices (id),
  city_id         text not null references cities (id),
  user_id         uuid not null references users (id),
  signed_at       timestamptz not null default now(),
  status          text not null default 'received' check (status in ('received', 'incomplete', 'rejected', 'sent', 'lawsuit', 'restored', 'closed')),
  decided_by      uuid references users (id),
  decided_at      timestamptz,
  reason          text check (char_length(reason) between 1 and 500),
  sent_at         timestamptz,
  from_on         date,   -- desde este día se puede volver a mostrar (lo pone la base)
  until_on        date,   -- el último día: sin demanda avisada, el barrido lo vuelve a mostrar
  lawsuit_at      timestamptz,
  lawsuit_by      uuid references users (id),
  warned_from_at  timestamptz,
  warned_last_at  timestamptz,
  created_at      timestamptz not null default now(),
  check ((sent_at is null) = (from_on is null) and (sent_at is null) = (until_on is null)),
  check (until_on >= from_on),
  check (status not in ('sent', 'lawsuit', 'restored') or sent_at is not null),
  check ((lawsuit_at is null) = (lawsuit_by is null)),
  check (status <> 'lawsuit' or lawsuit_at is not null)
);
create unique index if not exists dmca_counters_una on dmca_counters (notice_id, user_id) where status in ('received', 'sent', 'lawsuit');
create index if not exists dmca_counters_aviso on dmca_counters (notice_id);
create index if not exists dmca_counters_persona on dmca_counters (user_id);
create index if not exists dmca_counters_ciudad on dmca_counters (city_id);
create index if not exists dmca_counters_plazo on dmca_counters (from_on) where status = 'sent';

create table if not exists dmca_items (
  id           bigint generated always as identity primary key,
  notice_id    bigint not null references dmca_notices (id),
  city_id      text not null references cities (id),
  -- «page»: el enlace era a la página entera; el equipo señala qué foto o qué texto es antes de decidir. Una página nunca se oculta por esto.
  kind         text not null check (kind in ('page', 'com_post', 'com_comment', 'post_comment', 'review', 'media', 'post', 'job', 'event', 'item')),
  target_id    text check (char_length(target_id) between 1 and 64),
  path         text not null check (char_length(path) between 1 and 300 and path like '/%'),
  detail       text check (char_length(detail) <= 300),
  owner_side   text not null check (owner_side in ('persona', 'negocio', 'nadie')), -- quién lo publicó: puede contestar y le cuenta
  user_id      uuid references users (id),
  business_id  text references businesses (id),
  status       text not null default 'reported' check (status in ('reported', 'hidden', 'kept', 'restored')),
  held         boolean not null default false,
  hidden_at    timestamptz,
  counter_id   bigint references dmca_counters (id),
  released_at  timestamptz,
  released_by  uuid references users (id),
  release_why  text check (release_why in ('contra', 'retirado', 'error')),
  created_at   timestamptz not null default now(),
  check ((kind = 'page') = (target_id is null)),
  check (kind <> 'page' or (business_id is not null and not held)),
  check (owner_side <> 'negocio' or business_id is not null),
  check ((status = 'hidden') <= held),
  check (status <> 'restored' or (not held and released_at is not null and release_why is not null)),
  check (release_why is null or release_why = 'contra' or released_by is not null)
);
create unique index if not exists dmca_items_una on dmca_items (notice_id, kind, target_id) where target_id is not null;
create index if not exists dmca_items_aviso on dmca_items (notice_id);
create index if not exists dmca_items_retenido on dmca_items (kind, target_id) where held;
create index if not exists dmca_items_persona on dmca_items (user_id, status) where user_id is not null;
create index if not exists dmca_items_negocio on dmca_items (business_id, status) where business_id is not null;
create index if not exists dmca_items_contra on dmca_items (counter_id) where counter_id is not null;
create index if not exists dmca_items_ciudad on dmca_items (city_id);

create table if not exists dmca_private (
  ref_kind  text not null check (ref_kind in ('aviso', 'contra')),
  ref_id    bigint not null,
  name_enc  bytea,
  data_enc  bytea,
  purged_at timestamptz,
  primary key (ref_kind, ref_id),
  check ((purged_at is not null) = (data_enc is null) and (purged_at is not null) = (name_enc is null))
);
alter table dmca_private enable row level security;
alter table dmca_private force row level security;
drop policy if exists acceso on dmca_private;
create policy acceso on dmca_private to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

-- Días hábiles: de lunes a viernes, sin los feriados federales (con el día en que se observan).
create or replace function derechos_dia_habil(d date) returns boolean language plpgsql immutable set search_path = public, pg_temp as $$
declare w int := extract(isodow from d); m int := extract(month from d); n int := extract(day from d); f date;
begin
  if w > 5 then return false; end if;
  -- fijos: 1 ene, 19 jun, 4 jul, 11 nov, 25 dic; en sábado se observan el viernes y en domingo, el lunes
  for f in select make_date(y, x.mes, x.dia) from generate_series(extract(year from d)::int, extract(year from d)::int + 1) y,
                  (values (1, 1), (6, 19), (7, 4), (11, 11), (12, 25)) as x (mes, dia) loop
    if d = (f + case extract(isodow from f)::int when 6 then -1 when 7 then 1 else 0 end) then return false; end if;
  end loop;
  -- de lunes: 3.º de enero, 3.º de febrero, último de mayo, 1.º de septiembre, 2.º de octubre; 4.º jueves de noviembre
  if w = 1 and ((m in (1, 2) and n between 15 and 21) or (m = 5 and n > 24) or (m = 9 and n < 8) or (m = 10 and n between 8 and 14)) then return false; end if;
  return not (w = 4 and m = 11 and n between 22 and 28);
end $$;
-- El día hábil número n después de d (d no cuenta).
create or replace function derechos_mas_habiles(d date, n int) returns date language plpgsql immutable set search_path = public, pg_temp as $$
declare r date := d; k int := 0;
begin
  if n < 0 or n > 60 then raise exception 'derechos_mas_habiles: de 0 a 60 días'; end if;
  while k < n loop r := r + 1; if derechos_dia_habil(r) then k := k + 1; end if; end loop;
  return r;
end $$;

-- El aviso: lo que se firmó no cambia; una decisión no se cambia por otra. Nada se borra.
create or replace function dmca_notices_antes() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'un aviso de derechos de autor no se borra'; end if;
  if (new.number, new.city_id, new.source, new.lang, new.signed_at, new.received_at, new.entered_by, new.created_at)
     is distinct from (old.number, old.city_id, old.source, old.lang, old.signed_at, old.received_at, old.entered_by, old.created_at) then raise exception 'lo que se firmó en el aviso no cambia'; end if;
  if new.work is distinct from old.work and not (new.work is null and new.purged_at is not null) then raise exception 'la obra del aviso no cambia'; end if;
  if old.status <> 'received' and new.status <> old.status then raise exception 'un aviso decidido no se decide otra vez'; end if;
  if old.email_confirmed_at is not null and new.email_confirmed_at is distinct from old.email_confirmed_at then raise exception 'la confirmación del correo no cambia'; end if;
  if old.closed_at is not null and new.closed_at is distinct from old.closed_at then raise exception 'un aviso cerrado no se reabre'; end if;
  return new;
end $$;
drop trigger if exists dmca_notices_antes on dmca_notices;
create trigger dmca_notices_antes before update or delete on dmca_notices for each row execute function dmca_notices_antes();

-- La contranotificación: los plazos los pone la base al pasarla (entre 10 y 14 días hábiles, aunque Configuración dijera otra cosa) y no se mueven. El
-- mínimo corre desde que se le pasó a quien avisó; el máximo, desde que llegó (nunca antes del mínimo).
create or replace function dmca_counters_antes() returns trigger language plpgsql set search_path = public, pg_temp as $$
declare hoy date; llego date; tz text; mn int; mx int;
begin
  if tg_op = 'DELETE' then raise exception 'una contranotificación no se borra'; end if;
  if (new.notice_id, new.city_id, new.user_id, new.signed_at, new.created_at) is distinct from (old.notice_id, old.city_id, old.user_id, old.signed_at, old.created_at) then
    raise exception 'lo que se firmó en la contranotificación no cambia'; end if;
  if old.sent_at is not null and (new.sent_at, new.from_on, new.until_on) is distinct from (old.sent_at, old.from_on, old.until_on) then raise exception 'el plazo ya corre: no se mueve'; end if;
  if new.status is distinct from old.status then
    if not ((old.status = 'received' and new.status in ('incomplete', 'rejected', 'sent', 'closed')) or (old.status = 'sent' and new.status in ('lawsuit', 'restored', 'closed'))
         or (old.status = 'lawsuit' and new.status = 'closed')) then raise exception 'la contranotificación no pasa de % a %', old.status, new.status; end if;
    select coalesce(c.timezone, 'America/New_York') into tz from cities c where c.id = old.city_id;
    hoy := (now() at time zone tz)::date; llego := (old.created_at at time zone tz)::date;
    if new.status = 'sent' then
      mn := least(14, greatest(10, cfg_int('dmca_volver_min_dias'))); mx := least(14, greatest(mn, cfg_int('dmca_volver_max_dias')));
      new.sent_at := now(); new.from_on := derechos_mas_habiles(hoy, mn); new.until_on := greatest(new.from_on, derechos_mas_habiles(llego, mx));
    elsif new.status = 'restored' and (hoy < old.from_on or old.lawsuit_at is not null) then
      raise exception 'todavía no se puede volver a mostrar: % (o avisaron una demanda)', old.from_on;
    end if;
  elsif old.sent_at is null and (new.sent_at is not null or new.from_on is not null or new.until_on is not null) then raise exception 'el plazo lo pone la base al pasarla';
  end if;
  return new;
end $$;
drop trigger if exists dmca_counters_antes on dmca_counters;
create trigger dmca_counters_antes before update or delete on dmca_counters for each row execute function dmca_counters_antes();

select tolatino_privilegios();
commit;
