-- 0554 · 22 dic (Productos P-2b, la revisión) · Un encargo que salió y no se entregó. Plan: docs/diseno/plan/productos-p2b.md («Los cambios de la revisión»).
-- El cierre lo decide apps/web/lib/encargo-no-entregado.ts; aquí van sus avisos y la alerta del equipo.
--   · enc_no_entregado: a quien encargó, con el motivo y lo que pasó con su dinero. biz_enc_camino: su franja terminó hace 2 horas y sigue «En camino»
--     (al negocio, una vez). Ninguno lleva la dirección, el código ni lo personalizado (guardián encargoConFecha).
--   · money_alerts admite encargo_stuck: 24 horas después sigue «En camino» y cobrado. Una por encargo; se cierra sola cuando el encargo termina.
-- compatible: dos filas nuevas y un tipo más en una lista cerrada (los de antes siguen valiendo); la app anterior no los usa. Idempotente. Nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('enc_no_entregado', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es":"Tu encargo no se entregó","en":"Your special order was not delivered"}',
    '{"es":"{negocio} marcó que tu encargo #{num} no se entregó: {motivo}.{dinero} Si no estás de acuerdo, abre tu pedido y toca «Ayuda con el pedido».","en":"{negocio} marked your special order #{num} as not delivered: {motivo}.{dinero} If you disagree, open your order and tap “Order help”."}'),
  ('biz_enc_camino', 'biz', null, true, 'sin_push', true, false, 'negocio', null, '{"es":"Un encargo sigue en camino","en":"A special order is still on its way"}',
    '{"es":"El encargo #{num} era para el {dia} entre {franja} y sigue «En camino». Si llegó, márcalo «Entregado»; si no, toca «No se pudo entregar».","en":"Special order #{num} was due {dia} between {franja} and is still “On the way”. If it arrived, mark it “Delivered”; if not, tap “Could not deliver”."}')
on conflict (key) do nothing;

alter table money_alerts drop constraint if exists money_alerts_kind_check;
alter table money_alerts add constraint money_alerts_kind_check
  check (kind in ('refund_stuck', 'transfer_reversal_stuck', 'dispute_due', 'recon_diff', 'recon_no_corrio', 'payout_failed', 'refund_failed', 'charge_unapplied',
                  'transfer_stuck', 'charge_stuck', 'offsession_stuck', 'offsession_unapplied', 'gateway_review', 'hold_stuck', 'extra_refund_stuck', 'notice_stuck',
                  'account_missing', 'webhook_stuck', 'connect_cost', 'voz_cost', 'connected_negative', 'dispute_unlinked', 'drive_recon', 'encargo_stuck')) not valid;
alter table money_alerts validate constraint money_alerts_kind_check;
commit;
