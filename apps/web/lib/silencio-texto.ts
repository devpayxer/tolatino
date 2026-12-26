/* 24 dic (decisión KC) · Una cita confirmada que nadie marcó: qué pasa si nadie contesta, dicho igual en los avisos (cita-silencio), en Tu cita y en el panel. Sale de lo que se le dijo a
   ESA cita al preguntar (details.sm: hasta cuándo y si el depósito vuelve) y del dinero como está en la base. Sin servidor. */
import { usd } from "./dinero-comun";
import { antesDe, type Limite } from "./plazo-txt";
type Bi = { es: string; en: string };
/* abierta: todavía se puede contestar. si: el cliente ya dijo que sí se hizo. no: el negocio dijo que no se hizo. equipo: ya lo revisa el equipo. decide: si nadie contesta, no se devuelve sola: lo revisa el equipo.
   plan: lo que se cobra del plan si se dice que se hizo (la visita parada); null si no es una de esas.
   nadie: el negocio que fue a la casa todavía puede marcar «No había nadie» (su hora es la de siempre: citas-flujo). */
export type Pregunta = { abierta: boolean; si: boolean; no: boolean; equipo: boolean; decide: boolean; nadie: boolean; hasta: Limite; vuelve: boolean; plan: number | null };
export function siNadieContesta(x: Pick<Pregunta, "si" | "decide" | "hasta" | "vuelve"> & { pago: string | null; queda: number; plan?: number | null }, quien: "cliente" | "negocio"): Bi {
  const h = { es: antesDe(x.hasta, true), en: antesDe(x.hasta, false) }, m = usd(x.queda), cli = quien === "cliente";
  const calla = x.si ? { es: cli ? "Si el negocio no contesta" : "Si no contestas", en: cli ? "If the business does not answer" : "If you do not answer" } : { es: "Si nadie contesta", en: "If nobody answers" };
  if (x.decide) return { es: `${calla.es} ${h.es}, lo revisa el equipo de To'Latino.`, en: `${calla.en} ${h.en}, the To'Latino team reviews it.` };
  // La visita parada de un plan (lib/plan-parada.ts): decir que se hizo cobra ese mes, y se dice antes. El monto, solo al cliente: en el panel lo lee también quien no ve el dinero.
  if (x.plan != null) { const mes = { es: `se cobra ese mes ${cli ? `de tu plan (${usd(x.plan)})` : "del plan"}`, en: `that month of ${cli ? `your plan (${usd(x.plan)})` : "the plan"} is charged` };
    return x.si ? { es: `${calla.es} ${h.es}, queda hecha y ${mes.es}.`, en: `${calla.en} ${h.en}, it is done and ${mes.en}.` }
      : { es: `Si se hizo, ${mes.es}. Si nadie contesta ${h.es}, se cierra sola y ese mes no se cobra.`, en: `If it happened, ${mes.en}. If nobody answers ${h.en}, it closes on its own and that month is not charged.` }; }
  if (x.si) return { es: `${calla.es} ${h.es}, queda hecha con lo que ya acordaron. No se cobra nada nuevo.`, en: `${calla.en} ${h.en}, it is done with what you already agreed. Nothing new is charged.` };
  if (x.queda > 0 && x.pago === "held") return { es: `Si nadie contesta ${h.es}, se suelta la retención de ${m} de ${cli ? "tu" : "su"} tarjeta.`, en: `If nobody answers ${h.en}, the ${m} hold on ${cli ? "your" : "their"} card is released.` };
  if (x.queda > 0 && (x.pago === "captured" || x.pago === "partially_refunded")) return x.vuelve
    ? { es: `Si nadie contesta ${h.es}, ${cli ? `tu depósito de ${m} vuelve solo a tu tarjeta` : `el depósito de ${m} vuelve solo al cliente`}.`, en: `If nobody answers ${h.en}, ${cli ? `your ${m} deposit goes back to your card on its own` : `the ${m} deposit goes back to the customer on its own`}.` }
    : { es: `Si nadie contesta ${h.es}, se cierra sola: no se cobra nada nuevo y el depósito de ${m} queda como está.`, en: `If nobody answers ${h.en}, it closes on its own: nothing new is charged and the ${m} deposit stays as it is.` };
  return { es: `Si nadie contesta ${h.es}, se cierra sola y no se cobra nada nuevo.`, en: `If nobody answers ${h.en}, it closes on its own and nothing new is charged.` };
}
/* En un aviso, que se puede leer otro día, la hora límite lleva siempre su fecha; y va detrás del texto, con su espacio. */
export const colaAviso = (x: Parameters<typeof siNadieContesta>[0], quien: "cliente" | "negocio"): Bi => { const t = siNadieContesta({ ...x, hasta: { ...x.hasta, dias: 9 } }, quien); return { es: ` ${t.es}`, en: ` ${t.en}` }; };
/* 24 dic · El estimado o «Algo más» que espera al cliente (lib/estimado-silencio.ts): qué pasa si no contesta y cuándo, igual en Tu cita, en el panel y en el Super Admin. pausa: hay una Ayuda, una
   disputa o el equipo en medio, y el plazo no corre. */
export type EsperaEstimado = { extra: boolean; firme: boolean; pausa: boolean; hasta: Limite };
export function siNoContesta(x: EsperaEstimado, quien: "cliente" | "negocio"): Bi {
  if (x.pausa) return { es: "El plazo para contestar está en pausa mientras se revisa lo que pasó.", en: "The time to answer is paused while what happened is reviewed." };
  const h = { es: antesDe(x.hasta, true), en: antesDe(x.hasta, false) }, cli = quien === "cliente";
  const calla = { es: `Si ${cli ? "no contestas" : "no contesta"} ${h.es}, cuenta como que no`, en: `If ${cli ? "you do not" : "they do not"} answer ${h.en}, it counts as a no` };
  return x.extra ? { es: `${calla.es}: eso no se hace ni se cobra, y ${cli ? "siguen con lo que ya aprobaste" : "sigues con lo que ya aprobó"}.`, en: `${calla.en}: it is not done or charged, and ${cli ? "they go on with what you already approved" : "you go on with what they already approved"}.` }
    : { es: `${calla.es}: no se hace ningún arreglo y ${cli ? "pagas" : "paga"} solo lo que ya ${cli ? "aceptaste" : "aceptó"} al reservar.`, en: `${calla.en}: no work is done and ${cli ? "you pay" : "they pay"} only what ${cli ? "you" : "they"} accepted when booking.` };
}
