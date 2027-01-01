import "server-only";
import type { PoolClient } from "pg";
import { txAcceso } from "../acceso-db";
import type { Staff } from "../admin";
import type { Bi } from "./fusionar";

/* 24 dic · El dinero no se queda en la cuenta que se va. Mientras la cuenta tenga algo de esta lista, fusionar no sigue (lo mira con las cuentas ya bloqueadas) y la hoja de
   Colas dice qué falta, con la misma lista. Con todo en cero, se fusiona. Las que se fusionaron antes con algo de esto salen en Colas › Cambios sensibles (fusionesConDinero).
   Las condiciones se escriben en ATRAS y en ningún otro sitio. Lo que ya se movió con la persona (sus cobros, sus ayudas) no cuenta para la fusionada.
   Guardián: fusionSinDineroAtras. */
/* ve: la sección que lee el detalle, la misma para el dinero de las dos cuentas (al-unir.ts). */
export type Falta = { k: string; ve: "tx" | "dlv"; t: Bi };
export const DINERO: readonly Falta[] = [
  { k: "saldo", ve: "tx", t: { es: "Saldo de repartidor sin pagar: se le paga solo el lunes, o antes si la persona toca «Cobrar ahora». Si ya no puede cobrarlo, se resuelve con un ajuste en su ficha de Repartidores.", en: "Unpaid driver balance: it is paid automatically on Monday, or sooner if the person taps “Cash out now”. If they can no longer be paid, resolve it with an adjustment in their Drivers page." } },
  { k: "pago", ve: "tx", t: { es: "Un pago de repartidor en camino al banco: espera a que llegue.", en: "A driver payout on its way to the bank: wait until it arrives." } },
  { k: "entrega", ve: "dlv", t: { es: "Una entrega que está haciendo como repartidor: espera a que la termine.", en: "A delivery they are making as a driver: wait until they finish it." } },
  { k: "ajuste", ve: "tx", t: { es: "Un ajuste de su saldo de repartidor sin decidir: apruébalo o recházalo.", en: "An undecided adjustment to their driver balance: approve or reject it." } },
  { k: "premio", ve: "tx", t: { es: "Un premio por recomendar un negocio que se le debe: págaselo antes.", en: "A reward for referring a business that is still owed: pay it first." } },
  { k: "semanal", ve: "tx", t: { es: "Un Mandao de cada semana sin terminar: la persona lo quita, o lo quitas tú en el envío, y lo vuelve a pedir en la cuenta que queda.", en: "An active weekly Mandao: the person removes it, or you remove it in the delivery, and they request it again in the account that stays." } },
  { k: "retencion", ve: "tx", t: { es: "Dinero retenido en su tarjeta: espera a que se cobre o se suelte (7 días como mucho).", en: "Money on hold on their card: wait until it is charged or released (7 days at most)." } },
  { k: "cobro", ve: "tx", t: { es: "Un cobro de una renta, de un plan, de un patrocinio o de una comida por semana en camino, o de un evento con comida o una mesa: espera a que el banco conteste.", en: "A rental, plan, sponsorship, weekly meals, food event or table charge on its way: wait for the bank to answer." } },
  { k: "plan", ve: "tx", t: { es: "Un plan que se cobra cada mes con su tarjeta: la tarjeta no pasa a la otra cuenta. Dile: «Entra con la cuenta que vas a dejar, abre tu plan y toca Cancelar el plan. Cuando estén unidas, lo empiezas otra vez con tu tarjeta».", en: "A plan charged every month to their card: the card does not move to the other account. Tell them: “Sign in with the account you are leaving, open your plan and tap Cancel the plan. Once they are merged, start it again with your card”." } },
  { k: "renta", ve: "tx", t: { es: "Una renta sin cerrar que se cobra a su tarjeta: la tarjeta no pasa a la otra cuenta. Dile: «Si no la has recogido, abre tu renta y toca Ya no la necesito, o pídele al negocio que la cancele. Si ya la tienes, devuélvela y espera a que se cierre».", en: "An open rental charged to their card: the card does not move to the other account. Tell them: “If you have not picked it up, open your rental and tap No longer needed, or ask the business to cancel it. If you already have it, return it and wait for it to close”." } },
  { k: "patrocinio", ve: "tx", t: { es: "Un patrocinio que se renueva con su tarjeta: el negocio apaga la renovación, u otra persona del negocio pone la suya.", en: "A sponsorship that renews with their card: the business turns off the renewal, or someone else at the business adds their own." } },
  { k: "comida", ve: "tx", t: { es: "Un plan de comida por semana sin terminar: la tarjeta no pasa a la otra cuenta. Dile: «Entra con la cuenta que vas a dejar, abre tu comida por semana y toca Terminar. Cuando estén unidas, te apuntas otra vez con tu tarjeta».", en: "A weekly meals plan that hasn’t ended: the card does not move to the other account. Tell them: “Sign in with the account you are leaving, open your weekly meals and tap End plan. Once they are merged, sign up again with your card”." } },
  { k: "evento", ve: "tx", t: { es: "Un evento con comida al que le falta un pago: la tarjeta no pasa a la otra cuenta. Dile: «Entra con la cuenta que vas a dejar, abre tu evento y paga lo que falta, o cancélalo; si tu chef va cada semana, termina el plan. Después se unen».", en: "A food event with a balance due: the card does not move to the other account. Tell them: “Sign in to the account you are leaving, open your event and pay the balance, or cancel it; if your chef comes every week, end the plan. Then they can be merged.”" } },
  { k: "mesa", ve: "tx", t: { es: "La garantía de una mesa sin cerrar: espera a que pase la reservación o a que se cancele; si está por cobrar, en disputa o por devolver, decídela en Transacciones.", en: "An open table guarantee: wait until the reservation passes or is cancelled; if it is to be charged, disputed or owed back, decide it in Transactions." } },
  { k: "devolucion", ve: "tx", t: { es: "Una devolución sin terminar: espera a que llegue o resuélvela en Transacciones.", en: "An unfinished refund: wait until it arrives or resolve it in Transactions." } },
  { k: "reclamo", ve: "tx", t: { es: "Un reclamo abierto: una ayuda con un pedido, un daño de una renta, una entrega, un cobro en efectivo que subió tarde o una disputa del banco. Ciérralo antes.", en: "An open claim: help with an order, a rental damage, a delivery, a cash payment sent in late or a bank dispute. Close it first." } },
];
/* Solo cuenta lo que alguien puede resolver: una devolución que Stripe rechazó cuenta mientras su alerta siga abierta, también la que solo quedó en una alerta por decidir (devolucion_solo_en_alerta, 1174: la misma lista que espera la purga), y una ayuda ya contestada espera a la persona, no al equipo (y pasa
   con ella). La que se manda de vuelta porque un cobro salió de más (gateway_refunds) se busca por quien pagó ese cobro. Lo que un negocio tiene por cobrar es del negocio:
   quien es dueña o de su equipo no se fusiona (fusionar.ts); pero quien pagó un patrocinio puede ya no ser de su equipo, y se busca por quien pagó. Las cuotas de un plan de pagos van con su operación, que pasa. Una retención que nadie contestó deja de existir a los 7 días.
   25 dic · Lo que se cobra después con la tarjeta guardada: un plan activo, o en una pausa que termina sola, y una renta sin cerrar. El plan que paró el banco no cobra más y pasa: en la cuenta
   que queda pide otra tarjeta. En una ya fusionada cuentan los que pasaron y siguen con la tarjeta de ella, hasta que la persona ponga una suya o terminen.
   La consulta, fija y una sola (la comprueba sql9u): de cada cuenta de $1, las claves de DINERO que tiene sin resolver. */
