/* 22 dic (Citas · dinero, D5 de docs/diseno/plan/citas-dinero-salidas.md) · Cómo dijo el negocio que le pagaron lo que no pasa por la app (operations.local_paid, 0582).
   Los mismos textos para el cliente, el panel y el Super Admin. Es un dato que pone el negocio, no un cobro de To'Latino. Sin server-only: sirve en los dos lados. */
import { usd as dinero } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { ReciboCita } from "@/lib/cita-recibo";
export const COMO_PAGO = ["cash", "card", "other", "unpaid"] as const;
export type ComoPago = (typeof COMO_PAGO)[number];
export type EnPersona = { falta: number; como: ComoPago | null; cuando: string | null };
export const esComoPago = (v: unknown): v is ComoPago => COMO_PAGO.includes(v as ComoPago);
/* Lo que toca el negocio. */
export const comoPagoL = (es: boolean): Record<ComoPago, string> => {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return { cash: E2("Efectivo", "Cash"), card: E2("Tarjeta en el local", "Card in person"), other: E2("Otra forma", "Another way"), unpaid: E2("Todavía no me pagó", "Not paid yet") };
};
/* Lo que lee el cliente en su recibo: el título, la línea que dice de quién es el dato y si está pagado. */
export function reciboLocal(es: boolean, como: ComoPago | null, negocio: string): { k: string; s: string; pagado: boolean } {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (como === "unpaid") return { k: E2("Por pagar al negocio", "Owed to the business"), s: E2(`Según ${negocio}, todavía no lo pagas.`, `According to ${negocio}, not paid yet.`), pagado: false };
  if (!como) return { k: E2("Se paga al negocio", "Paid to the business"), s: E2(`${negocio} todavía no anotó cómo pagaste.`, `${negocio} has not noted how you paid yet.`), pagado: false };
  const f = { cash: E2("Efectivo", "Cash"), card: E2("Tarjeta, en persona", "Card, in person"), other: E2("Otra forma de pago", "Another payment method") }[como];
  return { k: E2("Pagado al negocio", "Paid to the business"), s: E2(`${f}, según ${negocio}.`, `${f}, according to ${negocio}.`), pagado: true };
}
/* El Super Admin (Transacciones y Negocio 360°): una línea corta, con quién lo dice. */
export function pagoLocalAdmin(es: boolean, como: ComoPago | null): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return como === null ? E2("en persona: el negocio no lo ha anotado", "in person: not noted by the business")
    : { cash: E2("en persona: efectivo, según el negocio", "in person: cash, according to the business"), card: E2("en persona: tarjeta, según el negocio", "in person: card, according to the business"),
        other: E2("en persona: otra forma, según el negocio", "in person: another way, according to the business"), unpaid: E2("en persona: sin pagar, según el negocio", "in person: unpaid, according to the business") }[como];
}
/* 23 dic (H-1b) · «Tu dinero» en una cita cerrada de Auto o de Hogar: las palabras de lib/cita-recibo.ts. Los montos llegan hechos del servidor; aquí no se cobra ni se calcula nada. */
const juntar = (L: string[], y: string) => (L.length < 2 ? L.join("") : `${L.slice(0, -1).join(", ")} ${y} ${L[L.length - 1]}`);
export function reciboCitaTxt(es: boolean, r: ReciboCita, como: ComoPago | null, negocio: string): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), out: string[] = [], solo = !r.tarjeta && !r.persona && !r.porPagar && !r.enCamino;
  const pk = como && como !== "unpaid" ? como : r.mostrador, formaDe = (k: typeof pk) => (k ? { cash: E2("en efectivo", "cash"), card: E2("con tarjeta", "by card"), other: E2("de otra forma", "another way") }[k] : "");
  const dos = !!r.mostrador && r.mostradorN > 0 && r.persona > r.mostradorN && pk !== r.mostrador; // pagó por partes y de dos formas
  if (r.plan && !r.pagado && !r.porPagar && !r.enCamino) return E2("Esta visita va incluida en tu plan.", "This visit is included in your plan.");
  if (r.deposito && solo) {
    if (!r.volvio && !r.porVolver) return E2("Tu depósito cubrió todo.", "Your deposit covered everything.");
    const de = E2(`De tu depósito de ${dinero(r.deposito)}, `, `Of your ${dinero(r.deposito)} deposit, `);
    out.push(`${de}${juntar([...(r.volvio ? [E2(`volvieron ${dinero(r.volvio)} a tu tarjeta`, `${dinero(r.volvio)} went back to your card`)] : []), ...(r.porVolver ? [E2(`vuelven ${dinero(r.porVolver)} a tu tarjeta`, `${dinero(r.porVolver)} is going back to your card`)] : [])], E2("y", "and"))}.`);
  } else {
    const L = [...(r.deposito ? [E2(`${dinero(r.deposito)} de depósito`, `${dinero(r.deposito)} deposit`)] : []), ...(r.tarjeta ? [E2(`${dinero(r.tarjeta)} a tu tarjeta`, `${dinero(r.tarjeta)} to your card`)] : []),
      ...(r.persona ? (dos ? [[r.mostradorN, r.mostrador!], [r.persona - r.mostradorN, pk!]] as const : [[r.persona, pk]] as const).map(([n, k]) => E2(`${dinero(n)} en persona, ${formaDe(k)}, según ${negocio}`, `${dinero(n)} in person, ${formaDe(k)}, according to ${negocio}`)) : [])];
    if (L.length) out.push(`${juntar(L, E2("y", "and"))}.`);
    if (r.volvio) out.push(E2(`Volvieron ${dinero(r.volvio)} a tu tarjeta.`, `${dinero(r.volvio)} went back to your card.`));
    if (r.porVolver) out.push(E2(`Vuelven ${dinero(r.porVolver)} a tu tarjeta.`, `${dinero(r.porVolver)} is going back to your card.`));
  }
  if (r.enCamino) out.push(E2(`Se están cobrando ${dinero(r.enCamino)} a tu tarjeta.`, `${dinero(r.enCamino)} is being charged to your card.`));
  if (r.noCobrado) out.push(E2(`No se pudo cobrar ${dinero(r.noCobrado)} a tu tarjeta.`, `${dinero(r.noCobrado)} could not be charged to your card.`));
  if (r.porPagar > r.noCobrado) out.push(como === "unpaid" || r.persona ? E2(`Según ${negocio}, faltan ${dinero(r.porPagar - r.noCobrado)}.`, `According to ${negocio}, ${dinero(r.porPagar - r.noCobrado)} is still owed.`) : E2(`${negocio} todavía no anotó cómo pagaste.`, `${negocio} has not noted how you paid yet.`));
  if (!r.porPagar && !r.enCamino) out.push(E2("No queda nada por pagar.", "Nothing left to pay."));
  return out.join(" ");
}
/* Lo que dice el aviso «Tu carro está entregado» cuando no hubo un cobro a la tarjeta en ese momento. */
export function montoEntrega(r: ReciboCita | null): { es: string; en: string } {
  const f = (es: boolean) => {
    const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
    if (!r || r.porPagar) return E2("le pagas al negocio en persona", "you pay the business in person");
    if (r.persona) return E2(`pagaste ${dinero(r.persona)} en persona`, `you paid ${dinero(r.persona)} in person`);
    if (!r.deposito) return E2("no debes nada", "you owe nothing");
    const v = r.volvio + r.porVolver;
    return `${E2("tu depósito cubrió todo", "your deposit covered everything")}${v ? E2(` y vuelven ${dinero(v)} a tu tarjeta`, ` and ${dinero(v)} goes back to your card`) : ""}`;
  };
  return { es: f(true), en: f(false) };
}
