import { usd } from "./dinero-comun";
import { EN_DUDA, EN_DUDA_MANO } from "./cobro-queda";

/* 24 dic (S-111) · Qué se cobró de verdad por el mes de una visita de plan ya dada, dicho igual al cliente, al negocio y al equipo (lib/ayuda-plan lo lee de la base). Sin servidor: lo usan
   las pantallas. Ningún monto sale de aquí si no se cobró. */
type Bi = { es: string; en: string };
export type PorQueNo = "disputa" | "camino" | "mano" | "revision";
export type MesVisita =
  | { que: "cobrado"; cobrado: number; devuelto: number; queda: number; no: PorQueNo | null }
  | { que: "sin_cobro"; por: "pendiente" | "sin_mes" }
  | { que: "no_se_sabe" };
const NO: Record<PorQueNo, Bi> = {
  disputa: { es: "Ese cobro está en disputa con el banco: lo decide el banco y aquí no se devuelve.", en: "That charge is in a bank dispute: the bank decides it and it is not refunded here." },
  camino: EN_DUDA, mano: EN_DUDA_MANO,
  revision: { es: "Ese mes está en revisión: To'Latino decide si se devuelve.", en: "That month is under review: To'Latino decides whether it is refunded." },
};
export const porQueNo = (m: MesVisita): Bi | null => (m.que === "cobrado" && m.no ? NO[m.no] : null);
export function hayDelMes(m: MesVisita, para: "cliente" | "negocio" | "equipo"): Bi {
  if (m.que === "no_se_sabe") return { es: "No consta con certeza qué cobro del plan pagó esta visita: To'Latino lo revisa antes de decir un monto.", en: "It is not certain which plan charge paid for this visit: To'Latino checks it before giving an amount." };
  if (m.que === "sin_cobro") return m.por === "pendiente" ? { es: "El mes de esta visita todavía no se ha cobrado en la app: no hay nada que devolver.", en: "The month of this visit has not been charged in the app yet: there is nothing to refund." }
    : { es: "El mes de esta visita no se cobró en la app: no hay nada que devolver.", en: "The month of this visit was not charged in the app: there is nothing to refund." };
  const base: Bi = { es: `Por el mes de esta visita se cobraron ${usd(m.cobrado)} en la app.`, en: `${usd(m.cobrado)} was charged in the app for the month of this visit.` };
  if (m.queda <= 0) return { es: `${base.es} Ya se devolvió todo.`, en: `${base.en} It was already fully refunded.` };
  const ya: Bi = m.devuelto > 0 ? { es: ` Ya se devolvieron ${usd(m.devuelto)}.`, en: ` ${usd(m.devuelto)} was already refunded.` } : { es: "", en: "" }, no = porQueNo(m);
  if (no) return { es: `${base.es}${ya.es} ${no.es}`, en: `${base.en}${ya.en} ${no.en}` };
  const fin: Bi = para === "cliente" ? { es: ` A tu tarjeta pueden volver hasta ${usd(m.queda)}.`, en: ` Up to ${usd(m.queda)} can go back to your card.` }
    : { es: ` A su tarjeta pueden volver hasta ${usd(m.queda)}.`, en: ` Up to ${usd(m.queda)} can go back to their card.` };
  return { es: base.es + ya.es + fin.es, en: base.en + ya.en + fin.en };
}
