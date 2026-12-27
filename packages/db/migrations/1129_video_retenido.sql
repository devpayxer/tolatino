-- 1129 · Seguridad · S-47 (videos). Un video retenido por protección de menores se conserva igual que una foto (1123): su retención, su copia aparte cifrada, los
-- datos de la cuenta y el caso que decide un Admin.
-- (1) media suma el dueño «video». Su fila nace con la retención: el MP4 (owner_id = el id del video), cada archivo guardado al lado («<id>/<nombre>») y uno
--     que no se aceptó al subirlo («negocio/<id>»). Siempre quitada y sin nadie en uploaded_by: no sale en ninguna lista de fotos; quién lo subió, en su retención.
-- (2) retencion_legal suma las huellas del contenido (el archivo como llegó, el MP4 procesado y la portada) y el estado que tenía el video. Se escriben una vez.
-- (3) Lo retenido se reconoce por cualquiera de sus huellas (retencion_de_sha, retencion_viva), y quien retiene o sube toma el candado de todas, en orden.
-- (4) business_videos: un video retenido no vuelve a revisión, aprobado ni oculto, ni se publica, por ningún camino (disparador).
-- (5) video_no_se_acepta: por qué no se acepta un archivo que llega. videos_vivos_retenidos: los que el barrido todavía tiene que quitar.
-- compatible: columnas opcionales, un check más ancho, funciones y un disparador nuevos. La app anterior no nombra nada de esto.
-- Idempotente. Vuelta atrás: drop trigger business_video_retenido_i, business_video_retenido_u on business_videos. Las filas y las copias se quedan.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ════════════════════ (2) La retención de un video ════════════════════
alter table retencion_legal add column if not exists huellas text[];
alter table retencion_legal add column if not exists video_antes text;
alter table retencion_legal drop constraint if exists retencion_legal_video_ck;
alter table retencion_legal add constraint retencion_legal_video_ck check (
  (huellas is null or (cardinality(huellas) between 1 and 200 and array_to_string(huellas, ',', '-') ~ '^[0-9a-f]{64}(,[0-9a-f]{64})*$'))
  and (video_antes is null or video_antes in ('revision', 'aprobado', 'oculto', 'rechazado', 'quitado', 'reemplazado'))) not valid;
alter table retencion_legal validate constraint retencion_legal_video_ck;
create index if not exists retencion_legal_huellas_idx on retencion_legal using gin (huellas) where estado <> 'levantada';
create index if not exists business_videos_sha_origen_idx on business_videos (sha_origen) where sha_origen is not null;
create index if not exists business_videos_sha_mp4_idx on business_videos (sha_mp4) where sha_mp4 is not null;
create index if not exists business_videos_sha_portada_idx on business_videos (sha_portada) where sha_portada is not null;

-- La de la 1123, con las dos columnas nuevas: se escriben una vez.
create or replace function retencion_legal_guardia() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'retencion_legal: nada se borra'; end if;
  if (new.id, new.media_id, new.sha256, new.owner_kind, new.owner_id, new.quien_subio, new.city_id, new.origen, new.puesta_por, new.puesta_at)
     is distinct from (old.id, old.media_id, old.sha256, old.owner_kind, old.owner_id, old.quien_subio, old.city_id, old.origen, old.puesta_por, old.puesta_at)
     or old.huellas is not null and (new.huellas, new.video_antes) is distinct from (old.huellas, old.video_antes) then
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

-- ════════════════════ (3) Por cualquiera de sus huellas ════════════════════
create or replace function retencion_de_sha(p_sha text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from retencion_legal r where r.sha256 = p_sha and r.estado <> 'levantada')
      or exists (select 1 from retencion_legal r where r.huellas @> array[p_sha] and r.estado <> 'levantada') $$;
create or replace function retencion_viva(p_media uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select retencion_de_foto(p_media) or coalesce((select retencion_de_sha(m.sha256) from media m where m.id = p_media), false) $$;
-- El candado de varias huellas, siempre en el mismo orden: dos que las comparten se esperan, no se cruzan.
create or replace function retencion_candados(p_shas text[]) returns void language plpgsql volatile as $$
declare s text;
begin
  for s in select distinct x from unnest(p_shas) x where x is not null order by x loop perform retencion_candado(null, s); end loop;
end $$;
-- El contenido retenido (vivo) al que pertenecen esas huellas: su huella de grupo y todas las suyas. Para quien retiene (el equipo o el sistema, declarados).
create or replace function retencion_grupo(p_shas text[], out sha text, out todas text[]) language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('retencion_grupo');
  select r.sha256 into sha from retencion_legal r where r.estado <> 'levantada' and r.sha256 is not null and (r.sha256 = any (p_shas) or r.huellas && p_shas) order by r.puesta_at, r.id limit 1;
  select array_agg(distinct h) into todas from retencion_legal r cross join lateral unnest(array_append(r.huellas, r.sha256)) h where r.estado <> 'levantada' and r.sha256 = sha and h is not null;
end $$;
create or replace function retencion_anotar_video(p_media uuid, p_huellas text[], p_antes text) returns void language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_ve_todo('retencion_anotar_video');
  update retencion_legal r set huellas = p_huellas, video_antes = p_antes where r.media_id = p_media and r.estado <> 'levantada' and r.huellas is null;
end $$;

-- ════════════════════ (4) Un video retenido no vuelve ════════════════════
create or replace function video_retenido(p_id bigint, p_shas text[]) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from media m join retencion_legal r on r.media_id = m.id and r.estado <> 'levantada'
                  where m.owner_kind = 'video' and (m.owner_id = p_id::text or m.owner_id like p_id::text || '/%'))
      or exists (select 1 from unnest(p_shas) s where retencion_de_sha(s)) $$;
