-- 0855 · 23 dic · C-6, pieza 7 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 12 y 13). La petición de alergia que viaja con un pedido: es un dato de salud.
--   · operation_allergies: una por pedido. Alérgenos (de los nueve de 0850), una nota corta, quién la hizo, y lo que contestó el negocio (pendiente, aceptada, ajuste, rechazada), quién
--     y cuándo. La escribe quien pide, con el pedido todavía sin aceptar; la contesta una persona del negocio que atiende pedidos; un ajuste lo cierra quien pidió. Cada paso, una vez.
--   · La ven (RLS forzada, política «alergia»): quien pidió, el negocio de ese pedido y el equipo SOLO con un caso de Soporte abierto de ese pedido. Quien lo reparte, nunca. Qué
--     empleado puede (dueño, «todo el panel» o «Hoy y pedidos») lo decide lib/alergia-pedido.ts al leer, y la base otra vez al contestar.
--   · Retención: retener_alergia_dias (30, como la nota privada de una cita, sp_notas_purga_dias) después de cerrarse el pedido se borran los alérgenos y la nota; queda que hubo
--     petición y qué se contestó. Con un caso abierto de ese pedido, espera a que se cierre. Cuenta borrada: lo mismo, sin esperar los días (con el pedido vivo espera a que termine: la
--     cocina lo está haciendo). El mapa de datos (packages/db/mapa-de-datos.json) la pone en exportar, purgar y fusionar.
--   · menu_settings.alergias: el negocio puede no atenderlas. De fábrica SÍ: así una petición siempre la lee una persona antes de aceptar. Al revés, quien no lo ha tocado diría «no las
--     atendemos» y la alergia acabaría en la nota del plato, que «aceptar solo» acepta sin que nadie la lea.
-- Nada de esto se copia a operations, avisos, registros, auditoría ni mensajes. Los errores de aquí no llevan lo que escribió la persona (por eso el disparador revisa antes que los check,
-- cuyo detalle trae la fila entera).
-- compatible: tabla, funciones, columna con valor de fábrica y clave nuevas; la app anterior no las usa.
-- Vuelta atrás: apagar el interruptor (menu_completo); la tabla y la columna pueden quedarse. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function alergenos_ok(a text[]) returns boolean language sql immutable parallel safe as $$
  select a is null or (cardinality(a) between 1 and 9 and a <@ array['leche', 'huevo', 'pescado', 'mariscos', 'nueces', 'mani', 'trigo', 'soya', 'sesamo']
    and cardinality(a) = (select count(distinct x) from unnest(a) x)) $$;

create table if not exists operation_allergies (
  operation_id bigint primary key references operations (id),
  city_id      text not null references cities (id),
  user_id      uuid not null references users (id),             -- quien la hizo (la persona del pedido)
  alergenos    text[] constraint operation_allergies_alergenos check (alergenos_ok(alergenos)),
  nota         text constraint operation_allergies_nota check (char_length(nota) between 1 and 200),
  respuesta    text not null default 'pendiente' check (respuesta in ('pendiente', 'aceptada', 'ajuste', 'rechazada')),
  ajuste       text constraint operation_allergies_ajuste check (char_length(ajuste) between 1 and 200), -- lo que propone el negocio; también puede nombrar la alergia: se borra con lo demás
  answered_by  uuid references users (id),                      -- quien dio la última respuesta (del negocio; un ajuste lo cierra quien pidió)
  answered_at  timestamptz,
  created_at   timestamptz not null default now(),
  purged_at    timestamptz,
  constraint operation_allergies_contenido check ((purged_at is null) = (num_nonnulls(alergenos, nota) > 0) and (purged_at is null or ajuste is null)),
  constraint operation_allergies_contestada check ((respuesta = 'pendiente') = (answered_at is null) and (answered_at is null) = (answered_by is null))
);
create index if not exists operation_allergies_persona_idx on operation_allergies (user_id);
create index if not exists operation_allergies_por_borrar_idx on operation_allergies (created_at) where purged_at is null;

alter table menu_settings add column if not exists alergias boolean not null default true;

-- ¿Esta persona atiende pedidos en este negocio? Lo mismo que accesoPanel(negocio, 'ord') en la app: miembro activo, con su panel, dueño o con «todo el panel» o «Hoy y pedidos».
create or replace function atiende_pedidos(p_negocio text, p_persona uuid) returns boolean language sql stable as $$
  select exists (select 1 from business_members m where m.business_id = p_negocio and m.user_id = p_persona and m.status = 'active' and m.panel_off_at is null
                   and (m.kind = 'owner' or m.panel_access && array['all', 'ord']::text[])) $$;

