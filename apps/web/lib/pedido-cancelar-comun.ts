/* BX (12 dic) · Los motivos con que el NEGOCIO cancela un pedido ya aceptado (lista cerrada, ES/EN) y la regla de su texto. Sin «server-only»: la hoja del
   panel arma sus opciones con esto y el servidor (lib/pedido-cancelar.ts) vuelve a validar con lo MISMO; la base también lo exige (0433:
   order_business_cancellations.reason y reason_text). Como DoorDash Merchant (ITEM_OUT_OF_STOCK, STORE_CLOSED, KITCHEN_BUSY, OTHER) y Uber Eats Manager
   (out of items, kitchen closed, restaurant too busy, other con texto); de To'Latino, «no hay quien entregue» y «dirección fuera de zona». */
import { MOTIVO_SOLTAR_L, MOTIVOS_SOLTAR, type MotivoSoltar } from "./apartado-soltar-comun";
import { notaLinea } from "./nota-linea";
import { esNoEntrega, NO_ENTREGA_L } from "./encargo-no-entregado-comun";
import { MOTIVO_TARDE_L } from "./pedido-tarde-comun";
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
/* 25 dic · La tarjeta ya no se dejó cobrar y el cliente no puso otra. No va en la lista: lo ofrece el pedido cuando pasa y el servidor lo comprueba. No cuenta en la tasa (1287). */
export const SIN_PAGO = "sin_pago";
export const SIN_PAGO_L: Bi = { es: "No se pudo cobrar tu tarjeta", en: "Your card could not be charged" };
/* Los que solo tienen sentido con entrega. */
export const SOLO_ENTREGA_CX: readonly MotivoCxNeg[] = ["sin_reparto", "fuera_zona"];
/* A-1 · Los motivos con que cancela el EQUIPO de To'Latino (lista cerrada). No van a la tasa del negocio. */
export const MOTIVOS_CX_EQ = ["negocio_no_puede", "cliente_pidio", "sin_reparto", "error", "otro"] as const;
export const MOTIVO_CX_EQ_L: Record<(typeof MOTIVOS_CX_EQ)[number], Bi> = {
  negocio_no_puede: { es: "El negocio no puede hacerlo", en: "The business cannot fulfill it" },
  cliente_pidio: { es: "Lo pidió el cliente", en: "The customer asked for it" },
  sin_reparto: MOTIVO_CX_NEG_L.sin_reparto,
  error: { es: "Error nuestro", en: "Our mistake" },
  otro: MOTIVO_CX_NEG_L.otro,
};
export const OTRO_MIN = 3, OTRO_MAX = 120;
/* El motivo y su texto (solo «otro» lleva texto: de 3 a 120 letras, sin caracteres de control, espacios juntos). */
export const leerMotivoCxNeg = (motivo: unknown, texto: unknown) => leerMotivo<MotivoCxNeg>(MOTIVOS_CX_NEG, motivo, texto);
export const leerMotivoCxEq = (motivo: unknown, texto: unknown) => leerMotivo<(typeof MOTIVOS_CX_EQ)[number]>(MOTIVOS_CX_EQ, motivo, texto);
export const leerMotivoSoltar = (motivo: unknown, texto: unknown) => leerMotivo<MotivoSoltar>(MOTIVOS_SOLTAR, motivo, texto); // TIE-0 · S4
function leerMotivo<M extends string>(lista: readonly M[], motivo: unknown, texto: unknown): { ok: true; m: M; t: string | null } | { ok: false; msg: Bi } {
  if (typeof motivo !== "string" || !(lista as readonly string[]).includes(motivo)) return { ok: false, msg: { es: "Elige el motivo de la cancelación.", en: "Pick the reason for cancelling." } };
  if (motivo !== "otro") return { ok: true, m: motivo as M, t: null };
  const t = String(texto ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if (t.length < OTRO_MIN || t.length > OTRO_MAX) return { ok: false, msg: { es: `Escribe el motivo (de ${OTRO_MIN} a ${OTRO_MAX} letras): el cliente lo ve.`, en: `Write the reason (${OTRO_MIN} to ${OTRO_MAX} characters): the client sees it.` } };
  if (!notaLinea(t, OTRO_MAX).ok) return { ok: false, msg: { es: "En el motivo no van teléfonos, correos ni enlaces.", en: "No phone numbers, emails or links in the reason." } }; // el cliente lo lee en su aviso
  return { ok: true, m: motivo as M, t };
}
/* El motivo como lo lee el cliente (y el Super Admin): el de la lista, o el texto de «otro» tal cual (lo escribió el negocio, en su idioma); o por qué no se
   entregó un encargo (P-2b). */
/* Lo mismo, leído por el negocio: es la tarjeta del cliente. Sin Cobros, solo que el pago no se confirmó (S-148). */
export const motivoAlNegocio = (m: string, t: string | null, conCobros: boolean): Bi => (m !== SIN_PAGO ? motivoCxNegTexto(m, t) : conCobros ? { es: "No se pudo cobrar la tarjeta del cliente", en: "The client’s card could not be charged" } : { es: "El pago no se confirmó", en: "The payment was not confirmed" });
export const motivoCxNegTexto = (m: string, t: string | null): Bi => (esNoEntrega(m) ? NO_ENTREGA_L[m] : m === SIN_PAGO ? SIN_PAGO_L : m === "otro" && t ? { es: t, en: t } : MOTIVO_CX_NEG_L[m as MotivoCxNeg] ?? MOTIVO_CX_EQ_L[m as keyof typeof MOTIVO_CX_EQ_L] ?? MOTIVO_SOLTAR_L[m as MotivoSoltar] ?? MOTIVO_TARDE_L[m as keyof typeof MOTIVO_TARDE_L] ?? MOTIVO_CX_NEG_L.otro);
