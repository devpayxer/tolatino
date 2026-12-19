-- 0490 · 19 dic · Al borrar la cuenta, la purga alcanza también lo que la persona escribió en tablas sin columna de persona, que cuelgan de un padre
-- que sí la tiene (packages/db/mapa-de-datos.json, reglas con «por»): la nota privada cifrada de una cita (op_private.note_enc, de cualquier razón)
-- se anula sin descifrarla y sin esperar a que la operación termine; las instrucciones de cada línea de un pedido (operation_lines.instructions) se
-- anulan; el evento «pidió un cambio» de un evento privado queda con su texto fijo (operation_events.note); la versión anterior de una publicación o
-- de un comentario editado queda vacía (com_edits.old_body); el texto que el cliente le escribió al repartidor queda vacío (delivery_messages.body, solo
-- sender 'client' y kind 'texto'). Y, por su columna de persona: el pedido de cambio de un evento privado queda «Cuenta borrada»
-- (private_event_asks.note), la nota de una recomendación se anula (recommendations.note) y el token de push revocado queda sin el token ni sus llaves
-- cifradas (push_tokens.token_enc, webpush_keys_enc). La fila se queda en todos los casos (montos, estados, la historia del negocio).
-- Aquí: la columna data_map.por_sql (el predicado fijo que escribe scripts/datos/mapa.mjs), la comprobación datos_purga_pendiente_hijas, y en las tablas
-- de solo inserción la única excepción de la purga (tl.purga = 'si'): solo esa columna y solo a su valor fijo. No toca operations ni ninguna tabla grande;
-- los cambios de las filas los hace la purga de la app, cuenta por cuenta (lib/datos/purgar.ts), nunca un update masivo en la migración.
--
-- compatible: la app anterior no lee por_sql ni datos_purga_pendiente_hijas; las filas «por» de la semilla van con rol 'equipo', que la purga anterior
--   no aplica ni cuenta (datos_purga_pendiente sigue igual). Las reglas que cambian por su columna de persona (private_event_asks, recommendations,
--   push_tokens) las puede aplicar también la app anterior: sus disparadores ya las dejan pasar. Orden: esta migración, la semilla del mapa, la app.
-- Vuelta atrás: la app anterior sigue sirviendo con esto aplicado. Para quitarlo: delete from data_map where por_sql is not null; alter table data_map
--   drop column por_sql; drop function datos_purga_pendiente_hijas(uuid); los disparadores vuelven a su cuerpo anterior (0097, 0058, 0114, push) y el
--   trigger delivery_messages_no_cambia a negocio_solo_insercion(). Los checks de push_tokens pueden quedarse (solo admiten además el token vaciado).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

-- (1) El predicado «por padre» de cada regla del mapa. Solo vaciar, con lo que escribe y su pendiente; nunca exporta, se mueve ni lleva otra condición.
alter table data_map add column if not exists por_sql text;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'data_map'::regclass and conname = 'data_map_por') then
    alter table data_map add constraint data_map_por check (por_sql is null or (rol = 'equipo' and accion = 'vaciar' and set_sql is not null and pendiente_sql is not null
      and donde_sql is null and exporta is null and fusion = 'no' and fn is null and not derivados));
  end if;
end $$;

-- (2) Lo que queda pendiente de las reglas «por» de una cuenta (la otra mitad de datos_purga_pendiente, que no cambia). Solo la purga (sistema) o el equipo.
create or replace function datos_purga_pendiente_hijas(cuenta uuid) returns table (tabla text, columna text, accion text, n bigint) language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare m record; k bigint;
begin
  perform acceso_exigir_ve_todo('datos_purga_pendiente_hijas');
  for m in select d.* from data_map d where d.por_sql is not null and d.accion = 'vaciar' order by d.orden loop
    execute format('select count(*) from %I where (%s) and (%s)', m.tabla, m.por_sql, coalesce(m.pendiente_sql, 'false')) into k using cuenta;
    if k > 0 then tabla := m.tabla; columna := m.columna; accion := m.accion; n := k; return next; end if;
  end loop;
end $$;
revoke execute on function datos_purga_pendiente_hijas(uuid) from public;
grant execute on function datos_purga_pendiente_hijas(uuid) to tolatino_app;

-- (3) Tablas de solo inserción: la purga (tl.purga, solo en su transacción) cambia una sola columna, a un solo valor fijo; todo lo demás sigue prohibido.
create or replace function com_edits_inmutable() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and current_setting('tl.purga', true) = 'si' and new.old_body = '' and (to_jsonb(new) - 'old_body') = (to_jsonb(old) - 'old_body') then return new; end if;
  raise exception 'com_edits es solo de inserción';
