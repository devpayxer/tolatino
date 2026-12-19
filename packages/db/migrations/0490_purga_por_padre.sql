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
-- Vuelta atrás: la app anterior sigue sirviendo con esto aplicado (deja la migración puesta). Lo que la app anterior ya aplicaba del mapa: las reglas
--   de rol persona y telefono (con la semilla nueva, también las de private_event_asks, recommendations y push_tokens de arriba); las de rol equipo
--   (las «por») no. Para quitarla, en este orden y en una transacción: (a) volver a sembrar el packages/db/seeds/mapa_datos.sql anterior a esta
--   migración (su «delete … where not exists» quita las filas «por» y devuelve private_event_asks a guardar y push_tokens y recommendations a su set
--   anterior: los disparadores de antes rechazan esos cambios y la purga fallaría); (b) alter table data_map drop constraint data_map_por, drop column
--   por_sql; drop function datos_purga_pendiente_hijas(uuid); (c) los disparadores a su cuerpo anterior: com_edits_inmutable (0097),
--   operation_events_inmutable (0023), private_event_asks_antes (0114), push_tokens_antes (0126), y el trigger delivery_messages_no_cambia a
--   negocio_solo_insercion() (drop function delivery_messages_inmutable()); (d) tolatino_privilegios() al cuerpo de la 0390 y revoke update (old_body)
--   on com_edits, (note) on operation_events, (body) on delivery_messages from tolatino_app (con los disparadores de antes, la 0390 ya les quita el
--   update de la tabla). push_tokens.token_enc queda nullable: set not null solo si no hay nulos (los tokens ya vaciados lo impiden), y entonces
--   también el check (provider = 'webpush') = (webpush_keys_enc is not null) de la 0126; push_tokens_vaciado y push_tokens_llaves pueden quedarse.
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

