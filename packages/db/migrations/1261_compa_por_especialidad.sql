-- 1261 · 24 dic · Seguridad · S-36 · El Compa por especialidad: qué lee en los mensajes lo decide el servicio del que se habla, no el negocio entero.
--   · La especialidad principal es la primera de businesses.subcategory_ids (lib/admin-especialidades.ts). Si la categoría o la principal es delicada, El Compa no lee nada de ese negocio.
--   · Si lo delicado es una secundaria, no lee las conversaciones de ese servicio. La conversación (chat_threads: una por persona y negocio) guarda:
--       compa_reservado_at  pasó a tratar de algo que El Compa no lee. Se pone una vez y no se quita.
--       compa_origen_at     desde cuándo se sabe que nace de un servicio que sí lee, y de cuál: una operación (compa_origen_op) o la ficha de un servicio (compa_origen_srv_at, la última
--                           vez que escribió desde ahí). Vale mientras la operación siga abierta y hasta 7 días después (o 7 días desde esa última vez). Sin origen, en un negocio con una
--                           secundaria delicada, El Compa no entra. Nada anterior se le manda. Abrir la conversación por «Escribir», sin decir de qué servicio, lo borra (compa_hilo_puerta).
--   · hilo_compa_lee mira cada vez las operaciones y solicitudes de la persona en ese negocio: la marca es el recuerdo, no de lo que depende. Por eso quien cierra una operación no
--     espera nunca por la conversación: si alguien la tiene tomada, la marca la pone el siguiente mensaje.
--   · Dos reglas distintas, y el nombre lo dice: *_compa_* es lo que lee El Compa (por servicio); *_reservada_equipo es lo que el Super Admin y los archivos del equipo no enseñan (la regla
--     de siempre: cualquier especialidad delicada del negocio basta).
--   · Ante la duda (un servicio sin especialidad, una operación que no aparece), reservado.
--   · negocio_compa_lee (0805) no cambia: sigue diciendo si puede en TODAS sus especialidades, y es la respuesta cuando no se sabe de qué servicio se habla (WhatsApp, SMS).
--   · businesses_compa_mensajes_desde: parte del cuerpo de la 1260 y anota también el momento en que una especialidad donde El Compa no lee deja de ser la principal.
-- compatible: cuatro columnas nulas que la app anterior no mira y funciones nuevas; la app anterior sigue con negocio_compa_lee, que es más reservada. Repetible.
-- Vuelta atrás: drop trigger compa_hilo_operacion on operations, compa_hilo_linea on operation_lines, compa_hilo_solicitud on request_targets, compa_hilo_guarda on chat_threads, y
--   businesses_compa_mensajes_desde con el cuerpo de la 1260. Las columnas y las demás funciones se quedan.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

alter table chat_threads add column if not exists compa_reservado_at timestamptz;
alter table chat_threads add column if not exists compa_origen_at timestamptz;
alter table chat_threads add column if not exists compa_origen_op bigint;
alter table chat_threads add column if not exists compa_origen_srv_at timestamptz;
comment on column chat_threads.compa_reservado_at is 'La conversación pasó a tratar de un servicio donde El Compa no lee. Lo pone la base una vez y no se quita (1261).';
comment on column chat_threads.compa_origen_at is 'Desde cuándo se sabe que la conversación nace de un servicio donde El Compa sí lee. Solo en negocios con una especialidad secundaria delicada (1261).';

comment on column chat_threads.compa_origen_op is 'La operación de la que nace la conversación (compa_origen_at): el origen vale mientras siga abierta y hasta 7 días después (1261).';
comment on column chat_threads.compa_origen_srv_at is 'La última vez que la persona escribió desde la ficha de un servicio que El Compa sí lee: ese origen vale 7 días (1261).';

-- ── El negocio: su categoría y su especialidad principal ──
create or replace function negocio_compa_principal(p_negocio text) returns boolean language sql stable as $$
  select coalesce((
    select b.category_id not in ('NEG-SALUD', 'NEG-FE')
       and not (b.category_id = 'NEG-PRO' and cardinality(b.subcategory_ids) = 0)
       and (cardinality(b.subcategory_ids) = 0 or subcategoria_compa_lee(b.subcategory_ids[1]))
      from businesses b where b.id = p_negocio), false)
$$;
comment on function negocio_compa_principal(text) is 'Si El Compa puede entrar en algún mensaje de este negocio: su categoría y su especialidad principal lo permiten. En cuáles, lo dice hilo_compa_lee(). Si no existe: no.';

