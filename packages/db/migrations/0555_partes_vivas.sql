-- 0555 · 22 dic (decisión DE, «lo vivo», pieza 1a) · Quién puede empezar algo nuevo. Una sola regla, en la base:
--   · negocio_recibe(b): publicado y con un dueño que sigue. Un negocio sin reclamar conserva lo que ya podía hacer. Sin negocio (Mandao), sí.
--   · persona_recibe(u): su cuenta no está en borrado.
--   · operations_partes: al nacer una operación y al aceptarla por primera vez (old.confirmed_at nulo) exige a las dos partes: 'parte_fuera:negocio' o
--     'parte_fuera:persona' (lib/partes-vivas.ts las traduce). Lo ya aceptado avanza, cambia de hora, se entrega, se cancela y se devuelve sin pasar por aquí.
--   · Tres excepciones, comprobadas con los datos de la base y no con lo que diga quien pide: la visita que un plan del Hogar ya pagó, la reposición sin costo
--     de un pedido, y lo que el negocio hace a nombre de su propia gente (su envío, su cortesía), que mira al negocio y no a la persona.
--   · puerta_sigue(fecha): la puerta de una fecha con entradas dadas abre aunque el negocio ya no esté publicado.
-- Interruptor operaciones.partes_vivas, apagado de fábrica: se enciende cuando todas las pantallas traducen la respuesta. Gobierna SOLO el disparador (lo que nace
--   o se acepta en operations). Lo que pregunta la app (lib/partes-vivas.ts: un cobro más a favor de quien se fue, empezar algo fuera de operations) rige siempre,
--   encendido o apagado.
-- Sin candado sobre businesses ni users: si aceptar y suspender coinciden, vale cualquiera de los dos órdenes.
-- compatible: con el interruptor apagado la app anterior no nota nada. Apagarlo no deshace ni detiene lo que hace la app nueva (un Pro que pasó a Free, un plan en
--   pausa, una renta sin recoger cancelada): eso solo cambia al volver a la versión anterior. Vuelta atrás: PRIMERO apagar operaciones.partes_vivas en Sistema › Interruptores y
--   después volver. puerta_puede solo abre más. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into feature_flags (key, enabled, scopable, note) values
  ('operaciones.partes_vivas', false, false, 'Decisión DE · Un negocio que ya no está publicado o se quedó sin dueño, y una cuenta en borrado, no empiezan ni aceptan operaciones nuevas. Lo ya aceptado sigue. Este interruptor gobierna solo eso: dejar de cobrar a favor de quien se fue (cuotas, planes, Pro, patrocinios) rige siempre, también apagado. Apagarlo antes de volver a una versión anterior.')
on conflict (key) do nothing;

create or replace function persona_recibe(p_user uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select not exists (select 1 from users u where u.id = p_user and (u.delete_at is not null or u.status in ('deleted_pending', 'deleted'))) $$;

-- Perdió a su dueño por un borrado: tenía uno (activo hoy, o quitado desde que pidió el borrado) y ninguno sigue.
-- Un negocio que se fue: el equipo lo suspendió o lo cerró, o perdió a su único dueño por un borrado. Una página en borrador, oculta o cerrada por un tiempo no
-- se fue: no recibe nada nuevo (negocio_recibe), pero lo que ya está en curso sigue cobrando (cuotas, planes, estimados, su Pro, su patrocinio).
create or replace function negocio_se_fue(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from businesses b where b.id = p_negocio
       and (b.status in ('suspended', 'closed', 'merged')
         or (not exists (select 1 from business_members m where m.business_id = b.id and m.kind = 'owner' and m.status = 'active' and m.user_id is not null and persona_recibe(m.user_id))
             and exists (select 1 from business_members m join users u on u.id = m.user_id
                          where m.business_id = b.id and m.kind = 'owner' and not persona_recibe(u.id)
                            and (m.status = 'active' or m.status = 'removed' and m.removed_at >= u.delete_at - interval '30 days'))))) $$;
create or replace function negocio_recibe(p_negocio text) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_negocio is null or exists (select 1 from businesses b where b.id = p_negocio and b.status = 'active') and not negocio_se_fue(p_negocio) $$;

create or replace function puerta_sigue(p_fecha bigint) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from event_dates d join events e on e.id = d.event_id join businesses b on b.id = e.business_id
     where d.id = p_fecha and (b.status = 'active' or b.status not in ('draft', 'merged')
       and (exists (select 1 from tickets t where t.event_id = e.id and t.status in ('valid', 'used')
                       and (t.event_date_id = d.id or (e.kind = 'span' and d.day_index = any (t.valid_days))))
         or exists (select 1 from rsvps v where v.event_date_id = d.id and v.status in ('going', 'attended'))))) $$;

