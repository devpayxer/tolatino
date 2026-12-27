-- 1130 · Seguridad · S-47 (papeles). Los papeles del repartidor y las constancias RAMP entran en la misma protección de menores que las fotos (1123) y los videos (1129).
-- (1) retencion_papeles: un papel apartado de la vista del equipo, por qué estado pasa y sus huellas. «espera» = lo mira un Admin; «retenida» = quedó retenido;
--     «levantada» = sigue su revisión normal. Solo el sistema y un Admin la leen; los demás contextos preguntan sí o no (papel_apartado, papel_en_espera).
-- (2) retencion_legal suma la firma de la imagen conservada. Se escribe una vez.
-- (3) retencion_papel_anotar: la llama la subida, en la transacción que guarda el papel. No devuelve nada: quien sube no sabe si quedó apartado.
-- (4) El caso del Admin entra en la misma cola y con el mismo tipo que los demás (retencion_legal): nadie más lo ve, lo toma ni lo decide.
-- (5) Mientras espera, un papel no se aprueba, no se rechaza ni pierde su archivo; el que quedó retenido no se aprueba (disparadores).
-- (6) media suma el dueño «papel»: su fila nace con la retención, siempre quitada, privada y sin nadie en uploaded_by.
--     Al apartarlo se guardan también, cifrados, los datos de la cuenta que lo subió; si se levanta, se borran.
-- (7) papel_huellas: las huellas de cada papel guardado; si su contenido se retiene después, deja de verse en el momento y el repaso abre su caso.
-- compatible: dos tablas, una columna opcional, funciones y disparadores nuevos; caso_partes, retencion_negocios y archivo_se_ve son las de la 1129 con lo de los papeles; un check más ancho.
-- La app anterior no nombra nada de esto.
-- Idempotente. Vuelta atrás: drop trigger papel_apartado_u on driver_documents, on driver_alcohol_certs. La tabla y las copias se quedan.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ════════════════════ (1) Los papeles apartados ════════════════════
create table if not exists retencion_papeles (
  id           uuid primary key default gen_random_uuid(),
  clase        text not null check (clase in ('documento', 'constancia')),
  papel_id     bigint not null,
  quien_subio  uuid references users (id),
  de_quien     uuid references users (id),
  business_id  text references businesses (id),
  city_id      text not null references cities (id),
  sha256       text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  huellas      text[] not null check (cardinality(huellas) between 1 and 8 and array_to_string(huellas, ',', '-') ~ '^[0-9a-f]{64}(,[0-9a-f]{64})*$'),
  estado       text not null default 'espera' check (estado in ('espera', 'retenida', 'levantada')),
  media_id     uuid references media (id),
  puesta_at    timestamptz not null default now(),
  decidida_por uuid references users (id),
  decidida_at  timestamptz,
  datos_cifrados bytea,
  constraint retencion_papeles_coherente check ((estado = 'espera') = (decidida_at is null) and (decidida_at is null) = (decidida_por is null) and (estado <> 'retenida' or media_id is not null) and (estado = 'espera' or datos_cifrados is null))
);
create unique index if not exists retencion_papeles_uno on retencion_papeles (clase, papel_id);
create index if not exists retencion_papeles_sha_idx on retencion_papeles (sha256);
create index if not exists retencion_papeles_media_idx on retencion_papeles (media_id) where media_id is not null;
create index if not exists retencion_papeles_apartados_idx on retencion_papeles (clase, papel_id) where estado <> 'levantada';
create index if not exists retencion_papeles_sin_datos_idx on retencion_papeles (puesta_at) where estado = 'espera' and datos_cifrados is null;
create index if not exists retencion_papeles_quien_idx on retencion_papeles (quien_subio) where quien_subio is not null;
create index if not exists retencion_papeles_de_quien_idx on retencion_papeles (de_quien) where de_quien is not null;

alter table retencion_papeles enable row level security;
alter table retencion_papeles force row level security;
drop policy if exists acceso on retencion_papeles;
create policy acceso on retencion_papeles to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or (select acceso_es_admin()))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or (select acceso_es_admin()));

