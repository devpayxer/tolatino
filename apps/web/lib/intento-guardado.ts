"use client";
import type { PedidoIn } from "./pedir";
/* Seguridad · S-65 */
export type IntentoGuardado = { clave: string; total: number | null; sin: string[] };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, VIVE_MS = 2 * 3_600_000;
const llave = (que: string, negocio: string) => `tl_intento_${que}_${negocio}`;
export function guardarIntento(que: "comida" | "mercado" | "apartado", negocio: string, contenido: unknown, i: IntentoGuardado): void {
  try { sessionStorage.setItem(llave(que, negocio), JSON.stringify({ ...i, contenido: JSON.stringify(contenido), en: Date.now() })); } catch { /* sin almacenamiento: vive en la pantalla */ }
}
export function leerIntento(que: "comida" | "mercado" | "apartado", negocio: string, contenido: unknown): IntentoGuardado | null {
  try {
    const x = JSON.parse(sessionStorage.getItem(llave(que, negocio)) ?? "null");
    if (!x || x.contenido !== JSON.stringify(contenido) || !(Date.now() - x.en < VIVE_MS) || !UUID.test(x.clave)) return null;
    return { clave: x.clave, total: Number.isInteger(x.total) ? x.total : null, sin: Array.isArray(x.sin) ? x.sin.filter((k: unknown) => typeof k === "string" && UUID.test(k)).slice(-5) : [] };
  } catch { return null; }
}
export function olvidarIntento(que: "comida" | "mercado" | "apartado", negocio: string): void {
  try { sessionStorage.removeItem(llave(que, negocio)); } catch { /* nada guardado */ }
}
/* Lo que la persona decidió en un envío de comida, para saber si otro lleva lo mismo. Fuera queda solo lo que no es del pedido o cambia solo: las llaves, la hora en que estaría listo, las reglas
   que se vieron, la edad y «guardar para la próxima». De una cartera va cuál es: su referencia es nueva en cada pago. Vive en la pantalla, nunca en el teléfono: lleva nombres y notas. */
export function huellaEnvio(p: PedidoIn, calle: unknown): string {
  const { clave: _c, anterior: _a, anteriores: _s, listo: _l, regla: _r, reglaEntrega: _e, avisosDrive: _v, edad: _d, ...lo } = p;
  return JSON.stringify({ ...lo, calle, entrega: p.entrega ? { ...p.entrega, guardar: undefined } : null, pago: p.pago?.cartera ? p.pago.cartera : p.pago });
}
