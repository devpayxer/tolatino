-- 0455 · Seguridad · S-02 · RLS en las tablas de datos delicados, tanda 2 (primera parte): los mensajes entre vecinos (dm_threads, dm_messages) y el seguro
-- médico de la persona (user_insurances). La lista, con su motivo, en packages/db/rls.json; el diseño en docs/diseno/plan/base-acceso.md §3. Guardián
-- rlsTablasDelicadas; al revés: pruebas/alreves/alrevesRlsTanda2.cjs.
--
-- Cómo, igual que la tanda 1 (0391): RLS forzada y una política por tabla, solo para tolatino_app, con using y with check iguales. Quién pide lo declara
-- el servidor (lib/acceso-db.ts) después de comprobar el permiso como siempre:
--   user_insurances   la persona, sus seguros (Mis seguros y la cita de salud); el equipo y el sistema, todos (Catálogo › Seguros solo cuenta).
--   dm_threads        las dos personas de la conversación; el equipo (Colas › Mensajes reportados, con el caso y el reporte abiertos) y el sistema.
--   dm_messages       los mensajes de una conversación de la que la persona es parte; el equipo y el sistema.
-- Las comparaciones con quién pide son cerradas (coalesce(…, false)): sin declaración, ninguna fila.
-- Escribir un mensaje: la persona solo a su nombre (sender_user_id) en una conversación de la que es parte; el equipo y el sistema, como al leer.
-- Lo que ya cuida estas tablas corre como su dueño (security definer, search_path fijo): los disparadores de los mensajes, del bloqueo, de las apelaciones
-- y de las fotos. Las funciones como su dueño exigen quién pide al empezar: dm_leido y dm_iniciadas (la persona, lo suyo: el límite del día de
-- lib/moderacion.ts cuenta las conversaciones que ELLA empezó), datos_vaciar_derivados y datos_purga_pendiente (solo la purga, declarada como sistema,
-- o el equipo) y caso_partes (de quién es un caso de Colas: solo el equipo o el sistema). acceso_exigir_ve_todo es esa exigencia: el dueño, el equipo
-- o el sistema declarados; nunca la persona ni el negocio.
-- compatible: las funciones que se redefinen tienen la misma firma y la misma lógica de su última definición (0099, 0134, 0235, 0436); solo exigen al empezar
-- quién pide, y la app anterior entra como el dueño (superusuario), que pasa siempre. Con la app nueva cada consulta a estas tablas declara quién pide.
-- Vuelta atrás: alter table … no force row level security, disable row level security; drop policy acceso on …; las funciones vuelven a security
-- invoker (y a su cuerpo anterior); drop function dm_iniciadas. Nada de datos cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ── El seguro médico de la persona ──
alter table user_insurances enable row level security;
alter table user_insurances force row level security;
drop policy if exists acceso on user_insurances;
create policy acceso on user_insurances to tolatino_app
  using (acceso_ve_todo() or user_id = acceso_usuario()) with check (acceso_ve_todo() or user_id = acceso_usuario());

-- ── Mensajes entre vecinos: las dos personas de la conversación ──
alter table dm_threads enable row level security;
alter table dm_threads force row level security;
drop policy if exists acceso on dm_threads;
create policy acceso on dm_threads to tolatino_app
  using (acceso_ve_todo() or coalesce(acceso_usuario() in (a_user_id, b_user_id), false))
  with check (acceso_ve_todo() or coalesce(acceso_usuario() in (a_user_id, b_user_id), false));

alter table dm_messages enable row level security;
alter table dm_messages force row level security;
drop policy if exists acceso on dm_messages;
create policy acceso on dm_messages to tolatino_app
  using (acceso_ve_todo() or exists (select 1 from dm_threads t where t.id = dm_messages.thread_id and coalesce(acceso_usuario() in (t.a_user_id, t.b_user_id), false)))
  with check (acceso_ve_todo() or (coalesce(sender_user_id = acceso_usuario(), false) and exists (select 1 from dm_threads t where t.id = dm_messages.thread_id and coalesce(acceso_usuario() in (t.a_user_id, t.b_user_id), false))));

-- ── Lo que ya cuida estas tablas corre como su dueño (su lógica no cambia) ──
alter function dm_messages_antes() security definer set search_path = public, pg_temp;
alter function dm_messages_despues() security definer set search_path = public, pg_temp;
alter function dm_messages_vivo() security definer set search_path = public, pg_temp;
alter function media_dm_vivo() security definer set search_path = public, pg_temp;
alter function appeals_antes() security definer set search_path = public, pg_temp;
alter function user_blocks_despues() security definer set search_path = public, pg_temp;
alter function anf_no_aplica() security definer set search_path = public, pg_temp;

-- Solo el equipo o el sistema declarados (o el dueño: migraciones, semilla, pruebas); nunca la persona ni el negocio. Respuesta cerrada: sí o 42501.
create or replace function acceso_exigir_ve_todo(p_que text) returns void language plpgsql stable set search_path = public, pg_temp as $$
begin
  if not coalesce(acceso_es_dueno() or acceso_ve_todo(), false) then
    raise exception 'acceso: % la llama solo el equipo o el sistema (declarado en esta transacción)', p_que using errcode = '42501';
  end if;
end $$;

-- Las funciones como su dueño exigen quién pide al empezar (la lógica, igual que en su última definición: 0099, 0134, 0235, 0436).
create or replace function dm_leido(t_id bigint, uid uuid) returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_persona(uid, 'dm_leido'); -- la persona marca leída SU conversación
  perform com_derivados_on();
  update dm_threads set a_unread = 0, a_read_at = now() where id = t_id and a_user_id = uid and a_unread > 0;
  update dm_threads set b_unread = 0, b_read_at = now() where id = t_id and b_user_id = uid and b_unread > 0;
  perform com_derivados_off();
