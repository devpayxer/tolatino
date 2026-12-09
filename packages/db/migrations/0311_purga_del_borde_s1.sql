-- 0311 · Encargo s1 (LAUNCH «Una foto borrada sigue en el borde de Cloudflare» y «La foto oculta por reportes sigue en el borde de Cloudflare»).
-- Solo expande; nada se borra (estados).
-- Cloudflare guarda /medios/n/ hasta un año (caché inmutable: nginx manda «public, max-age=31536000, immutable» y la regla de caché de la zona la
-- respeta). Cuando una foto pública sale del almacén (la purga de una cuenta, la capa 3 que oculta por reportes, el barrido que la pasa a su llave
-- privada, el barrido de huérfanas), el borde la seguía dando a quien tuviera la dirección. Ahora, en el mismo paso, cada dirección (la maestra y cada
-- variante) queda anotada aquí ANTES de borrar el archivo y, después de borrarlo, se le pide a Cloudflare que la suelte (purga por URL, en lotes de
-- hasta 100 direcciones por pedido). apps/web/lib/borde.ts; el barrido la reintenta (tarea «bordePurga»).
-- (1) edge_purges: la cola durable. Una fila por dirección (la ruta: el servidor se arma al purgar, con TOLATINO_URL). Estados: pendiente → hecha
--     (Cloudflare contestó «success») o agotada (pasó del tope de intentos: se avisa a los Admins una vez). Sin llave (la zona y el token de Integraciones ›
--     Proveedores › Cloudflare, Paquete 8-0) se queda pendiente sin gastar intentos y Sistema › Salud lo dice. Idempotente: una dirección tiene a lo
--     más UNA pendiente (índice único parcial); anotarla otra vez no la duplica. Nada se borra (disparador).
-- (2) store_secrets acepta las dos llaves de Cloudflare (cloudflare_purga_token, cloudflare_zona_id).
-- (3) El aviso a los Admins (borde_sin_purgar), como almacen_sin_explicar: sin SMS.
-- compatible: tabla y tipos nuevos; la app anterior no los usa.
begin;
set local lock_timeout = '3s';

-- ════════════════════ (1) La cola ════════════════════
create table if not exists edge_purges (
  id          bigint generated always as identity primary key,
  path        text not null check (path ~ '^/medios/n/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|w[0-9]{1,5}\.webp)$'),
  reason      text not null check (reason in ('cuenta', 'ocultar', 'privada', 'huerfana', 'variante')),
  state       text not null default 'pendiente' check (state in ('pendiente', 'hecha', 'agotada')),
  attempts    int not null default 0 check (attempts >= 0),
  next_at     timestamptz not null default now(),
  last_error  text check (last_error is null or char_length(last_error) <= 200),
  hosts       text[],
  created_at  timestamptz not null default now(),
  done_at     timestamptz,
  alert_at    timestamptz,
  -- gen: cada vez que se anota otra vez (o se revive una agotada) sube; una purga en vuelo solo cierra la fila si gen sigue siendo el que tomó (lo
  -- anotado después de tomarla espera su propia purga, después de SU borrado). abiertos: cuántos borrados anotados todavía no terminaron (la purga en el
  -- acto solo la toma en 0; el barrido, por su hora, aunque un proceso se haya cortado a medias).
  gen         int not null default 1 check (gen >= 1),
  abiertos    int not null default 1 check (abiertos >= 0),
  check ((state = 'hecha') = (done_at is not null))
);
create unique index if not exists edge_purges_pendiente_uq on edge_purges (path) where state = 'pendiente';
create index if not exists edge_purges_cola_idx on edge_purges (next_at, id) where state = 'pendiente';
create index if not exists edge_purges_agotadas_idx on edge_purges (id) where state = 'agotada';
create index if not exists edge_purges_hechas_idx on edge_purges (done_at desc) where state = 'hecha';

create or replace function edge_purges_sin_borrar() returns trigger language plpgsql as $$
begin
  raise exception 'edge_purges no se borra (estados)';
end $$;
drop trigger if exists edge_purges_sin_borrar on edge_purges;
create trigger edge_purges_sin_borrar before delete on edge_purges for each row execute function edge_purges_sin_borrar();

-- ════════════════════ (2) Las llaves de Cloudflare en el llavero ════════════════════
alter table store_secrets drop constraint if exists store_secrets_kind_check;
alter table store_secrets add constraint store_secrets_kind_check check (kind in ('asc_api_key', 'apns_key', 'fcm_service_account', 'play_service_account',
  'android_upload_keystore', 'ios_dist_cert', 'pass_type_cert', 'google_wallet_sa', 'pass_type_csr', 'github_token',
  'stripe_secret_key', 'stripe_publishable_key', 'stripe_webhook_secret', 'telnyx_api_key', 'telnyx_public_key', 'telnyx_from', 'telnyx_voz_app',
  'cloudflare_purga_token', 'cloudflare_zona_id',
  'whatsapp_app_secret', 'whatsapp_verify_token', 'whatsapp_token', 'whatsapp_waba_id', 'ses_access_key_id', 'ses_secret_access_key',
  'correo_sns_tema', 'anthropic_api_key')) not valid;
alter table store_secrets validate constraint store_secrets_kind_check;

-- ════════════════════ (3) El aviso a los Admins ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('borde_sin_purgar', 'mod', null, false, 'nunca', true, true, 'cliente', null, '{"es":"Alerta: {fotos} siguen en el borde de Cloudflare","en":"Alert: {fotos} still on the Cloudflare edge"}',
    '{"es":"Se borraron u ocultaron {fotos}, pero Cloudflare no las soltó después de todos los intentos: quien tenga la dirección todavía puede verlas. Revisa la llave de Cloudflare en Integraciones › Proveedores y míralo en Sistema › Salud.","en":"{fotos} were deleted or hidden, but Cloudflare did not let go of them after every attempt: anyone with the address can still see them. Check the Cloudflare key in Integrations › Providers and see it in System › Health."}')
on conflict (key) do nothing;

commit;
