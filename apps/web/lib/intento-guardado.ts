"use client";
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
