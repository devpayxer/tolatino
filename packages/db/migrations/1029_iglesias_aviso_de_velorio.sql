-- 1029 · Iglesias · Ig-7 · El aviso de velorio: las tablas, sus disparadores y quién ve cada una.
-- Es el dato de una familia en duelo y puede haber menores: la base decide, el código solo pide.
-- · wake_notices: el aviso. Sin texto libre: nombre y apellido con una lista de letras y palabras; de un menor, solo una o dos palabras, sin apellido y sin foto.
-- · wake_services: cada fecha, con fecha y hora LOCALES de la ciudad (sin instantes: la hora de verano no la mueve). En una casa va solo la zona de la lista.
-- · wake_consents: el permiso de la familia (quién, parentesco, cuándo, quién lo anotó y dos casillas, foto y buscadores, las dos en no). Al cerrar pasa a
--   wake_consents_kept, que el negocio ya no ve, y de ahí se borra al vencer su plazo.
-- · wake_removals: «Quitar este aviso» y lo que decidió el equipo. wake_saves: quién lo guardó.
-- hidden_at es aparte del estado: solo lo pone o lo limpia una función de 1030 (la marca local tl.velorio). La fecha de cierre la calcula siempre la base.
-- compatible: tablas nuevas y un valor más en media.owner_kind (not valid: no recorre la tabla); la app anterior no las usa.
-- Vuelta atrás: apagar el interruptor iglesias_velorio (1032). Las tablas pueden quedarse vacías. Idempotente.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- ── Lo que se puede escribir ──
-- El apóstrofo del teléfono («O’Neill») se guarda como el de siempre.
create or replace function velorio_limpio(t text) returns text language sql immutable as $$
  select nullif(btrim(regexp_replace(translate(coalesce(t, ''), '’‘ʼ´`', ''''''''''''), '\s+', ' ', 'g')), '')
$$;
-- Lo que no va ni en un nombre ni en una dirección: la causa, dinero, un apartamento o un enlace (también sin http: «gofund.me»). La misma lista vive en
-- apps/web/lib/velorio-comun.ts (PALABRAS_NO); el guardián velorioSinCausaNiCasa compara las dos.
create or replace function velorio_vetada(t text) returns boolean language sql immutable as $$
  select lower(translate(t, 'ÁÉÍÓÚÜÑÀÈÌÒÙÂÊÎÔÛÄËÏÖÃÕÇáéíóúüñàèìòùâêîôûäëïöãõç', 'aeiouunaeiouaeiouaeioaocaeiouunaeiouaeiouaeioaoc')) ~ '[a-z0-9-]{2,}[.](com|org|net|me|co|io|us|info|link|ly|gg|app|shop|site|online)\M'
    or regexp_split_to_array(lower(translate(t, 'ÁÉÍÓÚÜÑÀÈÌÒÙÂÊÎÔÛÄËÏÖÃÕÇáéíóúüñàèìòùâêîôûäëïöãõç', 'aeiouunaeiouaeiouaeioaocaeiouunaeiouaeiouaeioaoc')), '[^a-z]+') && array[
       'murio', 'murieron', 'muerte', 'muerto', 'muerta', 'fallecio', 'fallecido', 'fallecida', 'cancer', 'covid', 'tumor', 'leucemia', 'accidente',
       'suicidio', 'asesinado', 'asesinada', 'asesinato', 'homicidio', 'sobredosis', 'infarto', 'enfermedad', 'baleado', 'baleada', 'balacera', 'tiroteo',
       'died', 'killed', 'murdered', 'suicide', 'overdose', 'accident', 'disease', 'shooting', 'zelle', 'cashapp', 'venmo', 'paypal', 'gofundme', 'gofund',
       'donacion', 'donaciones', 'donativo', 'donativos', 'colecta', 'dinero', 'donate', 'donation', 'donations', 'fundraiser', 'money', 'apartamento',
       'apartment', 'apt', 'domicilio', 'vivienda', 'death', 'dead', 'murder', 'victim', 'victima', 'attack', 'shot', 'stabbed']
