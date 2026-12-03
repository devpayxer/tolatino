-- 0267 · El webhook de Stripe que falla se vuelve a procesar (3 dic; LAUNCH 9t «el webhook de Stripe que falla no se vuelve a procesar», revisión de
-- Fable de ce1ad99 y 546e024). Idempotente; solo expande; nada se borra (estados).
--
-- Antes: app/api/stripe/webhook anotaba el evento con «on conflict do nothing» y, si ya existía, respondía 200 «repetido» sin mirar processed_at. Si
-- aplicarlo fallaba (o el proceso moría entre anotarlo y aplicarlo), el reintento de Stripe recibía 200 y el evento no se aplicaba NUNCA (una devolución
-- que Stripe dio por fallida, una disputa, un cobro confirmado por el banco...).
-- Ahora (lib/stripe-eventos.ts):
-- (1) claimed_at y attempts: quien aplica un evento lo RECLAMA con un update atómico (sin procesar y sin reclamo, o con un reclamo de más de 5 minutos: un
--     proceso que murió). Dos entregas a la vez: una aplica, la otra recibe 409 (Stripe la reintenta y entonces ya está «repetido»).
-- (2) El barrido central (tarea «stripeEventos») aplica los que siguen sin procesar a los 10 minutos, por el índice parcial de abajo (solo los pendientes,
--     una tabla que crece con cada evento: el índice queda chico).
-- (3) money_alerts.kind 'webhook_stuck': el evento que no se pudo aplicar después de 8 intentos (al equipo de dinero; se cierra sola al aplicarse).

begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table stripe_events add column if not exists claimed_at timestamptz;
alter table stripe_events add column if not exists attempts integer not null default 0;
create index if not exists stripe_events_pendientes_idx on stripe_events (received_at, id) where processed_at is null;

-- money_alerts es diminuta (una fila por incidente del dinero): el check se valida al momento.
alter table money_alerts drop constraint if exists money_alerts_kind_check;
alter table money_alerts add constraint money_alerts_kind_check
  check (kind in ('refund_stuck', 'transfer_reversal_stuck', 'dispute_due', 'recon_diff', 'recon_no_corrio', 'payout_failed', 'refund_failed', 'charge_unapplied',
                  'transfer_stuck', 'charge_stuck', 'offsession_stuck', 'offsession_unapplied', 'gateway_review', 'hold_stuck', 'extra_refund_stuck', 'notice_stuck',
                  'account_missing', 'webhook_stuck')) not valid;
alter table money_alerts validate constraint money_alerts_kind_check;

commit;
