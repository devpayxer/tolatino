/* PR-2b H2 · Las opciones de un servicio de Profesionales («Para quién: pareja»): UNA sola cuenta, la misma para la ficha, la página de pedir, las horas libres y el servidor que reserva
   (guardián proOpciones). Sin acceso a la base. Comparado (BU) con Fiverr (el precio sube al elegir el paquete) y Square Appointments (la opción cambia precio y duración).
   · La pantalla manda posiciones; los nombres, los precios y los minutos salen del servicio.
   · Solo un precio fijo cambia con la opción. En una consulta, por hora, porcentaje o «se cotiza» cambia el tiempo, nunca el precio: el total de esos llega por escrito.
   · Si la opción cambia el precio, lo que la oficina puso para el gobierno ya no es seguro (dos personas, dos tarifas): va aparte, sin cantidad. */
import { totalSinRecorte } from "./total-servicio";
type Bi = { es: string; en: string };
export type GrupoPro = { t: Bi; o: { n: Bi; p: number; m: number }[] };
export type BasePro = { k: string; cents: number; gratis?: boolean; dur: number; gov: number; gx?: boolean; opts?: GrupoPro[] | null };
export type ConOpciones = { cents: number; dur: number; gov: number; gx: boolean; ol: { g: Bi; o: Bi; p: number }[]; falta: number | null };
const G = (s: Pick<BasePro, "opts">): GrupoPro[] => (Array.isArray(s.opts) ? s.opts : []).filter((g) => Array.isArray(g?.o) && g.o.length > 0);
/* Lo que cambia el precio una opción en ESTE servicio. */
export const precioOpc = (s: Pick<BasePro, "k" | "gratis">, o: { p: number }): number => (s.k === "fijo" && !s.gratis ? Math.round(Number(o.p) || 0) : 0);
export const gruposPro = (s: BasePro): GrupoPro[] => G(s).map((g) => ({ t: g.t, o: g.o.map((o) => ({ n: o.n, p: precioOpc(s, o), m: Math.round(Number(o.m) || 0) })) }));
export const cambiaAlgo = (s: BasePro): boolean => gruposPro(s).some((g) => g.o.some((o) => o.p !== 0 || o.m !== 0));
/* `e` = la posición elegida en cada grupo. null = no vale (una posición que no existe, o el precio quedaría en $0 o menos). falta = el primer grupo sin elegir. */
export function conOpciones(s: BasePro, e: readonly unknown[]): ConOpciones | null {
  const L = gruposPro(s), ol: ConOpciones["ol"] = [];
  let falta: number | null = null, min = 0;
  if (e.length > L.length) return null;
  for (const [i, g] of L.entries()) {
    const k = e[i];
    if (k == null) { falta ??= i; min += Math.min(...g.o.map((o) => o.m)); continue; } // sin elegir, el tiempo de la más corta: ninguna hora que se anuncie es más corta que eso
    const o = Number.isInteger(k) ? g.o[k as number] : undefined;
    if (!o) return null;
    ol.push({ g: g.t, o: o.n, p: o.p }); min += o.m;
  }
  const cents = ol.some((o) => o.p) ? totalSinRecorte(s.cents, ol.map((o) => o.p)) : s.cents;
  if (cents === null) return null;
  const aparte = s.gov > 0 && ol.some((o) => o.p);
  return { cents, dur: Math.max(15, Math.min(600, s.dur + min)), gov: aparte ? 0 : s.gov, gx: s.gx === true || aparte, ol, falta };
}
/* La ficha, antes de elegir: la combinación más barata, y «Desde» si otra cuesta más. */
export function desdeOpciones<S extends BasePro>(s: S): S & { desde: boolean; gx: boolean } {
  const L = gruposPro(s), barata = L.map((g) => g.o.indexOf([...g.o].sort((x, y) => x.p - y.p)[0]!)), c = conOpciones(s, barata);
  return { ...s, cents: c?.cents ?? s.cents, gov: c?.gov ?? s.gov, gx: c?.gx ?? s.gx === true, desde: L.some((g) => g.o.some((o) => o.p !== g.o[0]!.p)) };
}
/* Lo que la persona tenía delante al enviar, para que el servidor lo compare con lo suyo. */
export type VistoOpc = { cents: number; dur: number; n: string[] };
export const vistoDe = (c: ConOpciones): VistoOpc => ({ cents: c.cents, dur: c.dur, n: c.ol.map((o) => o.o.es) });
export const vioLoMismo = (c: ConOpciones, v: unknown): boolean => { const x = v as Partial<VistoOpc> | null, w = vistoDe(c); return !!x && x.cents === w.cents && x.dur === w.dur && Array.isArray(x.n) && x.n.length === w.n.length && w.n.every((t, i) => x.n![i] === t); };