$$;
-- Letras, espacio, punto, apóstrofo y guion; hasta «palabras» palabras; nada vetado, ni un hospital (que en una dirección puede ser el nombre de la calle).
create or replace function velorio_nombre_ok(t text, palabras integer) returns boolean language sql immutable as $$
  select t is not null and char_length(t) between 2 and 60
     and t ~ '^[A-Za-zÁÉÍÓÚÜÑáéíóúüñÀÈÌÒÙàèìòùÂÊÎÔÛâêîôûÄËÏÖäëïöÃÕãõÇç][A-Za-zÁÉÍÓÚÜÑáéíóúüñÀÈÌÒÙàèìòùÂÊÎÔÛâêîôûÄËÏÖäëïöÃÕãõÇç .''-]*$'
     and cardinality(string_to_array(t, ' ')) <= palabras and not public.velorio_vetada(t) and t !~* '\mhospital\M'
$$;
-- La dirección de un lugar PÚBLICO: empieza con su número, hasta 80 letras y 14 palabras; sin apartamento, piso, teléfono, enlace, causa, dinero ni quién vive ahí.
-- Una suite sí: hay funerarias y salones en una. La lista propia es LUGAR_NO de velorio-comun.ts.
create or replace function velorio_direccion_ok(t text) returns boolean language sql immutable as $$
  select t is not null and char_length(t) between 6 and 80 and cardinality(string_to_array(t, ' ')) <= 14
     and t ~ '^[0-9]{1,6}([A-Za-z]|-[0-9]{1,6})? [A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ .,''-]+$'
     and t !~ '[0-9]{7,}' and t !~ '[0-9]{3}[ .-][0-9]{3}[ .-]?[0-9]{4}' and t !~ '\m[0-9]{3}[ .-][0-9]{4}\M' and not public.velorio_vetada(t)
     and not (regexp_split_to_array(lower(translate(t, 'ÁÉÍÓÚÜÑÀÈÌÒÙÂÊÎÔÛÄËÏÖÃÕÇáéíóúüñàèìòùâêîôûäëïöãõç', 'aeiouunaeiouaeiouaeioaocaeiouunaeiouaeiouaeioaoc')), '[^a-z]+') && array[
       'unit', 'unidad', 'piso', 'floor', 'casa', 'www', 'http', 'https', 'com', 'vive', 'viven', 'vivia', 'donde', 'familia', 'residencia', 'lives',
       'lived', 'where', 'my', 'apto', 'depto', 'departamento'])
$$;

-- ── Las tablas ──
create table if not exists wake_notices (
  id            uuid primary key default gen_random_uuid(),
  business_id   text not null references businesses (id),
  city_id       text not null references cities (id),
  is_minor      boolean not null default false,
  first_name    text,
  last_name     text,
  photo_id      uuid references media (id),
  photo_ok_id   uuid,                                   -- la foto que aprobó una persona del equipo: se ve solo si es la misma
  share_photo   boolean not null default false,         -- la foto en la vista previa al compartir: de fábrica no
  search_on     boolean not null default false,         -- buscadores: de fábrica no
  status        text not null default 'draft' check (status in ('draft', 'published', 'cancelled', 'closed')),
  hidden_at     timestamptz,
  version       integer not null default 0,
  ok_version    integer not null default 0,
  aviso_version integer not null default 0,             -- sube con un cambio de fecha, de lugar o la cancelación: un aviso por versión
  closes_on     date not null,
  created_at    timestamptz not null default now(),
  published_at  timestamptz,
  cancelled_at  timestamptz,
  closed_at     timestamptz,
  unique (id, business_id),
  constraint wake_notices_nombre check (case when status = 'closed' then first_name is null and last_name is null and photo_id is null
    when is_minor then last_name is null and photo_id is null and not share_photo and not search_on and velorio_nombre_ok(first_name, 2)
    else velorio_nombre_ok(first_name, 4) and velorio_nombre_ok(last_name, 4) end),
  constraint wake_notices_cerrado check ((status = 'closed') = (closed_at is not null))
);
create index if not exists wake_notices_negocio_idx on wake_notices (business_id, created_at desc);
create index if not exists wake_notices_cierre_idx on wake_notices (closes_on) where status <> 'closed';
create index if not exists wake_notices_foto_idx on wake_notices (photo_id) where photo_id is not null;