-- (5) Los permisos: la app cambia en esas tres tablas solo esa columna. Los da tolatino_privilegios() (el cuerpo de la 0390 y una excepción con
-- nombre, por columna); su refresco en migrar.sh los mantiene. Corre como su dueño (nombra una tabla con RLS): solo el dueño que migra o el sistema.
create or replace function tolatino_privilegios() returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  n integer := 0;
begin
  perform acceso_exigir_sistema('tolatino_privilegios');
  -- truncate no pasa por los disparadores; references y trigger son del esquema: nunca para la app ni la lectura.
  for r in select c.oid, c.oid::regclass::text as t from pg_class c join pg_namespace s on s.oid = c.relnamespace
            where s.nspname = 'public' and c.relkind in ('r', 'p')
              and (has_table_privilege('tolatino_app', c.oid, 'TRUNCATE') or has_table_privilege('tolatino_app', c.oid, 'REFERENCES') or has_table_privilege('tolatino_app', c.oid, 'TRIGGER')
                or has_table_privilege('tolatino_lectura', c.oid, 'TRUNCATE') or has_table_privilege('tolatino_lectura', c.oid, 'REFERENCES') or has_table_privilege('tolatino_lectura', c.oid, 'TRIGGER')
                or has_table_privilege('tolatino_lectura', c.oid, 'INSERT') or has_table_privilege('tolatino_lectura', c.oid, 'UPDATE') or has_table_privilege('tolatino_lectura', c.oid, 'DELETE'))
  loop
    execute format('revoke truncate, references, trigger on %s from tolatino_app', r.t);
    execute format('revoke insert, update, delete, truncate, references, trigger on %s from tolatino_lectura', r.t);
    n := n + 1;
  end loop;
  -- Solo inserción: un disparador BEFORE … DELETE por fila, encendido, cuya función solo rechaza (begin raise exception …; end). El update lo sigue
  -- frenando el disparador (la app no es dueña: no lo puede apagar) y el permiso se queda para select … for update y on conflict.
  for r in select distinct c.oid, c.oid::regclass::text as t
             from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_namespace s on s.oid = c.relnamespace join pg_proc p on p.oid = g.tgfoid
            where s.nspname = 'public' and not g.tgisinternal and g.tgenabled <> 'D' and (g.tgtype & 1) <> 0 and (g.tgtype & 2) <> 0 and (g.tgtype & 8) <> 0
              and p.prosrc ~* '^\s*begin\s+raise\s+exception[^;]*;\s*end;?\s*$'
              and has_table_privilege('tolatino_app', c.oid, 'DELETE')
  loop
    execute format('revoke delete on %s from tolatino_app', r.t);
    n := n + 1;
  end loop;
  -- …y si su disparador también rechaza el update, sin update: la app no puede ni intentarlo (update … where false incluido). Salvo las que el código
  -- bloquea con for update (eso pide el permiso de update); el guardián rolesMinimoPrivilegio exige que cada for update / do update sobre una tabla de
  -- solo inserción esté en esta lista.
  for r in select distinct c.oid, c.oid::regclass::text as t
             from pg_trigger g join pg_class c on c.oid = g.tgrelid join pg_namespace s on s.oid = c.relnamespace join pg_proc p on p.oid = g.tgfoid
            where s.nspname = 'public' and not g.tgisinternal and g.tgenabled <> 'D' and (g.tgtype & 1) <> 0 and (g.tgtype & 2) <> 0 and (g.tgtype & 8) <> 0 and (g.tgtype & 16) <> 0
              and p.prosrc ~* '^\s*begin\s+raise\s+exception[^;]*;\s*end;?\s*$'
              and c.relname <> all (array['delivery_rates', 'event_changes', 'money_alerts', 'operation_trip_splits', 'purge_runs', 'subscription_events', 'tax_rules'])
              and has_table_privilege('tolatino_app', c.oid, 'UPDATE')
  loop
    execute format('revoke update on %s from tolatino_app', r.t);
    n := n + 1;
  end loop;
  -- Excepción con nombre (0490): en tres tablas de solo inserción la purga (tl.purga) vacía una sola columna a su valor fijo. La app tiene update solo
  -- en esa columna (ni el de la tabla ni el de otra columna); el resto lo sigue frenando el disparador.
  for r in select c.oid::regclass::text as t, x.col
             from (values ('com_edits', 'old_body'), ('operation_events', 'note'), ('delivery_messages', 'body')) as x (tabla, col)
             join pg_class c on c.relname = x.tabla join pg_namespace s on s.oid = c.relnamespace
            where s.nspname = 'public'
              and (has_table_privilege('tolatino_app', c.oid, 'UPDATE') or not has_column_privilege('tolatino_app', c.oid, x.col, 'UPDATE')
                or exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attname <> x.col
                             and has_column_privilege('tolatino_app', c.oid, a.attnum, 'UPDATE')))
  loop
    execute format('revoke update on %s from tolatino_app', r.t);
    execute format('grant update (%I) on %s to tolatino_app', r.col, r.t);
    n := n + 1;
  end loop;
  -- Las tablas del esquema (qué migraciones y semillas corrieron; la de PostGIS): la app solo las lee.
  for r in select c.oid::regclass::text as t from pg_class c join pg_namespace s on s.oid = c.relnamespace
            where s.nspname = 'public' and c.relname in ('schema_migrations', 'schema_seeds', 'spatial_ref_sys')
              and (has_table_privilege('tolatino_app', c.oid, 'INSERT') or has_table_privilege('tolatino_app', c.oid, 'UPDATE') or has_table_privilege('tolatino_app', c.oid, 'DELETE'))
  loop
    execute format('revoke insert, update, delete on %s from tolatino_app', r.t);
    n := n + 1;
  end loop;
  -- Una función security definer corre como su dueño: nunca la ejecuta PUBLIC (cada migración la revoca y la da a quien la llama; esto es la red).
  for r in select p.oid::regprocedure::text as f from pg_proc p join pg_namespace s on s.oid = p.pronamespace
            where s.nspname = 'public' and p.prosecdef and has_function_privilege('public', p.oid, 'EXECUTE')
              and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public', r.f);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function tolatino_privilegios() from public;

select tolatino_privilegios();
commit;
