-- 0307 · Encargo 9w-12p2. Solo expande; nada se borra (estados).
-- LAUNCH «Alerta "resuelta" a secas sobre una reversión pendiente o fallida (9w-12o2)» · Lo retenido de un repartidor (driver_retenido, 0278) solo se suelta
-- cuando la reversión de su pago fallido queda hecha (la consulta a Stripe) o resuelta a mano. Marcar «resuelta» a secas su alerta (transfer_reversal_stuck,
-- o la gateway_review de esa reversión) la sacaba de la vista con la reversión todavía pendiente o fallida: el dinero quedaba retenido para siempre y sin
-- nadie mirándolo. Ahora:
--   (1) dinero_alerta_retiene(kind, sujeto): LA regla de «esta alerta todavía retiene dinero» (la usa la lista de alertas para no ofrecer «Resuelta»).
--       Hoy: la reversión de un pago de repartidor (driver_payout_reversals) pendiente o fallida y sin resolver a mano, por su transfer_reversal_stuck o su
--       gateway_review. Las demás alertas de dinero no retienen nada que solo una persona pueda soltar (la intención la sigue el barrido o ya tiene su regla:
--       la refund_failed de boletos, evt_liq_fallida_abierta, la frena la app; una nota «resuelta» de antes de su arreglo la conserva una prueba).
--   (2) money_alert_notes_resuelta_retiene: la base no deja anotar «resuelta» sobre una alerta así. Se cierra sola por la consulta («hecha», nota
--       'resuelta_sola') o con «Resolver a mano» ('resuelta_a_mano'). Las demás notas no cambian.
--   (3) Las que ya se marcaron «resuelta» con la reversión todavía pendiente o fallida vuelven a estar abiertas: una nota 'reabierta_sola' (sin persona),
--       una vez, diciendo por qué. Nada se borra: la nota «resuelta» de antes se queda.
-- compatible: una función y un trigger nuevos; la app anterior seguía ofreciendo «Resuelta» en esos casos y ahora la base la rechaza con su mensaje
-- (dinero_alerta_retiene), sin cambiar nada.
begin;

create or replace function dinero_alerta_retiene(k text, sujeto text) returns boolean language sql stable as $$
  select case
    when k in ('transfer_reversal_stuck', 'gateway_review') and sujeto ~ '^driver_payout_reversals:[0-9]{1,18}$'
      then exists (select 1 from driver_payout_reversals z where z.id = split_part(sujeto, ':', 2)::bigint and z.manual_at is null and z.status in ('pending', 'failed'))
    else false end
$$;

create or replace function money_alert_notes_resuelta_retiene() returns trigger language plpgsql as $$
declare a money_alerts;
begin
  if new.action <> 'resuelta' then return new; end if;
  select * into a from money_alerts x where x.id = new.alert_id;
  if a.id is not null and dinero_alerta_retiene(a.kind, a.subject_id) then
    raise exception 'dinero_alerta_retiene: la alerta % todavía retiene dinero (%): se cierra sola por la consulta o con «Resolver a mano»', a.id, a.subject_id;
  end if;
  return new;
end $$;
drop trigger if exists money_alert_notes_resuelta_retiene on money_alert_notes;
create trigger money_alert_notes_resuelta_retiene before insert on money_alert_notes for each row execute function money_alert_notes_resuelta_retiene();

-- (3) Las que quedaron «resuelta» a secas sobre lo que todavía retiene: otra vez abiertas (una vez).
insert into money_alert_notes (alert_id, action, staff_id, note)
select a.id, 'reabierta_sola', null, 'Se reabre: la reversión sigue pendiente o fallida y retiene el dinero del repartidor. Se cierra sola por la consulta o con «Resolver a mano». · Reopened: the reversal is still pending or failed and holds the driver''s money. It closes by itself through the query or with «Resolve manually».'
  from money_alerts a
 where a.kind in ('transfer_reversal_stuck', 'gateway_review') and a.subject_id ~ '^driver_payout_reversals:[0-9]{1,18}$'
   and dinero_alerta_retiene(a.kind, a.subject_id)
   and (select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1) = 'resuelta';

commit;