create table if not exists wake_services (
  id          bigint generated always as identity primary key,
  notice_id   uuid not null,
  business_id text not null,
  city_id     text not null,
  kind        text not null check (kind in ('velatorio', 'servicio', 'misa', 'rosario', 'entierro')),
  day         date not null,
  at          time not null,
  place       text not null check (place in ('negocio', 'publico', 'casa')),
  public_kind text check (public_kind in ('iglesia', 'funeraria', 'cementerio', 'salon')),
  address     text,
  zone_id     text,
  foreign key (notice_id, business_id) references wake_notices (id, business_id),
  foreign key (city_id, zone_id) references zones (city_id, id),
  constraint wake_services_lugar check (case place
    when 'negocio' then public_kind is null and address is null and zone_id is null
    when 'publico' then public_kind is not null and velorio_direccion_ok(address) and zone_id is null
    else public_kind is null and address is null and zone_id is not null end)
);
create index if not exists wake_services_aviso_idx on wake_services (notice_id, day, at);

create table if not exists wake_consents (
  notice_id     uuid primary key,
  business_id   text not null,
  relative_name text not null check (velorio_nombre_ok(relative_name, 6)),
  relation      text not null check (relation in ('conyuge', 'hijo', 'padre', 'hermano', 'nieto', 'otro')),
  given_on      date not null,
  noted_by      uuid not null references users (id),
  photo_ok      boolean not null default false,
  search_ok     boolean not null default false,
  created_at    timestamptz not null default now(),
  foreign key (notice_id, business_id) references wake_notices (id, business_id)
);
create table if not exists wake_consents_kept (
  notice_id     uuid primary key references wake_notices (id),
  business_id   text not null references businesses (id),
  relative_name text not null,
  relation      text not null,
  given_on      date not null,
  closed_on     date not null
);
create index if not exists wake_consents_kept_idx on wake_consents_kept (closed_on);

create table if not exists wake_removals (
  id          bigint generated always as identity primary key,
  notice_id   uuid not null references wake_notices (id),
  city_id     text not null references cities (id),
  reason      text not null check (reason in ('familia', 'error', 'privacidad', 'menor', 'equipo')),
  ip_hash     text,
  hid         boolean not null,
  decision    text check (decision in ('devolver', 'quitar', 'cierre')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  check ((decision is null) = (decided_at is null))
);
create index if not exists wake_removals_aviso_idx on wake_removals (notice_id, id desc);
create index if not exists wake_removals_hora_idx on wake_removals (created_at desc);
create index if not exists wake_removals_huella_idx on wake_removals (ip_hash, created_at desc) where ip_hash is not null;

create table if not exists wake_saves (
  notice_id  uuid not null references wake_notices (id),
  user_id    uuid not null references users (id),
  notified   integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (notice_id, user_id)
);
create index if not exists wake_saves_user_idx on wake_saves (user_id, created_at desc);

-- ── La foto: su propio dueño en media (nunca «business»: saldría en la galería del negocio) ──
do $$
declare d text;
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'media_owner_kind_check' and conrelid = 'media'::regclass;
  if d is null or position(quote_literal('wake') in d) > 0 then return; end if;
  execute 'alter table media drop constraint media_owner_kind_check';
  execute 'alter table media add constraint media_owner_kind_check ' || replace(replace(d, ' NOT VALID', ''), 'ARRAY[', 'ARRAY[' || quote_literal('wake') || '::text, ') || ' not valid';
end $$;

-- ── Quién ve cada tabla ──
alter table wake_notices enable row level security;
alter table wake_notices force row level security;
drop policy if exists acceso on wake_notices;
create policy acceso on wake_notices to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));
alter table wake_services enable row level security;
alter table wake_services force row level security;
drop policy if exists acceso on wake_services;
create policy acceso on wake_services to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));
alter table wake_consents enable row level security;
alter table wake_consents force row level security;
drop policy if exists acceso on wake_consents;
create policy acceso on wake_consents to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false)) with check ((select acceso_ve_todo()) or coalesce(business_id = (select acceso_negocio()), false));
alter table wake_consents_kept enable row level security;
alter table wake_consents_kept force row level security;
drop policy if exists acceso on wake_consents_kept;
create policy acceso on wake_consents_kept to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
alter table wake_removals enable row level security;
alter table wake_removals force row level security;
drop policy if exists acceso on wake_removals;
create policy acceso on wake_removals to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));
alter table wake_saves enable row level security;
alter table wake_saves force row level security;
drop policy if exists acceso on wake_saves;
create policy acceso on wake_saves to tolatino_app
  using ((select acceso_ve_todo()) or user_id = (select acceso_usuario())) with check ((select acceso_ve_todo()) or user_id = (select acceso_usuario()));