const CON_TARJETA = `case when exists (select 1 from plan_subscriptions s where s.user_id in (u.id, cuenta_que_queda(u.id)) and (s.user_id = u.id or (tarjeta_ajena(s.payment_method, s.user_id) and not tarjeta_ajena(s.payment_method, u.id)))
         and (s.status = 'active' or (s.status = 'paused' and (s.paused_until is not null or s.account_wait_at is not null or s.pause_reason is not null))))
      then 'plan' end,
    case when exists (select 1 from rentals r where r.user_id in (u.id, cuenta_que_queda(u.id)) and (r.user_id = u.id or (tarjeta_ajena(r.payment_method, r.user_id) and not tarjeta_ajena(r.payment_method, u.id)))
         and (r.status in ('held', 'out') or (r.status = 'back' and r.settle_cents is null and (coalesce(r.late_status in ('asked', 'disputed', 'accepted'), false) or (r.gap_cents > 0 and coalesce(r.gap_decided_cents, 1) > 0) or coalesce(r.damage_status in ('asked', 'disputed', 'accepted'), false)))))
      then 'renta' end,
    case when exists (select 1 from operations o join catering_eventos e on e.operation_id = o.id where o.user_id = u.id and o.status = 'confirmed' and e.resto in ('por_cobrar', 'fallo'))
       or exists (select 1 from chef_semanas w where w.user_id = u.id and w.estado <> 'terminado')
      then 'evento' end`;
