-- 0249 · El plan del Hogar: el «no» de un cobro fuera de sesión se aplica una vez por intención, y el negocio sin cuenta de cobro ya no cuenta como un «no»
-- del banco (LAUNCH 9q, 29 nov: «La misma clase del corte (1) en el plan del Hogar» y «El plan del Hogar cuenta "el negocio no tiene cuenta de cobro" como
-- un "no" del banco»).
--   (1) offsession_charges.fail_step · Lo que un «no» deja en su flujo se debe desde el rechazo, como el «cambia la tarjeta» de la renta al recogerla (0232).
--       Antes iba en dos pasos sin transacción común: la intención se rechazaba (cobro-fuera › terminarCobro, rechazarSinCobro, terminarVieja) y DESPUÉS su
--       flujo contaba el fallo (planes › rechazoPlan: el fallo, el reintento o la pausa, su renglón y su aviso; rentas › los días tarde: «sin cobrar, se
--       arregla en el local», su renglón y sus avisos; «un día más»: su renglón). Si el proceso se cortaba en medio, el plan seguía activo sin el fallo ni el
--       reintento y el barrido siguiente anotaba OTRA intención para el mismo mes y la cobraba en el acto, sin contar el fallo ni avisar; en los días tarde
--       se perdían el renglón y los avisos (y late_cents seguía diciendo lo que no se cobró). Ahora:
--         fail_step     null: nada que aplicar · 'owed': la intención se rechazó por un «no» (del banco, o el cliente no lo confirmó con su banco) y su flujo
--                       todavía no lo aplicó · 'done': aplicado UNA vez, en la misma transacción que lo que hace el flujo · 'skipped': lo que pagaba ya no lo
--                       esperaba (el plan cambió de mes, se pausó o se canceló, o el cliente ya cambió la tarjeta; la renta ya tenía otro cobro): nada se aplicó.
--         fail_step_at  cuándo quedó 'done' o 'skipped' (lo pone la base).
--       'owed' solo entra con el rechazo (pending → failed, en la MISMA sentencia) de una intención del plan del Hogar o de los días tarde o «un día más» de
--       una renta (la de recoger va por card_ask, 0232; la renovación de un patrocinio termina con su motivo, patrocinio › renovRechazada); después solo
--       avanza owed → done | skipped, una vez. Lo que nunca llegó a Stripe, lo devuelto y lo soltado sin mandar no son un «no»: no deben nada. Las
--       intenciones rechazadas antes de esta migración no tienen fail_step: nadie las toca (su fallo lo aplicó su flujo de entonces).
--       El índice parcial: lo que el barrido mira cada vuelta (solo lo que se debe; lo aplicado sale del índice).
--   (2) plan_subscriptions.account_wait_at · El plan que espera la cuenta de cobro del negocio (DECISIÓN TOMADA, docs/REVISION.md): sin cuenta de cobro del
--       negocio (Stripe sin charges_enabled), el cobro del mes ya no cuenta como un «no» del banco del cliente («Tu banco rechazó el cobro» y, al tercero,
--       «cambia la tarjeta», cuando el problema es del negocio). El plan queda en pausa SIN contar un fallo (status 'paused', paused_until nulo y esta marca:
--       cuándo empezó a esperar), sin visitas ni cobros, con el aviso al cliente, al negocio (que conecte su cuenta) y una alerta al equipo, una vez; cuando
--       el negocio la conecta, sigue solo como «Reanudar» (la próxima visita y su cobro ese día). Esperando = status 'paused' y la marca; en cualquier otro
--       estado la marca no dice nada (la app anterior puede reanudarlo durante el despliegue sin romper nada). El índice parcial: los que esperan, por negocio
--       (el barrido mira si su negocio ya tiene la cuenta).
--   (3) money_alerts.kind 'account_missing' («Un negocio con planes y sin su cuenta de cobro»): una por negocio mientras tenga planes esperando (la abre el
--       primero que espera; se cierra sola cuando ninguno espera).
--   (4) Las plantillas plan_espera_negocio y plan_sigue (cliente: SMS si no hay push, como plan_rechazo) y biz_plan_sin_cuenta (negocio).
-- Lo que esperan las lecturas y las escrituras: las dos columnas son nuevas y nulas (no reescriben las tablas) y sus índices parciales nacen vacíos;
-- money_alerts es diminuta (el check se valida al momento). Con el tope de migracionConTope.
-- compatible: las columnas son nuevas y nulas y la app anterior no las lee ni las escribe (sus INSERT y UPDATE de offsession_charges y plan_subscriptions siguen valiendo: el disparador nuevo solo mira fail_step, y en el INSERT lo deja nulo); el check de money_alerts.kind solo suma un valor que la app anterior nunca escribe; las plantillas son nuevas. Durante el despliegue la app anterior sigue aplicando el «no» en dos pasos (sus intenciones rechazadas quedan sin fail_step y la nueva no las toca) y sigue contando el negocio sin cuenta como un «no»; si reanuda o cambia la tarjeta de un plan que espera, el plan vuelve a activo y la app nueva lo vuelve a poner a esperar sin repetir los avisos (su llave es el mes).
-- Idempotente; nada se borra.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- (1) Lo que un «no» deja en su flujo, una vez por intención.
alter table offsession_charges add column if not exists fail_step text check (fail_step in ('owed', 'done', 'skipped'));
alter table offsession_charges add column if not exists fail_step_at timestamptz;

