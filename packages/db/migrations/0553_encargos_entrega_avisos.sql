-- 0553 · 22 dic (Productos P-2b) · Los avisos de un encargo con entrega. Plan: docs/diseno/plan/productos-p2b.md.
--   · enc_camino: salió hacia la persona, con su franja y que se recibe en la mano. biz_enc_tarde: la franja pasó y no ha salido (una vez).
--   · Ninguno lleva la dirección, el código ni lo personalizado (guardián encargoConFecha).
-- compatible: dos filas nuevas; la app anterior no las usa. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('enc_camino', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu encargo va en camino","en":"Your special order is on its way"}',
    '{"es":"Tu encargo #{num} de {negocio} va en camino. Llega entre {franja} y se entrega en la mano: ten a la vista el código de tu pedido.","en":"Your special order #{num} from {negocio} is on its way. It arrives between {franja} and is handed to you: have your order code ready."}'),
  ('biz_enc_tarde', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Un encargo no ha salido","en":"A special order has not left"}',
    '{"es":"El encargo #{num} era para el {dia} entre {franja} y no ha salido. Mándalo ya, entrégalo en el local o, si no puedes, cancélalo: se le devuelve todo al cliente.","en":"Special order #{num} was due {dia} between {franja} and has not left. Send it now, hand it over at your place or, if you cannot, cancel it: the client is fully refunded."}')
on conflict (key) do nothing;
commit;
