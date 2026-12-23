import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd } from "./dinero-comun";
/* ¿Aceptan tu seguro y qué precio se dice? (DO-1, decisión GL · docs/diseno/plan/doctores-do1.md). Sin acceso a la base: la usan el servidor (ficha,
   Booking) y el cliente para un seguro «solo esta visita» de quien no entró. Las reglas:
   - La app nunca calcula cuánto cubre un seguro. «Sin costo» sale solo en un servicio que el consultorio marcó «gratis con tu seguro», y dice que lo confirma él.
   - «Gratis» sale solo si el consultorio marcó el servicio gratis (CZ). Un precio que nadie puso se dice «Pregunta el precio», nunca $0 ni un número de fábrica.
   - Si no aceptan el seguro se dice antes de pedir la cita; si además no atienden sin seguro, no se puede pedir (`puede`). El servidor lo repite al enviar.
   Guardián saludPrecioDeclarado. To'Latino no da consejo médico. */
export type Bi = { es: string; en: string };
export type SeguroRef = { kind: "medicaid" | "medicare" | "chip" | "priv" | "none"; insurer: string | null; plan: string | null };
export type CatSeguro = { key: string; kind: "pub" | "priv"; name: Bi; plans: { key: string; name: Bi }[] };
export type Clinica = { ins: string[]; sin: boolean; cash: number | null; escala: boolean };
export type SvcSalud = { k: string; cents: number; esc: boolean; gratis?: boolean };

export function nombreSeguro(x: SeguroRef, cat: CatSeguro[], es: boolean): string {
  if (x.kind === "none") return es ? "Sin seguro" : "No insurance";
  const c = cat.find((z) => z.key === x.insurer), n = c ? (es ? c.name.es : c.name.en) : x.insurer ?? "";
  if (x.kind === "priv") return n;
  const p = c?.plans.find((z) => z.key === x.plan);
  return p && x.kind !== "chip" ? `${n.replace(/ \(.*\)$/, "")} · ${es ? p.name.es : p.name.en}` : n.replace(/ \(.*\)$/, "");
}
export const aceptan = (c: Clinica, x: SeguroRef) => x.kind !== "none" && (x.kind === "priv" ? !!x.insurer && c.ins.includes(x.insurer) : c.ins.includes(x.kind));

/* sinSeguro: la persona dijo «no tengo seguro». puede: si se puede pedir la cita (con el seguro, o pagando el precio sin seguro). */
export type Compat = { ok: boolean; sinSeguro: boolean; puede: boolean; t: string };
export function compat(c: Clinica, x: SeguroRef | null, cat: CatSeguro[], es: boolean): Compat | null {
  if (!x) return null;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), esc = c.escala ? E2(" · o según tus ingresos", " · or income-based") : "";
  if (x.kind === "none") return c.sin
    ? { ok: true, sinSeguro: true, puede: true, t: (c.cash ? E2(`Sin seguro: consulta ${usd(c.cash)}`, `No insurance: visit ${usd(c.cash)}`) : E2("Sin seguro: pregunta el precio", "No insurance: ask the price")) + esc }
    : { ok: false, sinSeguro: true, puede: false, t: E2("Este consultorio no atiende sin seguro", "This clinic does not see uninsured patients") };
  const n = nombreSeguro(x, cat, es);
  if (aceptan(c, x)) return { ok: true, sinSeguro: false, puede: true, t: `${E2("Aceptan tu ", "They take your ")}${n}${E2(" · pregunta tu copago", " · ask about your copay")}` };
  return { ok: false, sinSeguro: false, puede: c.sin, t: `${E2("No aceptan ", "They do not take ")}${n}${c.sin ? `${c.cash ? E2(` · sin seguro ${usd(c.cash)}`, ` · uninsured ${usd(c.cash)}`) : ""}${esc}` : E2(" y no atienden sin seguro", " and do not see uninsured patients")}` };
}

/* Lo que se paga sin seguro por un servicio, en centavos; null = el consultorio no lo dijo. Un servicio «gratis con tu seguro» sin
   precio propio no toma el de la consulta (una vacuna no cuesta lo que una consulta): se pregunta. */
export const sinSeguroDe = (it: SvcSalud): number | null => (it.gratis ? 0 : it.cents || null);

/* El precio que se dice de un servicio: l, lo grande; s, la aclaración. */
export function precioSalud(it: SvcSalud, c: Clinica, x: SeguroRef | null, es: boolean): { l: string; s: string; copago?: boolean; declarado?: boolean } {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (it.gratis) return { l: E2("Gratis", "Free"), s: "" };
  const cents = sinSeguroDe(it), pide = E2("Pregunta el precio", "Ask the price");
  if (x && aceptan(c, x)) {
    if (it.k === "free") return { l: E2("Sin costo", "No cost"), s: E2("NORMALMENTE, CON TU SEGURO · LO CONFIRMA EL CONSULTORIO", "USUALLY, WITH YOUR INSURANCE · THE CLINIC CONFIRMS"), declarado: true };
    if (it.k === "proc" && cents) return { l: usd(cents), s: E2("PREGUNTA SI TU SEGURO LO CUBRE", "ASK IF YOUR INSURANCE COVERS IT") };
    return { l: E2("Pregunta tu copago", "Ask your copay"), s: cents && c.sin ? E2(`SIN SEGURO ${it.esc ? "DESDE " : ""}${usd(cents)}`, `UNINSURED ${it.esc ? "FROM " : ""}${usd(cents)}`) : "", copago: true };
  }
  if (!c.sin) return { l: E2("Con seguro", "With insurance"), s: E2("NO ATIENDEN SIN SEGURO", "NO UNINSURED VISITS") };
  if (!cents) return { l: pide, s: x ? E2("SIN SEGURO", "UNINSURED") : "" };
  if (it.esc) return { l: `${E2("Desde ", "From ")}${usd(cents)}`, s: E2("SEGÚN TUS INGRESOS", "INCOME-BASED") };
  return { l: usd(cents), s: E2("SIN SEGURO", "UNINSURED") };
}

/* Qué llevar (dentro de la app; nunca en un aviso): por video, nada; sin seguro, sin tarjeta; donde no piden papeles, sin identificación. */
export function queLlevar(o: { tele: boolean; seguro: boolean; sinid: boolean }, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (o.tele) return E2("Escríbele al consultorio en Mensajes para acordar el enlace del video.", "Message the office to agree on the video link.");
  const con = o.seguro && !o.sinid ? E2(" con tu tarjeta del seguro y una identificación", " with your insurance card and an ID") : o.seguro ? E2(" con tu tarjeta del seguro", " with your insurance card") : !o.sinid ? E2(" con una identificación", " with an ID") : "";
  return E2(`Llega 15 minutos antes${con}.`, `Arrive 15 minutes early${con}.`);
}
