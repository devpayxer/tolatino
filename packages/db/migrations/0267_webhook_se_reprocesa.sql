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
-- Revisión de Fable de e59d2ad (3 dic; esta migración todavía no salió de su rama):
-- (4) tried_at: cuándo se intentó por última vez; el barrido espera más entre intentos (10 minutos, el doble cada vez, hasta 6 horas).
-- (5) object_id y stripe_created (el `created` del evento): un evento que dice el estado de un objeto (la cuenta, la disputa, el payout) no se aplica si
--     ya se APLICÓ otro del mismo objeto creado después (un reintento viejo, o Stripe que los entrega fuera de orden). Los de antes se llenan del payload.
--     applied_at: cuándo su estado quedó escrito (en la misma transacción, con el objeto tomado); processed_at puede esperar al aviso que va después del
--     commit (el de la disputa), y el orden se mira con applied_at para que el más nuevo, ya escrito y esperando su aviso, cuente. Los de antes ya
--     procesados cuentan como aplicados.
-- (6) parked_at · El corte: los eventos que ya estaban sin procesar ANTES de esta migración (de cuando el reintento respondía «repetido» sin aplicarlos)
--     no entran de golpe en el barrido: quedan apartados, cada uno con su alerta webhook_stuck para revisarlo a mano (míralo en Stripe; si todavía
--     importa, el equipo lo resuelve). Una entrega de Stripe de uno apartado sí se aplica, y su alerta se cierra sola. Solo la primera vez que corre.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '1min';

alter table stripe_events add column if not exists claimed_at timestamptz;
alter table stripe_events add column if not exists attempts integer not null default 0;
alter table stripe_events add column if not exists tried_at timestamptz;
alter table stripe_events add column if not exists object_id text;
alter table stripe_events add column if not exists stripe_created bigint;
alter table stripe_events add column if not exists applied_at timestamptz;
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'stripe_events' and column_name = 'parked_at') then
    alter table stripe_events add column parked_at timestamptz;
    update stripe_events set parked_at = now() where processed_at is null;
  end if;
end $$;
-- stripe_events es chica en el sandbox y vacía en producción (no se ha abierto): se llena de una vez.
update stripe_events set object_id = left(payload->'data'->'object'->>'id', 200), stripe_created = case when jsonb_typeof(payload->'created') = 'number' then (payload->>'created')::bigint end
 where object_id is null and payload->'data'->'object'->>'id' is not null;
update stripe_events set applied_at = processed_at where applied_at is null and processed_at is not null and object_id is not null;
create index if not exists stripe_events_objeto_idx on stripe_events (object_id, stripe_created) where applied_at is not null and object_id is not null;
create index if not exists stripe_events_pendientes_idx on stripe_events (received_at, id) where processed_at is null;

-- money_alerts es diminuta (una fila por incidente del dinero): el check se valida al momento.
alter table money_alerts drop constraint if exists money_alerts_kind_check;
alter table money_alerts add constraint money_alerts_kind_check
  check (kind in ('refund_stuck', 'transfer_reversal_stuck', 'dispute_due', 'recon_diff', 'recon_no_corrio', 'payout_failed', 'refund_failed', 'charge_unapplied',
                  'transfer_stuck', 'charge_stuck', 'offsession_stuck', 'offsession_unapplied', 'gateway_review', 'hold_stuck', 'extra_refund_stuck', 'notice_stuck',
                  'account_missing', 'webhook_stuck')) not valid;
alter table money_alerts validate constraint money_alerts_kind_check;

-- (6) La alerta de cada evento apartado (una por evento: on conflict).
insert into money_alerts (kind, subject_id, amount_cents, detail)
select 'webhook_stuck', e.id, 0, jsonb_build_object(
         'es', 'El evento de Stripe ' || e.id || ' (' || e.type || ') quedó sin aplicar desde antes del 3 dic' || coalesce(' (último error: ' || left(e.error, 160) || ')', '') || '. El barrido no lo toma: míralo en Stripe y, si todavía importa, resuélvelo a mano.',
         'en', 'Stripe event ' || e.id || ' (' || e.type || ') was left unapplied from before Dec 3' || coalesce(' (last error: ' || left(e.error, 160) || ')', '') || '. The sweep does not take it: check it in Stripe and, if it still matters, resolve it by hand.')
  from stripe_events e where e.parked_at is not null and e.processed_at is null
on conflict (kind, subject_id) do nothing;

commit;