end $$;

create or replace function operation_events_inmutable() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and current_setting('tl.purga', true) = 'si' and old.kind in ('change_asked', 'counter')
     and new.note = '{"es": "Pidió un cambio", "en": "Asked for a change"}'::jsonb and (to_jsonb(new) - 'note') = (to_jsonb(old) - 'note') then
    return new;
  end if;
  raise exception 'operation_events es solo de inserción (% no permitido)', tg_op;
end $$;

-- delivery_messages tiene su propia función (negocio_solo_insercion es compartida y no cambia): solo el texto del cliente se vacía.
create or replace function delivery_messages_inmutable() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and current_setting('tl.purga', true) = 'si' and old.sender = 'client' and old.kind = 'texto' and new.body = ''
     and (to_jsonb(new) - 'body') = (to_jsonb(old) - 'body') then
    return new;
  end if;
  raise exception '% es solo de inserción', tg_table_name;
end $$;
create or replace trigger delivery_messages_no_cambia before update or delete on delivery_messages for each row execute function delivery_messages_inmutable();

create or replace function private_event_asks_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and current_setting('tl.purga', true) = 'si' and new.note = 'Cuenta borrada' and (to_jsonb(new) - 'note') = (to_jsonb(old) - 'note') then return new; end if;
  if tg_op <> 'INSERT' then raise exception 'private_event_asks es solo de inserción'; end if;
  if (select count(*) from private_event_asks where operation_id = new.operation_id) >= cfg_int('evp_cambios_max') then raise exception 'evp: ya pediste el máximo de cambios'; end if;
  new.created_at := now();
  return new;
end $$;

-- (4) push_tokens: el token revocado de una cuenta borrada queda sin el token ni sus llaves (cifrados). Un token vivo los sigue exigiendo.
alter table push_tokens alter column token_enc drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'push_tokens'::regclass and conname = 'push_tokens_vaciado') then
    alter table push_tokens add constraint push_tokens_vaciado check (token_enc is not null or (revoked_at is not null and webpush_keys_enc is null)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'push_tokens'::regclass and conname = 'push_tokens_llaves') then
    alter table push_tokens add constraint push_tokens_llaves check (token_enc is null or ((provider = 'webpush') = (webpush_keys_enc is not null))) not valid;
  end if;
end $$;
alter table push_tokens validate constraint push_tokens_vaciado;
alter table push_tokens validate constraint push_tokens_llaves;
alter table push_tokens drop constraint if exists push_tokens_check1;

create or replace function push_tokens_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'un token de push no se borra (se revoca, con motivo)'; end if;
  if tg_op = 'INSERT' then
    if new.revoked_at is not null then raise exception 'un token nace vivo'; end if;
    if new.token_enc is null then raise exception 'un token nace con su token'; end if;
    new.created_at := now();
    return new;
  end if;
  -- La purga (tl.purga): revocado, sin el token ni sus llaves; nada más cambia.
  if current_setting('tl.purga', true) = 'si' and new.token_enc is null and new.webpush_keys_enc is null and new.revoked_at is not null and new.revoked_reason is not null
     and (to_jsonb(new) - array['token_enc', 'webpush_keys_enc', 'revoked_at', 'revoked_reason']) = (to_jsonb(old) - array['token_enc', 'webpush_keys_enc', 'revoked_at', 'revoked_reason'])
     and (old.revoked_at is null or (new.revoked_at = old.revoked_at and new.revoked_reason = old.revoked_reason)) then
    if old.revoked_at is null then new.revoked_at := now(); end if;
    return new;
  end if;
  if old.revoked_at is not null then raise exception 'push_tokens: un token revocado ya no cambia'; end if;
  if (to_jsonb(new) - array['last_seen_at', 'last_ok_at', 'lang', 'label', 'revoked_at', 'revoked_reason', 'revoked_by'])
     <> (to_jsonb(old) - array['last_seen_at', 'last_ok_at', 'lang', 'label', 'revoked_at', 'revoked_reason', 'revoked_by']) then
    raise exception 'push_tokens: el token, su dueño, su sesión y su app no cambian';
  end if;
  if new.revoked_at is not null then new.revoked_at := now(); end if;
  return new;
end $$;

-- La app (la purga) cambia en esas tres tablas solo esa columna: el permiso de update va por columna (el resto lo sigue frenando el disparador).
grant update (old_body) on com_edits to tolatino_app;
grant update (note) on operation_events to tolatino_app;
grant update (body) on delivery_messages to tolatino_app;

select tolatino_privilegios();
commit;