-- ── Quién puede publicar, en vivo (si pierde la licencia o el sello, sus avisos dejan de verse solos) ──
-- Funeraria: la licencia de funeraria DE SU ESTADO, del negocio, válida y sin vencer en la fecha de su ciudad; el sello no basta, y un estado sin esa
-- licencia en la lista no publica todavía. Iglesia: el sello de verificada y un lugar de culto (ni tienda ni despensa).
create or replace function velorio_publicador(negocio text) returns boolean language sql stable as $$
  select exists (
    select 1 from businesses b join cities c on c.id = b.city_id left join fe_settings s on s.business_id = b.id
     where b.id = negocio and b.status = 'active' and b.category_id = 'NEG-FE'
       and case when fe_forma_cabe(b.id, 'pieza') then exists (
             select 1 from licenses l join license_kinds k on k.key = l.kind
              where l.business_id = b.id and l.member_id is null and l.kind = lower(c.state) || '_funeraria' and l.status = 'valid'
                and (l.state is null or upper(l.state) = upper(c.state)) and (l.expires_on is null or l.expires_on >= fecha_en_ciudad(b.city_id, now())))
           else coalesce((select st.verified from business_stats_cache st where st.business_id = b.id), false)
             and case when s.kind_override is not null then s.kind_override in ('misa', 'culto', 'grupo', 'sacr', 'consejo', 'oracion')
               else exists (select 1 from subcategories sc where sc.id = any (b.subcategory_ids) and sc.category_id = 'NEG-FE' and sc.business_type in ('misa', 'culto', 'grupo', 'sacr', 'consejo', 'oracion')) end
           end)
$$;
create or replace function velorio_marca() returns boolean language sql stable as $$ select coalesce(current_setting('tl.velorio', true), '') = '1' $$;