create or replace function retencion_papeles_guardia() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'retencion_papeles: nada se borra'; end if;
  if (new.id, new.clase, new.papel_id, new.quien_subio, new.de_quien, new.business_id, new.city_id, new.sha256, new.huellas, new.puesta_at)
     is distinct from (old.id, old.clase, old.papel_id, old.quien_subio, old.de_quien, old.business_id, old.city_id, old.sha256, old.huellas, old.puesta_at) then
    raise exception 'retencion_papeles: lo que se apartó no se edita';
  end if;
  -- Uno levantado vuelve a esperar si su contenido se retuvo después, o queda retenido con otra media si lo retiene quien lo revisa.
  if old.estado = 'levantada' and not (new.estado = 'espera' and papel_contenido_retenido(old.clase, old.papel_id) or new.estado = 'retenida' and new.media_id is not null and new.media_id is distinct from old.media_id) then raise exception 'retencion_papeles: ya se levantó'; end if;
  if old.estado = 'retenida' and (new.estado = 'espera' or new.media_id is distinct from old.media_id) then raise exception 'retencion_papeles: paso inválido'; end if;
  -- Los datos de la cuenta se guardan una vez, mientras espera; decidido, salen de aquí (lo retenido lleva los suyos en retencion_legal).
  if new.estado <> 'espera' then new.datos_cifrados := null;
  elsif old.datos_cifrados is not null and new.datos_cifrados is distinct from old.datos_cifrados then raise exception 'retencion_papeles: lo guardado no se cambia'; end if;
  return new;
end $$;
drop trigger if exists retencion_papeles_guardia on retencion_papeles;
create trigger retencion_papeles_guardia before update or delete on retencion_papeles for each row execute function retencion_papeles_guardia();

-- Las huellas de cada papel que se guarda: si su contenido se retiene después, se reconoce. Solo la escribe retencion_papel_anotar.
create table if not exists papel_huellas (
  clase     text not null check (clase in ('documento', 'constancia')),
  papel_id  bigint not null,
  huellas   text[] not null check (cardinality(huellas) between 1 and 8 and array_to_string(huellas, ',', '-') ~ '^[0-9a-f]{64}(,[0-9a-f]{64})*$'),
  puesta_at timestamptz not null default now(),
  primary key (clase, papel_id)
);
create index if not exists papel_huellas_idx on papel_huellas using gin (huellas);
alter table papel_huellas enable row level security;
alter table papel_huellas force row level security;
drop policy if exists acceso on papel_huellas;
create policy acceso on papel_huellas to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or (select acceso_es_admin()))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or (select acceso_es_admin()));

-- ── Las preguntas de sí o no ──
-- Su contenido está retenido hoy; si un Admin levantó ese papel, solo cuenta lo que se retuvo después de su decisión.
create or replace function papel_contenido_retenido(p_clase text, p_id bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from papel_huellas h cross join lateral unnest(h.huellas) s
      left join retencion_papeles p on p.clase = h.clase and p.papel_id = h.papel_id and p.estado = 'levantada'
     where h.clase = p_clase and h.papel_id = p_id
       and (exists (select 1 from retencion_legal r where r.sha256 = s and r.estado <> 'levantada' and (p.id is null or r.puesta_at > p.decidida_at))
         or exists (select 1 from retencion_legal r where r.huellas @> array[s] and r.estado <> 'levantada' and (p.id is null or r.puesta_at > p.decidida_at)))) $$;
-- Para borrar su archivo: toma la fila del papel (quien lo aparta espera) y dice si se queda.
create or replace function papel_tomar(p_clase text, p_id bigint) returns boolean language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('papel_tomar');
  if p_clase = 'documento' then perform 1 from driver_documents d where d.id = p_id for update; else perform 1 from driver_alcohol_certs k where k.id = p_id for update; end if;
  return papel_en_espera(p_clase, p_id);