-- Un disparador aparte (offsession_charges_antes de 0203, offsession_charges_deposito de 0231 y offsession_charges_tarjeta de 0232 siguen igual).
create or replace function offsession_charges_fallo() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.fail_step := null; new.fail_step_at := null; return new; end if;
  if new.fail_step is distinct from old.fail_step
     and not ((old.fail_step is null and new.fail_step = 'owed' and old.status = 'pending' and new.status = 'failed'
               and (new.kind = 'plan' or (new.kind = 'renta' and new.detail->>'que' in ('tarde', 'dia'))))
           or (old.fail_step = 'owed' and new.fail_step in ('done', 'skipped'))) then
    raise exception 'cobro_fuera_fallo: % no pasa a %', coalesce(old.fail_step, 'nada'), coalesce(new.fail_step, 'nada');
  end if;
  if new.fail_step in ('done', 'skipped') and new.fail_step is distinct from old.fail_step then new.fail_step_at := now();
  elsif new.fail_step_at is distinct from old.fail_step_at then raise exception 'cobro_fuera_fallo: fail_step_at lo pone la base';
  end if;
  return new;
end $$;
drop trigger if exists offsession_charges_fallo on offsession_charges;
create trigger offsession_charges_fallo before insert or update on offsession_charges for each row execute function offsession_charges_fallo();
create index if not exists offsession_charges_fallo_idx on offsession_charges (closed_at) where fail_step = 'owed';

-- (2) El plan que espera la cuenta de cobro del negocio.
alter table plan_subscriptions add column if not exists account_wait_at timestamptz;
create index if not exists plan_subs_espera_cuenta_idx on plan_subscriptions (business_id) where status = 'paused' and account_wait_at is not null;

-- (3) La alerta del equipo. money_alerts es diminuta (una fila por incidente del dinero): el check se valida al momento.
alter table money_alerts drop constraint if exists money_alerts_kind_check;
alter table money_alerts add constraint money_alerts_kind_check
  check (kind in ('refund_stuck', 'transfer_reversal_stuck', 'dispute_due', 'recon_diff', 'recon_no_corrio', 'payout_failed', 'refund_failed', 'charge_unapplied',
                  'transfer_stuck', 'charge_stuck', 'offsession_stuck', 'offsession_unapplied', 'gateway_review', 'hold_stuck', 'extra_refund_stuck', 'notice_stuck',
                  'account_missing')) not valid;
alter table money_alerts validate constraint money_alerts_kind_check;

-- (4) Las plantillas.
insert into notif_templates (key, grp, pref, sms, sms_mode, push, push_private, app, biz_pref, title, body) values
  ('plan_espera_negocio', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "Tu plan está en espera", "en": "Your plan is on hold"}',
   '{"es": "{negocio} todavía no puede cobrar {plan} en la app porque no ha conectado su cuenta de cobro: no se cobró nada y no hay visitas hasta que la conecte. No tienes que hacer nada; te avisamos cuando siga.", "en": "{negocio} cannot charge {plan} in the app yet because they have not connected their payout account: nothing was charged and there are no visits until they connect it. You do not need to do anything; we will let you know when it continues."}'),
  ('plan_sigue', 'tx', null, true, 'sin_push', true, false, 'cliente', null, '{"es": "Tu plan sigue", "en": "Your plan continues"}',
   '{"es": "{negocio} ya puede cobrar {plan} en la app: tu próxima visita es el {dia} y ese día se cobra el mes.", "en": "{negocio} can now charge {plan} in the app: your next visit is on {dia} and the month is charged that day."}'),
  ('biz_plan_sin_cuenta', 'tx', null, true, 'sin_push', true, false, 'negocio', null, '{"es": "Conecta tu cuenta de cobro", "en": "Connect your payout account"}',
   '{"es": "No se pudo cobrar el plan de {cliente} ({plan}): tu negocio no tiene su cuenta de cobro conectada. El plan espera sin visitas ni cobros hasta que la conectes en Cobros y plan.", "en": "The plan for {cliente} ({plan}) could not be charged: your business does not have its payout account connected. The plan waits with no visits or charges until you connect it in Payouts and plan."}')
on conflict (key) do nothing;

commit;
