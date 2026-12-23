-- 1123 · Seguridad · S-47 · Lo retenido por protección de menores se conserva aparte: cerrado a todos salvo el Admin, con cada acceso anotado y sin plazo.
--   · retencion_legal: una fila por foto retenida (quién la subió, su contenido, su estado y si su copia aparte ya está). Entra sola con el veredicto
--     «rechazar · menores» de photo_reviews (disparador), venga de un modelo (nace sin confirmar) o de una persona del equipo.
--   · Quién la lee: solo un Admin declarado y el sistema (política «legal»). Los demás contextos preguntan sí o no por las funciones retencion_*.
--   · Una foto retenida no vuelve a visible (disparador en media, además de lo que mira la app) ni se vacía hasta que su copia aparte esté hecha.
--   · Un caso en la cola «medios» (subject_kind 'retencion_legal'): lo confirma o lo levanta un Admin. Uno abierto por contenido.
--   · Nada se borra: levantarla es un estado; solo entonces se vacían los datos guardados de la cuenta.
-- compatible: una tabla, funciones y disparadores nuevos; el check de queue_items crece y caso_partes suma una rama (lo demás, igual que en la 0455). La
-- app anterior no nombra nada de esto.
-- Idempotente: se puede aplicar dos veces.
-- Vuelta atrás: drop trigger retencion_al_rechazar on photo_reviews; drop trigger media_retenida_no_vuelve_i, media_retenida_no_vuelve_u y
-- media_retenida_purga on media. La tabla y sus copias se quedan (no se borran nunca); caso_partes puede quedar como está.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ── Quién pide: ¿un Admin activo? (lo declarado y firmado en esta transacción) ──
create or replace function acceso_es_admin() returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from staff_members s where s.role = 'admin' and s.status = 'active' and 'equipo:' || s.user_id::text = (select acceso_texto())) $$;

create table if not exists retencion_legal (
  id             uuid primary key default gen_random_uuid(),
  media_id       uuid not null references media (id),
  sha256         text check (sha256 ~ '^[0-9a-f]{64}$'),
  copia_sha256   text check (copia_sha256 ~ '^[0-9a-f]{64}$'),
  owner_kind     text not null,
  owner_id       text not null,
  quien_subio    uuid references users (id),
  city_id        text not null references cities (id),
  origen         text not null check (origen in ('modelo', 'equipo')),
  estado         text not null default 'sin_confirmar' check (estado in ('sin_confirmar', 'confirmada', 'levantada')),
  puesta_por     uuid references users (id),
  puesta_at      timestamptz not null default now(),
  copiada_at     timestamptz,
  sin_archivo_at timestamptz,
  datos_cifrados bytea,
  confirmada_por uuid references users (id),
  confirmada_at  timestamptz,
  levantada_por  uuid references users (id),
  levantada_at   timestamptz,
  levantada_motivo text check (char_length(levantada_motivo) between 1 and 500),
  copia_fuera_at timestamptz,
  constraint retencion_legal_coherente check (
    (origen = 'equipo') = (puesta_por is not null)
    and (confirmada_at is null) = (confirmada_por is null)
    and (estado <> 'confirmada' or confirmada_at is not null)
    and (estado = 'levantada') = (levantada_at is not null)
    and (levantada_at is null) = (levantada_por is null)
    and (levantada_at is null) = (levantada_motivo is null)
    and (estado <> 'levantada' or datos_cifrados is null)
    and (copia_fuera_at is null or estado = 'levantada')
    and (copiada_at is null or sin_archivo_at is null))
);
create unique index if not exists retencion_legal_viva_uq on retencion_legal (media_id) where estado <> 'levantada';
create index if not exists retencion_legal_media_idx on retencion_legal (media_id);
create index if not exists retencion_legal_sha_idx on retencion_legal (sha256) where sha256 is not null;
create index if not exists retencion_legal_pendiente_idx on retencion_legal (puesta_at)
  where (estado <> 'levantada' and ((copiada_at is null and sin_archivo_at is null) or datos_cifrados is null)) or (estado = 'levantada' and copia_fuera_at is null);
create index if not exists retencion_legal_quien_idx on retencion_legal (quien_subio) where quien_subio is not null;

alter table retencion_legal enable row level security;
alter table retencion_legal force row level security;
drop policy if exists acceso on retencion_legal;
create policy acceso on retencion_legal to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or (select acceso_es_admin()))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or (select acceso_es_admin()));

