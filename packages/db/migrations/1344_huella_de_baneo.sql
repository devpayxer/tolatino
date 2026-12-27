-- 1344 · Decisión KR (24 dic) · Al borrarse una cuenta baneada por fraude o seguridad queda una huella de su teléfono (HMAC con la llave del servidor; la base nunca ve la llave ni el
-- número a su lado) para reconocerlo si vuelve. Todo lo demás de la cuenta sale a su fecha.
--   · sanctions.ban_class: por qué fue el baneo ('fraude', 'seguridad', 'otra'). Solo los dos primeros dejan huella; los de antes, sin clase, no.
--   · baneo_huellas: la huella, la clase, el caso y la fecha. Nadie la lista ni la exporta: ni la app ni la lectura tienen permiso; se guarda y se pregunta por UNA con funciones.
--   · baneo_revisiones: «Pedir que lo revisen». Sin el número. Lo que escribió la persona se vacía al decidir. El caso (baneo_revision) va a la cola de Apelaciones y solo lo ve, lo toma y lo decide un Admin.
--   · Al levantarse el baneo, sus huellas se borran y lo que esperaba se cierra.
-- compatible: la app anterior banea sin clase (no deja huella) y no conoce lo demás. Vuelta atrás: quitar el disparador, las funciones y las dos tablas; la columna puede quedarse. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function pg_temp.ampliar_check(t regclass, nombre text, valores text[]) returns void language plpgsql as $$
declare d text; v text; nuevo text := '';
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conname = nombre and conrelid = t;
  if d is null then raise exception 'ampliar_check: no existe el check % de %', nombre, t; end if;
  foreach v in array valores loop
    if position(quote_literal(v) in d) = 0 then nuevo := nuevo || quote_literal(v) || '::text, '; end if;
  end loop;
  if nuevo = '' then return; end if;
  execute format('alter table %s drop constraint %I', t, nombre);
  execute format('alter table %s add constraint %I %s', t, nombre, replace(d, 'ARRAY[', 'ARRAY[' || nuevo));
end $$;
do $$ begin perform pg_temp.ampliar_check('queue_items', 'queue_items_subject_kind_check', array['baneo_revision']); end $$;

alter table sanctions add column if not exists ban_class text;
alter table sanctions drop constraint if exists sanctions_ban_class_check;
alter table sanctions add constraint sanctions_ban_class_check check (ban_class is null or (kind = 'ban' and target_kind = 'user' and ban_class in ('fraude', 'seguridad', 'otra')));

create table if not exists baneo_huellas (
  id     uuid primary key default gen_random_uuid(),
  huella text not null check (huella ~ '^[0-9a-f]{64}$'),
  clase  text not null check (clase in ('fraude', 'seguridad')),
  caso   bigint not null references sanctions (id),
  at     timestamptz not null default now(),
  unique (huella, caso)
);
create index if not exists baneo_huellas_caso_idx on baneo_huellas (caso);

create table if not exists baneo_revisiones (
  id         bigint generated always as identity primary key,
  huella_id  uuid references baneo_huellas (id) on delete set null,
  caso       bigint not null references sanctions (id),
  texto      text check (char_length(texto) between 20 and 500),
  estado     text not null default 'open' check (estado in ('open', 'allowed', 'kept', 'lifted')),
  at         timestamptz not null default now(),
  decided_by uuid references users (id),
  decided_at timestamptz,
  motivo     text check (char_length(motivo) between 1 and 500),
  constraint baneo_revisiones_decidida check ((estado = 'open') = (decided_at is null) and (estado = 'open') = (texto is not null) and (estado not in ('allowed', 'kept') or (decided_by is not null and motivo is not null)))
);
create unique index if not exists baneo_revisiones_una on baneo_revisiones (caso) where estado = 'open';
create index if not exists baneo_revisiones_huella_idx on baneo_revisiones (huella_id, id desc) where huella_id is not null;

do $$ declare r text; begin
  revoke all on baneo_huellas, baneo_revisiones from public;
  foreach r in array array['tolatino_app', 'tolatino_lectura', 'tolatino_monitor'] loop
    if exists (select 1 from pg_roles where rolname = r) then execute format('revoke all on baneo_huellas, baneo_revisiones from %I', r); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant select on baneo_revisiones to tolatino_app; end if;
end $$;

-- Los baneos graves vigentes de una cuenta: los que dejan huella.
create or replace function baneo_grave_de(p_user uuid) returns bigint[] language sql stable security definer set search_path = public, pg_temp as $$
  select array_agg(s.id order by s.id) from sanctions s where s.target_kind = 'user' and s.target_id = p_user::text and s.kind = 'ban' and s.lifted_at is null and (s.ends_at is null or s.ends_at > now()) and s.ban_class in ('fraude', 'seguridad')
$$;

