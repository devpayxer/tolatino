/* 24 dic · El monto (centavos) que manda una pantalla. Tres respuestas y ninguna se confunde con otra: un número en centavos · null, «no lo puso» (vacío, null o
   sin mandar: apagado, nunca $0) · false, «no vale» (pasa del tope, negativo, a medias, otro tipo). Quien lo usa rechaza el false con su mensaje: un monto que no
   cabe no se guarda como otro. `Number(null)` y `Number("")` son 0: un campo opcional no se lee con Number. Guardián montoVacioNoEsCero. Sirve en pantalla y servidor. */
import { usd } from "./dinero-comun";
type Bi = { es: string; en: string };
export function montoDe(v: unknown, max: number, paso = 1): number | null | false {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,10}$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n >= 0 && n <= max && n % paso === 0 ? n : false;
}
/* El depósito de las citas de Auto y Hogar: la misma regla en la pantalla (antes de «Guardar») y en citasOficioGuardar. Sin depósito no hay trabajo grande ni
   «solo desde»: la pantalla no los enseña y no se guardan. */
export const DEP_MAX = 50_000, DEP_GRANDE_MAX = 100_000, DEP_DESDE_MAX = 10_000_000;
export type DepositoCita = { dep: number; big: number | null; bigOver: number | null; min: number | null };
export function depositoCita(p: { dep?: unknown; big?: unknown; bigOver?: unknown; min?: unknown } | null | undefined): { v: DepositoCita } | { mal: Bi; campo: keyof DepositoCita } {
  const dep = montoDe(p?.dep, DEP_MAX, 500);
  if (dep === false) return { campo: "dep", mal: { es: `El depósito va de 5 en 5 dólares, hasta ${usd(DEP_MAX)}.`, en: `The deposit goes in steps of $5, up to ${usd(DEP_MAX)}.` } };
  if (!dep) return { v: { dep: 0, big: null, bigOver: null, min: null } };
  const big = montoDe(p?.big, DEP_GRANDE_MAX, 500), bigOver = montoDe(p?.bigOver, DEP_DESDE_MAX, 500), min = montoDe(p?.min, DEP_DESDE_MAX, 500);
  if (big === false) return { campo: "big", mal: { es: `El depósito de un trabajo grande va de 5 en 5 dólares, hasta ${usd(DEP_GRANDE_MAX)}.`, en: `The big job deposit goes in steps of $5, up to ${usd(DEP_GRANDE_MAX)}.` } };
  if (big && !bigOver) return { campo: "bigOver", mal: { es: `Di desde qué precio es un trabajo grande: de 5 en 5 dólares, hasta ${usd(DEP_DESDE_MAX)}.`, en: `Say from what price a job is big: in steps of $5, up to ${usd(DEP_DESDE_MAX)}.` } };
  if (min === false) return { campo: "min", mal: { es: `«Solo si el trabajo cuesta desde» va de 5 en 5 dólares, hasta ${usd(DEP_DESDE_MAX)}.`, en: `“Only if the job costs from” goes in steps of $5, up to ${usd(DEP_DESDE_MAX)}.` } };
  return { v: { dep, big: big || null, bigOver: big ? bigOver || null : null, min: min || null } };
}
