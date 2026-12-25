-- 0624 · 24 dic · S-105 · El aviso de una disputa con el banco, cuando el cobro es de una cita: dice «cita» y abre esa cita. Lo recibe quien tiene ese dinero.
--   En lo delicado (negocio_delicado, 0805), la versión neutra: sin número ni monto, y privada en la pantalla bloqueada.
-- El motor: apps/web/lib/disputas.ts › avisarDeCita.
--
-- compatible: solo filas nuevas de avisos; la app anterior no las lee. Repetible.
-- Vuelta atrás: ninguna hace falta; las filas pueden quedarse.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, sms_enlace, biz_pref, title, body) values
  ('biz_cita_disputa', 'biz', null, true, 'sin_push', true, false, 'negocio', false, null, '{"es":"Un cliente disputó un cobro","en":"A customer disputed a charge"}',
    '{"es":"Un cliente disputó con su banco el cobro de la cita #{num} ({monto}). To’Latino responde con la evidencia de la cita; te avisamos el resultado.","en":"A customer disputed the charge for booking #{num} ({monto}) with their bank. To’Latino responds with the booking evidence; we will tell you the result."}'),
  ('biz_cita_disputa_fin', 'biz', null, false, 'nunca', true, false, 'negocio', false, null, '{"es":"Resultado de la disputa","en":"Dispute result"}',
    '{"es":"Disputa de la cita #{num}: {resultado}.","en":"Dispute for booking #{num}: {resultado}."}'),
  ('biz_sal_disputa', 'biz', null, true, 'sin_push', true, true, 'negocio', false, null, '{"es":"Un cobro en disputa","en":"A disputed charge"}',
    '{"es":"Hay un cobro en disputa con el banco. To’Latino responde; te avisamos el resultado.","en":"A charge is in dispute with the bank. To’Latino responds; we will tell you the result."}'),
  ('biz_sal_disputa_fin', 'biz', null, false, 'nunca', true, true, 'negocio', false, null, '{"es":"Resultado de una disputa","en":"Dispute result"}',
    '{"es":"Terminó una disputa con el banco: {resultado}.","en":"A bank dispute ended: {resultado}."}')
on conflict (key) do nothing;
commit;
