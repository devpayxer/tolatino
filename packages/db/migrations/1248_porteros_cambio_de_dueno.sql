-- 1248 · Puerta · KG (docs/diseno/plan/carril-equipo.md, E-2 regla 9) · Cuando un negocio cambia de dueño, sus porteros se cierran y el dueño nuevo decide quién vuelve.
-- Un disparador sobre businesses.owner_user_id, como 1246: vale para la transferencia, el reclamo aprobado, la unión y lo que venga.
--   · las invitaciones sin aceptar se cancelan (primero: la que se acepte en ese instante cae en el paso siguiente);
--   · quien ya era portero queda con owner_change_at: no abre ninguna puerta hasta que el dueño nuevo se la devuelva (y ahí se vacía);
--   · la excepción es el evento en curso, o el que empieza en las 12 horas siguientes al cambio: lo termina (portero_hasta). El que se crea después ya es del dueño nuevo. Un evento de varios días es uno solo.
-- El dueño nuevo puede quitar a cualquiera en el momento, como siempre. El aviso a cada portero sale del barrido (lib/equipo-cambio-dueno.ts).
-- compatible: solo agrega una columna que puede ir vacía, dos funciones, un disparador y tres plantillas; puerta_puede y puerta_sesion_cola conservan su forma y con la columna vacía deciden igual que antes.
begin;
set local lock_timeout = '5s';
alter table door_staff add column if not exists owner_change_at timestamptz;
comment on column door_staff.owner_change_at is 'Cuándo cambió el dueño del negocio (1248). Con fecha, el portero solo termina el evento en curso o el que empezaba en las 12 h siguientes; vacía = sin límite.';

-- Hasta cuándo escanea en esa fecha un portero: 'infinity' si el negocio no cambió de dueño (o el nuevo ya se la devolvió); null si esa fecha ya no le toca.
create or replace function portero_hasta(p_cambio timestamptz, p_fecha bigint) returns timestamptz language sql stable as $$
  select case when p_cambio is null then 'infinity'::timestamptz
              else (select case when min(e.created_at) <= p_cambio and min(x.starts_at) <= p_cambio + interval '12 hours' and max(x.ends_at) > p_cambio then max(x.ends_at) end
                      from event_dates d join events e on e.id = d.event_id
                      join event_dates x on x.event_id = d.event_id and (x.id = d.id or (e.kind = 'span' and x.status in ('scheduled', 'done')))
                     where d.id = p_fecha) end
$$;

create or replace function puerta_puede(fid bigint, uid uuid, staff bigint) returns boolean language sql stable as $$
  select exists (
    select 1 from event_dates d join events e on e.id = d.event_id
     where d.id = fid and puerta_sigue(d.id) and e.status in ('live', 'paused', 'done') and d.status in ('scheduled', 'done')
       and now() between d.doors_at - make_interval(hours => cfg_int('puerta_ventana_h')) and d.ends_at + make_interval(hours => cfg_int('puerta_ventana_h'))
       and case when staff is not null then exists (select 1 from door_staff f where f.id = staff and f.user_id = uid and f.status = 'active' and f.business_id = e.business_id
                                                     and (f.scope = 'all' or e.id = any(f.event_ids)) and now() < portero_hasta(f.owner_change_at, d.id))
                else exists (select 1 from business_members m where m.business_id = e.business_id and m.user_id = uid and m.status = 'active'
                                                               and (m.kind = 'owner' or m.panel_access && array['all', 'evt']::text[])) end)
$$;

