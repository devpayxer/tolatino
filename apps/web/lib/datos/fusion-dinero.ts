import "server-only";
import type { PoolClient } from "pg";
import { txAcceso } from "../acceso-db";
import type { Staff } from "../admin";
import type { Bi } from "./fusionar";

/* 24 dic · El dinero no se queda en la cuenta que se va. Mientras la cuenta tenga algo de esta lista, fusionar no sigue (lo mira con las cuentas ya bloqueadas) y la hoja de
   Colas dice qué falta, con la misma lista. Con todo en cero, se fusiona. Las que se fusionaron antes con algo de esto salen en Colas › Cambios sensibles (fusionesConDinero).
   Las condiciones se escriben en ATRAS y en ningún otro sitio. Lo que ya se movió con la persona (sus cobros, sus ayudas) no cuenta para la fusionada.
   Guardián: fusionSinDineroAtras. */
export type Falta = { k: string; t: Bi };
export const DINERO: readonly Falta[] = [
  { k: "saldo", t: { es: "Saldo de repartidor sin pagar: págaselo desde Repartidores antes de fusionar.", en: "Unpaid driver balance: pay it out from Drivers before merging." } },
  { k: "pago", t: { es: "Un pago de repartidor en camino al banco: espera a que llegue.", en: "A driver payout on its way to the bank: wait until it arrives." } },
  { k: "ajuste", t: { es: "Un ajuste de su saldo de repartidor sin decidir: apruébalo o recházalo.", en: "An undecided adjustment to their driver balance: approve or reject it." } },
  { k: "premio", t: { es: "Un premio por recomendar un negocio que se le debe: págaselo antes.", en: "A reward for referring a business that is still owed: pay it first." } },
  { k: "semanal", t: { es: "Un Mandao de cada semana sin terminar: la persona lo quita, o lo quitas tú en el envío, y lo vuelve a pedir en la cuenta que queda.", en: "An active weekly Mandao: the person removes it, or you remove it in the delivery, and they request it again in the account that stays." } },
  { k: "retencion", t: { es: "Dinero retenido en su tarjeta: espera a que se cobre o se suelte.", en: "Money on hold on their card: wait until it is charged or released." } },
  { k: "devolucion", t: { es: "Una devolución sin terminar: espera a que llegue o resuélvela en Transacciones.", en: "An unfinished refund: wait until it arrives or resolve it in Transactions." } },
  { k: "reclamo", t: { es: "Un reclamo abierto: una ayuda con un pedido, un daño de una renta, una entrega o una disputa del banco. Ciérralo antes.", en: "An open claim: help with an order, a rental damage, a delivery or a bank dispute. Close it first." } },
];
/* La consulta, fija y una sola (la comprueba sql9u): de cada cuenta de $1, las claves de DINERO que tiene sin resolver. */
const ATRAS = `select u.id::text, array_remove(array[
    case when exists (select 1 from driver_balances b where b.user_id = u.id and b.balance_cents <> 0)
       or exists (select 1 from leg_charges l where l.driver_user = u.id and l.driver_cents > 0 and (l.status in ('pending', 'held') or (l.status = 'captured' and not exists (select 1 from driver_ledger e where e.charge_id = l.id))))
      then 'saldo' end,
    case when exists (select 1 from driver_payouts y where y.user_id = u.id and y.status in ('created', 'in_transit'))
      then 'pago' end,
    case when exists (select 1 from driver_adjust_requests a where a.user_id = u.id and a.status = 'pending')
      then 'ajuste' end,
    case when exists (select 1 from business_referrals b where b.promoter_user_id = u.id and b.status = 'calificado')
      then 'premio' end,
    case when exists (select 1 from mandao_recurrences m where m.user_id = u.id and m.status <> 'ended')
      then 'semanal' end,
    case when exists (select 1 from payments p where p.user_id = u.id and p.status = 'held') or exists (select 1 from leg_charges l where l.payer_user = u.id and l.status in ('pending', 'held'))
      then 'retencion' end,
    case when exists (select 1 from leg_charge_refunds r join leg_charges l on l.id = r.charge_id where l.payer_user = u.id and r.status in ('awaiting', 'pending', 'failed'))
       or exists (select 1 from refunds r where r.payment_id in (select p.id from payments p where p.user_id = u.id) and r.status = 'pending') or exists (select 1 from support_refunds r where r.payment_id in (select p.id from payments p where p.user_id = u.id) and r.status = 'pending')
      then 'devolucion' end,
    case when exists (select 1 from help_requests h where h.user_id = u.id and h.status <> 'resolved') or exists (select 1 from rentals x where x.user_id = u.id and x.damage_status in ('asked', 'disputed'))
       or exists (select 1 from delivery_incidents i left join operations o on o.id = i.operation_id where i.status = 'open' and (i.driver_user = u.id or o.user_id = u.id))
       or exists (select 1 from disputes d where d.status in ('needs_response', 'under_review') and (d.payment_id in (select p.id from payments p where p.user_id = u.id) or d.leg_charge_id in (select l.id from leg_charges l where l.payer_user = u.id)))
      then 'reclamo' end
  ]::text[], null) as k from users u where u.id = any ($1::uuid[])`;
const textos = (K: string[]) => DINERO.filter((f) => K.includes(f.k)).map((f) => f.t);

/* Lo que falta por resolver de UNA cuenta, en el orden de la lista. */
export async function dineroAtras(c: PoolClient, uid: string): Promise<Bi[]> {
  return textos((await c.query<{ id: string; k: string[] }>(ATRAS, [[uid]])).rows[0]?.k ?? []);
}

export type FusionConDinero = { id: string; nombre: string | null; queda: string | null; at: string; tz: string | null; faltan: Bi[] };
/* Colas › Cambios sensibles: las cuentas ya fusionadas que tienen algo atrás, de las ciudades del rol. Sin montos: están en la ficha de la persona, con su permiso. */
export async function fusionesConDinero(s: Staff): Promise<FusionConDinero[]> {
  if (!s.puede("usr", "ver")) return [];
  return txAcceso({ equipo: s.id }, async (c) => {
    const F = (await c.query<Omit<FusionConDinero, "faltan">>(
      `select u.id::text, nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '') as nombre, nullif(trim(coalesce(h.first_name, '') || ' ' || coalesce(h.last_name, '')), '') as queda, m.at, ci.timezone as tz
         from account_merges m join users u on u.id = m.from_user_id join users h on h.id = m.to_user_id left join cities ci on ci.id = u.home_city_id
        where u.status = 'merged' and ($1::text[] is null or u.home_city_id = any ($1::text[])) order by m.at desc limit 5000`, [s.cities.length ? s.cities : null])).rows;
    if (!F.length) return [];
    const K = new Map((await c.query<{ id: string; k: string[] }>(ATRAS, [F.map((x) => x.id)])).rows.map((x) => [x.id, x.k]));
    return F.map((x) => ({ ...x, faltan: textos(K.get(x.id) ?? []) })).filter((x) => x.faltan.length).slice(0, 100);
  });
}
