-- 1160 · 23 dic · Moderación (ADM-4) · Una apelación de algo que ya volvió (se levantó la sanción, se mostró otra vez el contenido) se cierra a favor de quien apeló y no se «mantiene».
--   · apelado_ya_volvio(tipo, id): lo apelado ya no está oculto ni sancionado. La leen la app (lib/apelaciones.ts) y appeals_antes.
--   · appeals_antes: lo mismo que la 1123 (y la 0258), más dos cosas: «se mantiene» se rechaza si lo apelado ya volvió, y una apelación puede cerrarse «levantada» sin decidor solo si lo apelado ya
--     volvió (se cerró sola: quién lo devolvió está en la sanción o en la auditoría). Las reglas de quién decide no cambian: ni quien apela ni quien sancionó.
--   · apelado_oculto_por(tipo, id): Seguridad · S-66.
--   · «closed»: cerrada sin decidir porque se borró la cuenta de quien apeló (appeals_cerrar_de_cuenta, la llama la purga): sin decidor, sin fecha de decisión y sin motivo, así que no cuenta ni a
--     favor ni en contra. Solo con la cuenta borrada.
--   · La regla de la tabla que pedía un decidor siempre cambia por appeals_decidor_chk (se valida en la 1161).
--
-- compatible: la app anterior siempre pone quién decide; lo que hacía bien sigue igual. Vuelta atrás: volver a crear appeals_antes como en la 0258 (con security definer, 0455); la regla nueva acepta
-- todo lo que aceptaba la de antes. No cambia ninguna fila. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function apelado_ya_volvio(p_kind text, p_id text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(case p_kind
    when 'com_post' then (select p.status = 'visible' from com_posts p where p.id = entero_o_nulo(p_id))
    when 'com_comment' then (select c.status = 'visible' from com_comments c where c.id = entero_o_nulo(p_id))
    when 'dm_message' then (select m.hidden_at is null from dm_messages m where m.id = entero_o_nulo(p_id))
    when 'media' then (select m.status = 'visible' from media m where m.id = uuid_o_nulo(p_id))
    when 'event' then (select e.hidden_at is null and e.status in ('live', 'paused', 'cancelled', 'done') from events e where e.id = entero_o_nulo(p_id))
    when 'evt_org' then (select o.blocked_at is null from event_organizers o where o.business_id = p_id)
    when 'sanction' then (select s.lifted_at is not null or coalesce(s.ends_at <= now(), false) from sanctions s where s.id = entero_o_nulo(p_id))
  end, false)
$$;
revoke execute on function apelado_ya_volvio(text, text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant execute on function apelado_ya_volvio(text, text) to tolatino_app; end if;
end $$;

create or replace function apelado_oculto_por(p_kind text, p_id text) returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select case p_kind
    when 'com_post' then (select p.hidden_staff_id from com_posts p where p.id = entero_o_nulo(p_id) and p.status = 'hidden')
    when 'com_comment' then (select c.hidden_staff_id from com_comments c where c.id = entero_o_nulo(p_id) and c.status = 'hidden')
    when 'dm_message' then (select m.hidden_by from dm_messages m where m.id = entero_o_nulo(p_id) and m.hidden_at is not null)
    when 'media' then (select m.removed_by from media m where m.id = uuid_o_nulo(p_id) and m.status = 'removed')
    when 'event' then (select case when e.hidden_at is not null then e.hidden_by when e.status = 'rejected' then e.reviewed_by end from events e where e.id = entero_o_nulo(p_id))
    when 'evt_org' then (select o.blocked_by from event_organizers o where o.business_id = p_id and o.blocked_at is not null)
  end
$$;
revoke execute on function apelado_oculto_por(text, text) from public;

create or replace function appeals_antes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare x record;
begin
  if tg_op = 'DELETE' then raise exception 'una apelación no se borra'; end if;
  if tg_op = 'UPDATE' then
    if old.status <> 'open' then raise exception 'una apelación decidida no cambia'; end if;
    if (new.user_id, new.city_id, new.target_kind, new.target_id, new.sanction_id, new.sanctioned_by, new.hidden_reason, new.text, new.created_at, new.number)
       is distinct from (old.user_id, old.city_id, old.target_kind, old.target_id, old.sanction_id, old.sanctioned_by, old.hidden_reason, old.text, old.created_at, old.number) then
      raise exception 'de una apelación solo cambia la decisión';
    end if;
    if new.status = 'open' then raise exception 'decidir una apelación es mantener (upheld) o levantar (lifted)'; end if;
    -- 1160 · Se cierra sin decidir solo si la cuenta de quien apeló (o la que quedó al fusionarla) ya se borró.
    if new.status = 'closed' then
      if not exists (select 1 from users u where u.id = cuenta_que_queda(old.user_id) and (u.status = 'deleted' or u.delete_at <= now())) then raise exception 'una apelación se cierra sin decidir solo con la cuenta borrada'; end if;
      new.decided_by := null; new.decided_at := null; new.decision_reason := null;
      return new;
    end if;
    -- 1160 · Lo que ya volvió no se «mantiene»; y solo eso se cierra (a favor) sin decidor.
    if new.status = 'upheld' and apelado_ya_volvio(old.target_kind, old.target_id) then raise exception 'lo apelado ya volvió: no se mantiene'; end if;
    if new.decided_by is null and not (new.status = 'lifted' and apelado_ya_volvio(old.target_kind, old.target_id)) then raise exception 'la decisión dice quién la tomó'; end if;
    -- 0258 · Con toda la persona: la cuenta en que termina quien decide contra la de quien apela y la de quien sancionó (la misma cuenta, también).
    if cuenta_que_queda(new.decided_by) = cuenta_que_queda(old.user_id) then raise exception 'nadie decide su propia apelación'; end if;
    if old.sanctioned_by is not null and cuenta_que_queda(new.decided_by) = cuenta_que_queda(old.sanctioned_by) then raise exception 'la apelación la decide otra persona, no quien sancionó'; end if;
    -- Seguridad · S-66
    if cuenta_que_queda(new.decided_by) = cuenta_que_queda(apelado_oculto_por(old.target_kind, old.target_id)) then raise exception 'la apelación la decide otra persona del equipo (S-66)'; end if;
    new.decided_at := coalesce(new.decided_at, now());
    return new;
  end if;
  new.status := 'open'; new.decided_by := null; new.decided_at := null; new.decision_reason := null;
  if new.target_kind = 'com_post' then
    select p.hidden_staff_id as por, p.hidden_reason as motivo, p.city_id as ciudad into x from com_posts p
     where p.id = entero_o_nulo(new.target_id) and p.author_user_id = new.user_id and p.status = 'hidden';
  elsif new.target_kind = 'com_comment' then
    select c.hidden_staff_id as por, c.hidden_reason as motivo, c.city_id as ciudad into x from com_comments c
     where c.id = entero_o_nulo(new.target_id) and c.author_user_id = new.user_id and c.status = 'hidden';
  elsif new.target_kind = 'dm_message' then
    select m.hidden_by as por, m.hidden_reason as motivo, m.city_id as ciudad into x from dm_messages m
     where m.id = entero_o_nulo(new.target_id) and m.sender_user_id = new.user_id and m.hidden_at is not null;
  elsif new.target_kind = 'media' then
    select m.removed_by as por, m.removed_note as motivo, p.city_id as ciudad into x from media m join com_posts p on m.owner_kind = 'com_post' and p.id = entero_o_nulo(m.owner_id)
     where m.id = uuid_o_nulo(new.target_id) and m.uploaded_by = new.user_id and m.status = 'removed' and m.removed_reason = 'admin';
    if not found then
      -- AJ · La foto que la revisión automática retuvo, rechazó u ocultó por reportes (con su archivo en la llave privada).
      select null::uuid as por, m.rev_nota as motivo, coalesce(b.city_id, u.home_city_id) as ciudad into x
        from media m join users u on u.id = m.uploaded_by left join businesses b on m.owner_kind = 'business' and b.id = m.owner_id
       where m.id = uuid_o_nulo(new.target_id) and m.uploaded_by = new.user_id and m.purged_at is null and m.rev_at is not null and (m.rev_llave is not null or retencion_de_foto(m.id)) -- 1123
         and (m.status = 'review' or (m.status = 'removed' and m.removed_reason = 'revision'));
    end if;
  elsif new.target_kind = 'event' then
    -- 6a · lo apela el dueño del negocio organizador: un evento oculto por To'Latino o no aprobado.
    select case when e.hidden_at is not null then e.hidden_by else e.reviewed_by end as por, coalesce(e.hidden_reason, e.review_note) as motivo, e.city_id as ciudad into x
      from events e join business_members m on m.business_id = e.business_id and m.kind = 'owner' and m.status = 'active' and m.user_id = new.user_id
     where e.id = entero_o_nulo(new.target_id) and (e.hidden_at is not null or e.status = 'rejected');
  elsif new.target_kind = 'evt_org' then
    select o.blocked_by as por, o.blocked_reason as motivo, o.city_id as ciudad into x
      from event_organizers o join business_members m on m.business_id = o.business_id and m.kind = 'owner' and m.status = 'active' and m.user_id = new.user_id
     where o.business_id = new.target_id and o.blocked_at is not null;
  else
    select s.by_staff as por, s.reason as motivo, s.city_id as ciudad, s.id as sid into x from sanctions s
     where s.id = entero_o_nulo(new.target_id) and s.target_kind = 'user' and s.target_id = new.user_id::text and s.lifted_at is null and (s.ends_at is null or s.ends_at > now());
    if not found then raise exception 'no hay nada oculto ni sanción vigente que apelar'; end if;
    new.sanction_id := x.sid;
  end if;
  if not found then raise exception 'no hay nada oculto ni sanción vigente que apelar'; end if;
  new.sanctioned_by := x.por; new.hidden_reason := left(x.motivo, 500); new.city_id := coalesce(x.ciudad, new.city_id);
  return new;
end $$;
revoke execute on function appeals_antes() from public;

-- La purga de una cuenta: sus apelaciones abiertas y su caso de la cola. Primero el caso, como quien decide.
create or replace function appeals_cerrar_de_cuenta(p_user uuid) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  perform acceso_exigir_sistema('appeals_cerrar_de_cuenta'); -- la purga
  update queue_items set status = 'decided', decision = 'cuenta_borrada', reason = 'Se borró la cuenta de quien apeló.', decided_at = now()
   where queue = 'apel' and subject_kind = 'appeal' and status = 'open' and subject_id = any (array(select a.id::text from appeals a where a.user_id = p_user and a.status = 'open'));
  with x as (update appeals set status = 'closed' where user_id = p_user and status = 'open' returning 1) select count(*)::int into n from x;
  return n;
end $$;
revoke execute on function appeals_cerrar_de_cuenta(uuid) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'tolatino_app') then grant execute on function apelado_oculto_por(text, text), appeals_cerrar_de_cuenta(uuid) to tolatino_app; end if;
end $$;

-- Las dos reglas de antes («abierta = sin decidor» y «decidida = con fecha y motivo») salen por su texto (su nombre lo puso la base); appeals_decidor_chk las junta.
do $$
declare r record;
begin
  for r in select conname from pg_constraint where conrelid = 'appeals'::regclass and contype = 'c' and conname <> 'appeals_decidor_chk'
             and pg_get_constraintdef(oid) ~ '\(status = ''open''::text\) (= \(decided_by IS NULL\)|OR \(\(decided_at IS NOT NULL\))' loop
    execute format('alter table appeals drop constraint %I', r.conname);
  end loop;
end $$;
alter table appeals drop constraint if exists appeals_decidor_chk;
alter table appeals add constraint appeals_decidor_chk check (case status when 'open' then decided_by is null and decided_at is null
  when 'closed' then decided_by is null and decided_at is null and decision_reason is null
  when 'upheld' then decided_by is not null and decided_at is not null and decision_reason is not null else decided_at is not null and decision_reason is not null end) not valid;
alter table appeals drop constraint if exists appeals_status_check;
alter table appeals add constraint appeals_status_check check (status in ('open', 'upheld', 'lifted', 'closed')) not valid;
commit;
