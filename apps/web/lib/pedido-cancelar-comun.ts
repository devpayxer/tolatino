/* BX (12 dic) · Los motivos con que el NEGOCIO cancela un pedido ya aceptado (lista cerrada, ES/EN) y la regla de su texto. Sin «server-only»: la hoja del
   panel arma sus opciones con esto y el servidor (lib/pedido-cancelar.ts) vuelve a validar con lo MISMO; la base también lo exige (0433:
   order_business_cancellations.reason y reason_text). Como DoorDash Merchant (ITEM_OUT_OF_STOCK, STORE_CLOSED, KITCHEN_BUSY, OTHER) y Uber Eats Manager
   (out of items, kitchen closed, restaurant too busy, other con texto); de To'Latino, «no hay quien entregue» y «dirección fuera de zona». */
import { esNoEntrega, NO_ENTREGA_L } from "./encargo-no-entregado-comun";
type Bi = { es: string; en: string };
export const MOTIVOS_CX_NEG = ["agotado", "cierre", "saturado", "sin_reparto", "fuera_zona", "otro"] as const;
export type MotivoCxNeg = (typeof MOTIVOS_CX_NEG)[number];
export const MOTIVO_CX_NEG_L: Record<MotivoCxNeg, Bi> = {
  agotado: { es: "Se acabó un producto", en: "An item ran out" },
  cierre: { es: "Cierre imprevisto", en: "Unexpected closure" },
  saturado: { es: "La cocina no da abasto", en: "The kitchen is overwhelmed" },
  sin_reparto: { es: "No hay quien lo entregue", en: "Nobody available to deliver it" },
  fuera_zona: { es: "La dirección está fuera de la zona", en: "The address is outside the delivery area" },
  otro: { es: "Otro motivo", en: "Other reason" },
};
export const OTRO_MIN = 3, OTRO_MAX = 120;
/* El motivo y su texto (solo «otro» lleva texto: de 3 a 120 letras, sin caracteres de control, espacios juntos). */
export function leerMotivoCxNeg(motivo: unknown, texto: unknown): { ok: true; m: MotivoCxNeg; t: string | null } | { ok: false; msg: Bi } {
  if (typeof motivo !== "string" || !(MOTIVOS_CX_NEG as readonly string[]).includes(motivo)) return { ok: false, msg: { es: "Elige el motivo de la cancelación.", en: "Pick the reason for cancelling." } };
  if (motivo !== "otro") return { ok: true, m: motivo as MotivoCxNeg, t: null };
  const t = String(texto ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if (t.length < OTRO_MIN || t.length > OTRO_MAX) return { ok: false, msg: { es: `Escribe el motivo (de ${OTRO_MIN} a ${OTRO_MAX} letras): el cliente lo ve.`, en: `Write the reason (${OTRO_MIN} to ${OTRO_MAX} characters): the client sees it.` } };
  return { ok: true, m: "otro", t };
}
/* El motivo como lo lee el cliente (y el Super Admin): el de la lista, o el texto de «otro» tal cual (lo escribió el negocio, en su idioma); o por qué no se
   entregó un encargo (P-2b). */
export const motivoCxNegTexto = (m: string, t: string | null): Bi => (esNoEntrega(m) ? NO_ENTREGA_L[m] : m === "otro" && t ? { es: t, en: t } : MOTIVO_CX_NEG_L[m as MotivoCxNeg] ?? MOTIVO_CX_NEG_L.otro);
