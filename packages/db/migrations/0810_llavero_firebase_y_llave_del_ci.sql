-- 0810 · Apps listas para tiendas, pieza A (docs/diseno/plan/apps-listas-para-tiendas.md) · El llavero y la tubería.
-- · store_secrets.kind suma `firebase_android` (el google-services.json de Firebase: de él salen cuatro datos por app; el archivo no sale del servidor).
-- · Una llave la sube una persona del equipo (uploaded_by) o nace en una corrida del CI (uploaded_ci_run): exactamente una de las dos.
-- · Los libros del OIDC aceptan para = 'llave' (POST /api/tiendas/llave: la primera llave de subida de Android).
-- compatible: solo amplía listas y suelta un «not null»; la app anterior siempre escribe uploaded_by y nunca el tipo ni el valor nuevos.
-- Vuelta atrás (en este orden, y solo si no hay filas nuevas; una llave no se borra, se retira):
--   alter table store_secrets drop constraint store_secrets_quien_check; alter table store_secrets alter column uploaded_by set not null;
--   alter table store_secrets drop column uploaded_ci_run; los tres checks de abajo, sin 'firebase_android' (0420) y sin 'llave' (0465).
-- Idempotente: se puede aplicar dos veces.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table store_secrets drop constraint if exists store_secrets_kind_check;
alter table store_secrets add constraint store_secrets_kind_check check (kind in ('asc_api_key', 'apns_key', 'fcm_service_account', 'play_service_account',
  'android_upload_keystore', 'ios_dist_cert', 'pass_type_cert', 'google_wallet_sa', 'pass_type_csr', 'github_token', 'firebase_android',
  'stripe_secret_key', 'stripe_publishable_key', 'stripe_webhook_secret', 'stripe_webhook_secret_connect', 'telnyx_api_key', 'telnyx_public_key', 'telnyx_from', 'telnyx_voz_app',
  'cloudflare_purga_token', 'cloudflare_zona_id',
  'doordash_developer_id', 'doordash_key_id', 'doordash_signing_secret', 'doordash_webhook_auth',
  'whatsapp_app_secret', 'whatsapp_verify_token', 'whatsapp_token', 'whatsapp_waba_id', 'ses_access_key_id', 'ses_secret_access_key',
  'correo_sns_tema', 'anthropic_api_key')) not valid;
alter table store_secrets validate constraint store_secrets_kind_check;

alter table store_secrets add column if not exists uploaded_ci_run text check (uploaded_ci_run ~ '^[0-9]{1,20}$');
alter table store_secrets alter column uploaded_by drop not null;
alter table store_secrets drop constraint if exists store_secrets_quien_check;
-- Del CI solo nace la llave de subida de Android, y solo su primera versión; lo demás lo sube una persona.
alter table store_secrets add constraint store_secrets_quien_check check (num_nonnulls(uploaded_by, uploaded_ci_run) = 1
  and (uploaded_ci_run is null or (kind = 'android_upload_keystore' and version = 1))) not valid;
alter table store_secrets validate constraint store_secrets_quien_check;

alter table ci_oidc_jti drop constraint if exists ci_oidc_jti_para_check;
alter table ci_oidc_jti add constraint ci_oidc_jti_para_check check (para in ('llaves', 'build', 'archivo', 'vigia', 'llave'));
alter table ci_oidc_log drop constraint if exists ci_oidc_log_para_check;
alter table ci_oidc_log add constraint ci_oidc_log_para_check check (para in ('llaves', 'build', 'archivo', 'vigia', 'llave'));

commit;
