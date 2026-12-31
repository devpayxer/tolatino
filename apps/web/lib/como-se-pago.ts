/* A-2 · D1 (docs/diseno/plan/a2-el-panel-se-entera.md, regla 10) · Cómo se pagó de verdad un pedido, un encargo o un apartado, para las listas del cliente.
   Sale de los cobros (payments, kind full y extra) y de operations.pay_mode, nunca del estado del pedido; una devolución pendiente no se da por hecha
   (refunded_cents solo sube con la devolución hecha; lo pendiente se lee de refunds). Las palabras son las de la página del pedido.
   Sin imports de servidor: la pantalla usa comoSePago y la consulta COBRO_SQL. Quien consulta declara quién pide (payments tiene RLS). */
import { CAPTURA_TERMINAL_SQL, depositoCobrado } from "./deposito-comun";
import { usd } from "./dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { PedidoVista } from "./pedir";

export type Cobro = { ret: number; cob: number; dev: number; camino: number; lib: number; mal: number; nunca?: number /* aceptado o no, la tarjeta ya no se deja cobrar */; pend?: number /* retenido en la base y sin cobrar todavía (sin lo que solo falta soltar) */ };
/* Se interpola en una consulta cuyo alias de operations es `o`, dentro de txAcceso. */
export const COBRO_SQL = `(select jsonb_build_object(
    'ret', coalesce(sum(coalesce(p.held_cents, p.amount_cents)) filter (where p.status = 'held' or (p.status = 'released' and p.failure_code is not distinct from 'soltar')), 0)::int,
    'cob', coalesce(sum(p.amount_cents) filter (where p.status in ('captured', 'partially_refunded', 'refunded')), 0)::int,
    'dev', coalesce(sum(p.refunded_cents), 0)::int,
    'camino', coalesce((select sum(r.amount_cents) from refunds r join payments q on q.id = r.payment_id where q.operation_id = o.id and q.kind in ('full', 'extra') and r.status = 'pending'), 0)::int,
    'pend', coalesce(sum(coalesce(p.held_cents, p.amount_cents)) filter (where p.status = 'held'), 0)::int,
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
  // 25 dic · Aceptado y la tarjeta ya no se deja cobrar; si el negocio lo pasó a pagar en persona, se dice cómo se paga.
  const persona = (pm === "local" || pm === "entrega") && !(c.ret > 0) && (c.nunca ?? 0) > 0;
  if (en !== "cerrado" && (c.nunca ?? 0) > 0 && !persona) return E2("NO SE PUDO COBRAR", "COULD NOT BE CHARGED");
  if (c.ret > 0) return en === "cerrado" ? E2("RETENIDO · SIN SOLTAR TODAVÍA", "HELD · NOT RELEASED YET")
    : en === "hecho" || x.encargoAceptado ? E2("COBRO PENDIENTE", "CHARGE PENDING")
    : x.porPeso ? E2("ESTIMADO · RETENIDO", "ESTIMATE · HELD") : E2("TARJETA RETENIDA", "CARD HELD");
  if (en === "cerrado") return E2("NO SE COBRÓ", "NOT CHARGED");
  if (c.mal > 0) return E2("LA TARJETA NO PASÓ", "THE CARD DID NOT GO THROUGH");
  if (c.lib > 0 && !persona) return E2("NO SE COBRÓ", "NOT CHARGED");
  if (pm === "app") return E2("PAGO CON TARJETA", "CARD PAYMENT");
  if (en === "hecho" || pm === "none") return undefined;
  if (x.porPeso) return E2("ESTIMADO · EN EL LOCAL", "ESTIMATE · IN STORE") /* corto: en la lista de teléfono un rótulo largo aplasta la fila */;
  return x.delivery ? E2("PAGAS AL RECIBIR", "PAY WHEN YOU GET IT") : E2("PAGAS EN EL LOCAL", "PAY AT THE STORE");
}

/* 25 dic · Cómo quedó el cobro de algo que ya se entregó, se envió o se aceptó: la única cuenta de la que las pantallas sacan «Pagaste», «Se cobraron» y «no se te cobró nada»
   (guardián cobroEnPantalla). Con el banco callado no se dice ninguna de las tres: todavía no se sabe. */
export type Quedo = { e: "cobrado" | "parte" | "sin_saber" | "no_cobrado" | "nada"; cobrado: number; falta: number; muerta: boolean; devuelto: number };
type Dos = (es: string, en: string) => string;
const armar = (cobrado: number, falta: number, muerta: boolean, devuelto = 0): Quedo =>
  ({ e: cobrado > 0 ? (falta > 0 ? "parte" : "cobrado") : muerta ? "no_cobrado" : falta > 0 ? "sin_saber" : "nada", cobrado, falta, muerta, devuelto });
/* De los cobros de la operación (COBRO_SQL). «tope»: lo que cuesta de verdad, si se retuvo de más. */
export const quedoCobro = (c: { cob: number; pend?: number; nunca?: number; mal?: number }, tope?: number): Quedo =>
  armar(c.cob, tope == null ? c.pend ?? 0 : Math.min(c.pend ?? 0, Math.max(0, tope - c.cob)), (c.nunca ?? 0) > 0 || (c.mal ?? 0) > 0);
/* De un solo pago ya leído con pagoDicho (viajes): «failed» es la tarjeta que no se dejó cobrar. */
export const quedoPago = (p: { st: string | null; monto: number; devuelto: number }): Quedo =>
  armar(depositoCobrado(p.st) ? p.monto : 0, p.st === "held" ? p.monto : 0, p.st === "failed", p.devuelto);
/* La frase para quien pagó. Vacía si por la app no hubo cobro: ahí la pantalla dice lo suyo (gratis, en la caja, en el negocio). */
export function dicePago(q: Quedo, E2: Dos, como: "pagaste" | "cobraron" = "pagaste"): string {
  const si = (n: number) => (como === "pagaste" ? E2(`Pagaste ${usd(n)}.`, `You paid ${usd(n)}.`) : E2(`Se cobraron ${usd(n)}.`, `${usd(n)} was charged.`));
  if (q.e === "nada") return "";
  if (q.e === "no_cobrado") return E2("No se pudo cobrar tu tarjeta y no se te cobró nada.", "Your card could not be charged and you were not charged anything.");
  if (q.e === "sin_saber") return E2(`Tu banco todavía no confirma el cobro de ${usd(q.falta)}. Te avisamos cuando se sepa.`, `Your bank has not confirmed the ${usd(q.falta)} charge yet. We will tell you when we know.`);
  if (q.e === "parte") return `${si(q.cobrado)} ${q.muerta ? E2(`Los otros ${usd(q.falta)} no se pudieron cobrar.`, `The other ${usd(q.falta)} could not be charged.`) : E2(`Tu banco todavía no confirma los otros ${usd(q.falta)}.`, `Your bank has not confirmed the other ${usd(q.falta)} yet.`)}`;
  return q.devuelto >= q.cobrado ? E2(`Te devolvimos ${usd(q.devuelto)}.`, `We refunded ${usd(q.devuelto)}.`) : si(q.cobrado - q.devuelto);
}
/* Un carrito que venció sin llegar a pedido: nunca hubo cobro (el cobro solo nace con el pedido). */
export const diceSinCobro = (E2: Dos): string => E2("No se te cobró nada.", "You weren’t charged.");
/* Lo que ya se cobró y ya volvió, en algo que no se dio. */
export const diceVuelta = (cobrado: number, devuelto: number, E2: Dos): string => devuelto > 0 ? E2(`Se cobraron ${usd(cobrado)}; te devolvimos ${usd(devuelto)} a tu tarjeta.`, `${usd(cobrado)} was charged; we refunded ${usd(devuelto)} to your card.`) : E2(`Se cobraron ${usd(cobrado)}.`, `${usd(cobrado)} was charged.`);
/* «Elige otra tarjeta»: qué pasó con la de antes. Con una parte ya cobrada no se dice que no se cobró nada. */
export const diceOtraTarjeta = (falta: number, yaCobrado: number, E2: Dos): string => yaCobrado > 0
  ? E2(`Ya se cobraron ${usd(yaCobrado)}. Los ${usd(falta)} que faltan no se dejaron cobrar en la tarjeta de antes. Tu pedido sigue en pie: con otra tarjeta, continúa.`, `${usd(yaCobrado)} was already charged. The ${usd(falta)} left could not be charged to the earlier card. Your order still stands: add another card and it continues.`)
  : E2(`Tu banco ya no deja cobrar ${usd(falta)} en la tarjeta de antes y no se te cobró nada. Tu pedido sigue en pie: con otra tarjeta, continúa.`, `Your bank no longer allows the ${usd(falta)} charge on the earlier card and you were not charged anything. Your order still stands: add another card and it continues.`);
/* La misma tarjeta caída, en el estado del pedido: lo que se promete cobrar o enviar depende de otra. hay: la página enseña dónde elegirla (faltaTarjeta); si no, no se manda a buscarla. */
export const diceEligeOtra = (E2: Dos, hay = true): string => hay ? E2("La tarjeta de antes ya no se deja cobrar: elige otra arriba.", "The earlier card can no longer be charged: choose another one above.")
  : E2("No se pudo cobrar tu tarjeta y no se te cobró nada.", "Your card could not be charged and you were not charged anything.");
/* El rótulo corto de un depósito o un pago, en la página y en el panel. «op»: el estado de la reserva; «dicho»: el pago pasado por pagoDicho. Aceptada y sin cobrar no es «retenido»: el banco
   todavía no lo confirma. «f» para «la matrícula». Sin rótulo propio (undefined), la pantalla pone el suyo. */
export function rotuloPago(op: string, dicho: string | null, E2: Dos, f = false): string | undefined {
  const o = f ? "a" : "o";
  if (dicho === "held") return ["confirmed", "done"].includes(op) ? E2("cobro sin confirmar", "charge not confirmed") : E2(`retenid${o}`, "held");
  return dicho === "captured" ? E2(`cobrad${o}`, "charged") : dicho === "failed" ? E2("no se cobró", "not charged") : dicho === "released" ? E2(`liberad${o}`, "released") : dicho === "refunded" ? E2(`devuelt${o}`, "refunded")
    : dicho === "partially_refunded" ? E2(`devuelt${o} en parte`, "partly refunded") : undefined;
}

/* Qué pasó con el dinero, en una frase bajo el total. El estado del pago y cada monto son los del servidor; aquí solo se dicen. */
export function dichoDelPago(p: PedidoVista, es: boolean, cerrado: boolean, fin: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), g = p.pago, dl = p.delivery, tj2 = g?.tarjeta?.replaceAll(" ·· ", " ") ?? E2("tarjeta", "card"), otro = g && g.monto !== p.total ? `: ${g.monto}` : ""; // el monto, solo si no es el total de arriba
  return g?.estado === "held" && ["confirmed", "done"].includes(p.status) ? E2(`Cobro pendiente: ${g.monto} en tu ${tj2}.`, `Charge pending: ${g.monto} on your ${tj2}.`) : g ? ({
    held: cerrado ? E2(`Retenido ${g.monto} en tu ${tj2}, sin soltar todavía.`, `${g.monto} held on your ${tj2}, not released yet.`) : E2(`Apartado en tu ${tj2}${otro}. Se cobra cuando acepten.`, `Held on your ${tj2}${otro}. Charged when they accept.`),
    captured: E2(`Cobrado a tu ${tj2}${otro}.`, `Charged to your ${tj2}${otro}.`), failed: E2(`No se pudo cobrar a tu ${tj2}. No se te cobró nada.`, `Your ${tj2} could not be charged. You were not charged.`), released: E2("No se cobró nada.", "Nothing was charged."),
    refunded: E2(`Te devolvimos ${g.devuelto ?? g.monto} a tu ${tj2}.`, `We refunded ${g.devuelto ?? g.monto} to your ${tj2}.`), partially_refunded: E2(`Cobrado ${g.monto} a tu ${tj2}. Te devolvimos ${g.devuelto}.`, `${g.monto} charged to your ${tj2}. We refunded ${g.devuelto}.`),
  } as Record<string, string>)[g.estado] ?? E2(`Pago con ${tj2}.`, `Paid with ${tj2}.`)
    : cerrado ? E2("No se cobró nada.", "Nothing was charged.") : fin && !p.noEntregado ? (dl ? E2("Pago en efectivo al recibir.", "Payment in cash on delivery.") : E2("Pago en el local al recoger.", "Payment at the store at pickup.")) /* cómo era el pago; que se pagó, y cómo, no siempre consta */ : dl ? E2("Pagas en efectivo al recibir.", "You pay in cash on delivery.") : E2("Pagas en el local al recoger.", "You pay at the store at pickup.");
}
