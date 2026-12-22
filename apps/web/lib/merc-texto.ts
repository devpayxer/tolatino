/* P-1 (DA) · Las opciones de una línea del mercado en una sola frase, igual para quien pide, quien corta y el equipo: «Corte: En trozos +$0.50/lb · Grosor:
   Fino». Puro (sin base ni cookies). Lo que suma cada opción va por unidad o por libra, como el precio del producto. */
import { usd } from "./dinero-comun";
import type { OpcionLinea } from "./merc-opciones";

export const masOpcion = (cents: number, peso: boolean) => (cents ? `+${usd(cents)}${peso ? "/lb" : ""}` : "");
export function opcionesTexto(opc: OpcionLinea[], es: boolean, peso: boolean): string {
  const nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const g = new Map<string, string[]>();
  for (const x of opc) { const k = nm(x.g), t = [nm(x.o), masOpcion(x.cents, peso)].filter(Boolean).join(" "); g.set(k, [...(g.get(k) ?? []), t]); }
  return [...g].map(([k, o]) => (k ? `${k}: ${o.join(", ")}` : o.join(", "))).join(" · ");
}
