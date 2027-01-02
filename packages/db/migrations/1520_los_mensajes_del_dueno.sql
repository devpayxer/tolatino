-- 1520 · 2 ene · En la conversación de un cliente con un negocio que cambió de dueño, hasta dónde llega lo que se queda con quien la atendió: el último mensaje que contestó quien lo tenía
-- antes. Lo que el cliente escribió después de esa respuesta nadie lo contestó: lo ve quien llega. Lo usan el panel, las fotos, «Ver traducción» y El Compa (MSJ_DE_ANTES, lib/de-quien-sql.ts).
-- «Le paso tu mensaje» de El Compa no es una respuesta (compa_handoffs): esa persona sigue esperando al negocio, también para hilo_sin_contestar (1519).
-- compatible: una función nueva que el código de antes no llama, otra con la misma firma y un índice. Repetible. Vuelta atrás: el código de antes, hilo_sin_contestar de la 1519 y `drop function hilo_contestado_antes(bigint)`.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
create index if not exists compa_handoffs_mensaje_idx on compa_handoffs (chat_message_id) where chat_message_id is not null;
create or replace function hilo_contestado_antes(p_hilo bigint) returns bigint language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select m.id from chat_messages m join chat_threads t on t.id = m.thread_id where m.thread_id = p_hilo and (m.sender in ('business', 'system') or m.sender = 'auto' and m.compa and not exists (select 1 from compa_handoffs h where h.chat_message_id = m.id))
    and antes_del_dueno(t.business_id, m.created_at) order by m.id desc limit 1), 0)
$$;
create or replace function hilo_sin_contestar(p_hilo bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select t.last_at > now() - interval '30 days' and (t.last_from = 'user' or t.last_from = 'auto' and not coalesce((select m.compa and not exists (select 1 from compa_handoffs h where h.chat_message_id = m.id) from chat_messages m where m.thread_id = t.id order by m.id desc limit 1), false))
    from chat_threads t where t.id = p_hilo
$$;
revoke execute on function hilo_contestado_antes(bigint), hilo_sin_contestar(bigint) from public;
grant execute on function hilo_contestado_antes(bigint), hilo_sin_contestar(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