end $$;

create or replace function datos_vaciar_derivados(cuenta uuid) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  perform acceso_exigir_ve_todo('datos_vaciar_derivados'); -- la purga (sistema) o el equipo
  perform set_config('tl.derivados', 'si', true);
  with u as (update dm_threads set last_text = null where last_from = cuenta and last_text is not null returning 1) select count(*) into n from u;
  perform set_config('tl.derivados', '', true);
  return n;
end $$;

create or replace function datos_purga_pendiente(cuenta uuid, tel text) returns table (tabla text, columna text, accion text, n bigint) language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m record; k bigint;
begin
  perform acceso_exigir_ve_todo('datos_purga_pendiente'); -- la purga (sistema) o el equipo
  for m in select d.* from data_map d where d.accion in ('borrar', 'vaciar', 'seudonimizar') and d.rol in ('persona', 'telefono') order by d.orden loop
    if m.fn = 'traducciones' then
      -- Las traducciones derivadas de lo que escribió (L680): ninguna queda. «= any (array(…))», no «in (…)»: dentro del «or», solo así va por el
      -- índice (target_kind, target_id).
      select count(*) into k from ugc_translations t
       where (t.target_kind = 'com_post' and t.target_id = any (array(select p.id from com_posts p where p.author_user_id = cuenta)))
          or (t.target_kind = 'com_comment' and t.target_id = any (array(select x.id from com_comments x where x.author_user_id = cuenta)))
          or (t.target_kind in ('review', 'review_reply') and t.target_id = any (array(select r.id from reviews r where r.user_id = cuenta)))
          or (t.target_kind = 'post_comment' and t.target_id = any (array(select x.id from post_comments x where x.user_id = cuenta)))
          or (t.target_kind = 'chat_message' and t.target_id = any (array(select x.id from chat_messages x where x.sender_user_id = cuenta)))
          or (t.target_kind = 'dm_message' and t.target_id = any (array(select x.id from dm_messages x where x.sender_user_id = cuenta)));
    elsif m.tabla = 'compa_conversations' then
      -- 7i · Una conversación ABIERTA espera a cerrarse (el barrido la cierra a las 24 h) y compa_purgar la vacía en la pasada siguiente.
      select count(*) into k from compa_conversations c where c.user_id = cuenta and c.closed_at is not null and c.purged_at is null;
    elsif m.tabla = 'compa_messages' then
      select count(*) into k from compa_messages x join compa_conversations c on c.id = x.conversation_id
       where x.user_id = cuenta and x.text is not null and c.closed_at is not null;
    elsif m.tabla = 'media' then
      -- Sus fotos: las que subió (las personales, no las del negocio), las de sus publicaciones y la de su perfil; ninguna queda sin purgar. Las de sus
      -- publicaciones, por el índice (owner_kind, owner_id): «= any (array(…))».
      execute format('select count(*) from media x where x.purged_at is null and ((x.uploaded_by = $1 and (%s))'
                  || ' or (x.owner_kind = ''com_post'' and x.owner_id = any (array(select p.id::text from com_posts p where p.author_user_id = $1)))'
                  || ' or (x.owner_kind = ''user'' and x.owner_id = $1::text))', coalesce(m.donde_sql, 'true')) into k using cuenta;
    elsif m.rol = 'telefono' then
      if tel is null then continue; end if;
      execute format('select count(*) from %I where %I = $1', m.tabla, m.columna) into k using tel;
    elsif m.accion = 'borrar' then
      execute format('select count(*) from %I where %I = $1 and (%s)', m.tabla, m.columna, coalesce(m.donde_sql, 'true')) into k using cuenta;
    else
      execute format('select count(*) from %I where %I = $1 and (%s) and (%s)', m.tabla, m.columna, coalesce(m.donde_sql, 'true'), coalesce(m.pendiente_sql, 'false')) into k using cuenta;
    end if;
    if k > 0 then tabla := m.tabla; columna := m.columna; accion := m.accion; n := k; return next; end if;
  end loop;
end $$;

-- El límite del día de lib/moderacion.ts («conversaciones»): cuántas empezó la persona desde una hora. Solo el número, y solo de ella misma.
create or replace function dm_iniciadas(u uuid, desde timestamptz) returns integer language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_persona(u, 'dm_iniciadas'); -- la persona, lo suyo (enviar declara a quien escribe)
  return (select count(*)::int from dm_threads where started_by = u and created_at >= desde);
end $$;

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
    when 'listing' then null; -- la propiedad de un negocio (vivienda justa): su negocio es el del caso (q.business_id, arriba)
    else desconocido := true; -- falla cerrado: lo que no conoce no se da a nadie (guardián: una rama por cada subject_kind que se inserta)
  end case;
  cuentas := array(select distinct u from unnest(cuentas) u where u is not null);
  negocios := array(select distinct n from unnest(negocios) n where n is not null);
end $$;

revoke execute on function dm_messages_antes(), dm_messages_despues(), dm_messages_vivo(), media_dm_vivo(), appeals_antes(), user_blocks_despues(), anf_no_aplica() from public;
revoke execute on function dm_leido(bigint, uuid), datos_vaciar_derivados(uuid), datos_purga_pendiente(uuid, text), dm_iniciadas(uuid, timestamptz), caso_partes(bigint) from public;
grant execute on function dm_leido(bigint, uuid), datos_vaciar_derivados(uuid), datos_purga_pendiente(uuid, text), dm_iniciadas(uuid, timestamptz), caso_partes(bigint) to tolatino_app;

commit;
