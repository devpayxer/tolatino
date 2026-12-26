import "server-only";
import { qAcceso } from "./acceso-db";
import { planSoltado } from "./apartado-soltar";
import { dineroPlanSoltado } from "./apartado-soltar-comun";
import { devDeLaLlave } from "./cobros";
import { db } from "./db";
import { MOTIVO_TARDE_L, type CierreTarde } from "./pedido-tarde-comun";
import { cierreTarde } from "./pedido-tarde";
import { dineroAlCancelarVarios, type DevCancelar } from "./devolucion-cancelar";
import { usd } from "./dinero-comun";
import { conLoYaDevuelto } from "./devuelto-total";
import { dineroNoEntregadoCliente } from "./encargo-no-entregado";
import { esNoEntrega, NO_ENTREGA_L, type NoEntrega } from "./encargo-no-entregado-comun";
import { enRevision, llaveCancelado } from "./mercado";
import { motivoCxNegTexto } from "./pedido-cancelar-comun";

/* A-1, pieza 8 · Lo que la página de quien pidió dice de un pedido que se cerró sin que él lo cancelara: no se entregó, lo canceló el negocio ya aceptado o lo
   canceló el equipo de To'Latino. Solo lee (no mueve dinero): el motivo y la frase del dinero salen de los cobros, con los mismos textos que los avisos. */
type Bi = { es: string; en: string };
export type CierreCliente = { noEntregado: NoEntrega | null; por: "negocio" | "equipo"; motivo: Bi; dinero: Bi; tarde?: CierreTarde /* S-89 · se cerró por ir tarde o porque nadie lo recogió */ };
const limpio = (t: Bi): Bi => ({ es: t.es.trim(), en: t.en.trim() });

export async function cierreDelCliente(userId: string, numero: string): Promise<CierreCliente | null> {
  const o = (await db().query<{ id: string; kind: string; por: string | null; m: string | null; det: { cxNeg?: { m: string; t: string | null }; cxEq?: { m: string; t: string | null } }; pago: boolean; enc: boolean; plan: boolean }>(
    `select o.id::text, o.kind, o.cancelled_by as por, o.cancel_reason as m, o.details as det, o.pay_mode = 'app' as pago, exists (select 1 from operation_encargos e where e.operation_id = o.id) as enc, exists (select 1 from layaway_plans lp where lp.operation_id = o.id) as plan
       from operations o where o.number = $1 and o.user_id = $2 and o.status = 'cancelled' and o.kind in ('order', 'market_order', 'hold') and not o.mayoreo`, [numero, userId])).rows[0];
  if (o?.kind === "order") {
    const t = (await cierreTarde({ usuario: userId }, numero))?.cliente;
    if (t) return { noEntregado: null, por: "negocio", motivo: MOTIVO_TARDE_L[t.m], dinero: t.dinero, tarde: t };
  }
  if (!o || (o.por !== "business" && o.por !== "admin")) return null;
  const por = o.por === "admin" ? ("equipo" as const) : ("negocio" as const);
  // Un encargo con fecha que canceló el negocio o no se entregó ya lo dice su propia página.
  if (o.enc && por === "negocio") return null;
  if (!o.enc && esNoEntrega(o.m)) return { noEntregado: o.m, por, motivo: NO_ENTREGA_L[o.m], dinero: limpio(await dineroNoEntregadoCliente(o.id)) };
  const cx = por === "equipo" ? o.det?.cxEq : o.det?.cxNeg;
  if (!cx) return null;
  // TIE-0 · S4 · Un plan de pagos que soltó la tienda (o el equipo): lo abonado vuelve entero; se lee de sus cobros.
  if (o.plan) return { noEntregado: null, por, motivo: motivoCxNegTexto(cx.m, cx.t), dinero: dineroPlanSoltado(await planSoltado(o.id), "cliente", usd) };
  return { noEntregado: null, por, motivo: motivoCxNegTexto(cx.m, cx.t), dinero: limpio(await dineroDelCancelado(userId, o)) };
}

async function dineroDelCancelado(userId: string, o: { id: string; kind: string; pago: boolean }): Promise<Bi> {
  const L: DevCancelar[] = [];
  if (o.pago) {
    const P = (await qAcceso<{ id: string; st: string; held: number; falta: number; devuelto: number }>({ usuario: userId },
      `select p.id::text, p.status as st, coalesce(p.held_cents, p.amount_cents) as held, p.amount_cents - p.refunded_cents as falta, p.refunded_cents as devuelto
         from payments p where p.operation_id = $1::bigint and p.kind in ('full', 'extra') order by p.id`, [o.id])).rows;
    const revisa = o.kind === "market_order" ? await enRevision(o.id) : new Map<string, number>();
    for (const p of P) {
      if (p.st === "held") L.push({ e: "retenida", monto: p.held });
      else if (p.st === "released") L.push({ e: "liberada", monto: p.held });
      else if (["captured", "partially_refunded", "refunded"].includes(p.st)) {
        const d = await devDeLaLlave(p.id, o.kind === "market_order" ? llaveCancelado(o.id, p.id) : `pcx-${o.id}`);
        L.push(d ?? (revisa.has(p.id) ? { e: "revision", monto: revisa.get(p.id)! } : p.falta > 0 ? { e: "en_camino", monto: p.falta } : { e: "hecha", monto: p.devuelto }));
      }
    }
  }
  return dineroAlCancelarVarios(await conLoYaDevuelto(o.id, L));
}
