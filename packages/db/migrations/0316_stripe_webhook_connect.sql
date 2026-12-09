-- 0316 · Encargo whconn · La segunda firma de los avisos de Stripe: el endpoint «Connected accounts» (los avisos de las cuentas Connect Express de los
-- negocios y los repartidores: account.updated, payout.*) firma con SU propio secreto, distinto del de la cuenta de la plataforma. El llavero de
-- Proveedores (Super Admin › Sistema › Integraciones › Proveedores) gana el tipo `stripe_webhook_secret_connect` (STRIPE_WEBHOOK_SECRET_CONNECT).
-- Solo amplía el CHECK de store_secrets (nada se borra: estados); va «not valid» y se valida aparte, como en la 0311. Idempotente.
begin;

alter table store_secrets drop constraint if exists store_secrets_kind_check;
alter table store_secrets add constraint store_secrets_kind_check check (kind in ('asc_api_key', 'apns_key', 'fcm_service_account', 'play_service_account',
  'android_upload_keystore', 'ios_dist_cert', 'pass_type_cert', 'google_wallet_sa', 'pass_type_csr', 'github_token',
  'stripe_secret_key', 'stripe_publishable_key', 'stripe_webhook_secret', 'stripe_webhook_secret_connect', 'telnyx_api_key', 'telnyx_public_key', 'telnyx_from', 'telnyx_voz_app',
  'cloudflare_purga_token', 'cloudflare_zona_id',
  'whatsapp_app_secret', 'whatsapp_verify_token', 'whatsapp_token', 'whatsapp_waba_id', 'ses_access_key_id', 'ses_secret_access_key',
  'correo_sns_tema', 'anthropic_api_key')) not valid;
alter table store_secrets validate constraint store_secrets_kind_check;

commit;