create or replace function operations_partes() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  det jsonb := coalesce(new.details, '{}'::jsonb);
  de_su_gente boolean := new.kind = 'shipment' or (new.kind = 'tickets' and det->>'comp' = 'true' and new.total_cents = 0 and new.pay_mode = 'none');
begin
  if not coalesce((select f.enabled from feature_flags f where f.key = 'operaciones.partes_vivas'), false) then return new; end if;
  if tg_op = 'INSERT' and new.total_cents = 0 then
    -- La visita que el plan ya pagó: del mismo plan, negocio y persona, y antes de su próximo cobro.
    if new.kind = 'appointment' and exists (
      select 1 from operations p join plan_subscriptions s on s.operation_id = p.id join cities c on c.id = s.city_id
       where p.number = det->>'plan' and p.kind = 'plan' and p.business_id = new.business_id and p.user_id = new.user_id
         and s.charges_ok > 0 and (new.scheduled_at at time zone c.timezone)::date < s.next_charge_on) then return new; end if;
    -- La reposición sin costo de un pedido suyo en ese negocio.
    if new.kind = 'order' and new.pay_mode = 'none' and exists (
      select 1 from operations o where o.number = det->>'repone' and o.kind = 'order' and o.business_id = new.business_id and o.user_id = new.user_id
         and o.confirmed_at is not null) then return new; end if;
  end if;
  if not negocio_recibe(new.business_id) then raise exception 'parte_fuera:negocio' using hint = 'parte_fuera'; end if;
  if not de_su_gente and not persona_recibe(new.user_id) then raise exception 'parte_fuera:persona' using hint = 'parte_fuera'; end if;
  return new;
end $$;
drop trigger if exists operations_partes on operations;
drop trigger if exists operations_partes_acepta on operations;
create trigger operations_partes before insert on operations for each row execute function operations_partes();
create trigger operations_partes_acepta before update of status, confirmed_at on operations for each row
  when (old.confirmed_at is null and old.status <> 'confirmed' and (new.status = 'confirmed' or new.confirmed_at is not null)) execute function operations_partes();

-- La misma puerta de la 0112; cambia «negocio activo» por puerta_sigue.
create or replace function puerta_puede(fid bigint, uid uuid, staff bigint) returns boolean language sql stable as $$
  select exists (
    select 1 from event_dates d join events e on e.id = d.event_id
     where d.id = fid and puerta_sigue(d.id) and e.status in ('live', 'paused', 'done') and d.status in ('scheduled', 'done')
       and now() between d.doors_at - make_interval(hours => cfg_int('puerta_ventana_h')) and d.ends_at + make_interval(hours => cfg_int('puerta_ventana_h'))
       and case when staff is not null then exists (select 1 from door_staff f where f.id = staff and f.user_id = uid and f.status = 'active' and f.business_id = e.business_id
                                                     and (f.scope = 'all' or e.id = any(f.event_ids)))
                else exists (select 1 from business_members m where m.business_id = e.business_id and m.user_id = uid and m.status = 'active'
                                                               and (m.kind = 'owner' or m.panel_access && array['all', 'evt']::text[])) end)
$$;

revoke execute on function persona_recibe(uuid), negocio_se_fue(text), negocio_recibe(text), puerta_sigue(bigint), operations_partes() from public;
grant execute on function persona_recibe(uuid), negocio_se_fue(text), negocio_recibe(text), puerta_sigue(bigint) to tolatino_app;
select tolatino_privilegios();
commit;
