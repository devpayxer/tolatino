-- 0239 · Un aviso que no llegó tiene su propio tipo de alerta del dinero (LAUNCH 9q «Las alertas de un aviso que no llegó salen como «una retención
-- atascada»», 28 nov). La alerta del aviso de lo aplicado en una cancelación tarde que no le llegó a nadie (aviso:<cobro>, lib/cobros.ts ›
-- alertarAvisoTarde) y la del «cambia la tarjeta» de una renta que no quedó con todos sus reintentos (tarjeta:<intención>, lib/rentas.ts ›
-- alertarTarjeta) se anotaban como hold_stuck porque era «lo del dinero que el barrido ya no arregla solo» y no había otro tipo: el equipo leía
-- «Retención renovada sin respuesta» en Planes y «Dinero: una retención atascada» en su aviso, y ninguna retención estaba atascada.
--   (1) El tipo nuevo, notice_stuck («Un aviso que no llegó» · «A notice that didn't arrive»): el check de money_alerts.kind lo suma.
--   (2) Las ABIERTAS hold_stuck de esos dos sujetos pasan a notice_stuck (sus notas cuelgan de su id: van con ellas). Las cerradas (resuelta, resuelta a
--       mano o cerrada sola) se quedan como estaban: nada se borra ni se reescribe lo ya resuelto. Si el sujeto ya tiene su notice_stuck, la hold_stuck no se
--       mueve (una por tipo y objeto: el unique (kind, subject_id) no se rompe). Se puede aplicar otra vez sin cambiar nada más.
--   (3) Una alerta por aviso aunque vengan dos tipos: un aviso:<cobro> o tarjeta:<intención> que ya tiene su alerta (hold_stuck o notice_stuck,
--       abierta o cerrada) no abre otra, con cualquiera de los dos tipos (el insert no anota nada y alertar dice false: el equipo no recibe otro aviso).
--       Dos a la vez con el mismo sujeto esperan uno al otro (candado de la transacción por el sujeto). Así una cerrada de antes de 0239 (hold_stuck)
--       sigue siendo LA alerta de ese aviso, y la app anterior, que sigue escribiendo hold_stuck, no repite la que ya se movió a notice_stuck.
-- Idempotente; nada se borra.
-- compatible: el check solo suma un valor (la app anterior sigue escribiendo hold_stuck para estos sujetos y vale igual, y nunca escribe notice_stuck); el disparador nuevo solo deja de anotar una segunda alerta del mismo aviso (para la app anterior, alertar dice false como cuando ya existía, y su barrido de la cancelación tarde, que buscaba la hold_stuck ya movida, no le avisa otra vez al equipo); lo movido solo cambia de tipo y la app anterior lo sigue viendo en la lista con su detalle y sus notas.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- (1) El tipo nuevo. money_alerts es diminuta (una fila por incidente del dinero): el check se valida al momento.
alter table money_alerts drop constraint if exists money_alerts_kind_check;
alter table money_alerts add constraint money_alerts_kind_check
  check (kind in ('refund_stuck', 'transfer_reversal_stuck', 'dispute_due', 'recon_diff', 'recon_no_corrio', 'payout_failed', 'refund_failed', 'charge_unapplied',
                  'transfer_stuck', 'charge_stuck', 'offsession_stuck', 'offsession_unapplied', 'gateway_review', 'hold_stuck', 'extra_refund_stuck', 'notice_stuck')) not valid;
alter table money_alerts validate constraint money_alerts_kind_check;

-- (3) Una alerta por aviso, con cualquiera de los dos tipos.
create or replace function money_alerts_un_aviso() returns trigger language plpgsql as $$
begin
  if new.kind in ('hold_stuck', 'notice_stuck') and new.subject_id ~ '^(aviso|tarjeta):[0-9]{1,18}$' then
    perform pg_advisory_xact_lock(hashtextextended('money_alerts:' || new.subject_id, 0));
    if exists (select 1 from money_alerts a where a.kind in ('hold_stuck', 'notice_stuck') and a.subject_id = new.subject_id) then return null; end if;
  end if;
  return new;
end $$;
drop trigger if exists money_alerts_un_aviso on money_alerts;
create trigger money_alerts_un_aviso before insert on money_alerts for each row execute function money_alerts_un_aviso();

-- (2) Las abiertas pasan al tipo nuevo. money_alerts es de solo inserción (dinero_solo_insercion): su disparador se apaga SOLO para este cambio, dentro de
--     esta transacción (como 0203), y se vuelve a encender antes de terminar.
alter table money_alerts disable trigger money_alerts_no_cambia;
update money_alerts a set kind = 'notice_stuck'
 where a.kind = 'hold_stuck' and a.subject_id ~ '^(aviso|tarjeta):[0-9]{1,18}$'
   and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_a_mano', 'resuelta_sola')
   and not exists (select 1 from money_alerts b where b.kind = 'notice_stuck' and b.subject_id = a.subject_id);
alter table money_alerts enable trigger money_alerts_no_cambia;

commit;