-- ── El aviso, antes de guardarse ──
create or replace function wake_notices_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare m boolean := velorio_marca(); p record; ult date; hoy date; cambia boolean;
begin
  if tg_op = 'DELETE' then raise exception 'velorio: un aviso no se borra, se cierra' using errcode = '23514', hint = 'vel_cerrado'; end if;
  if tg_op = 'INSERT' then
    new.status := 'draft'; new.hidden_at := null; new.version := 0; new.ok_version := 0; new.aviso_version := 0; new.created_at := now();
    new.photo_id := null; new.photo_ok_id := null; new.share_photo := false; new.search_on := false;
    new.published_at := null; new.cancelled_at := null; new.closed_at := null;
  else
    if old.status = 'closed' then raise exception 'velorio: un aviso cerrado es final' using errcode = '23514', hint = 'vel_cerrado'; end if;
    new.id := old.id; new.business_id := old.business_id; new.created_at := old.created_at;
    if not m then
      -- Esconder, devolver y aprobar son solo de las funciones de 1030: editar nunca los toca.
      new.hidden_at := old.hidden_at; new.ok_version := old.ok_version; new.photo_ok_id := old.photo_ok_id; new.version := old.version;
      new.aviso_version := old.aviso_version; new.published_at := old.published_at; new.cancelled_at := old.cancelled_at; new.closed_at := old.closed_at;
      if old.status = 'cancelled' then raise exception 'velorio: un aviso cancelado ya no se edita' using errcode = '23514', hint = 'vel_cerrado'; end if;
      if new.status is distinct from old.status and (old.status, new.status) not in (('draft', 'published'), ('published', 'cancelled')) then
        raise exception 'velorio: % no pasa a %', old.status, new.status using errcode = '23514', hint = 'vel_estado'; end if;
      if old.is_minor and not new.is_minor and old.status <> 'draft' then
        raise exception 'velorio: un aviso publicado como de un menor se queda así' using errcode = '23514', hint = 'vel_menor'; end if;
    end if;
  end if;
  select b.city_id into new.city_id from businesses b where b.id = new.business_id;
  if new.status = 'closed' then return new; end if;
  -- Cancelar se puede siempre (también sin licencia); crear y cambiar, solo quien puede publicar hoy.
  if not m and new.status <> 'cancelled' and not (velorio_publicador(new.business_id) and flag_en_ciudad('iglesias_velorio', new.city_id)) then
    raise exception 'velorio: este negocio no puede publicar avisos' using errcode = '23514', hint = 'vel_no_publica'; end if;
  new.first_name := velorio_limpio(new.first_name); new.last_name := velorio_limpio(new.last_name);
  if new.is_minor then
    if tg_op = 'UPDATE' and not old.is_minor and new.first_name = old.first_name then new.first_name := split_part(new.first_name, ' ', 1); end if;
    new.last_name := null; new.photo_id := null; new.photo_ok_id := null; new.share_photo := false; new.search_on := false;
  end if;
  select * into p from wake_consents k where k.notice_id = new.id;
  if new.photo_id is not null and not coalesce(p.photo_ok, false) then raise exception 'velorio: la familia no autorizó la foto' using errcode = '23514', hint = 'vel_permiso_foto'; end if;
  if new.search_on and not coalesce(p.search_ok, false) then raise exception 'velorio: la familia no autorizó los buscadores' using errcode = '23514', hint = 'vel_permiso_busca'; end if;
  if new.photo_id is null then new.share_photo := false; end if;
  if tg_op = 'UPDATE' and new.photo_id is distinct from old.photo_id then
    new.photo_ok_id := null;
    if new.photo_id is not null and not exists (select 1 from media md where md.id = new.photo_id and md.owner_kind = 'wake' and md.owner_id = new.id::text and md.private) then
      raise exception 'velorio: esa foto no es de este aviso' using errcode = '23514', hint = 'vel_foto'; end if;
  end if;
  hoy := fecha_en_ciudad(new.city_id, now());
  select max(s.day) into ult from wake_services s where s.notice_id = new.id;
  if tg_op = 'UPDATE' and old.status = 'draft' and new.status = 'published' then
    if p.notice_id is null then raise exception 'velorio: sin el permiso de la familia anotado no se publica' using errcode = '23514', hint = 'vel_sin_permiso'; end if;
    if ult is null or ult < hoy then raise exception 'velorio: falta una fecha de hoy en adelante' using errcode = '23514', hint = 'vel_sin_fecha'; end if;
    new.published_at := now(); new.version := 1;
  elsif tg_op = 'UPDATE' and old.status in ('published', 'cancelled') then
    -- Cualquier cambio de lo que se ve sube la versión, también uno que llega junto con la cancelación o ya cancelado (el nombre sigue a la vista).
    cambia := (new.first_name, new.last_name, new.is_minor, new.photo_id, new.share_photo, new.search_on)
      is distinct from (old.first_name, old.last_name, old.is_minor, old.photo_id, old.share_photo, old.search_on);
    if cambia or new.status <> old.status then new.version := old.version + 1; end if;
    if new.status = 'cancelled' and old.status = 'published' then
      new.cancelled_at := now(); new.aviso_version := old.aviso_version + 1;
      if not cambia and old.ok_version >= old.version then new.ok_version := new.version; end if; -- solo se canceló lo que ya estaba revisado: nada nuevo que mirar
    end if;
  end if;
  new.closes_on := case when new.status = 'draft' or ult is null then fecha_en_ciudad(new.city_id, new.created_at) else ult end + 30;
  return new;
