-- 0993 · 23 dic · Cupones por monedas · Un negocio que pasa a Free sigue validando los códigos que los vecinos ya canjearon, hasta que venza el último.
--   · Aviso nuevo al negocio al pasar a Free, solo si le quedan códigos por validar: cuántos y hasta cuándo.
--   · Índice de los códigos vivos de un negocio (los lee el panel en cada carga de Hoy y de Tu página).
--
-- compatible: una plantilla y un índice nuevos. Repetible.
-- Vuelta atrás: quitar el índice; la plantilla puede quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('biz_cupon_free', 'biz', null, false, 'nunca', true, false, 'negocio', false, null, '{"es":"Te quedan cupones por validar","en":"You still have coupons to validate"}', '{"es":"{negocio} pasó a Free. Cupones ya canjeados que todavía valen: {n}. El último vence el {dia}. Los validas en Tu página › Cupones por monedas.","en":"{negocio} is now Free. Redeemed coupons that are still valid: {n}. The last one expires {dia}. Validate them in Your page › Coupons for coins."}')
on conflict (key) do nothing;
create index if not exists coupon_redemptions_vivos_idx on coupon_redemptions (business_id, expires_at) where status = 'issued';
commit;
