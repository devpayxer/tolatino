-- 0470 · Seguridad · S-02 · RLS en las tablas de datos delicados, tanda 2 (cuarta parte): los mensajes. El chat cliente-negocio (chat_threads,
-- chat_messages), los mensajes del reparto (delivery_messages), Soporte (support_messages), El Compa (compa_messages), los mensajes del equipo
-- (admin_messages) y el registro de SMS (phone_messages). La lista, con su motivo, en packages/db/rls.json; el diseño en docs/diseno/plan/base-acceso.md
-- §3. Guardián rlsTablasDelicadas; al revés: pruebas/alreves/alrevesRls.cjs.
--
-- Como Intercom y Zendesk (la conversación la ven el cliente y el equipo que atiende; la nota interna, solo el equipo) y el chat de DoorDash (el
-- cliente, el negocio y el repartidor que lleva el pedido, nadie más):
--   chat_threads       la persona (sus hilos) y el negocio (los de su negocio); el equipo (Colas, Disputas) y el sistema (El Compa contesta).
--   chat_messages      los mensajes de un hilo de la persona o del negocio que declara; el equipo y el sistema.
--   delivery_messages  el cliente de la operación, su negocio y el repartidor que la lleva ahora (operations.driver_id); el equipo y el sistema.
--   support_messages   la persona, los mensajes de sus casos, y el negocio, los de los casos abiertos desde su panel; nunca la nota interna.
--   compa_messages     solo la dueña de la conversación (la persona o el dueño del negocio con su cuenta); WhatsApp/SMS sin cuenta, la respuesta
--                      automática y el copiloto los escribe el sistema o el equipo.
--   admin_messages     solo el equipo y el sistema.
--   phone_messages     solo el sistema (avisos, estado del proveedor, purga) y el equipo.
-- Cómo, igual que 0455, 0466 y 0467 en su forma de 0469: RLS forzada y una política por tabla, solo para tolatino_app, con using y with check iguales
-- salvo en los cuatro de mensajes con autor, que escriben con una condición MÁS estrecha que la que leen (como dm_messages en 0455): la persona, a su
-- nombre (sender 'user' con su id), o la respuesta fija fuera de horario ('auto', sin persona) / la voz de El Compa o del sistema ('compa', 'system',
-- sin persona) que su propio envío dispara; el negocio, como negocio ('business', 'system'; en Soporte, una persona activa de su equipo); el cliente
-- del reparto como 'client' y el repartidor como 'driver' con su driver_id (activo), los dos con el repartidor de la operación; el equipo y el
-- sistema como hoy. El repartidor lee y escribe solo mientras está activo (d.status = 'active').
-- y quién pide envuelto en «(select …)» (una verificación de la firma por sentencia). Las comparaciones son cerradas (coalesce(…, false)): sin
-- declaración, ninguna fila. Quién pide lo declara el servidor (lib/acceso-db.ts) después de comprobar el permiso como siempre.
-- Lo que ya cuida estas tablas corre como su dueño (security definer, search_path fijo; su lógica no cambia): los disparadores de los mensajes, de
-- los borradores del copiloto, del origen de una ayuda, de las fotos del chat y del reparto. Las dos purgas (compa_purgar_conversaciones,
-- soporte_purgar_casos) corren como su dueño y exigen al empezar al equipo o al sistema (la purga de la cuenta y la retención, declaradas).
-- chat_foto_negocio(persona, foto) responde a la persona declarada solo el id del negocio del hilo de una foto (la ruta de la foto comprueba el panel
-- y después lee el hilo declarando ese negocio).
-- compatible: ninguna función cambia de firma ni de lógica (solo la exigencia al empezar de las dos purgas). Mientras dura el cambio, la versión
-- anterior de la app (que no declara quién pide en estas tablas) no ve ninguna fila ni escribe ninguna: ve las listas vacías y no manda mensajes
-- (falla cerrada); la purga de la retención espera a la app nueva. Nunca ve ni escribe lo de otro.
-- Vuelta atrás: alter table … no force row level security, disable row level security; drop policy acceso on … (las siete); las funciones vuelven a
-- security invoker, las dos purgas a su cuerpo de 0124 y 0127 y drop function chat_foto_negocio(uuid, uuid). Nada de datos cambia.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- ── El chat cliente-negocio: la persona o el negocio del hilo ──
alter table chat_threads enable row level security;
alter table chat_threads force row level security;
drop policy if exists acceso on chat_threads;
create policy acceso on chat_threads to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false))
  with check ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false));