end $$;
drop trigger if exists wake_notices_antes on wake_notices;
create trigger wake_notices_antes before insert or update or delete on wake_notices for each row execute function wake_notices_antes();

-- El caso de la cola (uno abierto por aviso; urgente = prioridad alta). Solo ids y estados: ni el nombre ni la foto van a la cola.
create or replace function wake_notices_despues() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- La foto que se cambia, se quita, no se aprueba o era de quien resultó ser menor sale del almacén (lib/velorio.ts purgarFotosVelorio).
  if old.photo_id is not null and new.photo_id is distinct from old.photo_id then
    update media set status = 'removed', removed_reason = 'replaced', removed_at = now() where id = old.photo_id and owner_kind = 'wake' and status <> 'removed';
  end if;
  if new.status in ('published', 'cancelled') and new.version is distinct from old.version and new.ok_version < new.version then
    insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('velorio', 'wake_notice', new.id::text, new.business_id, new.city_id, 'normal')
      on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing;
  end if;
  return null;
end $$;
drop trigger if exists wake_notices_despues on wake_notices;
create trigger wake_notices_despues after update on wake_notices for each row execute function wake_notices_despues();

-- ── Las fechas ──
create or replace function wake_services_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n wake_notices%rowtype; hoy date;
begin
  select * into n from wake_notices w where w.id = case when tg_op = 'DELETE' then old.notice_id else new.notice_id end for update; -- en fila con esconder, editar y cerrar
  if velorio_marca() then return case when tg_op = 'DELETE' then old else new end; end if;
  if n.id is null or n.status not in ('draft', 'published') then raise exception 'velorio: este aviso ya no se edita' using errcode = '23514', hint = 'vel_cerrado'; end if;
  if not (velorio_publicador(n.business_id) and flag_en_ciudad('iglesias_velorio', n.city_id)) then raise exception 'velorio: este negocio no puede publicar avisos' using errcode = '23514', hint = 'vel_no_publica'; end if;
  if tg_op = 'DELETE' then return old; end if;
  if tg_op = 'UPDATE' and new.notice_id <> old.notice_id then raise exception 'velorio: una fecha no cambia de aviso' using errcode = '23514', hint = 'vel_estado'; end if;
  new.business_id := n.business_id; new.city_id := n.city_id; new.address := velorio_limpio(new.address);
  hoy := fecha_en_ciudad(n.city_id, now());
  if (tg_op = 'INSERT' or new.day <> old.day) and (new.day < hoy or new.day > fecha_en_ciudad(n.city_id, n.created_at) + 60) then
    raise exception 'velorio: la fecha va de hoy a 60 días desde que se creó' using errcode = '23514', hint = 'vel_fecha'; end if;
  if tg_op = 'INSERT' and (select count(*) from wake_services s where s.notice_id = n.id) >= 6 then raise exception 'velorio: hasta 6 fechas' using errcode = '23514', hint = 'vel_muchas'; end if;
  if new.place = 'negocio' and not exists (select 1 from businesses b where b.id = n.business_id and b.address is not null and not coalesce(b.works_from_home, false)) then
    raise exception 'velorio: el negocio no tiene una dirección pública' using errcode = '23514', hint = 'vel_lugar'; end if;
  return new;