end $$;
create or replace function papel_en_espera(p_clase text, p_id bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from retencion_papeles r where r.clase = p_clase and r.papel_id = p_id and r.estado = 'espera') $$;
create or replace function papel_apartado(p_clase text, p_id bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from retencion_papeles r where r.clase = p_clase and r.papel_id = p_id and r.estado <> 'levantada') or papel_contenido_retenido(p_clase, p_id) $$;
create or replace function papel_retenido(p_clase text, p_id bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from retencion_papeles r where r.clase = p_clase and r.papel_id = p_id and r.estado = 'retenida') or papel_contenido_retenido(p_clase, p_id) $$;
-- De quién es un papel: quien lo subió, la persona de la constancia y el negocio. Por el id de su caso o el de su retención. Para el equipo y el sistema.
create or replace function retencion_papel_partes(p_id uuid, out cuentas uuid[], out negocios text[]) language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('retencion_papel_partes');
  with g as (select r.sha256 from retencion_papeles r where r.id = p_id union select l.sha256 from retencion_legal l where l.id = p_id),
       p as (select r.* from retencion_papeles r where r.id = p_id or r.sha256 in (select g.sha256 from g) and r.estado <> 'levantada'
             union select r.* from retencion_papeles r join retencion_legal l on l.media_id = r.media_id where l.id = p_id or l.sha256 in (select g.sha256 from g) and l.estado <> 'levantada'),
       t as (select p.quien_subio as u, p.business_id as n from p union select p.de_quien, p.business_id from p
             -- Una constancia que no se aceptó: su repartidor y el negocio.
             union select d.user_id, d.business_id from retencion_legal l join delivery_drivers d on d.id = entero_o_nulo(split_part(l.owner_id, '/', 2)) and d.business_id is not null
                    where l.owner_kind = 'papel' and l.owner_id like 'repartidor/%' and (l.id = p_id or l.sha256 in (select g.sha256 from g) and l.estado <> 'levantada'))
  select coalesce(array_agg(distinct t.u) filter (where t.u is not null), '{}'), coalesce(array_agg(distinct t.n) filter (where t.n is not null), '{}') into cuentas, negocios from t;
end $$;

-- ════════════════════ (2) La firma de lo conservado ════════════════════
alter table retencion_legal add column if not exists firma bit(256);
-- La de la 1129, con la firma: se escribe una vez.
create or replace function retencion_legal_guardia() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'retencion_legal: nada se borra'; end if;
  if (new.id, new.media_id, new.sha256, new.owner_kind, new.owner_id, new.quien_subio, new.city_id, new.origen, new.puesta_por, new.puesta_at)
     is distinct from (old.id, old.media_id, old.sha256, old.owner_kind, old.owner_id, old.quien_subio, old.city_id, old.origen, old.puesta_por, old.puesta_at)
     or old.huellas is not null and (new.huellas, new.video_antes) is distinct from (old.huellas, old.video_antes)
     or old.firma is not null and new.firma is distinct from old.firma then
    raise exception 'retencion_legal: lo que se retuvo no se edita';
  end if;
  if old.estado = 'levantada' and (to_jsonb(new) - 'copia_fuera_at') is distinct from (to_jsonb(old) - 'copia_fuera_at') then raise exception 'retencion_legal: ya se levantó'; end if;
  if old.estado = 'confirmada' and new.estado = 'sin_confirmar' then raise exception 'retencion_legal: lo confirmado no vuelve a sin confirmar'; end if;
  if new.estado <> 'levantada' and (old.datos_cifrados is not null and new.datos_cifrados is distinct from old.datos_cifrados
     or old.copiada_at is not null and (new.copiada_at, new.copia_sha256) is distinct from (old.copiada_at, old.copia_sha256)) then
    raise exception 'retencion_legal: lo conservado no se cambia';
  end if;
  return new;
end $$;
create or replace function retencion_anotar_firma(p_id uuid, p_firma text) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('retencion_anotar_firma');
  if p_firma is null or length(p_firma) <> 256 or p_firma !~ '^[01]+$' then return; end if;
  update retencion_legal r set firma = p_firma::bit(256) where r.id = p_id and r.estado <> 'levantada' and r.firma is null;