alter table chat_messages enable row level security;
alter table chat_messages force row level security;
drop policy if exists acceso on chat_messages;
create policy acceso on chat_messages to tolatino_app
  using ((select acceso_ve_todo()) or exists (select 1 from chat_threads t where t.id = chat_messages.thread_id and (coalesce(t.user_id = (select acceso_usuario()), false) or coalesce(t.business_id = (select acceso_negocio()), false))))
  with check ((select acceso_ve_todo()) or exists (select 1 from chat_threads t where t.id = chat_messages.thread_id and (coalesce(t.user_id = (select acceso_usuario()) and (chat_messages.sender = 'user' and chat_messages.sender_user_id = (select acceso_usuario()) or chat_messages.sender = 'auto' and not chat_messages.compa and chat_messages.sender_user_id is null), false) or coalesce(t.business_id = (select acceso_negocio()) and chat_messages.sender in ('business', 'system'), false))));

-- ── Los mensajes del reparto: el cliente, el negocio o el repartidor que lleva la operación ──
alter table delivery_messages enable row level security;
alter table delivery_messages force row level security;
drop policy if exists acceso on delivery_messages;
create policy acceso on delivery_messages to tolatino_app
  using ((select acceso_ve_todo()) or exists (select 1 from operations o where o.id = delivery_messages.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false) or exists (select 1 from delivery_drivers d where d.id = o.driver_id and d.status = 'active' and coalesce(d.user_id = (select acceso_usuario()), false)))))
  with check ((select acceso_ve_todo()) or exists (select 1 from operations o where o.id = delivery_messages.operation_id and delivery_messages.driver_id = o.driver_id and (coalesce(o.user_id = (select acceso_usuario()) and delivery_messages.sender = 'client', false) or delivery_messages.sender = 'driver' and exists (select 1 from delivery_drivers d where d.id = delivery_messages.driver_id and d.status = 'active' and coalesce(d.user_id = (select acceso_usuario()), false)))));

-- ── Soporte: la persona, los mensajes de sus casos (nunca la nota interna) ──
alter table support_messages enable row level security;
alter table support_messages force row level security;
drop policy if exists acceso on support_messages;
create policy acceso on support_messages to tolatino_app
  using ((select acceso_ve_todo()) or (not internal and exists (select 1 from support_cases c where c.id = support_messages.case_id and (coalesce(c.user_id = (select acceso_usuario()), false) or coalesce(c.business_id = (select acceso_negocio()), false)))))
  with check ((select acceso_ve_todo()) or (not internal and staff_id is null and exists (select 1 from support_cases c where c.id = support_messages.case_id and (coalesce(c.user_id = (select acceso_usuario()) and (support_messages.sender = 'user' and support_messages.user_id = (select acceso_usuario()) or support_messages.sender = 'system' and support_messages.user_id is null), false) or coalesce(c.business_id = (select acceso_negocio()) and (support_messages.sender = 'user' and exists (select 1 from business_members bm where bm.business_id = c.business_id and bm.user_id = support_messages.user_id and bm.status = 'active') or support_messages.sender = 'system' and support_messages.user_id is null), false)))));

-- ── El Compa: solo la dueña de la conversación ──
alter table compa_messages enable row level security;
alter table compa_messages force row level security;
drop policy if exists acceso on compa_messages;
create policy acceso on compa_messages to tolatino_app
  using ((select acceso_ve_todo()) or exists (select 1 from compa_conversations c where c.id = compa_messages.conversation_id and coalesce(c.user_id = (select acceso_usuario()), false)))
  with check ((select acceso_ve_todo()) or exists (select 1 from compa_conversations c where c.id = compa_messages.conversation_id and coalesce(c.user_id = (select acceso_usuario()), false)) and (coalesce(compa_messages.sender = 'user' and compa_messages.user_id = (select acceso_usuario()), false) or compa_messages.sender in ('compa', 'system') and compa_messages.user_id is null));

-- ── Los mensajes del equipo y el registro de SMS: solo el equipo y el sistema ──
alter table admin_messages enable row level security;
alter table admin_messages force row level security;
drop policy if exists acceso on admin_messages;
create policy acceso on admin_messages to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

