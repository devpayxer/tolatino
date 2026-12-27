-- 1401 · 26 dic (F-2, LG) · Los avisos propios de una venta con fecha. Plan: docs/diseno/plan/fogon-f2.md. Lo demás (listo, cancelado, recordatorio) son los del pedido para otro día (1391).
--   · ape_fogon: a quien compra. Nadie «aceptó» nada: quedó hecho al pagar.   · biz_ape_fogon: al negocio, dentro de su app y sin sonar: al abrir una venta entran muchos a la vez.
-- compatible: solo filas nuevas; la app anterior no las usa. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select 'ape_fogon', grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, null, biz_parte, biz_suyo, '{"es":"Tu pedido quedó hecho","en":"Your order is in"}'::jsonb,
       '{"es":"{negocio} tiene tu pedido #{num} para el {dia}, {hora}.{dinero}","en":"{negocio} has your order #{num} for {dia}, {hora}.{dinero}"}'::jsonb from notif_templates where key = 'ape_ok'
on conflict (key) do nothing;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select 'biz_ape_fogon', grp, pref, false, sms_mode, false, push_private, app, sms_enlace, biz_pref, sms_promo, null, biz_parte, biz_suyo, '{"es":"Pedido de tu venta","en":"Order from your sale"}'::jsonb,
       '{"es":"{cliente} pidió el #{num} para el {dia}, {hora}.","en":"{cliente} placed #{num} for {dia}, {hora}."}'::jsonb from notif_templates where key = 'biz_ape_req'
on conflict (key) do nothing;
commit;
