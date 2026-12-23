-- 0544 · 22 dic (Productos P-2, pieza 2) · Los avisos de los encargos con fecha y el índice del barrido. Plan: docs/diseno/plan/productos-p2.md.
--   · Doce plantillas. Todas llevan la fecha del encargo; {dinero} dice lo que de verdad pasó con la tarjeta (lib/devolucion-cancelar.ts). Ninguna lleva el
--     texto ni la foto de lo personalizado (guardián encargoConFecha).
--   · operation_encargos_prep_idx: el barrido busca cada minuto los que empiezan a prepararse.
-- compatible: filas nuevas y un índice sobre una tabla nueva (0543) y vacía en producción. La app anterior no las usa. No depende de ninguna migración entre
-- la 0519 y la 0539. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

create index if not exists operation_encargos_prep_idx on operation_encargos (prep_from);

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('enc_ok', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, '{"es":"Encargo aceptado","en":"Special order accepted"}',
    '{"es":"{negocio} aceptó tu encargo #{num} para el {dia}, {hora}.{dinero}","en":"{negocio} accepted your special order #{num} for {dia}, {hora}.{dinero}"}'),
  ('enc_no', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Encargo no aceptado","en":"Special order not accepted"}',
    '{"es":"{negocio} no pudo aceptar tu encargo #{num} para el {dia}. {dinero}","en":"{negocio} could not accept your special order #{num} for {dia}. {dinero}"}'),
  ('enc_exp', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu encargo venció","en":"Your special order expired"}',
    '{"es":"{negocio} no contestó a tiempo tu encargo #{num} para el {dia}. {dinero}","en":"{negocio} did not answer your special order #{num} for {dia} in time. {dinero}"}'),
  ('enc_cx', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Encargo cancelado","en":"Special order cancelled"}',
    '{"es":"Cancelaste tu encargo #{num} para el {dia} en {negocio}. {dinero}","en":"You cancelled your special order #{num} for {dia} at {negocio}. {dinero}"}'),
  ('enc_cx_neg', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"{negocio} canceló tu encargo","en":"{negocio} cancelled your special order"}',
    '{"es":"{negocio} canceló tu encargo #{num} para el {dia}: {motivo}. {dinero}","en":"{negocio} cancelled your special order #{num} for {dia}: {motivo}. {dinero}"}'),
  ('enc_tarjeta', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"No se pudo cobrar tu tarjeta","en":"Your card could not be charged"}',
    '{"es":"Tu encargo #{num} para el {dia} en {negocio} no quedó en pie: tu banco no dejó cobrar la tarjeta. {dinero} Puedes hacerlo otra vez con otra tarjeta.","en":"Your special order #{num} for {dia} at {negocio} did not go through: your bank did not allow the charge. {dinero} You can place it again with another card."}'),
  ('enc_listo', 'tx', 'ord', true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu encargo está listo","en":"Your special order is ready"}',
    '{"es":"Tu encargo #{num} en {negocio} está listo. Es para el {dia}, {hora}.","en":"Your special order #{num} at {negocio} is ready. It is for {dia}, {hora}."}'),
  ('biz_enc_req', 'biz', null, true, 'sin_push', true, false, 'negocio', 'citas', '{"es":"Encargo nuevo para el {dia}","en":"New special order for {dia}"}',
    '{"es":"{cliente} hizo el encargo #{num} para el {dia}, {hora}. Contesta antes del {responde}.","en":"{cliente} placed special order #{num} for {dia}, {hora}. Answer before {responde}."}'),
  ('biz_enc_cx', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Encargo cancelado","en":"Special order cancelled"}',
    '{"es":"El cliente canceló a tiempo el encargo #{num} para el {dia}.{dinero}","en":"The client cancelled special order #{num} for {dia} in time.{dinero}"}'),
  ('biz_enc_tarjeta', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Un encargo no quedó en pie","en":"A special order did not go through"}',
    '{"es":"La tarjeta del encargo #{num} para el {dia} no se dejó cobrar. No lo prepares: el cliente ya lo sabe y puede hacerlo otra vez con otra tarjeta.","en":"The card for special order #{num} for {dia} could not be charged. Do not prepare it: the client knows and can place it again with another card."}'),
  ('biz_enc_prep', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Hoy empieza un encargo","en":"A special order starts today"}',
    '{"es":"Hoy empieza la preparación del encargo #{num} para el {dia}, {hora}.","en":"Preparation starts today for special order #{num} for {dia}, {hora}."}'),
  ('enc_cobro', 'tx', null, false, 'nunca', true, false, 'cliente', null, '{"es":"Se cobró tu encargo","en":"Your special order was charged"}',
    '{"es":"Se cobró tu encargo #{num} para el {dia} en {negocio}: {monto}.","en":"Your special order #{num} for {dia} at {negocio} was charged: {monto}."}')
on conflict (key) do nothing;
commit;
