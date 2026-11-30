-- 0258 · El equipo no actúa sobre su propia persona, y los candados de «Me sirvió» en orden (30 nov, LAUNCH 9b «Fusión 0256: lo que queda», (1) y (6);
-- la DECISIÓN TOMADA de REVISION). La persona de una cuenta es toda su cadena de fusiones: dos cuentas son de la misma persona si cuenta_que_queda (0246)
-- de las dos es la misma (su cuenta, sus fusionadas en cadena y la cuenta en que terminó). Una cuenta del equipo no se fusiona (fusionar lo rechaza), pero
-- quien entró al equipo DESPUÉS de que le juntaran una cuenta tenía otra cuenta suya fuera de estas reglas, que comparaban la misma cuenta:
--   (1) appeals_antes: «nadie decide su propia apelación» y «la apelación la decide otra persona, no quien sancionó» con la persona: quien decide no es de
--       la persona de quien apela (la apelación de algo que se ocultó o sancionó en su otra cuenta antes de juntarlas) ni de la de quien sancionó. Lo demás,
--       igual que la 0255.
--   (2) pts_ajustar, mon_ajustar y pts_piso: «nadie ajusta sus propios puntos / sus propias monedas», «nadie cambia su propio rango», con la persona.
--   (3) tabla_excluir: tampoco se excluye ni se vuelve a incluir a sí mismo en la Tabla del Barrio (antes no lo miraba nadie). La misma regla, antes de
--       buscar la fila del mes. Y «no está en la tabla de ese mes» con las filas que el update devolvió (contadas en la misma sentencia): en la 0102 el «if not found» iba
--       después de «perform com_derivados_salir», que deja FOUND en verdadero, y nunca saltaba. Lo demás, igual que la 0102.
--   (4) pts_candados_personas(uids): los candados pts:<cuenta> de cada cuenta de cada persona de la lista (la cuenta en que terminó y sus fusionadas, en
--       cadena), en orden de id, como pts_revertir_objetivo y com_votos_fusion. lib/puntos.ts › puntosMejorRespuesta los toma ANTES de revertir en la persona
--       del autor de la respuesta anterior y sumar en el autor nuevo: sin orden entre las dos personas, dos cambios cruzados de «Me sirvió» en publicaciones
--       distintas (de A a B en una y de B a A en otra, a la vez) tomaban pts:<A> y pts:<B> en orden contrario y Postgres cortaba uno por interbloqueo.
--       Un candado ya tomado en la transacción no se vuelve a esperar: pts_revertir_persona y pts_sumar los vuelven a pedir y siguen de largo.
-- La app (lib/su-persona.ts › esSuPersona) lo dice antes con su mensaje ES/EN; la base, por si acaso. Las sanciones no tienen disparador: lo cierra la app
-- en los dos caminos que sancionan a una persona: aplicarSancion (la Comunidad) y lib/repartidor-admin.ts (sancionar y levantar a un repartidor).
-- Lo que esperan las lecturas y las escrituras: solo «create or replace function» (un instante cada una; ningún candado de tabla).
-- compatible: las mismas firmas y los mismos mensajes de error (pts_candados_personas es nueva y la app anterior no la llama); con la app anterior dan lo
-- mismo salvo cuando quien decide o ajusta es de la misma persona que la otra cuenta (solo quien entró al equipo después de que le juntaran una cuenta):
-- su decisión sale como «Tú ocultaste o sancionaste esto…» (el catch de decidirApel), su ajuste como «No se pudo ajustar.», su rango como «No se pudo
-- cambiar el rango.» y la Tabla como «No se pudo cambiar.»; nada se guarda. La app anterior no toma pts_candados_personas: el interbloqueo de «Me sirvió»
-- sigue posible solo en esa ventana. Y tabla_excluir cambia algo más: «esa persona no está en la tabla de ese mes» ahora sí salta (cuenta las filas del
-- update; con FOUND no saltaba nunca). Desde la app no se nota, la anterior ni la nueva: lib/tabla.ts › excluir mira antes que la fila exista («Esa
-- persona no está en la tabla de ese mes.») y las filas de la Tabla no se borran; solo una llamada directa sin fila, que antes pasaba callada sin
-- cambiar nada, ahora falla sin guardar nada.
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) «Pedir revisión»: lo mismo que la 0255; al decidir, con toda la persona de quien apela y de quien sancionó.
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
    -- 0258 · Con toda la persona: la cuenta en que termina quien decide contra la de quien apela y la de quien sancionó (la misma cuenta, también).
    if cuenta_que_queda(new.decided_by) = cuenta_que_queda(old.user_id) then raise exception 'nadie decide su propia apelación'; end if;
    if old.sanctioned_by is not null and cuenta_que_queda(new.decided_by) = cuenta_que_queda(old.sanctioned_by) then raise exception 'la apelación la decide otra persona, no quien sancionó'; end if;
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

