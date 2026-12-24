-- 1229 · 24 dic (carril Confianza, pieza 2) · Un correo privado: el que lleva datos de quien firma un aviso o una contranotificación (o va a su correo, que no es de una cuenta)
-- se guarda cifrado en la bandeja de salida (private_enc: a quién, asunto y texto) y las columnas de siempre llevan solo lo genérico; al enviarse se vacía, y lo que no salió,
-- a los 7 días. Y los contadores por tiempo de /dmca (rate_counters) viven lo que dura su ventana: una hora o un día.
-- compatible: columna nueva que admite nulos; el check de tpl solo suma un valor; topes_purgar conserva la firma y lo de 0451, con más ventanas.
-- Vuelta atrás: topes_purgar de 0451; alter table email_outbox drop column private_enc, private_purged_at (antes, los checks de este archivo).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table email_outbox add column if not exists private_enc bytea, add column if not exists private_purged_at timestamptz;
alter table email_outbox drop constraint if exists email_outbox_tpl_check;
alter table email_outbox add constraint email_outbox_tpl_check check (tpl in ('support_reply', 'support_ack', 'weekly', 'city_open', 'verify', 'receipt_order', 'receipt_table', 'receipt_pro', 'receipt_tickets',
  'report', 'founder_daily', 'campaign', 'dmca', 'bank_change')) not valid;
alter table email_outbox validate constraint email_outbox_tpl_check;
-- El de derechos de autor nunca va en claro: ni su correo ni su texto.
alter table email_outbox drop constraint if exists email_outbox_privado;
alter table email_outbox add constraint email_outbox_privado check (tpl <> 'dmca' or (to_email = 'privado@tolatino.invalid' and html = '' and text_body = '' and (private_enc is null) = (private_purged_at is not null))) not valid;
alter table email_outbox validate constraint email_outbox_privado;
create index if not exists email_outbox_privados on email_outbox (created_at) where private_enc is not null;

create or replace function topes_purgar() returns integer language plpgsql as $$
declare n integer;
begin
  with x as (delete from rate_counters where scope not in ('corte', 'corte_fallas')
                and window_start < clock_timestamp() - case when scope in ('errores_descartados', 'dmca_ip_dia', 'dmca_dia') then interval '25 hours'
                                                            when scope = 'ramp_subir' then interval '70 minutes'
                                                            when scope in ('dmca_ip_hora', 'dmca_intentos') then interval '70 minutes' else interval '10 minutes' end returning 1)
  select count(*) into n from x;
  return n;
end $$;

select tolatino_privilegios();
commit;
