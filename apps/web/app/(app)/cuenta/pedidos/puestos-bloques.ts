/* P-3 · Mis pedidos › «Apartados en el mercado»: lo que la persona apartó en puestos, cada uno con su página. No son pedidos: la app no cobra. */
import { usd } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { ESTADOS } from "@/lib/puestos-comun";
import type { ApartadoCliente } from "@/lib/puestos";
import type { Bloque } from "../Marco";

export function bloquesPuestos(L: ApartadoCliente[], es: boolean, ir: (h: string) => void): Bloque[] {
  if (!L.length) return [];
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  return [{ type: "sec", t: E2("Apartados en el mercado", "Reserved at the market"), s: E2("PAGAS EN EL PUESTO", "YOU PAY AT THE STALL"), mt: "4px" },
    { type: "rows", rows: L.map((a) => ({ key: a.numero, ic: "bag", t: `${a.puesto.nombre} · ${a.negocio.nombre}`, s: `${a.numero} · ${nm(a.dia)}`.toUpperCase(), x: a.lineas.map((l) => `${l.q} × ${nm(l.nombre)}`).join(", "),
      tag: [nm(ESTADOS[a.estado]).toUpperCase(), a.estado === "aceptado" ? "signal" : a.estado === "pendiente" ? "action" : "neutral"] as [string, string], v: usd(a.total), chev: true, on: () => ir(`/puesto/apartado/${a.numero}`) })) }];
}
