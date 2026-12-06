-- 0300 · Encargo 9w-12m1 (cierre de lo bajo del dinero del reparto y del Mandao, 9w-12j1/j2). Solo expande; nada se borra (estados).
-- (1) LAUNCH «La alerta asiento-viejo solo mira 14–16 días» · reparto_barrido_marca: hasta dónde llegó la última vuelta del barrido que alerta lo capturado
--     que salió de la ventana de 14 días de la red sin su asiento (capturasTramoAlLibro, «asiento-viejo»). La vuelta siguiente va desde ahí (o desde hace
--     16 días, si es más reciente) hasta hace 14: con el barrido parado más de 2 días ya nada cruza sin alerta, y la consulta no crece con el historial (va
--     por leg_charges_por_asentar, 0274, entre la marca y hace 14 días).
-- (2) LAUNCH «Restos de "Resolver a mano"…» · El filtro «repartidor» de las alertas de dinero (Repartidores › Pagos y costos: alertasDinero con
--     SOLO_REPARTIDOR) recorría TODAS las alertas con una expresión regular hasta juntar 20. Índice parcial con la MISMA expresión, en el orden de la lista
--     (id desc): la página sale del índice, por grande que sea money_alerts.
-- (3) LAUNCH «Abandonar la verificación de la vuelta con la ida ya aceptada» · El aviso a quien pidió cuando la vuelta de su Mandao se cancela sola porque el
--     banco pidió verificar su pago y nadie lo confirmó, con la ida ya en marcha (la ida sigue): mandao_vuelta_sin_pago (Super Admin › Notificaciones).
-- compatible: la tabla, el índice y la plantilla son nuevos; la app anterior no los lee (su alerta asiento-viejo sigue con su franja fija de 14 a 16 días).
begin;
set local lock_timeout = '5s';
set local statement_timeout = '5min';

-- ════════════════════ (1) La marca del barrido de lo que sale de la ventana ════════════════════
create table if not exists reparto_barrido_marca (
  k     text primary key check (k in ('asiento_viejo')),
  hasta timestamptz
);
insert into reparto_barrido_marca (k) values ('asiento_viejo') on conflict (k) do nothing;

-- ════════════════════ (2) Las alertas del dinero del repartidor, por índice ════════════════════
create index if not exists money_alerts_del_repartidor on money_alerts (id desc)
  where (subject_id ~ '^(leg_charge_refunds|driver_payout_reversals|captura-tramo):[0-9]{1,18}$' or (kind = 'transfer_stuck' and subject_id ~ '^driver_payouts:[0-9]{1,18}$'));

-- ════════════════════ (3) La vuelta que se cancela sola por el pago sin verificar ════════════════════
insert into notif_templates (key, grp, pref, sms, sms_mode, push, title, body) values
  ('mandao_vuelta_sin_pago', 'tx', null, false, 'nunca', true, '{"es":"La vuelta de tu Mandao se canceló","en":"Your Mandao''s return trip was canceled"}',
   '{"es":"Tu banco pidió confirmar el pago de la vuelta del Mandao {numero} y no se confirmó a tiempo, así que la vuelta se canceló sin cargo. La ida sigue.","en":"Your bank asked to confirm the payment for the return trip of Mandao {numero} and it was not confirmed in time, so the return trip was canceled at no charge. The first trip goes on."}')
on conflict (key) do nothing;

commit;