alter table phone_messages enable row level security;
alter table phone_messages force row level security;
drop policy if exists acceso on phone_messages;
create policy acceso on phone_messages to tolatino_app using ((select acceso_ve_todo())) with check ((select acceso_ve_todo()));

-- ── Lo que ya cuida estas tablas corre como su dueño (su lógica no cambia) ──
alter function chat_messages_vivo() security definer set search_path = public, pg_temp;
alter function media_chat_vivo() security definer set search_path = public, pg_temp;
alter function delivery_messages_cliente_vivo() security definer set search_path = public, pg_temp;
alter function support_messages_antes() security definer set search_path = public, pg_temp;
alter function compa_messages_antes() security definer set search_path = public, pg_temp;
alter function compa_drafts_antes() security definer set search_path = public, pg_temp;
alter function help_requests_origen() security definer set search_path = public, pg_temp;
alter function admin_messages_solo_insercion() security definer set search_path = public, pg_temp;
revoke execute on function chat_messages_vivo(), media_chat_vivo(), delivery_messages_cliente_vivo(), support_messages_antes(), compa_messages_antes(),
  compa_drafts_antes(), help_requests_origen(), admin_messages_solo_insercion() from public;

-- Las purgas: solo el equipo o el sistema declarados (o el dueño); la lógica, igual que en su última definición (0124, 0127).
create or replace function compa_purgar_conversaciones(ids bigint[]) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  perform acceso_exigir_ve_todo('compa_purgar_conversaciones'); -- la purga de la cuenta o la retención (sistema), o el equipo
  if coalesce(cardinality(ids), 0) = 0 then return 0; end if;
  update compa_messages set text = null, purged_at = now() where conversation_id = any (ids) and purged_at is null;
  update compa_handoffs set summary = null, purged_at = now() where conversation_id = any (ids) and purged_at is null;
  update compa_unknowns set query_tapada = null, note = null, purged_at = now() where conversation_id = any (ids) and purged_at is null;
  update compa_reviews set note = null, purged_at = now() where conversation_id = any (ids) and purged_at is null;
  update compa_drafts set summary = null, draft = null, next_step = null, purged_at = now() where conversation_id = any (ids) and purged_at is null;
  with p as (update compa_conversations set contact_phone_enc = null, purged_at = now() where id = any (ids) and purged_at is null returning 1) select count(*) into n from p;
  return n;
end $$;

create or replace function soporte_purgar_casos(ids bigint[]) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  perform acceso_exigir_ve_todo('soporte_purgar_casos'); -- la purga de la cuenta o la retención (sistema), o el equipo
  if coalesce(cardinality(ids), 0) = 0 then return 0; end if;
  update support_messages set body = null, purged_at = now() where case_id = any (ids) and purged_at is null;
  update compa_drafts set summary = null, draft = null, next_step = null, purged_at = now() where case_id = any (ids) and purged_at is null;
  update support_case_logs set body = '{}'::jsonb, purged_at = now() where case_id = any (ids) and purged_at is null;
  with p as (update support_cases set summary = null, device = null, purged_at = now() where id = any (ids) and purged_at is null returning 1) select count(*) into n from p;
  return n;
end $$;
-- La foto de un mensaje (api/mensajes/foto/[id]): a qué negocio pertenece el hilo de esa foto, para que la ruta compruebe el panel («Mensajes») y
-- solo entonces lea el hilo declarando ese negocio. Solo el id del negocio (ni el hilo, ni la persona, ni el mensaje), y solo a la persona declarada.
create or replace function chat_foto_negocio(p_usuario uuid, p_media uuid) returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform acceso_exigir_persona(p_usuario, 'chat_foto_negocio');
  return (select t.business_id from chat_messages m join chat_threads t on t.id = m.thread_id where m.media_id = p_media order by m.id limit 1);
end $$;
revoke execute on function chat_foto_negocio(uuid, uuid) from public;
grant execute on function chat_foto_negocio(uuid, uuid) to tolatino_app;
revoke execute on function compa_purgar_conversaciones(bigint[]), soporte_purgar_casos(bigint[]) from public;
grant execute on function compa_purgar_conversaciones(bigint[]), soporte_purgar_casos(bigint[]) to tolatino_app;

commit;
