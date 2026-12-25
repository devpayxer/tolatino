-- 1370 · 24 dic · Seguridad · S-129 · La puerta mira la cuenta de quien la abre.
--   · cuenta_entra(): la misma regla que la sesión de la app (lib/cuenta.ts yo): activa o silenciada, con lo vencido ya levantado.
--   · puerta_puede (abrir, escanear, leer, el paquete) y puerta_sesion_cola (subir lo escaneado sin señal) preguntan por ella, para porteros y equipo.
--   · Al cambiar el estado de una cuenta, las pantallas de sus puertas se enteran en el momento.
-- Vuelta atrás: volver a las dos funciones de 1248; cuenta_entra y el aviso pueden quedarse. Repetible.
-- compatible: con la cuenta activa o silenciada todo decide igual que antes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create or replace function cuenta_entra(p_user uuid) returns boolean language sql stable parallel safe as $$
  select exists (select 1 from users u where u.id = p_user and cuenta_estado(u.status, u.status_until) in ('active', 'muted'));
$$;

create or replace function puerta_puede(fid bigint, uid uuid, staff bigint) returns boolean language sql stable as $$
  select exists (
    select 1 from event_dates d join events e on e.id = d.event_id
     where d.id = fid and cuenta_entra(uid) and puerta_sigue(d.id) and e.status in ('live', 'paused', 'done', 'cancelled') and d.status in ('scheduled', 'done')
       and now() between d.doors_at - make_interval(hours => cfg_int('puerta_ventana_h')) and d.ends_at + make_interval(hours => cfg_int('puerta_ventana_h'))
       and case when staff is not null then exists (select 1 from door_staff f where f.id = staff and f.user_id = uid and f.status = 'active' and f.business_id = e.business_id
                                                     and (f.scope = 'all' or e.id = any(f.event_ids)) and now() < portero_hasta(f.owner_change_at, d.id))
                else equipo_hoy_puede(e.business_id, uid, '{evt}') end)
$$;

create or replace function puerta_sesion_cola(p_session bigint, p_user uuid) returns door_sessions language plpgsql as $$
declare s door_sessions; d event_dates;
begin
  select * into s from door_sessions where id = p_session;
  if not found or s.user_id <> p_user then raise exception 'puerta_cerrada: esa puerta no es tuya'; end if;
  if not cuenta_entra(p_user) then raise exception 'puerta_cuenta: esa cuenta no puede entrar ahora'; end if;
  if s.ended_by in ('removed', 'revoked') then raise exception 'puerta_revocada: este teléfono ya no puede subir escaneos de esa puerta'; end if;
  select * into d from event_dates where id = s.event_date_id;
  if now() > d.ends_at + make_interval(hours => cfg_int('puerta_paquete_h')) then raise exception 'puerta_vencida: ya pasó el plazo para subir escaneos de esa fecha'; end if;
  if s.door_staff_id is not null and not exists (select 1 from door_staff f where f.id = s.door_staff_id and f.user_id = p_user and f.status = 'active' and (portero_hasta(f.owner_change_at, s.event_date_id) is not null or d.ends_at <= f.owner_change_at)) then
    raise exception 'puerta_revocada: ya no eres portero de ese negocio';
  end if;
  if s.member_user_id is not null and not equipo_hoy_puede(s.business_id, p_user, '{evt}') then
    raise exception 'puerta_revocada: ya no manejas los eventos de ese negocio';
  end if;
  -- Abierta pero ya fuera de la ventana (el barrido todavía no la cerró): igual que cerrada por el sistema, sube hasta que venza.
  return s;
end $$;

create or replace function users_puerta_cuenta() returns trigger language plpgsql as $$
begin
  perform pg_notify('puerta', x.f) from (select distinct s.event_date_id::text as f from door_sessions s where s.user_id = new.id and (s.ended_at is null or s.ended_at > now() - interval '1 day')) x;
  return null;
end $$;
drop trigger if exists users_puerta_cuenta on users;
create trigger users_puerta_cuenta after update of status on users for each row when (old.status is distinct from new.status) execute function users_puerta_cuenta();
select tolatino_privilegios();
commit;
