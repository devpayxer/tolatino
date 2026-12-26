-- 1369 · 24 dic · Seguridad · S-67 · Un teléfono revocado en la puerta no vuelve a abrirla hasta que el negocio (o el Super Admin) lo permita.
--   · door_revoked_devices: cada teléfono revocado de un negocio, con quién y por qué. Nace sola al revocar una puerta (door_sessions.ended_by = 'revoked'). Se levanta; nunca se borra.
--   · door_device_requests: un aparato de esa persona que pide abrir mientras tenga un teléfono revocado. Lo decide el negocio, el dueño con su llave de acceso o el Super Admin.
--   · puerta_aparato(): la única regla, y la mira cada petición: 'ok', 'revocado' (ese teléfono, con cualquier cuenta) o 'espera' (otro aparato de esa persona que podría ser el mismo).
--     No espera el que esa persona ya usaba antes de abrir la puerta revocada y es claramente otro aparato: la marca del navegador y la de la app del mismo teléfono son distintas.
--   · La llave de acceso confirma una cosa más: 'door_device'.
-- Vuelta atrás: la app anterior no conoce las tablas y pueden quedarse. Repetible.
-- compatible: dos tablas nuevas, sus funciones, un propósito más y tres plantillas; sin teléfonos revocados todo decide igual que antes.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists door_revoked_devices (
  id              bigint generated always as identity primary key,
  business_id     text not null references businesses (id),
  city_id         text not null references cities (id),
  user_id         uuid not null references users (id),
  door_session_id bigint not null references door_sessions (id),
  device          uuid,                                             -- null: esa puerta se abrió sin marca; entonces ningún otro aparato se da por bueno solo
  since           timestamptz not null,                             -- cuándo se abrió la puerta revocada: lo que se conoce, se conoce de antes
  revoked_by      uuid references users (id),
  reason          text check (char_length(reason) <= 200),
  at              timestamptz not null default clock_timestamp(),
  lifted_at       timestamptz,
  lifted_by       uuid references users (id),
  lifted_kind     text check (lifted_kind in ('business', 'admin')),
  lift_reason     text check (char_length(lift_reason) <= 300),
  check ((lifted_at is null) = (lifted_kind is null)),
  check (lifted_kind is distinct from 'admin' or char_length(btrim(coalesce(lift_reason, ''))) >= 10)
);
create unique index if not exists door_revoked_devices_uno on door_revoked_devices (business_id, user_id, device) nulls not distinct where lifted_at is null;
create index if not exists door_revoked_devices_aparato on door_revoked_devices (business_id, device) where lifted_at is null;
create index if not exists door_revoked_devices_vivos on door_revoked_devices (at desc) where lifted_at is null;

create table if not exists door_device_requests (
  id           bigint generated always as identity primary key,
  business_id  text not null references businesses (id),
  city_id      text not null references cities (id),
  user_id      uuid not null references users (id),
  device       uuid not null,
  kind         text not null default 'otro' check (kind in ('iphone', 'ipad', 'android', 'mac', 'windows', 'linux', 'cros', 'otro')),
  status       text not null default 'waiting' check (status in ('waiting', 'allowed', 'refused')),
  requested_at timestamptz not null default now(),
  decided_at   timestamptz,
  decided_by   uuid references users (id),
  decided_kind text check (decided_kind in ('business', 'passkey', 'admin')),
  reason       text check (char_length(reason) <= 300),
  check ((status = 'waiting') = (decided_at is null)),
  check ((decided_at is null) = (decided_kind is null)),
  check (decided_kind is distinct from 'admin' or char_length(btrim(coalesce(reason, ''))) >= 10)
);
create unique index if not exists door_device_requests_una on door_device_requests (business_id, user_id, device) where status = 'waiting';
create index if not exists door_device_requests_aparato on door_device_requests (business_id, user_id, device, decided_at desc);
create index if not exists door_device_requests_esperan on door_device_requests (requested_at) where status = 'waiting';

