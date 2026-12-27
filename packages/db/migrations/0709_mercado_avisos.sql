-- 0709 · 24 dic (MER-0b). Los avisos del pedido del mercado que faltaban:
--   · merc_rec_mas: al cliente, a los 5 minutos, si no ha contestado el «OK por más».
--   · merc_mas_venc y biz_merc_mas_venc: pasaron los 10 minutos sin respuesta. No se cobra más de lo retenido; el mercado corta o lo quita.
--   · biz_merc_abierto: al mercado, una vez, cuando un pedido aceptado sigue abierto una hora después de su hora.
-- Y dos textos que hablaban de pesar en pedidos que no llevan nada por peso (solo si nadie los editó).
-- compatible: filas nuevas y textos; la app anterior no usa las nuevas. Idempotente. Nada se borra.
-- Volver atrás: la app anterior no las llama; pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('merc_rec_mas', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Falta tu OK por {mas} más","en":"Your OK is needed for {mas} more"}',
    '{"es":"Tu pedido {num} de {negocio} pasa lo retenido por {mas}. Contesta en 5 minutos; si no, no se cobra más y el mercado corta o quita algo.","en":"Your order {num} from {negocio} goes {mas} over the hold. Answer within 5 minutes; otherwise nothing more is charged and the market cuts or removes something."}'),
  ('merc_mas_venc', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"No se te cobra más","en":"You are not charged more"}',
    '{"es":"No contestaste a tiempo en el pedido {num} de {negocio}: no se cobra más de lo retenido. El mercado corta o quita algo y te manda el total otra vez.","en":"You did not answer in time on order {num} from {negocio}: nothing over the hold is charged. The market cuts or removes something and sends you the total again."}'),
  ('biz_merc_mas_venc', 'biz', null, true, 'sin_push', true, false, 'negocio', 'pedidos', '{"es":"No contestó el OK por más","en":"No answer to your OK for more"}',
    '{"es":"{cliente} no contestó a tiempo en el pedido {num}: no se cobra más de lo retenido. Corta menos o quita algo y manda el total otra vez.","en":"{cliente} did not answer in time on order {num}: nothing over the hold is charged. Cut less or remove something and send the total again."}'),
  ('biz_merc_abierto', 'biz', null, true, 'sin_push', true, false, 'negocio', 'pedidos', '{"es":"Un pedido sigue abierto","en":"An order is still open"}',
    '{"es":"El pedido {num} debía entregarse hace {tiempo} y sigue abierto. Si ya lo tiene el cliente, ciérralo; si no va a venir, cancélalo y se suelta lo retenido.","en":"Order {num} was due {tiempo} ago and is still open. If the customer has it, close it; if they are not coming, cancel it and the hold is released."}')
on conflict (key) do nothing;

update notif_templates set title = '{"es":"Revisa tu pedido","en":"Check your order"}', body = '{"es":"Así quedó: total real {monto}. Se cobra cuando digas que está bien.","en":"Here is the result: real total {monto}. It is charged when you say it is OK."}'
 where key = 'merc_pesado' and body->>'es' = 'Así lo pesaron: total real {monto}. Se cobra cuando digas que está bien.';
update notif_templates set body = jsonb_build_object('es', replace(body->>'es', 'ya está pesado{mas}', 'ya está preparado{mas}'), 'en', replace(body->>'en', 'is weighed{mas}', 'is prepared{mas}'))
 where key = 'merc_rec10' and body->>'es' like '%ya está pesado{mas}%';

select tolatino_privilegios();
commit;