-- ── La operación: de qué especialidades es. Un nulo en la lista = no se sabe ──
create or replace function operacion_especialidades(p_operacion bigint) returns text[] language sql stable as $$
  select coalesce((
    select array_agg(distinct item_subcategoria(i.id)) from (
      select l.item_id as id from operation_lines l where l.operation_id = p_operacion and l.item_id is not null
      union select (o.details->>'svcId')::bigint from operations o where o.id = p_operacion and o.details->>'svcId' ~ '^\d{1,18}$'
      union select (o.details->>'item_id')::bigint from operations o where o.id = p_operacion and o.details->>'item_id' ~ '^\d{1,18}$'
      -- La reserva de noche guarda su servicio en «item» (el id); en una visita «item» es un nombre y no pasa la forma.
      union select (o.details->>'item')::bigint from operations o where o.id = p_operacion and o.details->>'item' ~ '^\d{1,18}$') i), array[null]::text[])
$$;
comment on function operacion_especialidades(bigint) is 'Las especialidades de los servicios de una operación. Un nulo dentro = de alguno no se sabe.';

-- Lo que no ve el EQUIPO (Super Admin y los archivos que arma): la regla ancha, la de lib/operacion-delicada.ts, a partir del id de la operación.
create or replace function operacion_reservada_equipo(p_operacion bigint) returns boolean language sql stable as $$
  select coalesce((select coalesce(o.details->>'neutro', '') = 'true' or negocio_delicado(o.business_id) from operations o where o.id = p_operacion), true)
$$;
comment on function operacion_reservada_equipo(bigint) is 'Si el equipo no ve qué se pidió en una operación: cualquier especialidad delicada del negocio basta. Si no aparece: sí. No es lo que decide si El Compa lee (operacion_compa_lee).';

create or replace function operacion_compa_lee(p_operacion bigint) returns boolean language sql stable as $$
  select coalesce((
    select coalesce(o.details->>'neutro', '') <> 'true' and coalesce(o.details->>'rubro', '') <> 'salud'
       and b.category_id not in ('NEG-SALUD', 'NEG-FE')
       and not exists (select 1 from unnest(e.l) x (id) where x.id is not null and not subcategoria_compa_lee(x.id))
       and (negocio_compa_lee(o.business_id) or not exists (select 1 from unnest(e.l) x (id) where x.id is null))
      from operations o join businesses b on b.id = o.business_id cross join lateral (select operacion_especialidades(o.id) as l) e
     where o.id = p_operacion), false)
$$;
comment on function operacion_compa_lee(bigint) is 'Si El Compa puede leer una conversación que trata de esta operación: lo decide su servicio (la especialidad principal la mira hilo_compa_lee, que manda). Si no se sabe: no.';

-- Una solicitud (pre-estimado, presupuesto, urgencia) vista desde cada negocio que la recibe.
create or replace function solicitud_compa_lee(p_destino bigint) returns boolean language sql stable as $$
  select coalesce((
    select b.category_id not in ('NEG-SALUD', 'NEG-FE') and case when e.sub is null then negocio_compa_lee(t.business_id) else subcategoria_compa_lee(e.sub) end
      from request_targets t join service_requests r on r.id = t.request_id join businesses b on b.id = t.business_id
      cross join lateral (select case when t.item_id is not null then item_subcategoria(t.item_id) else r.subcategory_id end as sub) e
     where t.id = p_destino), false)
$$;

-- ── La conversación ──
-- ¿Hay algo entre esta persona y este negocio que El Compa no lee?
create or replace function compa_trato_reservado(p_persona uuid, p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from operations o where o.user_id = p_persona and o.business_id = p_negocio and not operacion_compa_lee(o.id))
      or exists (select 1 from request_targets t join service_requests r on r.id = t.request_id where r.user_id = p_persona and t.business_id = p_negocio and not solicitud_compa_lee(t.id))
$$;

-- ¿Sigue valiendo de dónde nace? La operación, abierta (y sin que su fecha pasara hace más de 7 días) o cerrada hace menos de 7; la ficha, 7 días. Si no se sabe cuándo se cerró: no.
create or replace function compa_origen_vale(p_desde timestamptz, p_op bigint, p_srv timestamptz) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_desde is not null and coalesce(case when p_op is null then p_srv > now() - interval '7 days' else (
    select case when o.status in ('pending', 'change_proposed', 'confirmed') then coalesce(o.scheduled_at, now())
                when o.status = 'done' then o.done_at when o.status = 'cancelled' then o.cancelled_at
                when o.status = 'declined' then o.answered_at when o.status = 'expired' then o.respond_by end > now() - interval '7 days'
      from operations o where o.id = p_op) end, false)
$$;