-- Qué aparato es, por cómo se presentó al entrar en la cuenta (sessions.user_agent, que se guarda una vez).
create or replace function aparato_clase(ua text) returns text language sql immutable as $$
  select case when ua ~ 'iPad' then 'ipad' when ua ~ 'iPhone|iPod' then 'iphone' when ua ~ 'Android' then 'android' when ua ~ 'CrOS' then 'cros'
              when ua ~ 'Windows NT' then 'windows' when ua ~ 'Macintosh' then 'mac' when ua ~ 'X11|Linux' then 'linux' else 'otro' end
$$;
-- ¿Son dos aparatos distintos sin duda? Uno que podría hacerse pasar por computadora no cuenta: un iPhone o un iPad en «sitio de escritorio» se presenta como una Mac con Safari
-- (en una Mac de verdad, Chrome, Edge y Firefox lo dicen), y un Android, como Linux.
create or replace function aparatos_distintos(ua1 text, ua2 text) returns boolean language sql immutable as $$
  select coalesce(a <> 'otro' and b <> 'otro' and a <> b and not (array[a, b] <@ array['ipad', 'iphone'] or array[a, b] <@ array['android', 'linux', 'cros']
           or (array[a, b] && array['ipad', 'iphone'] and array[a, b] && array['mac'] and (case when a = 'mac' then ua1 else ua2 end) !~ 'Chrome/|Firefox/')), false)
    from (select aparato_clase(ua1) as a, aparato_clase(ua2) as b) z
$$;

-- La regla. p_huella: la sesión de la cuenta en este aparato (sessions.token_hash); p_device: la marca que trae la petición.
create or replace function puerta_aparato(p_business text, p_user uuid, p_huella text, p_device uuid) returns text language sql stable as $$
  with s as (select x.device from sessions x where x.token_hash = p_huella and x.user_id = p_user),
       este as (select coalesce((select device from s), p_device) as id),
       vivos as (select r.* from door_revoked_devices r where r.business_id = p_business and r.user_id = p_user and r.lifted_at is null)
  select case
    when exists (select 1 from door_revoked_devices r where r.business_id = p_business and r.lifted_at is null and (r.device = p_device or r.device = (select device from s))) then 'revocado'
    when not exists (select 1 from vivos r, este e where not (
           -- se lo permitieron después de esa revocación
           coalesce((select q.status = 'allowed' and q.decided_at > r.at from door_device_requests q
                      where q.business_id = p_business and q.user_id = p_user and q.device = e.id order by q.id desc limit 1), false)
           -- o ese mismo teléfono se lo permitieron otra vez después
           or exists (select 1 from door_revoked_devices l, este e2 where l.business_id = p_business and l.user_id = p_user and l.device = e2.id and l.lifted_at > r.at)
           -- o ya entraba con él desde un día antes (quien lo robó no prepara otro aparato en la misma noche), y es claramente otro (la misma cuenta de «conocido» que lib/codigos.ts)
           or exists (select 1 from sessions k where k.user_id = p_user and k.device = e.id and k.created_at < r.since - interval '24 hours' and not k.blocked and k.expires_at > now()
                         and (k.signed_out_at is null or k.salio_solo)
                         and not exists (select 1 from sessions z where z.user_id = k.user_id and z.device = k.device and z.signed_out_at >= k.created_at and not z.salio_solo)
                         and not exists (select 1 from blocked_devices b where b.device = k.device and b.lifted_at is null)
                         and exists (select 1 from sessions v where v.user_id = p_user and v.device = r.device)
                         and not exists (select 1 from sessions v where v.user_id = p_user and v.device = r.device and not aparatos_distintos(v.user_agent, k.user_agent)))
         )) then 'ok'
    else 'espera' end
$$;

create or replace function puerta_avisar_pantallas(p_business text, p_user uuid, p_device uuid) returns void language sql as $$
  select pg_notify('puerta', x.f) from (select distinct s.event_date_id::text as f from door_sessions s
    where s.business_id = p_business and (s.ended_at is null or s.ended_at > now() - interval '1 day') and (s.user_id = p_user or s.device = p_device)) x
$$;