create or replace function puerta_sesion_cola(p_session bigint, p_user uuid) returns door_sessions language plpgsql as $$
declare s door_sessions; d event_dates;
begin
  select * into s from door_sessions where id = p_session;
  if not found or s.user_id <> p_user then raise exception 'puerta_cerrada: esa puerta no es tuya'; end if;
  if s.ended_by in ('removed', 'revoked') then raise exception 'puerta_revocada: este teléfono ya no puede subir escaneos de esa puerta'; end if;
  select * into d from event_dates where id = s.event_date_id;
  if now() > d.ends_at + make_interval(hours => cfg_int('puerta_paquete_h')) then raise exception 'puerta_vencida: ya pasó el plazo para subir escaneos de esa fecha'; end if;
  if s.door_staff_id is not null and not exists (select 1 from door_staff f where f.id = s.door_staff_id and f.user_id = p_user and f.status = 'active' and (portero_hasta(f.owner_change_at, s.event_date_id) is not null or d.ends_at <= f.owner_change_at)) then
    raise exception 'puerta_revocada: ya no eres portero de ese negocio';
  end if;
  if s.member_user_id is not null and not exists (select 1 from business_members m where m.business_id = s.business_id and m.user_id = p_user and m.status = 'active'
                                                     and (m.kind = 'owner' or m.panel_access && array['all', 'evt']::text[])) then
    raise exception 'puerta_revocada: ya no manejas los eventos de ese negocio';
  end if;
  -- Abierta pero ya fuera de la ventana (el barrido todavía no la cerró): igual que cerrada por el sistema, sube hasta que venza.
  return s;
end $$;

create or replace function puerta_cambio_de_dueno() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update door_staff set status = 'removed', removed_at = now(), removed_reason = 'cambio de dueño', invite_code = null where business_id = new.id and status = 'invited';
  with q as (update door_staff set owner_change_at = now() where business_id = new.id and status = 'active' and owner_change_at is null returning id)
  insert into audit_entries (actor_kind, action, target_kind, target_id, city_id, after, meta)
    select 'system', 'puerta.cerrar', 'business', new.id, new.city_id, jsonb_build_object('portero', q.id::text), jsonb_build_object('causa', 'cambio_de_dueno') from q;
  -- Las puertas abiertas que no son de esa noche se cierran en el acto.
  -- La de un evento que ya había terminado se cierra como la cierra el barrido: lo que se escaneó sin señal con el dueño de antes todavía sube.
  update door_sessions s set ended_at = now(), ended_by = case when d.ends_at <= now() then 'system' else 'removed' end from door_staff f, event_dates d
   where d.id = s.event_date_id and f.id = s.door_staff_id and f.business_id = new.id and f.owner_change_at is not null and s.ended_at is null and portero_hasta(f.owner_change_at, s.event_date_id) is null;
  return null;
end $$;
revoke execute on function puerta_cambio_de_dueno() from public;

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('puerta_dueno_nuevo', 'tx', null, false, 'nunca', true, false, 'checkin', '{"es": "{negocio} cambió de dueño", "en": "{negocio} has a new owner"}', '{"es": "Por ahora no escaneas en su puerta. Si el dueño nuevo quiere que sigas, te avisamos.", "en": "For now you do not scan at their door. If the new owner wants you to continue, we will let you know."}'),
  ('puerta_dueno_nuevo_hoy', 'tx', null, false, 'nunca', true, false, 'checkin', '{"es": "{negocio} cambió de dueño", "en": "{negocio} has a new owner"}', '{"es": "Sigues en la puerta de {evento} hasta que termine. Después, el dueño nuevo decide si sigues.", "en": "You stay on the door for {evento} until it ends. After that, the new owner decides if you continue."}'),
  ('puerta_devuelta', 'tx', null, false, 'nunca', true, false, 'checkin', '{"es": "Vuelves a la puerta", "en": "You are back on the door"}', '{"es": "{negocio} quiere que sigas escaneando en su puerta, como antes.", "en": "{negocio} wants you to keep scanning at their door, same as before."}')
  on conflict (key) do nothing;
drop trigger if exists businesses_puerta_cambio_de_dueno on businesses;
create trigger businesses_puerta_cambio_de_dueno after update of owner_user_id on businesses for each row
  when (new.owner_user_id is not null and new.owner_user_id is distinct from old.owner_user_id) execute function puerta_cambio_de_dueno();
select tolatino_privilegios();
commit;