-- (2) Los ajustes del equipo: lo mismo que la 0102 y la 0103, con la persona de quien ajusta contra la de la cuenta ajustada.
create or replace function pts_ajustar(uid uuid, d integer, staff uuid, porque text) returns integer language plpgsql as $$
declare ciudad text; tz text; dia date; tot int; prev text;
begin
  if uid is null or staff is null or d = 0 or porque is null or btrim(porque) = '' then raise exception 'ajuste sin persona, cantidad o motivo'; end if;
  -- 0258 · Con toda la persona (la cuenta en que termina cada una): ni su cuenta, ni sus fusionadas en cadena, ni la cuenta en que terminó.
  if cuenta_que_queda(staff) = cuenta_que_queda(uid) then raise exception 'nadie ajusta sus propios puntos'; end if;
  select u.home_city_id, coalesce(c.timezone, 'America/New_York') into ciudad, tz from users u left join cities c on c.id = u.home_city_id where u.id = uid;
  if ciudad is null then raise exception 'la persona no tiene ciudad'; end if;
  perform pg_advisory_xact_lock(hashtextextended('pts:' || uid::text, 0));
  select coalesce((select points_total from community_profiles where user_id = uid), 0) into tot;
  if tot + d < 0 then raise exception 'el ajuste deja los puntos en negativo (tiene %)', tot; end if;
  dia := (now() at time zone tz)::date;
  prev := pts_entrar();
  insert into points_entries (user_id, city_id, delta, rule_key, motive, ref_kind, ref_id, month_key, by_staff, reason, local_day)
    values (uid, ciudad, d, 'ajuste', 'ajuste', 'equipo', gen_random_uuid()::text, date_trunc('month', dia)::date, staff, left(porque, 500), dia);
  perform pts_salir(prev);
  return d;
end $$;

create or replace function pts_piso(uid uuid, nivel smallint, staff uuid, porque text) returns smallint language plpgsql as $$
declare prev text;
begin
  if nivel not between 1 and 9 then raise exception 'el piso de un rango va de 1 a 9 (General es una plaza)'; end if;
  if staff is null or porque is null or btrim(porque) = '' then raise exception 'cambiar un rango pide quién y por qué'; end if;
  -- 0258 · Con toda la persona.
  if cuenta_que_queda(staff) = cuenta_que_queda(uid) then raise exception 'nadie cambia su propio rango'; end if;
  prev := com_derivados_entrar();
  insert into community_profiles (user_id) values (uid) on conflict (user_id) do nothing;
  update community_profiles set rank_floor = nivel where user_id = uid;
  perform com_derivados_salir(prev);
  if nivel = 9 then insert into user_badges (user_id, badge_key, by_staff, reason) values (uid, 'mod', staff, left(porque, 500)) on conflict do nothing; end if;
  return pts_rango(uid);
end $$;

create or replace function mon_ajustar(uid uuid, d integer, staff uuid, porque text) returns integer language plpgsql as $$
declare saldo int;
begin
  if uid is null or staff is null or d is null or d = 0 or porque is null or btrim(porque) = '' then raise exception 'ajuste sin persona, cantidad o motivo'; end if;
  -- 0258 · Con toda la persona.
  if cuenta_que_queda(staff) = cuenta_que_queda(uid) then raise exception 'nadie ajusta sus propias monedas'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mon:' || uid::text, 0));
  select coins into saldo from community_profiles where user_id = uid for update;
  if coalesce(saldo, 0) + d < 0 then raise exception 'el ajuste deja las monedas en negativo (tiene %)', coalesce(saldo, 0); end if;
  perform mon_asentar(uid, d, 'ajuste', 'equipo', gen_random_uuid()::text, null, staff, porque, null);
  return d;
end $$;

-- (3) La Tabla del Barrio: lo mismo que la 0102; nadie se excluye ni se vuelve a incluir a sí mismo (con toda la persona).
create or replace function tabla_excluir(ciudad text, mes date, uid uuid, fuera boolean, staff uuid, porque text) returns void language plpgsql as $$
declare prev text; n int;
begin
  if staff is null or porque is null or btrim(porque) = '' then raise exception 'excluir pide quién y por qué'; end if;
  -- 0258 · Con toda la persona.
  if cuenta_que_queda(staff) = cuenta_que_queda(uid) then raise exception 'nadie se excluye ni se incluye a sí mismo en la tabla'; end if;
  if exists (select 1 from board_closures where city_id = ciudad and month = mes and closed_at is not null) then raise exception 'ese mes ya se cerró'; end if;
  prev := com_derivados_entrar();
  -- 0258 (revisión de Fable, M3) · Las filas del update, contadas en la misma sentencia: «perform com_derivados_salir» deja FOUND en verdadero y el «if not
  -- found» de la 0102 nunca decía «esa persona no está en la tabla de ese mes» (el update de nada pasaba callado).
  with x as (
    update monthly_boards set excluded = fuera, excluded_reason = case when fuera then left(porque, 500) end, excluded_by = case when fuera then staff end,
           excluded_at = case when fuera then now() end
     where city_id = ciudad and month = mes and user_id = uid returning 1)
  select count(*) into n from x;
  perform com_derivados_salir(prev);
  if n = 0 then raise exception 'esa persona no está en la tabla de ese mes'; end if;
end $$;

-- (4) Los candados pts:<cuenta> de varias personas a la vez, en orden de id (como pts_revertir_objetivo y com_votos_fusion): cada cuenta de cada persona
-- (sus_cuentas de la cuenta en que terminó), una vez. Quien va a tocar los puntos de dos personas en la misma transacción los toma antes de nada.
create or replace function pts_candados_personas(uids uuid[]) returns void language plpgsql as $$
declare z uuid;
begin
  for z in select distinct x::uuid from unnest(uids) u (id) cross join lateral unnest(sus_cuentas(cuenta_que_queda(u.id))) x where u.id is not null order by 1 loop
    perform pg_advisory_xact_lock(hashtextextended('pts:' || z::text, 0));
  end loop;
end $$;

commit;