-- Revocar una puerta deja fuera ese teléfono. Las otras puertas que esa persona abrió en él caen también: lo que tuvieran sin subir ya no entra.
create or replace function door_sessions_revocada() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('puerta-aparatos:' || new.business_id, 0));   -- el de abrirPuerta: ninguna puerta nace mientras se revoca
  insert into door_revoked_devices (business_id, city_id, user_id, door_session_id, device, since, revoked_by, reason)
    values (new.business_id, new.city_id, new.user_id, new.id, new.device,
      -- la primera puerta que esa persona abrió con él esa noche: cambiar de puerta no acerca la fecha
      (select min(x.started_at) from door_sessions x where x.event_date_id = new.event_date_id and x.user_id = new.user_id and x.device is not distinct from new.device), new.revoked_by, new.revoke_reason)
    on conflict (business_id, user_id, device) where lifted_at is null do nothing;
  update door_sessions set ended_at = now(), ended_by = 'revoked', revoked_by = new.revoked_by, revoke_reason = new.revoke_reason
   where business_id = new.business_id and user_id = new.user_id and device = new.device and id <> new.id and ended_at is null;
  perform puerta_avisar_pantallas(new.business_id, new.user_id, new.device);
  return null;
end $$;
revoke execute on function door_sessions_revocada() from public;
drop trigger if exists door_sessions_revocada on door_sessions;
create trigger door_sessions_revocada after update of ended_by on door_sessions for each row
  when (new.ended_by = 'revoked' and old.ended_by is distinct from 'revoked') execute function door_sessions_revocada();

-- Abrir: la base también lo mira (la app ya lo miró en la misma petición). Corre después de door_sessions_antes, que pone el negocio.
create or replace function door_sessions_aparato() returns trigger language plpgsql as $$
begin
  if exists (select 1 from door_revoked_devices r where r.business_id = new.business_id and r.lifted_at is null and r.device = new.device) then
    raise exception 'puerta_aparato: ese teléfono está revocado en este negocio';
  end if;
  return new;
end $$;
drop trigger if exists door_sessions_aparato on door_sessions;
create trigger door_sessions_aparato before insert on door_sessions for each row execute function door_sessions_aparato();

create or replace function door_revoked_devices_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'un teléfono revocado no se borra: se levanta'; end if;
  if (new.business_id, new.city_id, new.user_id, new.door_session_id, new.since, new.at) is distinct from (old.business_id, old.city_id, old.user_id, old.door_session_id, old.since, old.at)
     or new.device is distinct from old.device or new.revoked_by is distinct from old.revoked_by or new.reason is distinct from old.reason then raise exception 'de un teléfono revocado solo cambia si se levanta'; end if;
  if old.lifted_at is not null then raise exception 'ese teléfono ya se había permitido'; end if;
  return new;
end $$;
drop trigger if exists door_revoked_devices_antes on door_revoked_devices;
create trigger door_revoked_devices_antes before update or delete on door_revoked_devices for each row execute function door_revoked_devices_antes();

create or replace function door_device_requests_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'una petición de la puerta no se borra'; end if;
  if (new.business_id, new.city_id, new.user_id, new.device, new.kind, new.requested_at) is distinct from (old.business_id, old.city_id, old.user_id, old.device, old.kind, old.requested_at) then
    raise exception 'de una petición solo cambia la decisión'; end if;
  if old.status <> 'waiting' then raise exception 'esa petición ya se decidió'; end if;
  return new;
end $$;
drop trigger if exists door_device_requests_antes on door_device_requests;
create trigger door_device_requests_antes before update or delete on door_device_requests for each row execute function door_device_requests_antes();
create or replace function door_device_requests_despues() returns trigger language plpgsql as $$
begin perform puerta_avisar_pantallas(new.business_id, new.user_id, new.device); return null; end $$;
drop trigger if exists door_device_requests_despues on door_device_requests;
create trigger door_device_requests_despues after update of status on door_device_requests for each row execute function door_device_requests_despues();