create or replace function business_video_retenido() returns trigger language plpgsql as $$
declare h text[] := array_remove(array[new.sha_origen, new.sha_mp4, new.sha_portada], null);
begin
  -- Uno nuevo espera a quien esté reteniendo ese contenido.
  if tg_op = 'INSERT' then perform retencion_candados(h); end if;
  if video_retenido(new.id, h) then raise exception 'revisión: ese video está retenido y no se publica' using hint = 'foto_retenida'; end if;
  return new;
end $$;
drop trigger if exists business_video_retenido_i on business_videos;
create trigger business_video_retenido_i before insert on business_videos for each row when (new.status in ('revision', 'aprobado', 'oculto')) execute function business_video_retenido();
drop trigger if exists business_video_retenido_u on business_videos;
create trigger business_video_retenido_u before update on business_videos for each row
  when ((new.status in ('revision', 'aprobado', 'oculto') and old.status is distinct from new.status) or (new.publico_at is not null and old.publico_at is null)) execute function business_video_retenido();

-- ════════════════════ (5) Lo que llega, y lo que falta quitar ════════════════════
-- Por qué no se acepta un archivo, por sus huellas; null = se acepta. Retenido, o la última decisión del equipo sobre ese contenido fue un rechazo grave o
-- «rompe otra regla» al levantarlo. El grupo de un video retenido lo cierra un Admin: «está bien» lo deja entrar otra vez.
create or replace function video_no_se_acepta(p_shas text[]) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case when exists (select 1 from unnest(p_shas) s where retencion_de_sha(s)) then 'menores' else (
    select x.motivo from (
      (select coalesce(v.oculto_at, v.reviewed_at) as cuando, case when v.status in ('rechazado', 'oculto') and v.motivo_codigo in ('menores', 'desnudez', 'violencia') then v.motivo_codigo end as motivo
         from business_videos v where v.reviewed_at is not null and (v.sha_origen = any (p_shas) or v.sha_mp4 = any (p_shas)) order by 1 desc limit 1)
      union all
      (select p.created_at, case when p.decision = 'rechazar' then coalesce(p.motivo, 'reglas') end from unnest(p_shas) as q(sha) cross join lateral (
         select r.id, r.created_at, r.decision, r.motivo from photo_reviews r join media m on m.id = r.media_id and m.owner_kind = 'video' where r.sha256 >= q.sha and r.sha256 <= q.sha and r.capa = 'persona' order by r.sha256, r.id desc limit 1) p
        order by p.id desc limit 1)) x
     order by x.cuando desc limit 1) end $$;
create or replace function videos_vivos_retenidos(p_max int) returns table (id bigint) language sql stable security definer set search_path = public, pg_temp as $$
  -- Las mismas huellas que miran retencion_de_sha y video_retenido: las de un video y la de una foto.
  select distinct v.id from retencion_legal r cross join lateral unnest(array_append(coalesce(r.huellas, '{}'), r.sha256)) h
    join business_videos v on (v.sha_mp4 = h or v.sha_origen = h or v.sha_portada = h) and v.status in ('revision', 'aprobado', 'oculto')
   where r.estado <> 'levantada' and h is not null order by v.id limit p_max $$;

-- Los negocios en que se subió el contenido de un caso: quien es de uno no abre ni decide ese caso.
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
      end as n) x
   where r.id = p_id and x.n is not null);
end $$;
-- La de la 1124, con los negocios de lo retenido.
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
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;
-- La de la 1127, con el dueño «video».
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
    when 'video' then return false;
    else return true;
  end case;
  return coalesce(v, true);
end $$;

revoke execute on function archivo_se_ve(text, text), caso_partes(bigint), retencion_negocios(uuid), retencion_legal_guardia(), retencion_de_sha(text), retencion_viva(uuid), retencion_candados(text[]), retencion_grupo(text[]), retencion_anotar_video(uuid, text[], text),
  video_retenido(bigint, text[]), business_video_retenido(), video_no_se_acepta(text[]), videos_vivos_retenidos(int) from public;
grant execute on function caso_partes(bigint), retencion_negocios(uuid), retencion_de_sha(text), retencion_viva(uuid), retencion_candados(text[]), retencion_grupo(text[]), retencion_anotar_video(uuid, text[], text),
  video_retenido(bigint, text[]), video_no_se_acepta(text[]), videos_vivos_retenidos(int) to tolatino_app;
select tolatino_privilegios();

-- ════════════════════ (1) media: el dueño «video» ════════════════════
-- Al final, y sin validar aquí: el candado de media dura lo mínimo. Las filas nuevas ya se comprueban; validar las de antes va en otra migración.
do $$ declare d text; begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = 'media_owner_kind_check' and conrelid = 'media'::regclass;
  if d is null then raise exception '1129: no existe el check media_owner_kind_check'; end if;
  if position('''video''' in d) = 0 then
    alter table media drop constraint media_owner_kind_check;
    execute 'alter table media add constraint media_owner_kind_check ' || replace(replace(d, ' NOT VALID', ''), 'ARRAY[', 'ARRAY[''video''::text, ') || ' not valid';
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'media_video_quitado' and conrelid = 'media'::regclass) then
    alter table media add constraint media_video_quitado check (owner_kind <> 'video' or (status = 'removed' and private and uploaded_by is null)) not valid;
  end if;
end $$;
commit;