end $$;
drop trigger if exists wake_services_antes on wake_services;
create trigger wake_services_antes before insert or update or delete on wake_services for each row execute function wake_services_antes();

create or replace function wake_services_despues() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n wake_notices%rowtype; aviso integer := 0; marca text := coalesce(current_setting('tl.velorio', true), '');
begin
  if velorio_marca() or (tg_op = 'UPDATE' and old is not distinct from new) then return null; end if;
  select * into n from wake_notices w where w.id = case when tg_op = 'DELETE' then old.notice_id else new.notice_id end;
  if n.status = 'published' then
    if not exists (select 1 from wake_services s where s.notice_id = n.id) then raise exception 'velorio: un aviso publicado conserva al menos una fecha' using errcode = '23514', hint = 'vel_sin_fecha'; end if;
    if greatest(case when tg_op <> 'INSERT' then old.day end, case when tg_op <> 'DELETE' then new.day end) >= fecha_en_ciudad(n.city_id, now()) then aviso := 1; end if;
  end if;
  -- Tocar el aviso vuelve a calcular closes_on (wake_notices_antes) y, publicado, sube la versión: vuelve a la cola.
  perform set_config('tl.velorio', '1', true);
  update wake_notices set version = version + case when status = 'published' then 1 else 0 end, aviso_version = aviso_version + aviso where id = n.id;
  perform set_config('tl.velorio', marca, true);
  return null;
end $$;
drop trigger if exists wake_services_despues on wake_services;
create trigger wake_services_despues after insert or update or delete on wake_services for each row execute function wake_services_despues();

-- ── El permiso de la familia ──
create or replace function wake_consents_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n wake_notices%rowtype;
begin
  if velorio_marca() then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'DELETE' then raise exception 'velorio: el permiso anotado no se borra a mano' using errcode = '23514', hint = 'vel_estado'; end if;
  select * into n from wake_notices w where w.id = new.notice_id for update;
  if n.id is null or n.status = 'closed' then raise exception 'velorio: este aviso ya cerró' using errcode = '23514', hint = 'vel_cerrado'; end if;
  new.business_id := n.business_id; new.relative_name := velorio_limpio(new.relative_name);
  if new.given_on > fecha_en_ciudad(n.city_id, now()) then raise exception 'velorio: el permiso no puede tener fecha futura' using errcode = '23514', hint = 'vel_permiso_fecha'; end if;
  return new;
end $$;
drop trigger if exists wake_consents_antes on wake_consents;
create trigger wake_consents_antes before insert or update or delete on wake_consents for each row execute function wake_consents_antes();
-- La familia retira la foto o los buscadores: se quitan en ese momento, aunque el negocio ya no pueda publicar.
create or replace function wake_consents_despues() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare marca text := coalesce(current_setting('tl.velorio', true), '');
begin
  if (old.photo_ok and not new.photo_ok) or (old.search_ok and not new.search_ok) then
    perform set_config('tl.velorio', '1', true);
    update wake_notices set photo_id = case when new.photo_ok then photo_id end, share_photo = share_photo and new.photo_ok, search_on = search_on and new.search_ok
     where id = new.notice_id and status <> 'closed';
    perform set_config('tl.velorio', marca, true);
  end if;
  return null;
end $$;
drop trigger if exists wake_consents_despues on wake_consents;
create trigger wake_consents_despues after update on wake_consents for each row execute function wake_consents_despues();

revoke execute on function wake_notices_antes(), wake_notices_despues(), wake_services_antes(), wake_services_despues(), wake_consents_antes(), wake_consents_despues() from public;

select tolatino_privilegios();
commit;
