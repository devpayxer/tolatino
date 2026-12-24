import "server-only";
import type { Staff } from "./admin";
import { qAcceso } from "./acceso-db";
import { db } from "./db";
import { ABIERTO, OPERACION_DELICADA, rotuloReservado } from "./delicado-equipo";
import { motivoCxNegTexto } from "./pedido-cancelar-comun";
import { nombreOTel } from "./nombre-equipo";

/* A-1, pieza 8 · Lo que el Super Admin (Transacciones) ve de los pedidos con salida: los que salieron y nadie cerró (alerta entrega_stuck) y, de uno cerrado,
   quién lo cerró, por qué, qué pasó con el dinero y las pruebas de «nadie abre». Solo lee, en las ciudades del rol de quien mira. */
type Bi = { es: string; en: string };
export type Atascado = { num: string; k: string; bname: string; detalle: Bi; monto: number; at: string };
export async function pedidosSinCerrar(s: Staff): Promise<Atascado[]> {
  return (await db().query<Atascado>(
    `select o.number as num, o.kind as k, case when ${OPERACION_DELICADA("o")} then $2 else b.name end as bname, a.detail as detalle, a.amount_cents::int as monto, to_char(a.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at
       from money_alerts a join operations o on o.id = entero_o_nulo(substr(a.subject_id, 9)) join businesses b on b.id = o.business_id
      where a.kind = 'entrega_stuck' and o.status = 'confirmed' and o.stage = 'on_the_way' and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[]))
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano')
      order by a.at, a.id limit 20`, [s.cities, await rotuloReservado()])).rows;
}

export type CierreTx = { num: string; k: string; bname: string; por: string; quien: string | null; cuando: string; tz: string; motivo: Bi; relato: Bi | null;
  cobros: { st: string; monto: number; devuelto: number }[]; efectivo: boolean;
  pruebas: { llego: string | null; llamadas: number; foto: string | null; rep: string | null } | null };
export async function cierreDeTx(s: Staff, numero: string): Promise<CierreTx | null> {
  if (!/^(?:[AM]-)?\d{1,12}$/.test(numero)) return null;
  const o = (await db().query<{ id: string; num: string; k: string; bname: string; por: string; m: string; det: { cxNeg?: { m: string; t: string | null }; cxEq?: { m: string; t: string | null } }; cuando: string; tz: string; pago: boolean }>(
    `select o.id::text, o.number as num, o.kind as k, b.name as bname, o.cancelled_by as por, o.cancel_reason as m, o.details as det, zona_ciudad(o.city_id) as tz, to_char(o.cancelled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as cuando, o.pay_mode = 'app' as pago
       from operations o join businesses b on b.id = o.business_id
      where o.number = $1 and o.status = 'cancelled' and o.kind in ('order', 'market_order', 'hold') and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))
        and (not ${OPERACION_DELICADA("o")} or ${ABIERTO("operation", "$3", "o.id::text")})`, [numero, s.cities, s.id])).rows[0]; // S-99 · lo reservado, con el caso abierto
  if (!o) return null;
  const ev = (await db().query<{ nota: Bi | null; quien: string | null }>(
    `select e.note as nota, (select ${nombreOTel("u")} from users u where u.id = uuid_o_nulo(e.actor_id)) as quien
       from operation_events e where e.operation_id = $1::bigint and e.kind in ('not_delivered', 'cancelled') order by e.at desc, e.id desc limit 1`, [o.id])).rows[0] ?? null;
  const a = (await db().query<{ x: { pruebas?: { llego: string | null; llamadas: number; foto: string | null }; repartidor?: { rep: string } | null } }>(
    `select after as x from audit_entries where action = 'pedido.no_entregado' and target_kind = 'operation' and target_id = $1 order by id desc limit 1`, [o.id])).rows[0]?.x;
  const cobros = (await qAcceso<{ st: string; monto: number; devuelto: number }>({ equipo: s.id },
    `select p.status as st, case when p.status in ('held', 'released') then coalesce(p.held_cents, p.amount_cents) else p.amount_cents end as monto, p.refunded_cents as devuelto
       from payments p where p.operation_id = $1::bigint and p.kind in ('full', 'extra') order by p.id`, [o.id])).rows;
  const cx = o.por === "admin" ? o.det?.cxEq : o.det?.cxNeg;
  return { num: o.num, k: o.k, bname: o.bname, por: o.por, quien: ev?.quien ?? null, cuando: o.cuando, tz: o.tz, motivo: motivoCxNegTexto(cx?.m ?? o.m, cx?.t ?? null), relato: ev?.nota ?? null, cobros, efectivo: !o.pago,
    pruebas: a?.pruebas ? { ...a.pruebas, rep: a.repartidor?.rep ?? null } : null };
}