-- Corre como su dueño, igual que hilo_reservado (0815): solo contesta sí o no, y un hilo que no es de ese negocio es que no.
create or replace function hilo_compa_lee(p_hilo bigint, p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select t.compa_reservado_at is null and negocio_compa_principal(t.business_id)
       and (negocio_compa_lee(t.business_id) or compa_origen_vale(t.compa_origen_at, t.compa_origen_op, t.compa_origen_srv_at))
       and not compa_trato_reservado(t.user_id, t.business_id)
      from chat_threads t where t.id = p_hilo and t.business_id = p_negocio), false)
$$;
comment on function hilo_compa_lee(bigint, text) is 'Si El Compa puede leer esta conversación. Con una especialidad secundaria delicada, solo si se sabe que nace de un servicio que sí lee. Ante la duda: no.';

-- Desde cuándo se le puede mandar al modelo lo escrito en una conversación. Corre como su dueño, igual que hilo_compa_lee, y solo da una fecha; la que no existe, nunca.
create or replace function compa_hilo_desde(p_hilo bigint) returns timestamptz language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select coalesce(t.compa_origen_at, '-infinity') from chat_threads t where t.id = p_hilo), 'infinity')
$$;

-- Los mensajes de una conversación que el equipo no lee (0815): por el negocio y, además, los de un chat que quedó reservado, aunque el negocio no tenga nada delicado.
create or replace function hilo_reservado(p_hilo bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select h.compa_reservado_at is not null or conversacion_reservada(h.business_id) from chat_threads h where h.id = p_hilo), true)
$$;
revoke execute on function hilo_reservado(bigint) from public;
grant execute on function hilo_reservado(bigint) to tolatino_app;