const ATRAS = `select u.id::text, array_remove(array[
    case when exists (select 1 from driver_balances b where b.user_id = u.id and b.balance_cents <> 0)
       or exists (select 1 from leg_charges l where l.driver_user = u.id and l.driver_cents > 0 and (l.status in ('pending', 'held') or (l.status in ('captured', 'partially_refunded', 'refunded') and not exists (select 1 from driver_ledger e where e.charge_id = l.id))))
      then 'saldo' end,
    case when exists (select 1 from driver_payouts y where y.user_id = u.id and y.status in ('created', 'in_transit'))
      then 'pago' end,
    case when exists (select 1 from delivery_drivers v join delivery_legs t on t.driver_id = v.id where v.user_id = u.id and t.status in ('accepted', 'at_pickup', 'picked_up', 'at_dropoff', 'returning'))
      then 'entrega' end,
    case when exists (select 1 from driver_adjust_requests a where a.user_id = u.id and a.status = 'pending')
      then 'ajuste' end,
    case when exists (select 1 from business_referrals b where b.promoter_user_id = u.id and b.status = 'calificado')
      then 'premio' end,
    case when exists (select 1 from mandao_recurrences m where m.user_id = u.id and m.status <> 'ended')
      then 'semanal' end,
    case when exists (select 1 from payments p where p.user_id = u.id and p.status = 'held') or exists (select 1 from leg_charges l where l.payer_user = u.id and l.status in ('pending', 'held'))
       or exists (select 1 from card_attempts k where k.user_id = u.id and k.status in ('enviado', 'sin_respuesta', 'revisar') and k.sent_at > now() - interval '7 days')
      then 'retencion' end,
    case when exists (select 1 from offsession_charges f where f.payer_user_id = u.id and f.kind in ('plan', 'renta', 'patrocinio_negocio', 'patrocinio_evento', 'semana', 'catering', 'mesa_qr') and f.status = 'pending')
       or exists (select 1 from subscription_charges f where f.payer_user_id = u.id and f.status = 'pending')
      then 'cobro' end,
    ${CON_TARJETA},
    case when exists (select 1 from sponsorships s where s.payer_user_id = u.id and s.status in ('activo', 'reservado') and s.card_pm is not null and s.auto_renew)
       or exists (select 1 from event_sponsorships s where s.payer_user_id = u.id and s.status in ('activo', 'reservado') and s.card_pm is not null and s.auto_renew)
      then 'patrocinio' end,
    case when exists (select 1 from reservation_guarantees g where g.user_id = u.id and g.status in ('active', 'due', 'disputed', 'charging', 'owed_back'))
      then 'mesa' end,
    case when exists (select 1 from semana_clientes w where w.user_id = u.id and w.estado <> 'terminado')
      then 'comida' end,
    case when exists (select 1 from leg_charge_refunds r join leg_charges l on l.id = r.charge_id where l.payer_user = u.id and (r.status in ('awaiting', 'pending') or (r.status = 'failed' and exists (select 1 from money_alerts a where a.kind = 'refund_failed' and a.subject_id = 'leg_charge_refunds:' || r.id
         and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_a_mano', 'resuelta_sola')))))
       or exists (select 1 from refunds r where r.payment_id in (select p.id from payments p where p.user_id = u.id) and r.status = 'pending') or exists (select 1 from support_refunds r where r.payment_id in (select p.id from payments p where p.user_id = u.id) and r.status = 'pending')
       or exists (select 1 from gateway_refunds z where z.manual_at is null and (z.status = 'pending' or (z.status = 'failed' and exists (select 1 from money_alerts a where a.kind = 'extra_refund_stuck' and a.subject_id = z.id::text
         and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_a_mano', 'resuelta_sola'))))
         and (exists (select 1 from offsession_charges y where z.subject_kind = 'offsession_charges' and y.id = z.subject_id and y.payer_user_id = u.id) or exists (select 1 from subscription_charges y where z.subject_kind = 'subscription_charges' and y.id = z.subject_id and y.payer_user_id = u.id)
           or exists (select 1 from hold_renewals y join payments p on p.id = y.payment_id where z.subject_kind = 'hold_renewals' and y.id = z.subject_id and p.user_id = u.id)))
       or exists (select 1 from sponsorship_refunds z join sponsorship_payments y on y.id = z.payment_id where y.payer_user_id = u.id and z.manual_at is null and (z.status = 'pending' or (z.status = 'failed' and exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'sponsorship_refunds:' || z.id
         and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_a_mano', 'resuelta_sola')))))
       or devolucion_solo_en_alerta(array[u.id])
      then 'devolucion' end,
    case when exists (select 1 from help_requests h where h.user_id = u.id and h.status in ('open', 'escalated')) or exists (select 1 from rentals x where x.user_id = u.id and x.damage_status in ('asked', 'disputed'))
       or exists (select 1 from delivery_incidents i where i.driver_user = u.id and i.status = 'open')
       or exists (select 1 from delivery_late_steps s where s.driver_user = u.id and s.status = 'open')
       or exists (select 1 from operations o join delivery_incidents i on i.operation_id = o.id and i.status = 'open' where o.user_id = u.id)
       or exists (select 1 from payments p join disputes d on d.payment_id = p.id where p.user_id = u.id and d.status in ('needs_response', 'under_review'))
       or exists (select 1 from leg_charges l join disputes d on d.leg_charge_id = l.id where l.payer_user = u.id and d.status in ('needs_response', 'under_review'))
      then 'reclamo' end
  ]::text[], null) as k from users u where u.id = any ($1::uuid[])`;
