/* P-3 · Las frases de una caja que comparten la ficha, el pedido, el panel y la factura. Puro: no calcula dinero, solo lo dice. */
import { usd } from "./dinero-comun";
import { empaqueTexto, type Escalon } from "./mayoreo-comun";

type Bi = { es: string; en: string };
/* «latas» → «lata», «unidades» → «unidad», «boxes» → «box»: el precio se dice por UNA. «lb» y «oz» quedan igual. */
export const unaUnidad = (u: string, es: boolean): string => (es ? (/[dnrlj]es$/i.test(u) && !/(ll|tt|bl)es$/i.test(u) ? u.slice(0, -2) : u.replace(/([aeiouáéó])s$/i, "$1")) : /(x|ch|sh)es$/i.test(u) ? u.slice(0, -2) : u.replace(/([^s])s$/i, "$1"));
export const unidadTexto = (u: Bi, es: boolean) => (es ? u.es : u.en || u.es);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const cajasTexto = (empaque: string, n: number, es: boolean) => { const e = empaqueTexto(empaque, n); return `${n} ${es ? e.es : e.en}`; };
/* «Caja de 24 latas». */
export const vieneTexto = (x: { empaque: string; trae: number; unidad: Bi }, es: boolean) => `${cap(es ? empaqueTexto(x.empaque, 1).es : empaqueTexto(x.empaque, 1).en)} ${es ? "de" : "of"} ${x.trae} ${unidadTexto(x.unidad, es)}`;
export const porUnaTexto = (cents: number, x: { unidad: Bi }, es: boolean) => `${usd(cents)} ${es ? "por" : "per"} ${unaUnidad(unidadTexto(x.unidad, es), es)}`;
export const escalonesTexto = (L: Escalon[], empaque: string, es: boolean) => L.map((e) => `${es ? "desde" : "from"} ${cajasTexto(empaque, e.n, es)}, ${usd(e.c)}`).join(" · ");
