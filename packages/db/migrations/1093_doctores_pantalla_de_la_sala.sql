-- compatible: una columna nueva que puede quedar vacía; la app de antes no la lee.
-- DO-4 · Doctores: el enlace de la pantalla de la sala (/sala/{código}). Se abre en la tele sin entrar con ninguna cuenta y solo enseña números.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
alter table health_settings add column if not exists screen_key text unique check (screen_key ~ '^[A-HJKMNP-Z2-9]{9}[2-9]$');
comment on column health_settings.screen_key is 'Código del enlace de la pantalla de la sala. El consultorio lo cambia cuando quiera y el de antes deja de abrir.';
commit;
