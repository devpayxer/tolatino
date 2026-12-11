-- 0420 · 9dd-1 · DoorDash Drive de respaldo (BN): el llavero de Proveedores (Super Admin › Sistema › Integraciones › Proveedores) gana los cuatro
-- tipos de DoorDash: `doordash_developer_id`, `doordash_key_id`, `doordash_signing_secret` (firman el JWT de la API) y `doordash_webhook_auth` (el
-- texto que DoorDash manda en «Authorization» con cada aviso). Variables DOORDASH_* en infra/comun/secretos.json; solo las lee lib/llaves-proveedores.ts.
-- Solo amplía el CHECK de store_secrets (nada se borra: estados); va «not valid» y se valida aparte, como en la 0311 y la 0316. Idempotente.
begin;

alter table store_secrets drop constraint if exists store_secrets_kind_check;
alter table store_secrets add constraint store_secrets_kind_check check (kind in ('asc_api_key', 'apns_key', 'fcm_service_account', 'play_service_account',
  'android_upload_keystore', 'ios_dist_cert', 'pass_type_cert', 'google_wallet_sa', 'pass_type_csr', 'github_token',
  'stripe_secret_key', 'stripe_publishable_key', 'stripe_webhook_secret', 'stripe_webhook_secret_connect', 'telnyx_api_key', 'telnyx_public_key', 'telnyx_from', 'telnyx_voz_app',
  'cloudflare_purga_token', 'cloudflare_zona_id',
  'doordash_developer_id', 'doordash_key_id', 'doordash_signing_secret', 'doordash_webhook_auth',
  'whatsapp_app_secret', 'whatsapp_verify_token', 'whatsapp_token', 'whatsapp_waba_id', 'ses_access_key_id', 'ses_secret_access_key',
  'correo_sns_tema', 'anthropic_api_key')) not valid;
alter table store_secrets validate constraint store_secrets_kind_check;

commit;
