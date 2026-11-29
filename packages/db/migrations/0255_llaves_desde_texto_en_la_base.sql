-- 0255 · Las funciones de la base que sondeaban una tabla por su llave convertida a texto (29 nov, LAUNCH 9b «Llaves de texto (0252): lo que dejó la
-- revisión de Opus», punto M5 (c)). La 0252 lo arregló en las consultas de apps/web; en la base quedaban dos disparadores que hacían `x.id::text =
-- new.target_id` (la columna de texto polimórfica de un reporte o de una apelación) y, con la llave tapada, Postgres lee la tabla entera para hallar UNA
-- fila. Medido con 300 mil cuentas, 1 M de publicaciones, 1 M de comentarios y 200 mil reportes (EXPLAIN ANALYZE, BUFFERS; las cifras en LAUNCH):
--   (1) content_reports_user_stats (0159): en CADA reporte que entra (publicación o comentario de la Comunidad) buscaba a su autor recorriendo com_posts o
--       com_comments entera (dentro del disparador, sin trabajadores en paralelo). Ahora `p.id = entero_o_nulo(new.target_id)`: una búsqueda por la
--       llave primaria. Y la rama de una persona usa uuid_o_nulo (la forma exacta de `id::text`, la misma que cuenta user_stats_refresh con
--       `x.target_id = uid::text`): la expresión de antes (`^[0-9a-f-]{36}$`) dejaba pasar 36 guiones o un uuid mal partido y el `::uuid` tumbaba el
--       reporte con «invalid input syntax».
--   (2) user_stats_refresh (0159), lo que quedaba de ese mismo disparador (y lo corre también CADA operación enviada, operations_user_stats): contaba los
--       reportes de la persona con un «or» entre los tres tipos de objetivo y Postgres recorría content_reports entera. Ahora cuenta cada tipo por su
--       índice (los reportes a la persona por objetivo; sus publicaciones y comentarios por autor y el reporte de cada uno por objetivo) y los suma: los
--       tres tipos no se pisan y cada reporte es de un solo objetivo, así que la cuenta es la misma.
--   (3) appeals_antes (0196): cada rama ya estaba acotada por quien apela (autor, quien mandó o subió, dueño del negocio, la sanción de esa persona), salvo
--       la de una foto de la Comunidad que quitó el equipo: `join com_posts p on … p.id::text = m.owner_id` recorría com_posts (hasta que daba con la
--       publicación) para hallar la de la foto. Esa rama pasa a `p.id = entero_o_nulo(m.owner_id)`; y, ya que la función se reescribe, las demás
--       también (`entero_o_nulo` / `uuid_o_nulo`, la llave de cada tabla): buscan por la llave primaria en vez de leer todo lo de esa persona.
-- El resultado es el mismo fila por fila: las dos funciones (0252) devuelven la llave solo cuando la forma vieja `id::text = t` también casaba, y NULL
-- (sin error) cuando no; `llave = NULL` no encuentra nada, como antes. La vista evt_analitica_dia (0137) se queda como está: agrupa toda la ventana y une
-- por hash, y con entero_o_nulo es más lenta (medido; su excepción, con las cifras, en el guardián llaveSinTexto).
-- compatible: las tres funciones conservan su firma y sus disparadores; dejan exactamente lo mismo que las de la 0159 y la 0196 (salvo el reporte a una
-- persona con un texto que no es un uuid, que antes fallaba y ahora entra sin sumar a nadie; y el de un uuid escrito de otra forma, 36 caracteres
-- con los guiones en otro sitio: antes refrescaba la fila de esa persona y ahora no, pero su cifra no cambia porque user_stats_refresh cuenta con
-- target_id = id::text y ese reporte nunca sumó; revisión de Fable); la app anterior no las llama, salvo user_stats_refresh
-- (la fusión de cuentas), que devuelve lo mismo.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) El dueño de lo reportado (la persona, o quien escribió la publicación o el comentario).
create or replace function content_reports_user_stats() returns trigger language plpgsql as $$
declare uid uuid;
begin
  uid := case new.target_kind
    when 'user' then uuid_o_nulo(new.target_id)
    when 'com_post' then (select p.author_user_id from com_posts p where p.id = entero_o_nulo(new.target_id))
    when 'com_comment' then (select c.author_user_id from com_comments c where c.id = entero_o_nulo(new.target_id))
    else null end;
  if uid is not null then perform user_stats_refresh(uid); end if;
  return null;
end $$;

-- (2) Las cifras de una persona: los reportes, cada tipo por su índice.
create or replace function user_stats_refresh(uid uuid) returns void language sql as $$
  insert into user_stats_cache (user_id, pedidos, citas, reportes, updated_at)
  select uid,
         (select count(*)::int from operations o where o.user_id = uid and o.sent_at is not null
             and o.kind in ('order', 'market_order', 'hold', 'party', 'private_event', 'table', 'night', 'trip', 'tickets', 'rental', 'plan')),
         (select count(*)::int from operations o where o.user_id = uid and o.sent_at is not null and o.kind in ('appointment', 'visit', 'enrollment')),
         (select count(*)::int from content_reports x where x.target_kind = 'user' and x.target_id = uid::text)
           + (select count(*)::int from com_posts p join content_reports x on x.target_kind = 'com_post' and x.target_id = p.id::text where p.author_user_id = uid)
           + (select count(*)::int from com_comments c join content_reports x on x.target_kind = 'com_comment' and x.target_id = c.id::text where c.author_user_id = uid),
         now()
  on conflict (user_id) do update set pedidos = excluded.pedidos, citas = excluded.citas, reportes = excluded.reportes, updated_at = now();
$$;

-- (3) «Pedir revisión»: lo mismo que la 0196, buscando cada cosa por su llave.
create or replace function appeals_antes() returns trigger language plpgsql as $$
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
    if new.decided_by is null then raise exception 'la decisión dice quién la tomó'; end if;
    if new.decided_by = old.user_id then raise exception 'nadie decide su propia apelación'; end if;
    if old.sanctioned_by is not null and new.decided_by = old.sanctioned_by then raise exception 'la apelación la decide otra persona, no quien sancionó'; end if;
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
       where m.id = uuid_o_nulo(new.target_id) and m.uploaded_by = new.user_id and m.purged_at is null and m.rev_at is not null and m.rev_llave is not null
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

commit;