-- Una copia de lo que El Compa habló (compa_messages, compa_handoffs): si el equipo no la lee. Lo mismo que chat_messages (hilo_reservado, 0815), y también la de un chat que quedó reservado,
-- con lo de antes. Solo contesta sí o no.
create or replace function compa_conversacion_reservada_equipo(p_conversacion bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((
    select (c.business_id is not null and conversacion_reservada(c.business_id)) or (c.operation_id is not null and operacion_reservada_equipo(c.operation_id))
        or (c.chat_thread_id is not null and coalesce((select t.compa_reservado_at is not null or conversacion_reservada(t.business_id) or compa_trato_reservado(t.user_id, t.business_id)
                                                         from chat_threads t where t.id = c.chat_thread_id), true))
      from compa_conversations c where c.id = p_conversacion), true)
$$;
comment on function compa_conversacion_reservada_equipo(bigint) is 'Si el equipo no lee el texto de una conversación de El Compa: el negocio es delicado (cualquier especialidad) o el chat quedó reservado. Si no aparece: sí.';

create or replace function compa_hilo_guarda() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if new.compa_reservado_at is null and compa_trato_reservado(new.user_id, new.business_id) then new.compa_reservado_at := now(); end if;
  elsif old.compa_reservado_at is not null then
    new.compa_reservado_at := old.compa_reservado_at;
  end if;
  if new.compa_reservado_at is null and new.operation_id is not null and (tg_op = 'INSERT' or new.operation_id is distinct from old.operation_id) then
    if not operacion_compa_lee(new.operation_id) then new.compa_reservado_at := now();
    elsif not negocio_compa_lee(new.business_id) then
      if not compa_origen_vale(new.compa_origen_at, new.compa_origen_op, new.compa_origen_srv_at) then new.compa_origen_at := now(); end if;
      new.compa_origen_op := new.operation_id; new.compa_origen_srv_at := null;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists compa_hilo_guarda on chat_threads;
create trigger compa_hilo_guarda before insert or update of operation_id, compa_reservado_at on chat_threads for each row execute function compa_hilo_guarda();

-- Al cerrar la transacción: la operación ya tiene sus líneas. Sin esperar (skip locked): una cita no se detiene por un mensaje; hilo_compa_lee ya la ve.
create or replace function compa_hilo_operacion() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare o record;
begin
  select x.id, x.user_id, x.business_id into o from operations x where x.id = case when tg_table_name = 'operations' then (to_jsonb(new)->>'id')::bigint else (to_jsonb(new)->>'operation_id')::bigint end;
  if found and not operacion_compa_lee(o.id) then
    update chat_threads set compa_reservado_at = now() where id in (
      select t.id from chat_threads t where t.user_id = o.user_id and t.business_id = o.business_id and t.compa_reservado_at is null for update skip locked);
  end if;
  return null;
end $$;
drop trigger if exists compa_hilo_operacion on operations;
create constraint trigger compa_hilo_operacion after insert or update of details, user_id, business_id on operations deferrable initially deferred for each row execute function compa_hilo_operacion();
drop trigger if exists compa_hilo_linea on operation_lines;
create constraint trigger compa_hilo_linea after insert or update of item_id on operation_lines deferrable initially deferred for each row execute function compa_hilo_operacion();

create or replace function compa_hilo_solicitud() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare p uuid;
begin
  if not solicitud_compa_lee(new.id) then
    select r.user_id into p from service_requests r where r.id = new.request_id;
    if p is not null then 
      update chat_threads set compa_reservado_at = now() where id in (
        select t.id from chat_threads t where t.user_id = p and t.business_id = new.business_id and t.compa_reservado_at is null for update skip locked);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists compa_hilo_solicitud on request_targets;
create constraint trigger compa_hilo_solicitud after insert on request_targets deferrable initially deferred for each row execute function compa_hilo_solicitud();

-- Por qué puerta abre o escribe el cliente la conversación: su operación (?op=), un servicio (?srv=), la que ya tenía (p_seguir: su lista de mensajes o un aviso) o «Escribir», sin decir de qué.
-- Esta última borra el origen. p_escribe: escribe (y entonces la puerta puede ser su origen); si no, solo la abrió.
create or replace function compa_hilo_puerta(p_hilo bigint, p_op bigint, p_servicio bigint, p_seguir boolean, p_escribe boolean) returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare h chat_threads; s text; de text; lee boolean;
begin
  perform acceso_exigir_persona((select t.user_id from chat_threads t where t.id = p_hilo), 'compa_hilo_puerta');
  select * into h from chat_threads t where t.id = p_hilo for update;
  if not found then return; end if;
  if exists (select 1 from operations o where o.id = p_op and o.user_id = h.user_id and o.business_id = h.business_id) then de := 'op'; lee := operacion_compa_lee(p_op);
  elsif exists (select 1 from items i where i.id = p_servicio and i.business_id = h.business_id) then
    de := 'srv'; s := item_subcategoria(p_servicio); lee := case when s is null then negocio_compa_lee(h.business_id) else subcategoria_compa_lee(s) end;
  end if;
  if h.compa_reservado_at is null and (lee is false or compa_trato_reservado(h.user_id, h.business_id)) then
    update chat_threads set compa_reservado_at = now() where id = p_hilo;
  elsif de is null and p_seguir is not true then
    update chat_threads set compa_origen_at = null, compa_origen_op = null, compa_origen_srv_at = null where id = p_hilo and compa_origen_at is not null;
  elsif de is not null and p_escribe and not negocio_compa_lee(h.business_id) then
    update chat_threads set compa_origen_at = case when compa_origen_vale(h.compa_origen_at, h.compa_origen_op, h.compa_origen_srv_at) then h.compa_origen_at else now() end,
           compa_origen_op = case when de = 'op' then p_op end, compa_origen_srv_at = case when de = 'srv' then now() end where id = p_hilo;
  end if;
end $$;

-- compatible: el mismo disparador; anota el momento en un caso más.
create or replace function businesses_compa_mensajes_desde() returns trigger language plpgsql as $$
begin
  if new.category_id is distinct from old.category_id
     or (old.category_id = 'NEG-PRO' and (cardinality(old.subcategory_ids) = 0 or not old.subcategory_ids <@ new.subcategory_ids) and new.subcategory_ids is distinct from old.subcategory_ids)
     or exists (select 1 from unnest(old.subcategory_ids) x (id) where x.id <> all (new.subcategory_ids) and not subcategoria_compa_lee(x.id))
     or (cardinality(old.subcategory_ids) > 0 and new.subcategory_ids[1] is distinct from old.subcategory_ids[1] and not subcategoria_compa_lee(old.subcategory_ids[1])) then
    new.compa_mensajes_desde := now();
  end if;
  return new;
end $$;

-- ── Lo que ya existe: se marca cada conversación con algo que El Compa no lee ──
update chat_threads t set compa_reservado_at = now()
 where t.compa_reservado_at is null and (compa_trato_reservado(t.user_id, t.business_id) or (t.operation_id is not null and not operacion_compa_lee(t.operation_id)));

revoke execute on function compa_trato_reservado(uuid, text), hilo_compa_lee(bigint, text), compa_hilo_desde(bigint), compa_hilo_guarda(), compa_hilo_operacion(), compa_hilo_solicitud(), compa_hilo_puerta(bigint, bigint, bigint, boolean, boolean), compa_origen_vale(timestamptz, bigint, timestamptz), compa_conversacion_reservada_equipo(bigint) from public;
select tolatino_privilegios();
grant execute on function hilo_compa_lee(bigint, text), compa_hilo_desde(bigint), compa_hilo_puerta(bigint, bigint, bigint, boolean, boolean), compa_conversacion_reservada_equipo(bigint) to tolatino_app;
commit;
