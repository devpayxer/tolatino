-- 0811 · Apps listas para tiendas, pieza A · Los certificados con los que se firman las apps de Android y qué build lleva Firebase.
-- · app_signing_certs: la huella SHA-256 del certificado de firma, por app y origen (`subida`: la llave de subida, la anota el servidor al guardarla;
--   `play`: la que pone Google). No se borra: se retira, una vez. Al retirar una llave del llavero, sus filas se retiran en la misma transacción
--   (lo hace la base, venga de donde venga el retiro).
-- · app_builds.con_firebase: el build lleva la configuración de Firebase. Se dice al nacer y no cambia; los de antes, y los del CI anterior, no.
-- compatible: una tabla nueva y una columna con su valor de fábrica; la app anterior no las mira.
-- Vuelta atrás: drop trigger store_secrets_retira_certs on store_secrets; drop function store_secrets_retira_certs(); drop table app_signing_certs;
--   drop function app_signing_certs_antes(); drop trigger app_builds_firebase on app_builds; drop function app_builds_firebase();
--   alter table app_builds drop column con_firebase.
-- Idempotente: se puede aplicar dos veces.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create table if not exists app_signing_certs (
  id             bigint generated always as identity primary key,
  app            text not null check (app in ('cliente', 'negocio', 'delivery', 'checkin')),
  sha256         text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  origin         text not null check (origin in ('subida', 'play')),
  secret_id      bigint references store_secrets (id),
  created_at     timestamptz not null default now(),
  retired_at     timestamptz,
  retired_reason text check (char_length(retired_reason) between 3 and 300),
  check ((origin = 'subida') = (secret_id is not null)),
  check ((retired_at is null) = (retired_reason is null))
);
-- Una viva por app, huella y origen (una retirada puede volver con otra fila: la historia queda).
create unique index if not exists app_signing_certs_una_viva on app_signing_certs (app, sha256, origin) where retired_at is null;
create index if not exists app_signing_certs_llave on app_signing_certs (secret_id) where retired_at is null;

create or replace function app_signing_certs_antes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'app_signing_certs: una huella no se borra (se retira, con motivo)'; end if;
  if tg_op = 'INSERT' then
    if new.retired_at is not null then raise exception 'app_signing_certs: una huella nace viva'; end if;
    if new.origin = 'subida' and not exists (select 1 from store_secrets s where s.id = new.secret_id and s.kind = 'android_upload_keystore' and s.retired_at is null) then
      raise exception 'app_signing_certs: la huella de subida es de una llave de subida viva';
    end if;
    new.created_at := now();
    return new;
  end if;
  if old.retired_at is null and new.retired_at is not null
     and (to_jsonb(new) - array['retired_at', 'retired_reason']) = (to_jsonb(old) - array['retired_at', 'retired_reason']) then
    new.retired_at := now();
    return new;
  end if;
  raise exception 'app_signing_certs: una huella solo se retira, una vez';
end $$;
drop trigger if exists app_signing_certs_antes on app_signing_certs;
create trigger app_signing_certs_antes before insert or update or delete on app_signing_certs for each row execute function app_signing_certs_antes();

create or replace function store_secrets_retira_certs() returns trigger language plpgsql as $$
begin
  if old.retired_at is null and new.retired_at is not null then
    update app_signing_certs set retired_at = now(), retired_reason = new.retired_reason where secret_id = new.id and retired_at is null;
  end if;
  return null;
end $$;
drop trigger if exists store_secrets_retira_certs on store_secrets;
create trigger store_secrets_retira_certs after update on store_secrets for each row execute function store_secrets_retira_certs();

alter table app_builds add column if not exists con_firebase boolean not null default false;
alter table app_builds drop constraint if exists app_builds_firebase_check;
alter table app_builds add constraint app_builds_firebase_check check (not con_firebase or platform = 'android') not valid;
alter table app_builds validate constraint app_builds_firebase_check;
create or replace function app_builds_firebase() returns trigger language plpgsql as $$
begin
  if new.con_firebase is distinct from old.con_firebase then raise exception 'app_builds: si un build lleva Firebase se dice al nacer y no cambia'; end if;
  return new;
end $$;
drop trigger if exists app_builds_firebase on app_builds;
create trigger app_builds_firebase before update on app_builds for each row execute function app_builds_firebase();

select tolatino_privilegios();

commit;