-- Solo la purga la guarda, y solo cuando el teléfono de esa cuenta ya salió. Con el candado de cada baneo: si alguien lo levanta a la vez, o espera y borra la huella, o ya no hay nada que
-- guardar. Contesta «espera» (el teléfono sigue: se le debe un dinero), «nada» (sin baneo grave) o «guardada». Un teléfono que ya salió sin poder guardarla es un error: la purga se deshace.
create or replace function baneo_huella_guardar(p_user uuid, p_huella text) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare u record; n int;
begin
  perform acceso_exigir_sistema('baneo_huella_guardar');
  if coalesce(current_setting('tl.purga', true), '') <> 'si' then raise exception 'baneo_huella_guardar: solo la purga'; end if;
  perform 1 from sanctions s where s.id = any (baneo_grave_de(p_user)) order by s.id for update;
  if not found or baneo_grave_de(p_user) is null then return 'nada'; end if;
  select x.status, x.phone into u from users x where x.id = p_user;
  if u.phone is not null then return 'espera'; end if;
  if u.status is distinct from 'deleted' then raise exception 'baneo_huella_guardar: esa cuenta no está borrada'; end if;
  insert into baneo_huellas (huella, clase, caso) select p_huella, x.ban_class, x.id from sanctions x where x.id = any (baneo_grave_de(p_user)) on conflict (huella, caso) do nothing;
  return 'guardada';
end $$;

-- ¿Este número, ya probado con su código, es uno de esos? Contesta por UNA huella, con lo último que se pidió por ella.
create or replace function baneo_huella_buscar(p_huella text, out id uuid, out revision bigint, out estado text, out decidida timestamptz) returns record language sql stable security definer set search_path = public, pg_temp as $$
  select h.id, r.id, r.estado, r.decided_at
    from baneo_huellas h left join lateral (select x.id, x.estado, x.decided_at from baneo_revisiones x where x.huella_id = h.id order by x.id desc limit 1) r on true
   where h.huella = p_huella order by r.estado = 'open' desc nulls last, h.at desc, h.id limit 1
$$;

-- «Pedir que lo revisen»: una abierta a la vez y, si dijeron que no, otra a los 30 días. Devuelve su número; nulo si la huella ya no está o todavía no se puede.
create or replace function baneo_revision_pedir(p_huella uuid, p_texto text) returns bigint language plpgsql security definer set search_path = public, pg_temp as $$
declare h baneo_huellas; r bigint; s record;
begin
  perform acceso_exigir_sistema('baneo_revision_pedir');
  select * into h from baneo_huellas where baneo_huellas.id = p_huella for update;
  if not found then return null; end if;
  select x.id into r from baneo_revisiones x where x.caso = h.caso and x.estado = 'open';
  if found then return r; end if;
  if exists (select 1 from baneo_revisiones x where x.huella_id = h.id and x.estado = 'kept' and x.decided_at > now() - interval '30 days') then return null; end if;
  insert into baneo_revisiones (huella_id, caso, texto) values (h.id, h.caso, btrim(p_texto)) returning baneo_revisiones.id into r;
  select x.city_id into s from sanctions x where x.id = h.caso;
  insert into queue_items (queue, subject_kind, subject_id, city_id, priority) values ('apel', 'baneo_revision', r::text, s.city_id, 'normal') on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing;
  return r;
end $$;

-- Los baneos que ese número tiene detrás: el de la petición y los demás con la misma huella.
create or replace function baneo_casos(p_rev bigint) returns setof bigint language sql stable security definer set search_path = public, pg_temp as $$
  select r.caso from baneo_revisiones r where r.id = p_rev
  union select o.caso from baneo_revisiones r join baneo_huellas h on h.id = r.huella_id join baneo_huellas o on o.huella = h.huella where r.id = p_rev
$$;

-- La decide un Admin que no puso ninguno de esos baneos (ni él ni una cuenta suya). «Dejar entrar» borra la huella de ese número.
create or replace function baneo_revision_decidir(p_rev bigint, p_staff uuid, p_dejar boolean, p_motivo text) returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare r baneo_revisiones;
begin
  perform acceso_exigir_equipo(p_staff, 'baneo_revision_decidir');
  select * into r from baneo_revisiones where id = p_rev for update;
  if not found or r.estado <> 'open' then return false; end if;
  if not exists (select 1 from staff_members m where m.user_id = p_staff and m.status = 'active' and m.role = 'admin') then raise exception 'baneo_revision_decidir: solo un Admin'; end if;
  if exists (select 1 from baneo_casos(r.id) c join sanctions s on s.id = c where cuenta_que_queda(p_staff) in (cuenta_que_queda(s.by_staff), cuenta_que_queda(uuid_o_nulo(s.target_id)))) then raise exception 'baneo_revision_decidir: la decide otra persona'; end if;
  update baneo_revisiones set estado = case when p_dejar then 'allowed' else 'kept' end, texto = null, decided_by = p_staff, decided_at = now(), motivo = p_motivo where id = r.id;
  if p_dejar then delete from baneo_huellas h using baneo_huellas e where e.id = r.huella_id and h.huella = e.huella; end if;
  return true;
end $$;

