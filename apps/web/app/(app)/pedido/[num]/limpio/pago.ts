import { dosIdiomas } from "@/lib/dos-idiomas";
import type { PedidoVista } from "@/lib/pedir";

/* Qué pasó con el dinero, en una frase bajo el total. El estado del pago y cada monto son los del servidor; aquí solo se dicen. */
export function dichoDelPago(p: PedidoVista, es: boolean, cerrado: boolean, fin: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), g = p.pago, dl = p.delivery, tj2 = g?.tarjeta?.replaceAll(" ·· ", " ") ?? E2("tarjeta", "card");
  return g?.estado === "held" && ["confirmed", "done"].includes(p.status) ? E2(`Cobro pendiente: ${g.monto} en tu ${tj2}.`, `Charge pending: ${g.monto} on your ${tj2}.`) : g ? ({
    held: cerrado ? E2(`Retenido ${g.monto} en tu ${tj2}, sin soltar todavía.`, `${g.monto} held on your ${tj2}, not released yet.`) : E2(`Apartado en tu ${tj2}: ${g.monto}. Se cobra cuando acepten.`, `Held on your ${tj2}: ${g.monto}. Charged when they accept.`),
    captured: E2(`Cobrado a tu ${tj2}: ${g.monto}.`, `Charged to your ${tj2}: ${g.monto}.`), failed: E2(`No se pudo cobrar a tu ${tj2}. No se te cobró nada.`, `Your ${tj2} could not be charged. You were not charged.`), released: E2("Liberado. No se te cobró.", "Released. You were not charged."),
    refunded: E2(`Te devolvimos ${g.devuelto ?? g.monto} a tu ${tj2}.`, `We refunded ${g.devuelto ?? g.monto} to your ${tj2}.`), partially_refunded: E2(`Cobrado ${g.monto} a tu ${tj2}. Te devolvimos ${g.devuelto}.`, `${g.monto} charged to your ${tj2}. We refunded ${g.devuelto}.`),
  } as Record<string, string>)[g.estado] ?? E2(`Pago con ${tj2}.`, `Paid with ${tj2}.`)
    : cerrado ? E2("Sin cobro.", "Not charged.") : fin && !p.noEntregado ? (dl ? E2("En efectivo al recibir.", "Cash on delivery.") : E2("En el local.", "At the store.")) : dl ? E2(`Pagas ${p.total} en efectivo al recibir.`, `Pay ${p.total} in cash on delivery.`) : E2(`Pagas ${p.total} en el local al recoger.`, `Pay ${p.total} at the store at pickup.`);
}