/* Con el detalle de lo que el rol ve; de lo demás, una vez, que hay algo. */
const textos = (K: string[], s: Staff): Bi[] => {
  const L = DINERO.filter((f) => K.includes(f.k)), ve = L.filter((f) => s.puede(f.ve, "ver")).map((f) => f.t);
  return ve.length === L.length ? ve : [...ve, { es: "Algo por resolver: lo ve quien tiene acceso a Transacciones o a Repartidores.", en: "Something to resolve: someone with access to Transactions or Drivers can see it." }];
};

/* Lo que falta por resolver de UNA cuenta, en el orden de la lista. */
export async function dineroAtras(c: PoolClient, uid: string): Promise<Falta[]> {
  const K = (await c.query<{ id: string; k: string[] }>(ATRAS, [[uid]])).rows[0]?.k ?? [];
  return DINERO.filter((f) => K.includes(f.k));
}

export type FusionConDinero = { id: string; nombre: string | null; queda: string | null; at: string; tz: string | null; faltan: Bi[] };
/* Colas › Cambios sensibles: las cuentas ya fusionadas que tienen algo atrás, de las ciudades del rol. Sin montos: están en la ficha de la persona, con su permiso. */
export async function fusionesConDinero(s: Staff): Promise<{ L: FusionConDinero[]; hay: number }> {
  if (!s.puede("usr", "ver")) return { L: [], hay: 0 };
  return txAcceso({ equipo: s.id }, async (c) => {
    const F = (await c.query<Omit<FusionConDinero, "faltan">>(
      `select u.id::text, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as nombre, nullif(trim(coalesce(h.first_name, '') || ' ' || coalesce(h.last_name, '')), '') as queda, m.at, ci.timezone as tz
         from account_merges m join users u on u.id = m.from_user_id join users h on h.id = m.to_user_id left join cities ci on ci.id = u.home_city_id
        where u.status = 'merged' and ($1::text[] is null or u.home_city_id = any ($1::text[])) order by m.at desc limit 5000`, [s.cities.length ? s.cities : null])).rows;
    if (!F.length) return { L: [], hay: 0 };
    const K = new Map((await c.query<{ id: string; k: string[] }>(ATRAS, [F.map((x) => x.id)])).rows.map((x) => [x.id, x.k]));
    const T = F.map((x) => ({ ...x, faltan: textos(K.get(x.id) ?? [], s) })).filter((x) => x.faltan.length);
    return { L: T.slice(0, 100), hay: T.length };
  });
}