create or replace function operation_allergies_antes() returns trigger language plpgsql as $$
declare o record;
begin
  if tg_op = 'UPDATE' then
    -- Vaciar (retención o cuenta borrada): solo quita el contenido, nunca lo cambia.
    if new.alergenos is null and new.nota is null and new.ajuste is null and new.purged_at is not null
       and (to_jsonb(new) - 'alergenos' - 'nota' - 'ajuste' - 'purged_at') = (to_jsonb(old) - 'alergenos' - 'nota' - 'ajuste' - 'purged_at')
       and (coalesce(current_setting('tl.purga', true), '') = 'si' or coalesce(current_setting('tl.retencion', true), '') = 'alergias') then
      return new;
    end if;
    -- Dos cuentas de la misma persona que se unen.
    if (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') and fusion_en_curso(old.user_id, new.user_id) then return new; end if;
    if (to_jsonb(new) - 'respuesta' - 'ajuste' - 'answered_by' - 'answered_at') <> (to_jsonb(old) - 'respuesta' - 'ajuste' - 'answered_by' - 'answered_at')
       or new.ajuste is distinct from old.ajuste and not (old.respuesta = 'pendiente' and new.respuesta = 'ajuste') then
      raise exception 'alergia: la petición no se edita' using hint = 'alergia_fija';
    end if;
  end if;
  select x.user_id, x.city_id, x.business_id, x.kind, x.status, (x.respond_by is null or x.respond_by > clock_timestamp()) as a_tiempo into o from operations x where x.id = new.operation_id;
  if tg_op = 'INSERT' then
    -- La escribe quien pide, con el pedido todavía sin aceptar: con una petición, «aceptar solo» no acepta.
    if o.kind is distinct from 'order' or o.user_id is distinct from (select acceso_usuario()) then raise exception 'alergia: la petición es de quien hace el pedido' using hint = 'alergia_ajena'; end if;
    if o.status is distinct from 'pending' then raise exception 'alergia: un pedido con petición no nace aceptado' using hint = 'alergia_aceptado'; end if;
    if not coalesce((select s.alergias from menu_settings s where s.business_id = o.business_id), true) then raise exception 'alergia: el negocio no atiende peticiones' using hint = 'alergia_no_atiende'; end if;
    if not alergenos_ok(new.alergenos) or num_nonnulls(new.alergenos, new.nota) = 0 or char_length(new.nota) not between 1 and 200 then raise exception 'alergia: la petición no tiene su forma' using hint = 'alergia_forma'; end if;
    new.user_id := o.user_id; new.city_id := o.city_id; new.created_at := now();
    new.respuesta := 'pendiente'; new.ajuste := null; new.answered_by := null; new.answered_at := null; new.purged_at := null;
    return new;
  end if;
  if o.status not in ('pending', 'change_proposed') or not o.a_tiempo then raise exception 'alergia: el pedido ya no espera respuesta' using hint = 'alergia_tarde'; end if;
  if new.respuesta = 'ajuste' and coalesce(char_length(new.ajuste) not between 1 and 200, true) then raise exception 'alergia: el ajuste se dice por escrito' using hint = 'alergia_forma'; end if;
  if old.respuesta = 'pendiente' and new.respuesta in ('aceptada', 'ajuste', 'rechazada') then
    if o.business_id is distinct from (select acceso_negocio()) or not coalesce(atiende_pedidos(o.business_id, new.answered_by), false) then raise exception 'alergia: contesta quien atiende pedidos en ese negocio' using hint = 'alergia_permiso'; end if;
  elsif old.respuesta = 'ajuste' and new.respuesta in ('aceptada', 'rechazada') then
    if o.user_id is distinct from (select acceso_usuario()) or new.answered_by is distinct from o.user_id then raise exception 'alergia: el ajuste lo aprueba quien hizo el pedido' using hint = 'alergia_permiso'; end if;
  else
    raise exception 'alergia: ya se contestó' using hint = 'alergia_contestada';
  end if;
  new.answered_at := now();
  return new;
end $$;
drop trigger if exists operation_allergies_antes on operation_allergies;
create trigger operation_allergies_antes before insert or update on operation_allergies for each row execute function operation_allergies_antes();

create or replace function operation_allergies_no_borra() returns trigger language plpgsql as $$ begin raise exception 'alergia: nada se borra (se vacía)'; end $$;
drop trigger if exists operation_allergies_no_borra on operation_allergies;
create trigger operation_allergies_no_borra before delete on operation_allergies for each row execute function operation_allergies_no_borra();
-- Cuenta borrada con el pedido vivo: la purga espera a que termine y el barrido la repite (0556).
drop trigger if exists operation_allergies_purga_vivo on operation_allergies;
create trigger operation_allergies_purga_vivo before update on operation_allergies for each row when (current_setting('tl.purga', true) = 'si') execute function purga_espera_vivo('operation_id');

-- ── Quién la ve ──
alter table operation_allergies enable row level security;
alter table operation_allergies force row level security;
drop policy if exists acceso on operation_allergies;
create policy acceso on operation_allergies to tolatino_app
  using (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from operations o where o.id = operation_allergies.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false))) or (coalesce((select acceso_texto()) like 'equipo:%', false) and exists (select 1 from support_cases c where c.operation_id = operation_allergies.operation_id and c.status in ('new', 'in_progress', 'waiting', 'reopened'))))
  with check (coalesce((select acceso_texto()) like 'sistema:%', false) or exists (select 1 from operations o where o.id = operation_allergies.operation_id and (coalesce(o.user_id = (select acceso_usuario()), false) or coalesce(o.business_id = (select acceso_negocio()), false))) or (coalesce((select acceso_texto()) like 'equipo:%', false) and exists (select 1 from support_cases c where c.operation_id = operation_allergies.operation_id and c.status in ('new', 'in_progress', 'waiting', 'reopened'))));

