/* 23 dic (Br-1, D1 a D4) · La cuota estimada de una casa: LA ÚNICA fórmula. La usan el servidor y la calculadora que mueve
   el cliente; sin consultas. Suma lo que de verdad se paga al mes: préstamo, impuesto a la propiedad, seguro de la casa, seguro hipotecario (con menos
   del 20 % de enganche) y asociación de vecinos. La tasa, el plazo y los porcentajes son datos con fecha y fuente (lib/cuota-referencia.ts); aquí no
   hay ninguno escrito: sin referencia vigente no hay cuota. Siempre se muestra como «estimada» (Regulation Z). */
import type { KindProp } from "./inmuebles-comun";

export type Prestamo = "casa" | "movil" | "multi";
/* Una casa móvil y un edificio no se financian como una casa: cada uno con su referencia, o sin cuota (D3). */
export const prestamoDe = (k: KindProp): Prestamo | null => (k === "movil" ? "movil" : k === "multi" ? "multi" : k === "venta_casa" || k === "condo" || k === "obra" || k === "rural" ? "casa" : null);

export type RefCuota = {
  prestamo: Prestamo; tasaBp: number; meses: number; miBp: number; fecha: string; fuente: string; fuenteUrl: string | null;
  estado: string; impuestoBp: number; seguroBp: number; costosFecha: string; costosFuente: string; costosUrl: string | null;
};
export type Cuota = { prestamo: number; impuesto: number; seguro: number; hipotecario: number; asociacion: number | null; total: number; enganche: number };
/* Con 20 % o más de enganche no se suma el seguro hipotecario. */
export const ENGANCHE_SIN_MI = 20;

/* Todo en centavos. pct = enganche en %; tasaBp y meses, los de la referencia o los que mueve el cliente. asociacion nula = el dueño no la ha dicho: no se
   suma y la pantalla lo dice. El total es la suma de las partes ya redondeadas al dólar, así cuadra a la vista. */
export function cuotaCasa(precio: number, pct: number, r: Pick<RefCuota, "tasaBp" | "meses" | "miBp" | "impuestoBp" | "seguroBp">, asociacion: number | null): Cuota | null {
  if (!(precio > 0) || !(pct >= 0 && pct < 100) || !(r.tasaBp >= 0) || !(r.meses > 0)) return null;
  const dolar = (c: number) => Math.round(c / 100) * 100;
  const enganche = dolar((precio * pct) / 100), debe = precio - enganche, i = r.tasaBp / 10000 / 12;
  const prestamo = dolar(i === 0 ? debe / r.meses : (debe * i) / (1 - Math.pow(1 + i, -r.meses)));
  const alMes = (base: number, bp: number) => dolar((base * bp) / 10000 / 12);
  const impuesto = alMes(precio, r.impuestoBp), seguro = alMes(precio, r.seguroBp), hipotecario = pct < ENGANCHE_SIN_MI ? alMes(debe, r.miBp) : 0;
  return { prestamo, impuesto, seguro, hipotecario, asociacion, enganche, total: prestamo + impuesto + seguro + hipotecario + (asociacion ?? 0) };
}