-- Los que ya estaban revocados siguen fuera.
insert into door_revoked_devices (business_id, city_id, user_id, door_session_id, device, since, revoked_by, reason, at)
  select s.business_id, s.city_id, s.user_id, s.id, s.device, s.started_at, s.revoked_by, s.revoke_reason, coalesce(s.revoked_at, s.ended_at)
    from door_sessions s where s.ended_by = 'revoked' and not exists (select 1 from door_revoked_devices r where r.door_session_id = s.id
         or (r.business_id = s.business_id and r.user_id = s.user_id and r.device is not distinct from s.device and r.lifted_at >= coalesce(s.revoked_at, s.ended_at)))
   order by s.id desc
  on conflict (business_id, user_id, device) where lifted_at is null do nothing;

-- Lo que ven el panel y el Super Admin: los revocados y los que esperan (mientras esa persona tenga uno revocado ahí). Sin la marca del aparato ni el número de nadie.
create or replace view puerta_telefonos as
  select z.id, z.que, z.at, to_char(z.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as cuando, z.aparato, z.motivo, z.user_id, z.business_id as negocio, z.city_id, b.name as "negocioNombre", c.name as ciudad,
         b.owner_user_id = z.user_id as dueno, f.display_name is null as miembro, coalesce(f.display_name, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Equipo') as nombre
    from (select r.id, 'revocado'::text as que, r.at, r.reason as motivo, r.business_id, r.city_id, r.user_id,
                 coalesce((select aparato_clase(x.user_agent) from sessions x where x.user_id = r.user_id and x.device = r.device order by x.created_at desc limit 1), 'otro') as aparato
            from door_revoked_devices r where r.lifted_at is null
          union all
          select q.id, 'espera', q.requested_at, null, q.business_id, q.city_id, q.user_id, q.kind from door_device_requests q
           where q.status = 'waiting' and exists (select 1 from door_revoked_devices r where r.business_id = q.business_id and r.user_id = q.user_id and r.lifted_at is null)) z
    join businesses b on b.id = z.business_id join cities c on c.id = z.city_id join users u on u.id = z.user_id
    left join lateral (select s.display_name from door_staff s where s.business_id = z.business_id and s.user_id = z.user_id and s.status = 'active' limit 1) f on true;

-- La llave de acceso confirma también «abrir la puerta con este teléfono».
alter table webauthn_challenges drop constraint if exists webauthn_challenges_purpose_check;
alter table webauthn_challenges add constraint webauthn_challenges_purpose_check
  check (purpose in ('registro', 'entrar', 'confirmar', 'data_export', 'account_delete', 'door_device'));
alter table webauthn_challenges drop constraint if exists webauthn_challenges_confirmar_con_cuenta;
alter table webauthn_challenges add constraint webauthn_challenges_confirmar_con_cuenta
  check (purpose not in ('data_export', 'account_delete', 'door_device') or user_id is not null);

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, title, body) values
  ('puerta_tel_revocado', 'tx', null, false, 'nunca', true, false, 'checkin', '{"es": "Un teléfono tuyo ya no abre la puerta", "en": "One of your phones can no longer open the door"}', '{"es": "{negocio} lo revocó. Si lo perdiste, cierra también tu sesión en él: Cuenta, Ajustes, Privacidad.", "en": "{negocio} revoked it. If you lost it, sign out of it too: Account, Settings, Privacy."}'),
  ('puerta_tel_permitido', 'tx', null, false, 'nunca', true, false, 'checkin', '{"es": "Ya puedes abrir la puerta", "en": "You can open the door again"}', '{"es": "{negocio} permitió tu teléfono en su puerta.", "en": "{negocio} allowed your phone at their door."}'),
  ('puerta_tel_pide', 'biz', null, false, 'nunca', true, false, 'negocio', '{"es": "Piden abrir la puerta en otro teléfono", "en": "Request to open the door on another phone"}', '{"es": "{quien} pide abrir con {aparato}. Confirma con esa persona antes de permitirlo.", "en": "{quien} asks to open with {aparato}. Check with them before you allow it."}')
  on conflict (key) do nothing;
update notif_templates set biz_parte = 'evt' where key = 'puerta_tel_pide' and biz_parte is distinct from 'evt';
select tolatino_privilegios();
commit;