end $$;
create or replace function retencion_parecida(p_firma text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case when length(p_firma) = 256 and p_firma ~ '^[01]+$' then exists (select 1 from retencion_legal r where r.estado <> 'levantada' and r.firma is not null and bit_count(r.firma # p_firma::bit(256)) <= 24) else false end $$;

-- ════════════════════ (3) La subida de un papel ════════════════════
-- Apartar uno con su caso (un caso abierto por contenido). Interna: la llaman la subida y el repaso.
create or replace function retencion_papel_apartar(p_clase text, p_id bigint) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v record;
begin
  perform acceso_exigir_persona(acceso_usuario(), 'retencion_papel_apartar');
  -- Con la fila del papel tomada: su archivo no sale mientras tanto.
  if p_clase = 'documento' then perform 1 from driver_documents d where d.id = p_id for update; else perform 1 from driver_alcohol_certs k where k.id = p_id for update; end if;
  insert into retencion_papeles (clase, papel_id, quien_subio, de_quien, business_id, city_id, sha256, huellas)
    select h.clase, h.papel_id, x.subio, x.de, x.negocio, x.city_id, h.huellas[1], h.huellas from papel_huellas h
      join lateral (select d.user_id as subio, d.user_id as de, null::text as negocio, d.city_id from driver_documents d where p_clase = 'documento' and d.id = p_id and d.status <> 'purged'
                    union all select k.created_by, k.user_id, k.business_id, k.city_id from driver_alcohol_certs k where p_clase = 'constancia' and k.id = p_id and k.purged_at is null) x on true
     where h.clase = p_clase and h.papel_id = p_id
    on conflict (clase, papel_id) do update set estado = 'espera', decidida_por = null, decidida_at = null
      where retencion_papeles.estado = 'levantada' and papel_contenido_retenido(excluded.clase, excluded.papel_id)
    returning id, city_id, sha256 into v;
  if v.id is null then return; end if;
  if exists (select 1 from queue_items q join retencion_papeles o on o.id = uuid_o_nulo(q.subject_id)
              where q.status = 'open' and q.queue = 'medios' and q.subject_kind = 'retencion_legal' and o.sha256 = v.sha256) then return; end if;
  insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('medios', 'retencion_legal', v.id::text, v.city_id, 'alta') on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing;
end $$;
-- El repaso (barrido): un papel que ya estaba y cuyo contenido se retuvo después queda apartado, con su caso.
create or replace function retencion_papeles_repasar(p_max int) returns int language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare x record; n int := 0;
begin
  perform acceso_exigir_ve_todo('retencion_papeles_repasar');
  for x in select distinct h.clase, h.papel_id from retencion_legal r cross join lateral unnest(array_append(coalesce(r.huellas, '{}'), r.sha256)) s
             join papel_huellas h on h.huellas @> array[s]
            where r.estado <> 'levantada' and s is not null and not exists (select 1 from retencion_papeles o where o.clase = h.clase and o.papel_id = h.papel_id and (o.estado <> 'levantada' or o.decidida_at >= r.puesta_at))
              and (h.clase = 'documento' and exists (select 1 from driver_documents d where d.id = h.papel_id and d.status in ('pending', 'approved'))
                or h.clase = 'constancia' and exists (select 1 from driver_alcohol_certs k where k.id = h.papel_id and k.status in ('review', 'approved')))
            order by 1, 2 limit p_max loop
    perform retencion_papel_apartar(x.clase, x.papel_id); n := n + 1;
  end loop;
  return n;
end $$;
-- Solo el papel que esta misma transacción acaba de guardar y de quien lo sube.
create or replace function retencion_papel_anotar(p_quien uuid, p_clase text, p_id bigint, p_huellas text[], p_firma text) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare d record;
begin
  perform acceso_exigir_persona(p_quien, 'retencion_papel_anotar');
  if p_clase = 'documento' then
    select x.user_id as subio, x.user_id as de, null::text as negocio, x.city_id into d from driver_documents x where x.id = p_id and x.user_id = p_quien and x.status = 'pending' and x.created_at = now();
  elsif p_clase = 'constancia' then
    select x.created_by as subio, x.user_id as de, x.business_id as negocio, x.city_id into d from driver_alcohol_certs x where x.id = p_id and x.created_by = p_quien and x.status = 'review' and x.created_at = now();
  end if;
  if d.subio is null then raise exception 'retencion_papel_anotar: ese papel no es de esta subida' using errcode = '42501'; end if;
  insert into papel_huellas (clase, papel_id, huellas) values (p_clase, p_id, p_huellas);
  if p_firma is null or not retencion_parecida(p_firma) then return; end if;
  if exists (select 1 from retencion_papeles r where r.sha256 = p_huellas[1] and r.estado = 'levantada') then return; end if;
  perform retencion_papel_apartar(p_clase, p_id);
end $$;

-- Las huellas de un papel guardado, para quien lo revisa y lo retiene.
create or replace function retencion_papel_huellas(p_clase text, p_id bigint, p_staff uuid) returns text[] language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_equipo(p_staff, 'retencion_papel_huellas');
  if not equipo_puede(p_staff, 'dlv', 'aprobar') then raise exception 'retencion_papel_huellas: solo quien revisa los papeles' using errcode = '42501'; end if;
  return coalesce((select h.huellas from papel_huellas h where h.clase = p_clase and h.papel_id = p_id), '{}');
end $$;
-- Quien revisa el papel lo retiene desde su cola: la fila nace retenida, o pasa a retenida la que un Admin había levantado (su media y su caso, en la misma transacción).
create or replace function retencion_papel_retener(p_clase text, p_id bigint, p_media uuid, p_staff uuid, p_huellas text[]) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_equipo(p_staff, 'retencion_papel_retener');
  if not equipo_puede(p_staff, 'dlv', 'aprobar') or not retencion_de_foto(p_media) then raise exception 'retencion_papel_retener: lo retiene quien revisa los papeles' using errcode = '42501'; end if;
  insert into retencion_papeles (clase, papel_id, quien_subio, de_quien, business_id, city_id, sha256, huellas, estado, media_id, decidida_por, decidida_at)
    select 'documento', d.id, d.user_id, d.user_id, null, d.city_id, p_huellas[1], p_huellas, 'retenida', p_media, p_staff, now() from driver_documents d where p_clase = 'documento' and d.id = p_id
    union all select 'constancia', c.id, c.created_by, c.user_id, c.business_id, c.city_id, p_huellas[1], p_huellas, 'retenida', p_media, p_staff, now() from driver_alcohol_certs c where p_clase = 'constancia' and c.id = p_id
    on conflict (clase, papel_id) do update set estado = 'retenida', media_id = excluded.media_id, decidida_por = excluded.decidida_por, decidida_at = excluded.decidida_at where retencion_papeles.estado = 'levantada';
  if not found then raise exception 'retencion_papel_retener: ese papel ya se decidió' using hint = 'papel_decidido'; end if;
end $$;

-- ════════════════════ (5) Mientras espera ════════════════════
create or replace function papel_apartado_guardia() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_clase text := case tg_table_name when 'driver_documents' then 'documento' else 'constancia' end;
begin
  if papel_en_espera(v_clase, old.id) or (new.status = 'approved' and papel_apartado(v_clase, old.id)) then
    raise exception '%: ese papel no existe para esta revisión', tg_table_name;
  end if;
  return new;
end $$;
drop trigger if exists papel_apartado_u on driver_documents;
create trigger papel_apartado_u before update on driver_documents for each row
  when (new.status in ('approved', 'rejected', 'purged') and new.status is distinct from old.status) execute function papel_apartado_guardia();
drop trigger if exists papel_apartado_u on driver_alcohol_certs;
create trigger papel_apartado_u before update on driver_alcohol_certs for each row
  when ((new.status in ('approved', 'rejected') and new.status is distinct from old.status) or (new.purged_at is not null and old.purged_at is null)) execute function papel_apartado_guardia();

-- ════════════════════ (4) De quién es el caso ════════════════════
-- La de la 1129, con las constancias (la que se guardó y la que no se aceptó).
create or replace function retencion_negocios(p_id uuid) returns text[] language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('retencion_negocios');
  return array(select distinct x.n from retencion_legal r
    join retencion_legal o on o.id = r.id or (o.sha256 = r.sha256 and o.estado <> 'levantada')
    cross join lateral (select case o.owner_kind
      when 'video' then coalesce((select v.business_id from business_videos v where v.id = entero_o_nulo(split_part(o.owner_id, '/', 1))), substring(o.owner_id from '^negocio/(.+)/[0-9a-f-]{36}$'))
      when 'business' then o.owner_id
      when 'logo' then o.owner_id
      when 'item' then (select i.business_id from items i where i.id = entero_o_nulo(o.owner_id))
      when 'member' then (select m.business_id from business_members m where m.id = uuid_o_nulo(o.owner_id))
      when 'review' then (select v.business_id from reviews v where v.id = entero_o_nulo(o.owner_id))
      when 'post' then (select p.business_id from business_posts p where p.id = entero_o_nulo(o.owner_id))
      when 'event' then (select e.business_id from events e where e.id = entero_o_nulo(o.owner_id))
      when 'com_post' then (select p.business_id from com_posts p where p.id = entero_o_nulo(o.owner_id))
      when 'chat' then (select t.business_id from chat_messages m join chat_threads t on t.id = m.thread_id where m.media_id = o.media_id limit 1)
      when 'papel' then case split_part(o.owner_id, '/', 1)
        when 'constancia' then (select k.business_id from driver_alcohol_certs k where k.id = entero_o_nulo(split_part(split_part(o.owner_id, '/', 2), '.', 1)))
        when 'repartidor' then (select d.business_id from delivery_drivers d where d.id = entero_o_nulo(split_part(o.owner_id, '/', 2)) and d.business_id is not null) end
      end as n) x
   where r.id = p_id and x.n is not null);
end $$;
-- La de la 1129, con las partes de un papel.
create or replace function caso_partes(qid bigint, out cuentas uuid[], out negocios text[], out desconocido boolean) language plpgsql stable security definer set search_path = public, pg_temp as $$
declare q record; x record; y record;
begin
  perform acceso_exigir_ve_todo('caso_partes'); -- Colas: la persona del equipo declarada (o el sistema)
  cuentas := '{}'; negocios := '{}'; desconocido := false;
  select id, subject_kind, subject_id, business_id into q from queue_items where id = qid;
  if not found then return; end if;
  if q.business_id is not null then negocios := negocios || q.business_id; end if;
  case q.subject_kind
    when 'user' then cuentas := cuentas || uuid_o_nulo(q.subject_id);
    when 'business' then negocios := negocios || q.subject_id;
    when 'appeal' then
      select a.user_id, a.sanctioned_by, a.target_kind, a.target_id into x from appeals a where a.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.sanctioned_by;
      -- El negocio de lo apelado: el organizador bloqueado, el evento, la foto de un negocio, la sanción a un negocio, lo que recomienda una publicación.
      negocios := negocios || case x.target_kind
        when 'evt_org' then x.target_id
        when 'event' then (select e.business_id from events e where e.id = entero_o_nulo(x.target_id))
        when 'media' then (select md.owner_id from media md where md.id = uuid_o_nulo(x.target_id) and md.owner_kind = 'business')
        when 'sanction' then (select sa.target_id from sanctions sa where sa.id = entero_o_nulo(x.target_id) and sa.target_kind = 'business')
        when 'com_post' then (select p.business_id from com_posts p where p.id = entero_o_nulo(x.target_id))
        when 'com_comment' then (select cm.business_id from com_comments cm where cm.id = entero_o_nulo(x.target_id))
        else null end;
    when 'sensitive_change' then
      select s.target_kind, s.target_id, s.payload into x from sensitive_changes s where s.id = q.subject_id;
      if x.target_kind = 'user' then cuentas := cuentas || uuid_o_nulo(x.target_id) || uuid_o_nulo(x.payload->>'into');
      elsif x.target_kind = 'business' then
        negocios := negocios || x.target_id || (x.payload->>'dup');
        cuentas := cuentas || uuid_o_nulo(x.payload->>'to') || uuid_o_nulo(x.payload->>'de') || (select b.owner_user_id from businesses b where b.id = x.target_id); -- (1124) y quien lo pidió pasar
      end if;
    when 'claim' then
      select cl.user_id, cl.business_id into x from claims cl where cl.id = q.subject_id;
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'help_request' then
      select h.user_id, o.user_id as cliente, h.business_id into x from help_requests h left join operations o on o.id = h.operation_id where h.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id;
    when 'review' then
      select r.user_id, r.business_id into x from reviews r where r.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'com_post' then
      select p.author_user_id, p.business_id into x from com_posts p where p.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.author_user_id; negocios := negocios || x.business_id;
    when 'com_comment' then
      select m.author_user_id, m.business_id into x from com_comments m where m.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.author_user_id; negocios := negocios || x.business_id;
    when 'media' then
      select md.id, md.owner_kind, md.owner_id, md.uploaded_by into x from media md where md.id = uuid_o_nulo(q.subject_id);
      cuentas := cuentas || x.uploaded_by || case when x.owner_kind = 'user' then uuid_o_nulo(x.owner_id) end;
      negocios := negocios || case when x.owner_kind = 'business' then x.owner_id end;
      -- La foto de un mensaje (su conversación: el cliente y el negocio), la de un mensaje entre vecinos (las dos personas) o la de una publicación.
      if x.owner_kind = 'chat' then
        select t.user_id, t.business_id into y from chat_messages m join chat_threads t on t.id = m.thread_id where m.media_id = x.id limit 1;
        cuentas := cuentas || y.user_id; negocios := negocios || y.business_id;
      elsif x.owner_kind = 'dm' then
        select t.a_user_id, t.b_user_id into y from dm_messages m join dm_threads t on t.id = m.thread_id where m.media_id = x.id limit 1;
        cuentas := cuentas || y.a_user_id || y.b_user_id;
      elsif x.owner_kind = 'com_post' then
        select p.author_user_id, p.business_id into y from com_posts p where p.id = entero_o_nulo(x.owner_id);
        cuentas := cuentas || y.author_user_id; negocios := negocios || y.business_id;
      end if;
    when 'business_video' then
      select v.business_id, v.uploaded_by into x from business_videos v where v.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.uploaded_by; negocios := negocios || x.business_id;
    when 'chat_thread' then
      select t.user_id, t.business_id into x from chat_threads t where t.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id; negocios := negocios || x.business_id;
    when 'dm_thread' then
      select t.a_user_id, t.b_user_id into x from dm_threads t where t.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.a_user_id || x.b_user_id;
    when 'dispute' then
      select p.user_id, o.user_id as cliente, d.business_id into x from disputes d left join payments p on p.id = d.payment_id
        left join operations o on o.id = coalesce(d.operation_id, p.operation_id) where d.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id;
    when 'rental' then
      select r.user_id, o.user_id as cliente, r.business_id into x from rentals r left join operations o on o.id = r.operation_id where r.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id;
    when 'support_case' then
      -- (0265) Las mismas partes que Soporte (lib/soporte-equipo.ts › PARTES_SOP): quien lo abrió y la clienta de la operación ligada; el negocio del
      -- panel, el de la operación ligada y el de la ayuda ligada.
      select k.user_id, o.user_id as cliente, k.business_id, o.business_id as negocio_op, h.business_id as negocio_ayuda into x
        from support_cases k left join operations o on o.id = k.operation_id left join help_requests h on h.id = k.help_request_id
       where k.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id || x.negocio_op || x.negocio_ayuda;
    when 'delivery_incident' then
      select i.driver_user, i.business_id into x from delivery_incidents i where i.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.driver_user; negocios := negocios || x.business_id;
    when 'drive_delivery' then
      -- (0436) La liberación a dos firmas de una entrega de DoorDash: la clienta del pedido y el negocio de la entrega (las dos firmas ya no pueden ser suyas).
      select o.user_id as cliente, d.business_id into x from drive_deliveries d join operations o on o.id = d.operation_id where d.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.cliente; negocios := negocios || x.business_id;
    when 'recommendation' then
      select r.by_user_id, r.business_id into x from recommendations r where r.id = entero_o_nulo(q.subject_id);
      cuentas := cuentas || x.by_user_id; negocios := negocios || x.business_id;
    when 'event' then negocios := negocios || (select e.business_id from events e where e.id = entero_o_nulo(q.subject_id));
    when 'event_settlement' then negocios := negocios || (select s.business_id from event_settlements s where s.id = entero_o_nulo(q.subject_id));
    when 'verification_request' then negocios := negocios || (select v.business_id from verification_requests v where v.id = entero_o_nulo(q.subject_id));
    when 'license' then negocios := negocios || (select l.business_id from licenses l where l.id = entero_o_nulo(q.subject_id));
    when 'retencion_legal' then -- (1123) S-47: de quién es lo retenido (todas las cuentas que subieron ese contenido): su persona no lo decide
      select array_agg(distinct o.quien_subio) as subieron into x from retencion_legal r
        join retencion_legal o on o.id = r.id or (o.sha256 = r.sha256 and o.estado <> 'levantada') where r.id = uuid_o_nulo(q.subject_id);
      cuentas := cuentas || x.subieron; negocios := negocios || retencion_negocios(uuid_o_nulo(q.subject_id)); -- (1129) y de qué negocios: quien es de uno no lo abre ni lo toma
      -- (1130) Un papel o una constancia: también la persona de quien es, y el negocio que la subió.
      select * into y from retencion_papel_partes(uuid_o_nulo(q.subject_id));
      cuentas := cuentas || y.cuentas; negocios := negocios || y.negocios;
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;

-- (6) La de la 1129 con el dueño «papel»: nunca se ve.
create or replace function archivo_se_ve(p_tipo text, p_id text) returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v boolean;
begin
  case p_tipo
    when 'business', 'logo' then return archivo_negocio_se_ve(p_id);
    when 'item' then select i.status = 'live' and i.removed_at is null and archivo_negocio_se_ve(i.business_id) into v from items i where i.id = entero_o_nulo(p_id);
    when 'member' then select m.status = 'active' and m.hidden_by_admin is null and archivo_negocio_se_ve(m.business_id) into v from business_members m where m.id = uuid_o_nulo(p_id);
    when 'review' then select r.status = 'visible' and archivo_negocio_se_ve(r.business_id) into v from reviews r where r.id = entero_o_nulo(p_id);
    when 'post' then select p.status <> 'removed' and p.hidden_at is null and archivo_negocio_se_ve(p.business_id) into v from business_posts p where p.id = entero_o_nulo(p_id);
    when 'event' then select e.status <> 'rejected' and e.hidden_at is null and archivo_negocio_se_ve(e.business_id) into v from events e where e.id = entero_o_nulo(p_id);
    when 'com_post' then select p.status = 'visible' into v from com_posts p where p.id = entero_o_nulo(p_id);
    -- Una suspensión con fecha termina sola (cuenta_estado): cuenta como visible.
    when 'cuenta' then select u.status in ('active', 'muted', 'suspended') into v from users u where u.id = uuid_o_nulo(p_id);
    -- La portada de una categoría la ve todo el mundo; las de destino privado (cita, ayuda, mensaje, viaje…) no usan n/: si queda una de antes, la mueve
    -- su propio barrido (lib/fotos-privadas.ts › barrerPrivadas), que también cambia las direcciones de operations.details.preFotos.
    when 'category', 'dm', 'chat', 'delivery', 'help', 'support', 'claim', 'appointment', 'estimate_line', 'request', 'line', 'trip' then return true;
    -- Lo retenido de un video nunca usa n/ y no se ve.
    when 'video', 'papel' then return false;
    else return true;
  end case;
  return coalesce(v, true);
end $$;

revoke execute on function archivo_se_ve(text, text), retencion_negocios(uuid), papel_contenido_retenido(text, bigint), papel_tomar(text, bigint), retencion_papel_huellas(text, bigint, uuid), retencion_papel_apartar(text, bigint), retencion_papeles_repasar(int), retencion_papeles_guardia(), papel_en_espera(text, bigint), papel_apartado(text, bigint), papel_retenido(text, bigint), retencion_papel_partes(uuid), retencion_legal_guardia(), retencion_anotar_firma(uuid, text),
  retencion_parecida(text), retencion_papel_anotar(uuid, text, bigint, text[], text), retencion_papel_retener(text, bigint, uuid, uuid, text[]), papel_apartado_guardia(), caso_partes(bigint) from public;
grant execute on function papel_en_espera(text, bigint), retencion_negocios(uuid), papel_tomar(text, bigint), retencion_papel_huellas(text, bigint, uuid), retencion_papeles_repasar(int), papel_apartado(text, bigint), papel_retenido(text, bigint), retencion_papel_partes(uuid), retencion_anotar_firma(uuid, text),
  retencion_papel_anotar(uuid, text, bigint, text[], text), retencion_papel_retener(text, bigint, uuid, uuid, text[]), caso_partes(bigint) to tolatino_app;
select tolatino_privilegios();

-- ════════════════════ (6) media: el dueño «papel» ════════════════════
-- Al final, y sin validar aquí: el candado de media dura lo mínimo (como en la 1129).
do $$ declare d text; begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'media_owner_kind_check' and conrelid = 'media'::regclass;
  if d is null then raise exception '1130: no existe el check media_owner_kind_check'; end if;
  if position('''papel''' in d) = 0 then
    alter table media drop constraint media_owner_kind_check;
    execute 'alter table media add constraint media_owner_kind_check ' || replace(replace(d, ' NOT VALID', ''), 'ARRAY[', 'ARRAY[''papel''::text, ') || ' not valid';
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'media_papel_quitado' and conrelid = 'media'::regclass) then
    alter table media add constraint media_papel_quitado check (owner_kind <> 'papel' or (status = 'removed' and private and uploaded_by is null)) not valid;
  end if;
end $$;
commit;
