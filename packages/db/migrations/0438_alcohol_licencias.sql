-- 0438 · 9al-1 (decisión BQ; plan docs/diseno/plan/alcohol.md §3.1 y §4.1) · Alcohol: la LICENCIA del PLCB verificada y con vencimiento. Lo escribe un
-- modelo y lo revisa otro (regla 14: permisos y migración). Solo expande; nada se borra (estados); la historia es de solo inserción.
-- (1) license_kinds.alcohol: la clave del catálogo que habilita vender alcohol. pa_plcb (Noche, 0081) pasa a true y nacen pa_plcb_food (Restaurantes) y
--     pa_plcb_merc (Mercados) con el mismo emisor y registro: una categoría por clave, como todo el catálogo. El texto «cannot» de pa_plcb NO se cambia
--     aquí (lo decide el fundador sobre la captura, plan §3.1); las claves nuevas dicen lo que es cierto con o sin la bandera: el negocio vende, no To'Latino.
-- (2) alcohol_license_types: el tipo de licencia del estado (R restaurante, H hotel, E solo cerveza; la lista completa la confirma el abogado, §11 #5).
-- (3) alcohol_licenses: lo que la licencia de alcohol añade a licenses (1:1): tipo, LID, VENCIMIENTO obligatorio, permisos (vino, cocteles listos, domingo,
--     transportista), el documento del negocio (privado, nunca una identificación personal) y QUIÉN la verificó contra el registro público del PLCB.
--     La base pone el negocio y la ciudad (los de la licencia), exige que la licencia sea del NEGOCIO (no de una persona del equipo) y de una clave de
--     alcohol, y que la verifique una persona del equipo ACTIVA que no sea dueña ni equipo de ese negocio (es_su_negocio, 0260). Lo verificado no cambia
--     sin volver a verificar: la renovación va aparte (renew_*) y el negocio sigue vendiendo con la fecha vieja hasta que el equipo la confirme.
--     Si la licencia deja de estar verificada en licenses (vencida, revocada, no aparece, retirada, o el número cambió), la verificación de alcohol se anula
--     sola en la misma transacción (licenses_alcohol_estado) y queda su evento.
-- (4) alcohol_license_events: la historia (enviada · verificada · renovada · rechazada · vencida · revocada · retirada · anulada · permiso_cambio · aviso),
--     SOLO DE INSERCIÓN. «aviso» y «vencida» llevan el vencimiento al que se refieren y no se repiten (índice único): el barrido manda cada aviso una vez.
-- (5) alcohol_licencia_vigente(negocio, momento): LA respuesta, comparando FECHAS en cada consulta (vence a la medianoche de la ciudad): licencia del
--     negocio (member_id null), status 'valid', clave de alcohol, verificada (alcohol_licenses.verified_at) y expires_on >= la fecha de ese momento en la
--     ciudad. No depende del barrido ni de ningún derivado: si el barrido se cae, la venta igual se apaga. Devuelve el id de la licencia o null.
-- (6) business_stats_cache.alcohol_ok: derivado SOLO para pintar (etiqueta y filtro); ninguna regla de venta lo lee. Lo recalculan licencias_refrescar
--     (redefinida con su misma lógica de 0086 más esta línea) y el barrido.
-- (7) Avisos al negocio: la licencia de licor vence en 30, 7 y 1 día, y venció (lib/licencias.ts › barrerLicenciasAlcohol, una vez cada uno).
-- compatible: tablas, columnas con valor de fábrica, funciones y disparadores nuevos; licencias_refrescar conserva su firma y su lógica. La app anterior
--     no lee nada de esto; el disparador nuevo de licenses solo actúa sobre licencias con fila en alcohol_licenses (ninguna hasta que la app nueva escribe).
-- Volver atrás: drop trigger licenses_alcohol_estado on licenses; las tablas, columnas y funciones quedan (nadie las lee en la app anterior).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ════════════════════ (1) El catálogo ════════════════════
alter table license_kinds add column if not exists alcohol boolean not null default false;
update license_kinds set alcohol = true where key = 'pa_plcb' and not alcohol;
insert into license_kinds (key, category_id, title, can, cannot, issuer, registry_site, registry_url, number_label, sort, alcohol) values
  ('pa_plcb_food', 'NEG-FOOD', '{"es":"Licencia de licor (PLCB)","en":"Liquor license (PLCB)"}', '{"es":"Vender alcohol con su licencia","en":"Sell alcohol under its license"}',
   '{"es":"To''Latino no vende alcohol: lo vende el negocio con su licencia y siempre con identificación","en":"To''Latino does not sell alcohol: the business sells it under its license, always with ID"}',
   '{"es":"Junta de Control de Licores de Pennsylvania (PLCB)","en":"Pennsylvania Liquor Control Board (PLCB)"}', 'plcbplus.pa.gov', 'https://plcbplus.pa.gov/pub/Default.aspx?PossePresentation=LicenseSearch', 'Licencia #', 20, true),
  ('pa_plcb_merc', 'NEG-MERC', '{"es":"Licencia de licor (PLCB)","en":"Liquor license (PLCB)"}', '{"es":"Vender alcohol con su licencia","en":"Sell alcohol under its license"}',
   '{"es":"To''Latino no vende alcohol: lo vende el negocio con su licencia y siempre con identificación","en":"To''Latino does not sell alcohol: the business sells it under its license, always with ID"}',
   '{"es":"Junta de Control de Licores de Pennsylvania (PLCB)","en":"Pennsylvania Liquor Control Board (PLCB)"}', 'plcbplus.pa.gov', 'https://plcbplus.pa.gov/pub/Default.aspx?PossePresentation=LicenseSearch', 'Licencia #', 20, true)
on conflict (key) do nothing;

-- ════════════════════ (2) Los tipos de licencia del estado ════════════════════
create table if not exists alcohol_license_types (
  key     text primary key check (key in ('R', 'H', 'E', 'D', 'G', 'LK', 'otro')),
  state   text not null check (state = 'PA'),
  title   jsonb not null check (title ? 'es' and title ? 'en'),
  sort    smallint not null default 0,
  status  text not null default 'active' check (status in ('active', 'retired'))
);
insert into alcohol_license_types (key, state, title, sort) values
  ('R', 'PA', '{"es":"Restaurante (R)","en":"Restaurant (R)"}', 1),
  ('H', 'PA', '{"es":"Hotel (H)","en":"Hotel (H)"}', 2),
  ('E', 'PA', '{"es":"Lugar de comida, solo cerveza (E)","en":"Eating place, beer only (E)"}', 3)
on conflict (key) do nothing;

-- La fecha de un momento en la ciudad (hoy_en_ciudad, 0272, es la de ahora). Para «vence a la medianoche de la ciudad», no de UTC.
create or replace function fecha_en_ciudad(p_city text, p_at timestamptz) returns date language sql stable as $$
  select (p_at at time zone coalesce((select c.timezone from cities c where c.id = p_city), 'America/New_York'))::date
$$;

-- ════════════════════ (3) La licencia de alcohol ════════════════════
create table if not exists alcohol_licenses (
  license_id               bigint primary key references licenses (id),
  business_id              text not null references businesses (id),
  city_id                  text not null references cities (id),
  state                    text not null default 'PA' check (state = 'PA'),
  type_key                 text not null references alcohol_license_types (key),
  lid                      text check (lid is null or lid ~ '^[0-9]{3,10}$'),
  expires_on               date not null,
  permiso_vino             boolean not null default false,
  permiso_rtd              boolean not null default false,
  permiso_domingo          boolean not null default false,
  transportista            boolean not null default false,
  transportista_expires_on date,
  doc_key                  text check (doc_key is null or doc_key ~ '^privado/docs/[0-9a-f-]{36}\.(jpg|pdf)$'),
  renew_expires_on         date,
  renew_doc_key            text check (renew_doc_key is null or renew_doc_key ~ '^privado/docs/[0-9a-f-]{36}\.(jpg|pdf)$'),
  renew_sent_at            timestamptz,
  verified_at              timestamptz,
  verified_by              uuid references users (id),
  verified_how             text check (verified_how in ('registro_plcb')),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint alcohol_licenses_verificada check ((verified_at is null) = (verified_by is null) and (verified_at is null) = (verified_how is null)),
  constraint alcohol_licenses_transportista check (not transportista or transportista_expires_on is not null),
  constraint alcohol_licenses_renovacion check ((renew_expires_on is null) = (renew_sent_at is null) and (renew_doc_key is null or renew_expires_on is not null)),
  constraint alcohol_licenses_fechas check (expires_on between date '2020-01-01' and date '2100-12-31'
    and (renew_expires_on is null or renew_expires_on > expires_on))
);
create index if not exists alcohol_licenses_negocio_idx on alcohol_licenses (business_id);
create index if not exists alcohol_licenses_ciudad_vence_idx on alcohol_licenses (city_id, expires_on);
create index if not exists alcohol_licenses_vence_idx on alcohol_licenses (expires_on) where verified_at is not null;

-- La base pone el negocio y la ciudad (los de la licencia) y cuida quién verifica y que lo verificado no cambie sin verificar otra vez.
create or replace function alcohol_licenses_antes() returns trigger language plpgsql as $$
declare l record; nueva boolean;
begin
  if tg_op = 'INSERT' then
    select x.id, x.business_id, x.city_id, x.member_id, x.status, k.alcohol into l
      from licenses x join license_kinds k on k.key = x.kind where x.id = new.license_id;
    if l.id is null then raise exception 'alcohol: esa licencia no existe' using errcode = '23514', hint = 'alc_licencia'; end if;
    if not l.alcohol then raise exception 'alcohol: esa licencia no es de licor' using errcode = '23514', hint = 'alc_licencia_clave'; end if;
    if l.member_id is not null then raise exception 'alcohol: la licencia de licor es del negocio, no de una persona del equipo' using errcode = '23514', hint = 'alc_licencia_persona'; end if;
    if l.status = 'withdrawn' then raise exception 'alcohol: esa licencia está retirada' using errcode = '23514', hint = 'alc_licencia'; end if;
    if new.verified_at is not null then raise exception 'alcohol: la licencia entra sin verificar; la verifica el equipo después' using errcode = '23514', hint = 'alc_verifica'; end if;
    new.business_id := l.business_id; new.city_id := l.city_id; new.created_at := now(); new.updated_at := now();
    return new;
  end if;
  -- UPDATE: lo que identifica la fila no cambia nunca.
  if new.license_id <> old.license_id or new.business_id <> old.business_id or new.city_id <> old.city_id or new.state <> old.state then
    raise exception 'alcohol: la licencia, el negocio, la ciudad y el estado no cambian' using errcode = '23514', hint = 'alc_inmutable';
  end if;
  nueva := new.verified_at is not null and new.verified_at is distinct from old.verified_at;
  if nueva then
    -- Una verificación nueva: persona del equipo activa, que no es dueña ni equipo del negocio, contra el registro del PLCB, con la licencia verificada
    -- en licenses y sin vencer.
    if not exists (select 1 from staff_members s where s.user_id = new.verified_by and s.status = 'active') then
      raise exception 'alcohol: la licencia la verifica una persona del equipo de To''Latino' using errcode = '42501', hint = 'alc_verifica_equipo';
    end if;
    -- De la ciudad del negocio (o de todas), y la misma persona que la app declaró en esta transacción (lib/acceso-db.ts; el dueño de la base pasa).
    if not exists (select 1 from staff_members s where s.user_id = new.verified_by and s.status = 'active' and (cardinality(s.cities) = 0 or new.city_id = any(s.cities))) then
      raise exception 'alcohol: la licencia la verifica el equipo de la ciudad del negocio' using errcode = '42501', hint = 'alc_verifica_ciudad';
    end if;
    perform acceso_exigir_equipo(new.verified_by, 'alcohol_licenses.verificar');
    if es_su_negocio(new.verified_by, array[new.business_id]) then
      raise exception 'alcohol: este negocio es tuyo; la licencia la verifica otra persona del equipo' using errcode = '42501', hint = 'alc_verifica_suyo';
    end if;
    if new.verified_how is distinct from 'registro_plcb' then raise exception 'alcohol: se verifica en el registro público del PLCB' using errcode = '23514', hint = 'alc_verifica'; end if;
    if not exists (select 1 from licenses x where x.id = new.license_id and x.status = 'valid' and x.member_id is null) then
      raise exception 'alcohol: la licencia tiene que estar verificada en Licencias' using errcode = '23514', hint = 'alc_verifica';
    end if;
    if new.expires_on < fecha_en_ciudad(new.city_id, now()) then
      raise exception 'alcohol: esa licencia ya venció' using errcode = '23514', hint = 'alc_vencida';
    end if;
  elsif old.verified_at is not null and new.verified_at is not null then
    -- Sigue verificada: lo que se verificó no cambia (la renovación va en renew_*; un cambio de tipo o de permisos se verifica otra vez).
    if (new.type_key, new.lid, new.expires_on, new.permiso_vino, new.permiso_rtd, new.permiso_domingo, new.transportista, new.transportista_expires_on, new.doc_key, new.verified_by, new.verified_how)
       is distinct from (old.type_key, old.lid, old.expires_on, old.permiso_vino, old.permiso_rtd, old.permiso_domingo, old.transportista, old.transportista_expires_on, old.doc_key, old.verified_by, old.verified_how) then
      raise exception 'alcohol: lo verificado no cambia sin verificarlo otra vez' using errcode = '23514', hint = 'alc_verificado';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists alcohol_licenses_antes on alcohol_licenses;
create trigger alcohol_licenses_antes before insert or update on alcohol_licenses for each row execute function alcohol_licenses_antes();
-- Nada se borra: la licencia pasa por estados (licenses.status) y su historia queda en alcohol_license_events.
drop trigger if exists alcohol_licenses_sin_borrar on alcohol_licenses;
create trigger alcohol_licenses_sin_borrar before delete on alcohol_licenses for each row execute function reparto_solo_insercion();
drop trigger if exists alcohol_licenses_sin_truncate on alcohol_licenses;
create trigger alcohol_licenses_sin_truncate before truncate on alcohol_licenses for each statement execute function reparto_solo_insercion();

-- ════════════════════ (4) La historia ════════════════════
create table if not exists alcohol_license_events (
  id           bigint generated always as identity primary key,
  license_id   bigint not null references licenses (id),
  business_id  text not null references businesses (id),
  city_id      text not null references cities (id),
  kind         text not null check (kind in ('enviada', 'verificada', 'renovada', 'rechazada', 'vencida', 'revocada', 'retirada', 'anulada', 'permiso_cambio', 'aviso')),
  actor        text not null check (actor in ('negocio', 'equipo', 'sistema')),
  actor_id     uuid references users (id),
  reason       text check (reason is null or char_length(btrim(reason)) between 3 and 300),
  snapshot     jsonb not null default '{}'::jsonb,
  expires_on   date,
  dias         smallint check (dias is null or dias in (1, 7, 30)),
  at           timestamptz not null default now(),
  constraint alcohol_license_events_aviso check ((kind = 'aviso') = (dias is not null) and (kind not in ('aviso', 'vencida') or expires_on is not null)),
  constraint alcohol_license_events_actor check ((actor = 'sistema') = (actor_id is null))
);
create index if not exists alcohol_license_events_lic_idx on alcohol_license_events (license_id, at desc);
create index if not exists alcohol_license_events_ciudad_idx on alcohol_license_events (city_id, at desc);
-- Los avisos que el barrido todavía tiene que entregar (los de los últimos 7 días).
create index if not exists alcohol_license_events_avisos_idx on alcohol_license_events (at) where kind in ('aviso', 'vencida');
-- Un aviso por umbral y una «vencida» por vencimiento: el barrido inserta con «on conflict do nothing» y solo avisa lo que entró.
create unique index if not exists alcohol_license_events_una_vez on alcohol_license_events (license_id, kind, expires_on, coalesce(dias, 0)) where kind in ('aviso', 'vencida');

create or replace function alcohol_license_events_antes() returns trigger language plpgsql as $$
declare l record;
begin
  select x.business_id, x.city_id into l from licenses x where x.id = new.license_id;
  if l.business_id is null then raise exception 'alcohol: esa licencia no existe' using errcode = '23514', hint = 'alc_licencia'; end if;
  new.business_id := l.business_id; new.city_id := l.city_id; new.at := now();
  return new;
end $$;
drop trigger if exists alcohol_license_events_antes on alcohol_license_events;
create trigger alcohol_license_events_antes before insert on alcohol_license_events for each row execute function alcohol_license_events_antes();
drop trigger if exists alcohol_license_events_inmutable on alcohol_license_events;
create trigger alcohol_license_events_inmutable before update or delete on alcohol_license_events for each row execute function reparto_solo_insercion();
drop trigger if exists alcohol_license_events_sin_truncate on alcohol_license_events;
create trigger alcohol_license_events_sin_truncate before truncate on alcohol_license_events for each statement execute function reparto_solo_insercion();

-- Si la licencia deja de estar verificada en licenses (el equipo la marca vencida, revocada o «no aparece», el negocio la retira o cambia el número y
-- vuelve a revisión), la verificación de alcohol se anula en la misma transacción y queda su evento. Volver a «valid» por la cola general NO la reactiva:
-- la licencia de licor se verifica por su propio camino (lib/alcohol-licencia.ts › verificarLicenciaAlcohol).
create or replace function licenses_alcohol_estado() returns trigger language plpgsql as $$
declare a record; k text;
begin
  select al.license_id, al.expires_on into a from alcohol_licenses al where al.license_id = new.id and al.verified_at is not null;
  if a.license_id is null then return null; end if;
  if new.status = 'valid' and new.number is not distinct from old.number then return null; end if;
  k := case when new.status in ('valid', 'review') then 'anulada' when new.status = 'expired' then 'vencida' when new.status = 'withdrawn' then 'retirada' else 'revocada' end;
  update alcohol_licenses set verified_at = null, verified_by = null, verified_how = null where license_id = new.id;
  insert into alcohol_license_events (license_id, business_id, city_id, kind, actor, actor_id, reason, snapshot, expires_on)
  values (new.id, new.business_id, new.city_id, k, case when new.checked_by is not null and new.checked_at is distinct from old.checked_at then 'equipo' else 'sistema' end,
          case when new.checked_by is not null and new.checked_at is distinct from old.checked_at then new.checked_by end,
          -- El motivo solo si lo escribió el equipo en ESTE cambio y cabe en el evento (3 a 300); si no (vacío, «ok», el de un cambio anterior), sin motivo.
          case when new.checked_at is distinct from old.checked_at and char_length(btrim(coalesce(new.status_reason, ''))) >= 3
               then left(btrim(new.status_reason), 300) end,
          jsonb_build_object('antes', old.status, 'despues', new.status, 'numero_cambio', new.number is distinct from old.number), a.expires_on)
  on conflict do nothing;
  return null;
end $$;
drop trigger if exists licenses_alcohol_estado on licenses;
create trigger licenses_alcohol_estado after update of status, number on licenses for each row execute function licenses_alcohol_estado();

-- ════════════════════ (5) LA respuesta ════════════════════
create or replace function alcohol_licencia_vigente(p_business text, p_at timestamptz default now()) returns bigint language sql stable as $$
  select l.id
    from licenses l
    join license_kinds k on k.key = l.kind and k.alcohol
    join alcohol_licenses al on al.license_id = l.id and al.business_id = l.business_id
   where l.business_id = p_business
     and l.member_id is null
     and l.status = 'valid'
     and al.verified_at is not null
     and al.expires_on >= fecha_en_ciudad(al.city_id, p_at)
   order by al.expires_on desc, l.id
   limit 1
$$;

-- ════════════════════ (6) El derivado (solo para pintar) ════════════════════
alter table business_stats_cache add column if not exists alcohol_ok boolean not null default false;
create index if not exists business_stats_cache_alcohol_idx on business_stats_cache (business_id) where alcohol_ok;
create or replace function alcohol_ok_refrescar(bid text) returns void language sql as $$
  update business_stats_cache s set alcohol_ok = alcohol_licencia_vigente(bid) is not null, updated_at = now()
   where s.business_id = bid and s.alcohol_ok is distinct from (alcohol_licencia_vigente(bid) is not null);
$$;
-- La misma lógica de 0086 («lic» de Profesionales y de Niños desde las licencias verificadas) y, al final, el derivado de alcohol.
create or replace function licencias_refrescar(bid text) returns void language sql as $$
  update business_stats_cache s set lic_valid = coalesce((select array_agg(l.kind order by l.sort) from licenses l where l.business_id = bid and l.status = 'valid'), '{}'), updated_at = now()
   where s.business_id = bid;
  update businesses b set filter_values = case
      when exists (select 1 from licenses l where l.business_id = bid and l.status = 'valid' and (b.category_id = 'NEG-PRO' or l.kind = 'pa_dhs_childcare'))
        then (case when 'lic' = any(b.filter_values) then b.filter_values else b.filter_values || 'lic'::text end)
      else array_remove(b.filter_values, 'lic') end
   where b.id = bid and b.category_id in ('NEG-PRO', 'NEG-NINOS');
  select alcohol_ok_refrescar(bid);
$$;

-- ════════════════════ (7) Avisos al negocio ════════════════════
-- Sin grupo (biz_pref null): el negocio no los apaga; perder la licencia apaga la venta de alcohol.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, biz_pref, app, title, body) values
  ('biz_alc_licencia_30', 'biz', null, true, 'sin_push', true, false, null, 'negocio', '{"es":"Tu licencia de licor vence el {fecha}","en":"Your liquor license expires on {fecha}"}',
    '{"es":"La licencia de licor de {negocio} vence el {fecha}. Súbela renovada en Tu página › Licencias para seguir vendiendo alcohol en la app.","en":"The liquor license for {negocio} expires on {fecha}. Upload the renewal in Your page › Licenses to keep selling alcohol in the app."}'),
  ('biz_alc_licencia_7', 'biz', null, true, 'sin_push', true, false, null, 'negocio', '{"es":"Renueva tu licencia de licor antes del {fecha}","en":"Renew your liquor license before {fecha}"}',
    '{"es":"La licencia de licor de {negocio} vence el {fecha}. Súbela renovada en Tu página › Licencias; el equipo la revisa antes de que venza.","en":"The liquor license for {negocio} expires on {fecha}. Upload the renewal in Your page › Licenses; the team reviews it before it expires."}'),
  ('biz_alc_licencia_1', 'biz', null, true, 'sin_push', true, false, null, 'negocio', '{"es":"Tu licencia de licor está por vencer","en":"Your liquor license is about to expire"}',
    '{"es":"La licencia de licor de {negocio} vence el {fecha}. Al terminar ese día la app deja de vender alcohol de tu negocio hasta que se verifique la renovada.","en":"The liquor license for {negocio} expires on {fecha}. When that day ends the app stops selling your alcohol until the renewal is verified."}'),
  ('biz_alc_licencia_vencida', 'biz', null, true, 'sin_push', true, false, null, 'negocio', '{"es":"Tu licencia de licor venció","en":"Your liquor license expired"}',
    '{"es":"La licencia de licor de {negocio} venció el {fecha}. La app ya no vende alcohol de tu negocio. Sube la renovada en Tu página › Licencias.","en":"The liquor license for {negocio} expired on {fecha}. The app no longer sells your alcohol. Upload the renewal in Your page › Licenses."}')
on conflict (key) do nothing;

select tolatino_privilegios();

commit;
