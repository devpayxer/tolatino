-- 1502 · 30 dic 2026 · C-7a (docs/diseno/plan/comida-parte-4.md, reglas O1, O2 y R1). Un pedido para otra persona, y repetir un pedido en un toque.
--   · operation_recibe: una fila por pedido con quién lo recibe: nombre, teléfono y una nota corta. Son datos de alguien que no tiene cuenta: los escribe quien pide, con su pedido recién hecho, y no se editan.
--     La ven quien pidió, el negocio de ese pedido, el equipo y el sistema; el repartidor que lo lleva, solo por recibe_de_reparto mientras lo está llevando. No se le manda nada a esa persona.
--   · Retención: retener_recibe_dias (30) después de cerrarse el pedido se borran nombre, teléfono y nota; queda que fue para otra persona. Con un caso abierto, espera. Cuenta borrada: igual, sin esperar.
--   · Con alcohol no se puede: se entrega a quien pidió, con su identificación.
-- compatible: tabla, funciones, número e interruptores nuevos; la app anterior no los usa.
-- Vuelta atrás: apagar los interruptores; la tabla puede quedarse. Nada se borra. Repetible.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists operation_recibe (
  operation_id bigint primary key references operations (id),
  city_id      text not null references cities (id),
  business_id  text not null references businesses (id),
  user_id      uuid not null references users (id),   -- quien pidió y pagó
  nombre       text constraint operation_recibe_nombre check (char_length(nombre) between 2 and 60),
  telefono     text constraint operation_recibe_telefono check (telefono ~ '^\+1[2-9]\d{9}$'),
  nota         text constraint operation_recibe_nota check (char_length(nota) between 1 and 120),
  created_at   timestamptz not null default now(),
  purged_at    timestamptz,
  constraint operation_recibe_contenido check ((purged_at is null) = (nombre is not null) and (purged_at is null or num_nonnulls(telefono, nota) = 0))
);
create index if not exists operation_recibe_persona_idx on operation_recibe (user_id);
create index if not exists operation_recibe_negocio_idx on operation_recibe (business_id);
create index if not exists operation_recibe_ciudad_idx on operation_recibe (city_id);
create index if not exists operation_recibe_por_borrar_idx on operation_recibe (created_at) where purged_at is null;

create or replace function operation_recibe_antes() returns trigger language plpgsql as $$
declare o record;
begin
  if tg_op = 'UPDATE' then
    if new.nombre is null and new.telefono is null and new.nota is null and new.purged_at is not null
       and (to_jsonb(new) - 'nombre' - 'telefono' - 'nota' - 'purged_at') = (to_jsonb(old) - 'nombre' - 'telefono' - 'nota' - 'purged_at')
       and (coalesce(current_setting('tl.purga', true), '') = 'si' or coalesce(current_setting('tl.retencion', true), '') = 'recibe') then return new; end if;
    if (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') and fusion_en_curso(old.user_id, new.user_id) then return new; end if;
    raise exception 'recibe: no se edita' using errcode = '23514', hint = 'recibe_fija';
  end if;
  select x.user_id, x.city_id, x.business_id, x.kind, x.status, x.alcohol, x.sent_at > clock_timestamp() - interval '5 minutes' as recien into o from operations x where x.id = new.operation_id;
  if o.kind is distinct from 'order' or o.user_id is distinct from (select acceso_usuario()) then raise exception 'recibe: lo dice quien hace el pedido' using errcode = '23514', hint = 'recibe_ajena'; end if;
  if o.status not in ('pending', 'confirmed') or not coalesce(o.recien, false) then raise exception 'recibe: va con el pedido, al hacerlo' using errcode = '23514', hint = 'recibe_tarde'; end if;
  if o.alcohol then raise exception 'recibe: con alcohol se entrega a quien pidió' using errcode = '23514', hint = 'recibe_alcohol'; end if;
  if not flag_en_ciudad('comida.otra_persona', o.city_id) then raise exception 'recibe: apagado en esta ciudad' using errcode = '23514', hint = 'recibe_apagado'; end if;
  new.user_id := o.user_id; new.city_id := o.city_id; new.business_id := o.business_id; new.created_at := now(); new.purged_at := null;
  return new;
end $$;
drop trigger if exists operation_recibe_antes on operation_recibe;
create trigger operation_recibe_antes before insert or update on operation_recibe for each row execute function operation_recibe_antes();
create or replace function operation_recibe_no_borra() returns trigger language plpgsql as $$ begin raise exception 'recibe: nada se borra (se vacía)'; end $$;
drop trigger if exists operation_recibe_no_borra on operation_recibe;
create trigger operation_recibe_no_borra before delete on operation_recibe for each row execute function operation_recibe_no_borra();
drop trigger if exists operation_recibe_purga_vivo on operation_recibe;
create trigger operation_recibe_purga_vivo before update on operation_recibe for each row when (current_setting('tl.purga', true) = 'si') execute function purga_espera_vivo('operation_id');

alter table operation_recibe enable row level security;
alter table operation_recibe force row level security;
drop policy if exists acceso on operation_recibe;
create policy acceso on operation_recibe to tolatino_app
  using ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false))
  with check ((select acceso_ve_todo()) or coalesce(user_id = (select acceso_usuario()), false) or coalesce(business_id = (select acceso_negocio()), false));

