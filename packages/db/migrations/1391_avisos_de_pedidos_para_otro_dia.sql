-- 1391 · 26 dic (F-1, KZ) · Los avisos de un pedido para otro día (clase 'apertura'). Plan: docs/diseno/plan/fogon-f1.md.
--   Los mismos de un encargo, con sus reglas de envío y sus datos (fecha, dinero), pero con su palabra: es un pedido, nunca un «encargo». Los elige lib/encargos-ciclo.ts › plantilla.
-- compatible: solo filas nuevas; la app anterior no las usa. Repetible. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create function pg_temp.pedido(j jsonb) returns jsonb language sql immutable as $$
  select case when j is null then null else jsonb_build_object(
    'es', replace(replace(j->>'es', 'Encargo', 'Pedido'), 'encargo', 'pedido'),
    'en', regexp_replace(regexp_replace(regexp_replace(regexp_replace(j->>'en', '\mA special order', 'An order', 'g'), '\ma special order', 'an order', 'g'), 'Special order', 'Order', 'g'), 'special order', 'order', 'g')) end $$;
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, body_plazo, biz_parte, biz_suyo, title, body)
select regexp_replace(key, '^(biz_)?enc_', '\1ape_'), grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, sms_promo, pg_temp.pedido(body_plazo), biz_parte, biz_suyo, pg_temp.pedido(title), pg_temp.pedido(body)
  from notif_templates where key ~ '^(biz_)?enc_'
on conflict (key) do nothing;
-- Su preparación no empieza «hoy» en general: empieza a su hora.
update notif_templates set title = '{"es":"Ya toca preparar un pedido","en":"Time to prepare an order"}',
  body = '{"es":"El pedido #{num} es para el {dia}, {hora}: ya empieza su preparación.","en":"Order #{num} is for {dia}, {hora}: its preparation starts now."}' where key = 'biz_ape_prep' and edited_by is null;
commit;
