/* 24 dic (decisión KC) · Una cita confirmada que nadie marcó: qué pasa si nadie contesta, dicho igual en los avisos (cita-silencio), en Tu cita y en el panel. Sale de lo que se le dijo a
   ESA cita al preguntar (details.sm: hasta cuándo y si el depósito vuelve) y del dinero como está en la base. Sin servidor. */
import { usd } from "./dinero-comun";
import { antesDe, type Limite } from "./plazo-txt";
type Bi = { es: string; en: string };
/* abierta: todavía se puede contestar. si: el cliente ya dijo que sí se hizo. no: el negocio dijo que no se hizo. equipo: ya lo revisa el equipo. decide: si nadie contesta, no se devuelve sola: lo revisa el equipo.
   nadie: el negocio que fue a la casa todavía puede marcar «No había nadie» (su hora es la de siempre: citas-flujo). */
export type Pregunta = { abierta: boolean; si: boolean; no: boolean; equipo: boolean; decide: boolean; nadie: boolean; hasta: Limite; vuelve: boolean };
export function siNadieContesta(x: Pick<Pregunta, "si" | "decide" | "hasta" | "vuelve"> & { pago: string | null; queda: number }, quien: "cliente" | "negocio"): Bi {
  const h = { es: antesDe(x.hasta, true), en: antesDe(x.hasta, false) }, m = usd(x.queda), cli = quien === "cliente";
  const calla = x.si ? { es: cli ? "Si el negocio no contesta" : "Si no contestas", en: cli ? "If the business does not answer" : "If you do not answer" } : { es: "Si nadie contesta", en: "If nobody answers" };
  if (x.decide) return { es: `${calla.es} ${h.es}, lo revisa el equipo de To'Latino.`, en: `${calla.en} ${h.en}, the To'Latino team reviews it.` };
  if (x.si) return { es: `${calla.es} ${h.es}, queda hecha con lo que ya acordaron. No se cobra nada nuevo.`, en: `${calla.en} ${h.en}, it is done with what you already agreed. Nothing new is charged.` };
  if (x.queda > 0 && x.pago === "held") return { es: `Si nadie contesta ${h.es}, se suelta la retención de ${m} de ${cli ? "tu" : "su"} tarjeta.`, en: `If nobody answers ${h.en}, the ${m} hold on ${cli ? "your" : "their"} card is released.` };
  if (x.queda > 0 && (x.pago === "captured" || x.pago === "partially_refunded")) return x.vuelve
    ? { es: `Si nadie contesta ${h.es}, ${cli ? `tu depósito de ${m} vuelve solo a tu tarjeta` : `el depósito de ${m} vuelve solo al cliente`}.`, en: `If nobody answers ${h.en}, ${cli ? `your ${m} deposit goes back to your card on its own` : `the ${m} deposit goes back to the customer on its own`}.` }
    : { es: `Si nadie contesta ${h.es}, se cierra sola: no se cobra nada nuevo y el depósito de ${m} queda como está.`, en: `If nobody answers ${h.en}, it closes on its own: nothing new is charged and the ${m} deposit stays as it is.` };
  return { es: `Si nadie contesta ${h.es}, se cierra sola y no se cobra nada nuevo.`, en: `If nobody answers ${h.en}, it closes on its own and nothing new is charged.` };
}
/* En un aviso, que se puede leer otro día, la hora límite lleva siempre su fecha; y va detrás del texto, con su espacio. */
export const colaAviso = (x: Parameters<typeof siNadieContesta>[0], quien: "cliente" | "negocio"): Bi => { const t = siNadieContesta({ ...x, hasta: { ...x.hasta, dias: 9 } }, quien); return { es: ` ${t.es}`, en: ` ${t.en}` }; };
