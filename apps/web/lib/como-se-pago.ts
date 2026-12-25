/* A-2 · D1 (docs/diseno/plan/a2-el-panel-se-entera.md, regla 10) · Cómo se pagó de verdad un pedido, un encargo o un apartado, para las listas del cliente.
   Sale de los cobros (payments, kind full y extra) y de operations.pay_mode, nunca del estado del pedido; una devolución pendiente no se da por hecha
   (refunded_cents solo sube con la devolución hecha; lo pendiente se lee de refunds). Las palabras son las de la página del pedido.
   Sin imports de servidor: la pantalla usa comoSePago y la consulta COBRO_SQL. Quien consulta declara quién pide (payments tiene RLS). */
import { CAPTURA_TERMINAL_SQL } from "./deposito-comun";
import { usd } from "./dinero-comun";

export type Cobro = { ret: number; cob: number; dev: number; camino: number; lib: number; mal: number; nunca?: number /* aceptado o no, la tarjeta ya no se deja cobrar */ };
/* Se interpola en una consulta cuyo alias de operations es `o`, dentro de txAcceso. */
export const COBRO_SQL = `(select jsonb_build_object(
    'ret', coalesce(sum(coalesce(p.held_cents, p.amount_cents)) filter (where p.status = 'held' or (p.status = 'released' and p.failure_code is not distinct from 'soltar')), 0)::int,
    'cob', coalesce(sum(p.amount_cents) filter (where p.status in ('captured', 'partially_refunded', 'refunded')), 0)::int,
    'dev', coalesce(sum(p.refunded_cents), 0)::int,
    'camino', coalesce((select sum(r.amount_cents) from refunds r join payments q on q.id = r.payment_id where q.operation_id = o.id and q.kind in ('full', 'extra') and r.status = 'pending'), 0)::int,
    'lib', count(*) filter (where p.status = 'released' and p.failure_code is distinct from 'soltar')::int,
    'nunca', count(*) filter (where p.status in ('held', 'released') and p.failure_code in ${CAPTURA_TERMINAL_SQL})::int,
    'mal', count(*) filter (where p.status = 'failed')::int) from payments p where p.operation_id = o.id and p.kind in ('full', 'extra'))`;

/* vivo: sigue en curso · cerrado: no se dio (cancelado, no aceptado, sin respuesta) · hecho: entregado, recogido o devuelto a la tienda. */
export type Momento = "vivo" | "cerrado" | "hecho";
export function comoSePago(x: { c: Cobro; pm: string; en: Momento; delivery: boolean; porPeso?: boolean; encargoAceptado?: boolean }, E2: (es: string, en: string) => string): string | undefined {
  const { c, pm, en } = x;
  if (c.cob > 0) {
    if (c.dev >= c.cob) return E2("DEVUELTO", "REFUNDED");
    if (c.camino > 0) return E2("DEVOLUCIÓN EN CAMINO", "REFUND ON ITS WAY");
    if (c.dev > 0) return E2(`DEVUELTOS ${usd(c.dev)}`, `${usd(c.dev)} REFUNDED`);
    return en === "cerrado" ? E2(`SE COBRÓ ${usd(c.cob)}`, `${usd(c.cob)} CHARGED`) : E2("PAGADO", "PAID");
  }
  if (en !== "cerrado" && (c.nunca ?? 0) > 0) return E2("NO SE PUDO COBRAR", "COULD NOT BE CHARGED"); // 25 dic · aceptado y la tarjeta ya no se deja cobrar
  if (c.ret > 0) return en === "cerrado" ? E2("RETENIDO · SIN SOLTAR TODAVÍA", "HELD · NOT RELEASED YET")
    : en === "hecho" || x.encargoAceptado ? E2("COBRO PENDIENTE", "CHARGE PENDING")
    : x.porPeso ? E2("ESTIMADO · RETENIDO", "ESTIMATE · HELD") : E2("TARJETA RETENIDA", "CARD HELD");
  if (en === "cerrado") return E2("NO SE COBRÓ", "NOT CHARGED");
  if (c.mal > 0) return E2("LA TARJETA NO PASÓ", "THE CARD DID NOT GO THROUGH");
  if (c.lib > 0) return E2("NO SE COBRÓ", "NOT CHARGED");
  if (pm === "app") return E2("PAGO CON TARJETA", "CARD PAYMENT");
  if (en === "hecho" || pm === "none") return undefined;
  if (x.porPeso) return E2("ESTIMADO · EN EL LOCAL", "ESTIMATE · IN STORE") /* corto: en la lista de teléfono un rótulo largo aplasta la fila */;
  return x.delivery ? E2("PAGAS AL RECIBIR", "PAY WHEN YOU GET IT") : E2("PAGAS EN EL LOCAL", "PAY AT THE STORE");
}
