/* 22 dic (Citas · dinero, D5 de docs/diseno/plan/citas-dinero-salidas.md) · Cómo dijo el negocio que le pagaron lo que no pasa por la app (operations.local_paid, 0582).
   Los mismos textos para el cliente, el panel y el Super Admin. Es un dato que pone el negocio, no un cobro de To'Latino. Sin server-only: sirve en los dos lados. */
import { dosIdiomas } from "@/lib/dos-idiomas";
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
