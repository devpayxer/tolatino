-- 0550 · 22 dic (Productos P-2, pieza 4) · El aviso de un encargo de una tienda que ya se entregó. Plan: docs/diseno/plan/productos-p2.md.
--   · enc_recogido: con la fecha del encargo y cómo se comprobó quién lo recogió ({como}: «con tu código» o «con la identificación que revisó»). Dice que ya
--     estaba pagado: al entregar no se cobra. Nunca lleva el código ni lo personalizado (guardián encargoConFecha).
-- compatible: una fila nueva; la app anterior no la usa. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('enc_recogido', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Recogiste tu encargo","en":"You picked up your special order"}',
    '{"es":"{negocio} entregó tu encargo #{num} para el {dia} {como}. Ya estaba pagado: hoy no se cobró nada. Si no fuiste tú, escríbenos desde la app.","en":"{negocio} handed over your special order #{num} for {dia} {como}. It was already paid: nothing was charged today. If it was not you, message us in the app."}')
on conflict (key) do nothing;
commit;