-- Se levantó el baneo (o ganó la apelación): sus huellas se borran y su caso abierto se cierra.
create or replace function sanctions_suelta_huella() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- Primero el caso y después la petición, como decidirNumero: dos Admin a la vez no se traban.
  perform 1 from queue_items q where q.queue = 'apel' and q.subject_kind = 'baneo_revision' and q.status = 'open'
     and q.subject_id in (select r.id::text from baneo_revisiones r where r.caso = new.id and r.estado = 'open') order by q.id for update;
  with r as (update baneo_revisiones set estado = 'lifted', texto = null, decided_by = new.lifted_by, decided_at = now() where caso = new.id and estado = 'open' returning id)
  update queue_items q set status = 'decided', decision = 'levantado', reason = 'Se levantó el baneo.', decided_by = new.lifted_by, decided_at = now()
    from r where q.queue = 'apel' and q.subject_kind = 'baneo_revision' and q.subject_id = r.id::text and q.status = 'open';
  delete from baneo_huellas where caso = new.id;
  return null;
end $$;
drop trigger if exists sanctions_suelta_huella on sanctions;
create trigger sanctions_suelta_huella after update of lifted_at on sanctions for each row
  when (new.kind = 'ban' and old.lifted_at is null and new.lifted_at is not null) execute function sanctions_suelta_huella();

-- caso_partes: la de la 1331, con la rama de la petición de revisión.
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
      cuentas := cuentas || x.user_id || x.cliente; negocios := negocios || x.business_id || x.negocio_op || x.negocio_ayuda || vivienda_reportado(entero_o_nulo(q.subject_id)); -- (1046) y el del que habla un reporte de vivienda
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
    -- (1223) La propiedad reportada: el negocio que la publica (además del que lleva el caso).
    when 'property' then negocios := negocios || (select i.business_id from items i where i.id = entero_o_nulo(q.subject_id));
    -- (1228) Derechos de autor: de quién es lo señalado (persona o negocio, también lo que está dentro de su página) y, en la contranotificación, quien la firma.
    when 'dmca_notice' then
      cuentas := cuentas || array(select i.user_id from dmca_items i where i.notice_id = entero_o_nulo(q.subject_id) and i.user_id is not null);
      negocios := negocios || array(select i.business_id from dmca_items i where i.notice_id = entero_o_nulo(q.subject_id) and i.business_id is not null);
    when 'dmca_counter' then
      cuentas := cuentas || (select k.user_id from dmca_counters k where k.id = entero_o_nulo(q.subject_id))
        || array(select i.user_id from dmca_items i join dmca_counters k on k.notice_id = i.notice_id where k.id = entero_o_nulo(q.subject_id) and i.user_id is not null);
      negocios := negocios || array(select i.business_id from dmca_items i join dmca_counters k on k.notice_id = i.notice_id where k.id = entero_o_nulo(q.subject_id) and i.business_id is not null);
    when 'retencion_legal' then -- (1123) S-47: de quién es lo retenido (todas las cuentas que subieron ese contenido): su persona no lo decide
      select array_agg(distinct o.quien_subio) as subieron into x from retencion_legal r
        join retencion_legal o on o.id = r.id or (o.sha256 = r.sha256 and o.estado <> 'levantada') where r.id = uuid_o_nulo(q.subject_id);
      cuentas := cuentas || x.subieron; negocios := negocios || retencion_negocios(uuid_o_nulo(q.subject_id)); -- (1129) y de qué negocios: quien es de uno no lo abre ni lo toma
      -- (1130) Un papel o una constancia: también la persona de quien es, y el negocio que la subió.
      select * into y from retencion_papel_partes(uuid_o_nulo(q.subject_id));
      cuentas := cuentas || y.cuentas; negocios := negocios || y.negocios;
    when 'wake_notice' then -- (1031) el aviso de velorio: su negocio y quien anotó el permiso de la familia
      negocios := negocios || (select w.business_id from wake_notices w where w.id = uuid_o_nulo(q.subject_id));
      cuentas := cuentas || (select k.noted_by from wake_consents k where k.notice_id = uuid_o_nulo(q.subject_id));
    when 'baneo_revision' then -- (1344) KR: la cuenta borrada y quienes pusieron el baneo (todos los de ese número): su persona no lo ve ni lo decide
      select array_agg(uuid_o_nulo(s.target_id)) || array_agg(s.by_staff) as quienes into x from baneo_casos(entero_o_nulo(q.subject_id)) c join sanctions s on s.id = c;
      cuentas := cuentas || x.quienes;
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;
revoke execute on function caso_partes(bigint), baneo_casos(bigint), baneo_grave_de(uuid), baneo_huella_guardar(uuid, text), baneo_huella_buscar(text), baneo_revision_pedir(uuid, text), baneo_revision_decidir(bigint, uuid, boolean, text), sanctions_suelta_huella() from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'tolatino_app') then
    grant execute on function baneo_casos(bigint), baneo_grave_de(uuid), baneo_huella_guardar(uuid, text), baneo_huella_buscar(text), baneo_revision_pedir(uuid, text), baneo_revision_decidir(bigint, uuid, boolean, text) to tolatino_app;
  end if;
end $$;
select tolatino_privilegios();
commit;