-- ── Nada se borra; lo que dice qué se retuvo no cambia; lo levantado queda cerrado ──
create or replace function retencion_legal_guardia() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'retencion_legal: nada se borra'; end if;
  if (new.id, new.media_id, new.sha256, new.owner_kind, new.owner_id, new.quien_subio, new.city_id, new.origen, new.puesta_por, new.puesta_at)
     is distinct from (old.id, old.media_id, old.sha256, old.owner_kind, old.owner_id, old.quien_subio, old.city_id, old.origen, old.puesta_por, old.puesta_at) then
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
drop trigger if exists retencion_legal_guardia on retencion_legal;
create trigger retencion_legal_guardia before update or delete on retencion_legal for each row execute function retencion_legal_guardia();

-- ── Las preguntas de sí o no que hacen los demás contextos (como su dueño: la respuesta no depende de quién pide) ──
-- El candado de un contenido, hasta el final de la transacción: retener y publicar el mismo contenido van uno detrás del otro.
create or replace function retencion_candado(p_media uuid, p_sha text default null) returns void language sql volatile as $$
  select pg_advisory_xact_lock(hashtextextended('retencion:' || coalesce(p_sha, (select m.sha256 from media m where m.id = p_media), p_media::text), 0)) $$;
create or replace function retencion_de_foto(p_media uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from retencion_legal r where r.media_id = p_media and r.estado <> 'levantada') $$;
create or replace function retencion_de_sha(p_sha text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from retencion_legal r where r.sha256 = p_sha and r.estado <> 'levantada') $$;
create or replace function retencion_viva(p_media uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select retencion_de_foto(p_media) or exists (select 1 from media m join retencion_legal r on r.sha256 = m.sha256 and r.estado <> 'levantada' where m.id = p_media) $$;
-- Su copia aparte todavía no está: su fila y sus archivos esperan.
create or replace function retencion_espera(p_media uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from retencion_legal r where r.media_id = p_media and r.estado <> 'levantada' and r.copiada_at is null and r.sin_archivo_at is null) $$;
create or replace function retencion_levantada(p_media uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select not retencion_de_foto(p_media) and exists (select 1 from retencion_legal r where r.media_id = p_media and r.estado = 'levantada') $$;

-- ── Lo que la app anota al conservarla (el equipo que retiene o el sistema, declarados) ──
create or replace function retencion_por_hacer(p_media uuid, out id uuid, out copiada boolean, out con_datos boolean, out sha256 text, out quien uuid) language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('retencion_por_hacer');
  select r.id, r.copiada_at is not null or r.sin_archivo_at is not null, r.datos_cifrados is not null, r.sha256, r.quien_subio into id, copiada, con_datos, sha256, quien
    from retencion_legal r where r.media_id = p_media and r.estado <> 'levantada';
end $$;
create or replace function retencion_anotar_copia(p_id uuid, p_sha text) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('retencion_anotar_copia');
  -- Sin contenido (p_sha null): el archivo no está en el almacén; no hay nada que esperar.
  update retencion_legal r set copiada_at = case when p_sha is not null then now() end, copia_sha256 = p_sha, sin_archivo_at = case when p_sha is null then now() end
   where r.id = p_id and r.estado <> 'levantada' and r.copiada_at is null and r.sin_archivo_at is null;
end $$;
create or replace function retencion_anotar_datos(p_id uuid, p_datos bytea) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('retencion_anotar_datos');
  update retencion_legal r set datos_cifrados = p_datos where r.id = p_id and r.estado <> 'levantada' and r.datos_cifrados is null;
end $$;

-- ── La decisión de un Admin: vale para todo lo retenido con ese contenido ──
create or replace function retencion_exigir_admin(p_staff uuid, p_que text) returns void language plpgsql stable set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_equipo(p_staff, p_que);
  if not exists (select 1 from staff_members s where s.user_id = p_staff and s.role = 'admin' and s.status = 'active') then
    raise exception 'acceso: % la decide solo un Admin', p_que using errcode = '42501';
  end if;
end $$;
create or replace function retencion_confirmar(p_id uuid, p_staff uuid) returns setof uuid language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_equipo(p_staff, 'retencion_confirmar');
  perform retencion_exigir_admin(p_staff, 'retencion_confirmar');
  return query update retencion_legal r set estado = 'confirmada', confirmada_por = p_staff, confirmada_at = now()
    where r.estado = 'sin_confirmar' and (r.id = p_id or r.sha256 = (select x.sha256 from retencion_legal x where x.id = p_id)) returning r.media_id;
end $$;
create or replace function retencion_levantar(p_id uuid, p_staff uuid, p_motivo text) returns table (retencion uuid, media uuid) language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_equipo(p_staff, 'retencion_levantar');
  perform retencion_exigir_admin(p_staff, 'retencion_levantar');
  return query update retencion_legal r set estado = 'levantada', levantada_por = p_staff, levantada_at = now(), levantada_motivo = p_motivo, datos_cifrados = null
    where r.estado <> 'levantada' and (r.id = p_id or r.sha256 = (select x.sha256 from retencion_legal x where x.id = p_id)) returning r.id, r.media_id;
end $$;
create or replace function retencion_copia_fuera(p_id uuid) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('retencion_copia_fuera');
  update retencion_legal r set copia_fuera_at = now() where r.id = p_id and r.estado = 'levantada' and r.copia_fuera_at is null;
end $$;

-- ── El caso del Admin ──
do $$ declare d text; begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'queue_items_subject_kind_check' and conrelid = 'queue_items'::regclass;
  if d is null then raise exception '1123: no existe el check queue_items_subject_kind_check'; end if;
  if position('''retencion_legal''' in d) = 0 then
    alter table queue_items drop constraint queue_items_subject_kind_check;
    execute 'alter table queue_items add constraint queue_items_subject_kind_check ' || replace(d, 'ARRAY[', 'ARRAY[''retencion_legal''::text, ');
  end if;
end $$;
-- De quién es un caso: la rama nueva; lo demás, igual que en la 0455.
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
        cuentas := cuentas || uuid_o_nulo(x.payload->>'to') || (select b.owner_user_id from businesses b where b.id = x.target_id);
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
      cuentas := cuentas || x.subieron;
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;

-- ── Entra sola con el veredicto, en su misma transacción: la fila, el caso, y lo que hubiera abierto de esa foto pasa a ese caso ──
-- Un caso abierto por contenido, al frente de la cola «medios» (lo ve solo un Admin); nace con la fila.
create or replace function retencion_abre_caso() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update queue_items q set status = 'decided', decision = 'caso_admin', decided_at = now()
   where q.status = 'open' and (q.queue = 'medios' and q.subject_kind = 'media' and q.subject_id = new.media_id::text
      or q.queue = 'apel' and q.subject_kind = 'appeal' and q.subject_id in (select a.id::text from appeals a where a.target_kind = 'media' and a.target_id = new.media_id::text));
  if exists (select 1 from queue_items q join retencion_legal o on o.id = uuid_o_nulo(q.subject_id)
              where q.status = 'open' and q.queue = 'medios' and q.subject_kind = 'retencion_legal' and o.sha256 = new.sha256) then return null; end if;
  insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('medios', 'retencion_legal', new.id::text, new.city_id, 'alta') on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing;
  return null;
end $$;
drop trigger if exists retencion_abre_caso on retencion_legal;
create trigger retencion_abre_caso after insert on retencion_legal for each row execute function retencion_abre_caso();
create or replace function retencion_al_rechazar() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare m record; s text;
begin
  select id, sha256, owner_kind, owner_id, uploaded_by into m from media where id = new.media_id;
  s := coalesce(new.sha256, m.sha256);
  perform retencion_candado(new.media_id, s);
  -- Un Admin ya dijo que ese contenido fue un error: un modelo no lo vuelve a retener. Una persona del equipo sí puede.
  if new.capa <> 'persona' and s is not null and not retencion_de_sha(s) and exists (select 1 from retencion_legal x where x.sha256 = s) then return null; end if;
  insert into retencion_legal (media_id, sha256, owner_kind, owner_id, quien_subio, city_id, origen, puesta_por)
    values (m.id, s, m.owner_kind, m.owner_id, coalesce(m.uploaded_by, new.uploader_id),
            coalesce(new.city_id, (select u.home_city_id from users u where u.id = coalesce(m.uploaded_by, new.uploader_id)), 'hzl'),
            case when new.capa = 'persona' and new.staff_id is not null then 'equipo' else 'modelo' end, case when new.capa = 'persona' then new.staff_id end)
    on conflict (media_id) where estado <> 'levantada' do nothing;
  return null;
end $$;
drop trigger if exists retencion_al_rechazar on photo_reviews;
create trigger retencion_al_rechazar after insert on photo_reviews for each row
  when (new.decision = 'rechazar' and new.motivo = 'menores') execute function retencion_al_rechazar();

-- ── El respaldo en media: lo retenido no se pone visible, y no se vacía sin su copia aparte (la purga lo vuelve a intentar) ──
create or replace function media_retenida_no_vuelve() returns trigger language plpgsql as $$
begin
  if retencion_de_foto(new.id) or retencion_de_sha(new.sha256) then raise exception 'revisión: esa foto está retenida y no se publica' using hint = 'foto_retenida'; end if;
  return new;
end $$;
drop trigger if exists media_retenida_no_vuelve_i on media;
create trigger media_retenida_no_vuelve_i before insert on media for each row when (new.status = 'visible') execute function media_retenida_no_vuelve();
drop trigger if exists media_retenida_no_vuelve_u on media;
create trigger media_retenida_no_vuelve_u before update on media for each row
  when (new.status = 'visible' and old.status is distinct from 'visible') execute function media_retenida_no_vuelve();
create or replace function media_retenida_purga() returns trigger language plpgsql as $$
begin
  if retencion_espera(old.id) then return null; end if;
  return new;
end $$;
drop trigger if exists media_retenida_purga on media;
create trigger media_retenida_purga before update on media for each row
  when (old.purged_at is null and new.purged_at is not null) execute function media_retenida_purga();

-- ── Lo que ya estaba rechazado con ese motivo (sin una decisión posterior de una persona): entra con su caso; su copia la hace el barrido ──
insert into retencion_legal (media_id, sha256, owner_kind, owner_id, quien_subio, city_id, origen, puesta_por)
  select distinct on (m.id) m.id, coalesce(v.sha256, m.sha256), m.owner_kind, m.owner_id, coalesce(m.uploaded_by, v.uploader_id),
         coalesce(v.city_id, (select u.home_city_id from users u where u.id = coalesce(m.uploaded_by, v.uploader_id)), 'hzl'),
         case when v.capa = 'persona' and v.staff_id is not null then 'equipo' else 'modelo' end, case when v.capa = 'persona' then v.staff_id end
    from photo_reviews v join media m on m.id = v.media_id
   where v.decision = 'rechazar' and v.motivo = 'menores' and m.purged_at is null and m.status <> 'visible'
     and not exists (select 1 from retencion_legal r where r.media_id = m.id)
     and not exists (select 1 from photo_reviews p where p.sha256 = v.sha256 and p.capa = 'persona' and p.decision = 'publicar' and p.id > v.id)
   order by m.id, v.id desc
  on conflict (media_id) where estado <> 'levantada' do nothing;
-- Quien la subió lee el mismo texto que en cualquier foto rechazada; el motivo de verdad está en photo_reviews.
update media m set rev_motivo = 'reglas', rev_nota = 'No se publicó: no cumple las reglas de To''Latino.', removed_note = case when m.status = 'removed' then 'No se publicó: no cumple las reglas de To''Latino.' else m.removed_note end
  from retencion_legal r where r.media_id = m.id and m.rev_motivo = 'menores';

revoke execute on function acceso_es_admin(), retencion_candado(uuid, text), retencion_de_foto(uuid), retencion_de_sha(text), retencion_viva(uuid), retencion_espera(uuid), retencion_levantada(uuid),
  retencion_por_hacer(uuid), retencion_anotar_copia(uuid, text), retencion_anotar_datos(uuid, bytea), retencion_exigir_admin(uuid, text), retencion_confirmar(uuid, uuid),
  retencion_levantar(uuid, uuid, text), retencion_copia_fuera(uuid), retencion_abre_caso(), retencion_al_rechazar(), retencion_legal_guardia(), caso_partes(bigint) from public;
grant execute on function acceso_es_admin(), retencion_candado(uuid, text), retencion_de_foto(uuid), retencion_de_sha(text), retencion_viva(uuid), retencion_espera(uuid), retencion_levantada(uuid),
  retencion_por_hacer(uuid), retencion_anotar_copia(uuid, text), retencion_anotar_datos(uuid, bytea), retencion_exigir_admin(uuid, text), retencion_confirmar(uuid, uuid),
  retencion_levantar(uuid, uuid, text), retencion_copia_fuera(uuid), caso_partes(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