-- Quien lo lleva: solo él, de los pedidos que está llevando ahora. Terminado, nada.
create or replace function recibe_de_reparto(p_user uuid) returns table (operation_id bigint, nombre text, telefono text, nota text) language sql stable security definer set search_path = public, pg_temp as $$
  select r.operation_id, r.nombre, r.telefono, r.nota from operation_recibe r join operations o on o.id = r.operation_id join delivery_drivers d on d.id = o.driver_id
   where d.user_id = p_user and p_user = acceso_usuario() and d.status = 'active' and o.status = 'confirmed' and r.purged_at is null $$;
revoke execute on function recibe_de_reparto(uuid) from public;
grant execute on function recibe_de_reparto(uuid) to tolatino_app;

create or replace function recibe_retener(lim integer default 1000) returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  perform acceso_exigir_sistema('recibe_retener');
  perform set_config('tl.retencion', 'recibe', true);
  with v as (select a.operation_id from operation_recibe a join operations o on o.id = a.operation_id
              where a.purged_at is null and a.created_at < now() - make_interval(days => cfg_int('retener_recibe_dias'))
                and case when o.status in ('pending', 'change_proposed', 'confirmed') then not operacion_en_curso(o.id)
                         else coalesce(o.done_at, o.cancelled_at, o.answered_at, o.respond_by, o.sent_at, a.created_at) < now() - make_interval(days => cfg_int('retener_recibe_dias')) end
                and not exists (select 1 from support_cases c where c.operation_id = a.operation_id and c.status in ('new', 'in_progress', 'waiting', 'reopened'))
              order by a.created_at limit lim for update of a skip locked),
  u as (update operation_recibe a set nombre = null, telefono = null, nota = null, purged_at = now() from v where a.operation_id = v.operation_id returning 1)
  select count(*) into n from u;
  perform set_config('tl.retencion', '', true);
  return n;
end $$;
revoke execute on function recibe_retener(integer) from public;
grant execute on function recibe_retener(integer) to tolatino_app;

insert into config_keys (key, min, max, def, unit, section, label, help, sort) values
  ('retener_recibe_dias', 7, 90, 30, '{"es":"días","en":"days"}', 'retencion', '{"es":"Quién recibe un pedido para otra persona","en":"Who receives an order for someone else"}',
    '{"es":"Días después de cerrarse el pedido; el nombre, el teléfono y la nota se borran y queda que fue para otra persona. Con un caso de Soporte abierto de ese pedido, espera a que se cierre.","en":"Days after the order closes; the name, phone and note are deleted and the record that it was for someone else stays. With an open Support case on that order, it waits until the case is closed."}', 66)
on conflict (key) do nothing;
insert into feature_flags (key, enabled, scopable, note) values
  ('comida.otra_persona', false, true, 'C-7a · «Es para otra persona» al pedir comida: nombre, teléfono y nota de quien recibe. No se le escribe. Con alcohol o con DoorDash no aplica. Por ciudad.'),
  ('comida.repetir', false, true, 'C-7a · Repetir un pedido en un toque desde Mis pedidos, con los precios de hoy y diciendo qué cambió. Por ciudad.')
on conflict (key) do nothing;

select tolatino_privilegios();
commit;