-- ¿Este pedido necesita que una persona lo conteste? Solo sí o no, sin decir qué. Corre como su dueño: con la RLS, quien preguntara sin declarar quién pide recibiría «no» y el pedido se
-- aceptaría solo.
create or replace function alergia_pide_persona(p_op bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from operation_allergies a where a.operation_id = p_op and a.respuesta <> 'aceptada') $$;
revoke execute on function alergia_pide_persona(bigint) from public;
grant execute on function alergia_pide_persona(bigint) to tolatino_app;

-- A quién espera la petición de un pedido: 'negocio', 'cliente' (hay un ajuste por aprobar) o null (no hay, o ya se contestó). Tampoco dice la alergia: la usa la lista de Hoy.
create or replace function alergia_espera(p_op bigint) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select case a.respuesta when 'pendiente' then 'negocio' when 'ajuste' then 'cliente' end from operation_allergies a where a.operation_id = p_op $$;
revoke execute on function alergia_espera(bigint) from public;
grant execute on function alergia_espera(bigint) to tolatino_app;

-- La última barrera: un pedido con la petición sin aceptar no pasa a confirmado por ningún camino (ni «aceptar solo», ni uno nuevo que no la conozca).
create or replace function operations_alergia_confirma() returns trigger language plpgsql as $$
begin
  if alergia_pide_persona(new.id) then raise exception 'alergia: el pedido tiene una petición sin aceptar' using hint = 'alergia_sin_contestar'; end if;
  return new;
end $$;
drop trigger if exists operations_alergia_confirma on operations;
create trigger operations_alergia_confirma before update of status on operations for each row
  when (new.kind = 'order' and new.status = 'confirmed' and old.status is distinct from 'confirmed') execute function operations_alergia_confirma();

-- El aviso al cliente cuando el negocio propone un cambio: no dice de qué (se lee en el pedido, con su sesión).
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body)
  select 'ord_cambio', t.grp, t.pref, t.sms, t.sms_mode, t.push, t.push_private, t.app, t.biz_pref, '{"es":"{negocio} te propone un cambio","en":"{negocio} suggests a change"}',
    '{"es":"Mira el cambio en tu pedido #{num} y decide antes de las {hora}. Todavía no se te cobra.","en":"See the change on your order #{num} and decide before {hora}. You are not charged yet."}' from notif_templates t where t.key = 'ord_ok'
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('biz_cambio_ok', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Aprobaron tu cambio","en":"Your change was approved"}',
    '{"es":"El cliente aprobó el cambio del pedido #{num}: ya está aceptado. Prepáralo.","en":"The client approved the change on order #{num}: it is accepted. Prepare it."}')
on conflict (key) do nothing;

-- ── Retención ──
insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('retener_alergia_dias', 7, 90, 30, '{"es":"días","en":"days"}', 'retencion', '{"es":"Petición de alergia de un pedido","en":"Allergy request on an order"}',
    '{"es":"Días después de cerrarse el pedido; los alérgenos y la nota se borran y queda que hubo una petición y qué se contestó. Con un caso de Soporte abierto de ese pedido, espera a que se cierre.","en":"Days after the order closes; the allergens and the note are deleted and the record that there was a request, and the answer, stays. With an open Support case on that order, it waits until the case closes."}', 913)
on conflict (key) do nothing;

create or replace function alergias_retener(lim integer default 1000) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  perform acceso_exigir_sistema('alergias_retener');
  perform set_config('tl.retencion', 'alergias', true);
  with v as (select a.operation_id from operation_allergies a join operations o on o.id = a.operation_id
              where a.purged_at is null and a.created_at < now() - make_interval(days => cfg_int('retener_alergia_dias'))
                and case when o.status in ('pending', 'change_proposed', 'confirmed') then not operacion_en_curso(o.id)
                         else coalesce(o.done_at, o.cancelled_at, o.answered_at, o.respond_by, o.sent_at, a.created_at) < now() - make_interval(days => cfg_int('retener_alergia_dias')) end
                and not exists (select 1 from support_cases c where c.operation_id = a.operation_id and c.status in ('new', 'in_progress', 'waiting', 'reopened'))
              order by a.created_at limit lim for update of a skip locked),
  u as (update operation_allergies a set alergenos = null, nota = null, ajuste = null, purged_at = now() from v where a.operation_id = v.operation_id returning 1)
  select count(*) into n from u;
  perform set_config('tl.retencion', '', true);
  return n;
end $$;
revoke execute on function alergias_retener(integer) from public;
grant execute on function alergias_retener(integer) to tolatino_app;

select tolatino_privilegios();
commit;
