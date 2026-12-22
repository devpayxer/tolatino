-- 0541 · 22 dic (Productos P-1) · Avisos al cliente del apartado pagado en línea que se recoge en la tienda (lib/apartados.ts):
--   · apt_ok_pagado: la tienda lo tiene; ya está pagado en línea (se cobra al entregarlo) y el código está en la app. El aviso NUNCA lleva el código.
--   · apt_recogido: se lo entregaron. {como} dice si fue con su código o con su identificación; {dinero}, lo que de verdad pasó con el cobro.
--   · apt_caja: el cobro no pasó: se paga en la caja lo mismo que ya veía. {dinero}, lo que pasó con lo retenido en su tarjeta.
-- compatible: solo plantillas nuevas que la app anterior no manda. Idempotente: se puede aplicar dos veces. Nada se borra.
begin;
set local lock_timeout = '5s';
insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('apt_ok_pagado', 'tx', null, true, 'sin_push', true, '{"es":"Te lo guardan · pagado en línea","en":"Held for you · paid online"}',
    '{"es":"{negocio} tiene tu apartado hasta el {hasta}. No pagas en la caja: se cobran {monto} en tu tarjeta al entregártelo. Tu código para recogerlo está en la app.","en":"{negocio} has your hold until {hasta}. Nothing to pay at the register: {monto} is charged to your card when you get it. Your pickup code is in the app."}'),
  ('apt_recogido', 'tx', null, true, 'sin_push', true, '{"es":"Recogiste tu apartado","en":"You picked up your hold"}',
    '{"es":"{negocio} entregó tu apartado {num} {como}.{dinero} Si no fuiste tú, escríbenos desde la app.","en":"{negocio} handed over your hold {num} {como}.{dinero} If it was not you, write to us in the app."}'),
  ('apt_caja', 'tx', null, true, 'sin_push', true, '{"es":"El cobro no pasó: pagas en la caja","en":"The charge did not go through: pay at the register"}',
    '{"es":"{negocio} no pudo cobrar tu tarjeta. Tu apartado {num} sigue guardado: paga {monto} en la caja al recogerlo.{dinero}","en":"{negocio} could not charge your card. Your hold {num} is still kept: pay {monto} at the register when you pick it up.{dinero}"}')
on conflict (key) do nothing;
commit;
