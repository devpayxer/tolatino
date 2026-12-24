/* Hogar H-2, pieza 4 (docs/diseno/plan/hogar-2.md) · Las opciones de un servicio (items.svc_opts): el cliente elige una de cada grupo y cada una cambia el precio y el
   tiempo. Lo común de Belleza (acciones-servicios.ts, Servicios.tsx) y de Auto y Hogar (acciones-oficios.ts, Oficios.tsx). Sin server-only: lo usan los dos lados.
   · Belleza (opcionesDeBelleza): salta lo vacío; un precio mal escrito o fuera de su tope se rechaza en servicioGuardar.
   · Oficios (opcionesDeOficio): lo que no vale se RECHAZA con su frase, nada se recorta; el precio llega como texto (leerDinero) y una opción sin precio no se guarda:
     «+$0» vale si el negocio lo dice. Los límites son más anchos que en Belleza: cambiar un calentador por uno sin tanque suma más de $1,000.
   Comparado (regla 4): Housecall Pro y Jobber (el precio de una opción es por unidad cuando el servicio va por unidad) y Thumbtack (el cliente ve el total con lo que elige). */
import { cambioGrande, leerDinero, numeroDe, usd, type LimitesNumero } from "./dinero-comun";
import { cobroMinimo, desdeDe, masBarata, puedeNoSaber, unidadDe, precioL, unidadL, type Medida, type Unidad } from "./oficios-texto";
import type { Attrs } from "./oficios";
import { dosIdiomas } from "@/lib/dos-idiomas";

type Bi = { es: string; en: string };
export type GrupoOpc = { t: Bi; o: { n: Bi; p: number; m: number }[] };
export type GrupoForm<P> = { t: string; tEn: string; o: { n: string; nEn: string; p: P; m: number }[] };
/* Cuántas y de qué tamaño. pMin y pMax, en dólares. */
export const OPC = { grupos: 3, min: 2, max: 5, letras: 30, mMin: -120, mMax: 240, pMin: -200, pMax: 500 } as const;
export const OPC_OFICIO = { ...OPC, letras: 40, pMin: -2000, pMax: 10_000 } as const;
/* El precio de una opción de Auto u Hogar, el mismo límite en la caja y en el servidor. */
export const LIM_OPCION: LimitesNumero = { min: OPC_OFICIO.pMin, max: OPC_OFICIO.pMax, signo: true, cero: true };

const limpio = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim() : "");
const ent = (v: unknown, min: number, max: number, def: number) => { if (v === null || v === undefined || v === "") return def; const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };

const tope = (n: number, min: number, max: number) => (Number.isNaN(n) ? 0 : Math.max(min, Math.min(max, n)));
/* El precio escrito, en centavos y con su signo. NaN si no se puede leer o se pasa: servicioGuardar lo rechaza antes. */
export const precioBelleza = (v: unknown): number => numeroDe(v, (t) => leerDinero(t, { signo: true, min: OPC.pMin, max: OPC.pMax }), 0);
const sinTope = (v: unknown): number => numeroDe(v, (t) => leerDinero(t, { signo: true }), 0);

/* Belleza y las demás de servicioGuardar: hasta 3 grupos de 2 a 5 opciones; cada una cambia el precio (−$200 a +$500) y el tiempo (−120 a +240 min). */
export const opcionesDeBelleza = (v: unknown): GrupoOpc[] => (Array.isArray(v) ? (v as Partial<GrupoForm<number>>[]) : []).slice(0, OPC.grupos).map((g) => ({
  t: { es: limpio(g?.t).slice(0, OPC.letras), en: limpio(g?.tEn).slice(0, OPC.letras) },
  o: (Array.isArray(g?.o) ? g.o : []).slice(0, OPC.max).map((o) => ({ n: { es: limpio(o?.n).slice(0, OPC.letras), en: limpio(o?.nEn).slice(0, OPC.letras) }, p: tope(sinTope(o?.p), OPC.pMin * 100, OPC.pMax * 100), m: ent(o?.m, OPC.mMin, OPC.mMax, 0) })).filter((o) => o.n.es),
})).filter((g) => g.t.es && g.o.length >= OPC.min);

/* ¿Esta forma de cobrar lleva opciones? La emergencia y el plan no se reservan eligiendo; la grúa se llama. */
export const llevaOpciones = (k: string): boolean => !["emer", "plan", "grua"].includes(k);
export const SIN_OPCIONES: Bi = { es: "Esa forma de cobrar no lleva opciones. Quítalas.", en: "That way to charge can’t have options. Remove them." };
/* Un presupuesto: su precio en la app es el de la visita y el del trabajo va en la respuesta del negocio, así que sus opciones describen el trabajo (cuántos pisos, qué amperes)
   y no suman ni restan. Si sumaran, la lista y la comparación dirían la visita y la cita cobraría otra cosa. */
export const opcionSinPrecio = (k: string): boolean => k === "pres";
export const PRES_NO_CAMBIA: Bi = { es: "En un presupuesto las opciones no cambian el precio: describen el trabajo, y el precio va en tu respuesta. Déjalas en «Igual».", en: "In an estimate, options do not change the price: they describe the job, and the price goes in your reply. Leave them as “Same”." };
export const presCobra = (k: string, G: readonly GrupoOpc[]): boolean => opcionSinPrecio(k) && G.some((g) => g.o.some((o) => o.p !== 0));

/* Auto y Hogar. */
export function opcionesDeOficio(v: unknown): { ok: true; v: GrupoOpc[] } | ({ ok: false } & Bi) {
  const L = OPC_OFICIO, no = (es: string, en: string) => ({ ok: false as const, es, en });
  if (!Array.isArray(v)) return no("Revisa las opciones.", "Check the options.");
  if (v.length > L.grupos) return no(`Hasta ${L.grupos} grupos de opciones.`, `Up to ${L.grupos} groups of options.`);
  const out: GrupoOpc[] = [], igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  for (const g of v as Partial<GrupoForm<unknown>>[]) {
    const t = { es: limpio(g?.t), en: limpio(g?.tEn) }, o: GrupoOpc["o"] = [];
    if (!t.es) return no("Escribe qué elige el cliente en cada grupo.", "Write what the client picks in each group.");
    if (Math.max(t.es.length, t.en.length) > L.letras) return no(`El nombre de un grupo va hasta ${L.letras} letras.`, `A group name can be up to ${L.letras} characters.`);
    if (out.some((x) => igual(x.t.es, t.es))) return no(`Hay dos grupos que se llaman «${t.es}».`, `Two groups are called “${t.es}”.`);
    const O = Array.isArray(g?.o) ? g.o : [];
    if (O.length < L.min || O.length > L.max) return no(`«${t.es}» lleva de ${L.min} a ${L.max} opciones.`, `“${t.es}” takes ${L.min} to ${L.max} options.`);
    for (const x of O) {
      const n = { es: limpio(x?.n), en: limpio(x?.nEn) }, m = Number(x?.m ?? 0);
      if (!n.es) return no(`Escribe el nombre de cada opción de «${t.es}».`, `Write the name of each option in “${t.es}”.`);
      if (Math.max(n.es.length, n.en.length) > L.letras) return no(`El nombre de una opción va hasta ${L.letras} letras.`, `An option name can be up to ${L.letras} characters.`);
      if (o.some((y) => igual(y.n.es, n.es))) return no(`«${t.es}» repite la opción «${n.es}».`, `“${t.es}” repeats the option “${n.es}”.`);
      if (typeof x?.p !== "string" || !x.p.trim()) return no(`Pon el precio de «${n.es}»: puede ser igual, sumar o restar.`, `Set the price for “${n.es}”: it can stay the same, add or take off.`);
      const p = leerDinero(x.p, LIM_OPCION);
      if (!p.ok) return no(`«${n.es}»: ${p.msg.es}`, `“${n.es}”: ${p.msg.en}`);
      if (!Number.isInteger(m) || m < L.mMin || m > L.mMax) return no(`Revisa el tiempo de «${n.es}».`, `Check the time for “${n.es}”.`);
      o.push({ n, p: p.v, m });
    }
    out.push({ t, o });
  }
  return { ok: true, v: out };
}
/* Lo que cambia diez veces o más en una opción que ya estaba (por su nombre): pideConfirmar. Se compara sin el signo. */
export const cambiosDeOpciones = (antes: readonly GrupoOpc[], ahora: readonly GrupoOpc[]) => ahora.flatMap((g) => g.o.flatMap((o) => {
  const a = antes.find((x) => x.t.es === g.t.es)?.o.find((x) => x.n.es === o.n.es);
  return a && cambioGrande(Math.abs(a.p), Math.abs(o.p)) ? [{ campo: `opc:${g.t.es}:${o.n.es}`, nombre: { es: `${g.t.es}: ${o.n.es}`, en: `${g.t.en || g.t.es}: ${o.n.en || o.n.es}` }, antes: Math.abs(a.p), ahora: Math.abs(o.p) }] : [];
}));

/* Lo que el cliente eligió, por su nombre. La elección viaja por posición: la pantalla manda estos nombres (visto.o) y el servidor los compara con los que acaba de leer. */
export const nombresElegidos = (ol: readonly { g: Bi; o: Bi }[], al: readonly { n: Bi }[]): string[] => [...ol.map((x) => [x.g.es, x.g.en, x.o.es, x.o.en].join("|")), ...al.map((x) => ["+", x.n.es, x.n.en].join("|"))];
export const mismosNombres = (visto: unknown, ahora: readonly string[]): boolean => Array.isArray(visto) && visto.length === ahora.length && ahora.every((x, i) => visto[i] === x);
export const OPCIONES_CAMBIO: Bi = { es: "Lo que elegiste en este servicio cambió. Revísalo y vuelve a enviar.", en: "What you chose for this service changed. Check it and send again." };

/* «+$1.50/pie²»: por medida o por hora el precio de una opción también se multiplica por la cantidad (calcularVisita). En lo demás, «+$35». Sin cambio, vacío. */
type Svc = { k: string; a: Attrs };
const sufijo = (u: Unidad | null, es: unknown): string => (u === "hora" ? "/h" : u ? `/${unidadL(es)[u as Medida]}` : "");
export const precioOpcionL = (s: Svc, p: number, es: unknown): string => { const u = unidadDe(s); return p ? `${p > 0 ? "+" : "−"}${usd(Math.abs(p))}${puedeNoSaber(u) ? sufijo(u, es) : ""}` : ""; };
/* «por pie²», «por hora», «por goma»: para el rótulo del editor. Vacío si el precio de la opción se cobra una vez. */
export const porUnidadL = (s: Svc, es: unknown): string => { const u = unidadDe(s), E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return !u ? "" : u === "hora" ? E2("por hora", "per hour") : u === "goma" ? E2("por goma", "per tire") : u === "eje" ? E2("por eje", "per axle") : u === "sensor" ? E2("por sensor", "per sensor") : `${E2("por", "per")} ${unidadL(es)[u]}`; };
/* El total de ejemplo del editor: una cantidad normal de su unidad × (precio + la opción que más suma), con el mínimo del servicio. null si no se multiplica o todavía no hay precio. */
const EJEMPLO: Partial<Record<Unidad, number>> = { pie2: 200, pie: 50, cuarto: 3, cuadro: 20, yarda: 5, punto: 6, salida: 8, hora: 3 };
export function ejemploOpcion(s: Svc & { cents: number }, opts: readonly { o: readonly { n: string; p: number }[] }[], es: unknown): string | null {
  const u = unidadDe(s), o = opts.flatMap((g) => g.o).filter((x) => x.p).sort((a, b) => b.p - a.p)[0];
  if (!puedeNoSaber(u) || !u || !o || !(s.cents > 0) || s.cents + o.p <= 0) return null;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), n = u === "hora" ? Math.max(EJEMPLO.hora!, s.a.mh ?? 1) : EJEMPLO[u] ?? 10, suma = (s.cents + o.p) * n, min = cobroMinimo(s);
  const cant = `${n.toLocaleString("en-US")} ${u === "hora" ? E2("horas", "hours") : unidadL(es)[u as Medida]}`;
  return E2(`Por ejemplo, ${cant} con «${o.n}»: ${n} × (${usd(s.cents)} ${o.p > 0 ? "+" : "−"} ${usd(Math.abs(o.p))}) = ${usd(suma)}`, `For example, ${cant} with “${o.n}”: ${n} × (${usd(s.cents)} ${o.p > 0 ? "+" : "−"} ${usd(Math.abs(o.p))}) = ${usd(suma)}`)
    + (min > suma ? E2(`. Se cobra tu mínimo: ${usd(min)}.`, `. Your minimum applies: ${usd(min)}.`) : ".");
}
/* Un precio que cambia con lo que se elige se dice «Desde», con la combinación más barata (masBarata, la misma del «Desde» de la ficha y de la tarjeta de la categoría): $100 con
   opciones de +$20 y +$40 no se puede reservar por $100. null = el precio no cambia. */
export function desdeOpciones(cents: number, opts: readonly GrupoOpc[] | null | undefined): number | null {
  const lo = cents + masBarata(opts), cambia = (opts ?? []).some((g) => g.o.some((o) => o.p !== 0));
  return lo > 0 && cambia ? lo : null;
}
/* Mientras falta elegir, el total cuenta lo más barato de cada grupo sin elegir: así dice lo mismo que la fila del servicio y nunca menos de lo que se puede reservar.
   `desde` = falta un grupo que cambia el precio. */
export function conLoQueFalta(opts: readonly GrupoOpc[] | null | undefined, elegidas: Record<string, number>): { opts: Record<string, number>; desde: boolean } {
  const L = opts ?? [], falta = L.flatMap((g, gi) => (g.o.length && !g.o[elegidas[String(gi)] ?? -1] ? [gi] : []));
  return { opts: { ...elegidas, ...Object.fromEntries(falta.map((gi) => { const p = L[gi]!.o.map((o) => o.p); return [String(gi), p.indexOf(Math.min(...p))]; })) }, desde: falta.some((gi) => L[gi]!.o.some((o) => o.p !== 0)) };
}
/* El precio en la lista de la ficha y del panel (Auto y Hogar): el de desdeDe si las opciones lo cambian; si no, precioL. Por hora y por medida, el de la unidad con lo más barato: el cobro mínimo no es el precio de un pie² (va en el detalle). */
export function precioLista(s: Parameters<typeof precioL>[0] & { opts?: readonly GrupoOpc[] | null }, es: boolean): string {
  if (s.gratis || !llevaOpciones(s.k) || s.k === "cotiza" || desdeOpciones(s.cents, s.opts) === null) return precioL(s, es);
  const lo = s.k === "lav" ? desdeDe(s) : desdeOpciones(s.cents, s.opts);
  return lo === null ? precioL(s, es) : `${dosIdiomas(es, "Desde ", "From ")}${precioL({ ...s, k: s.k === "desde" || s.k === "lav" ? "fijo" : s.k, cents: lo }, es)}`;
}
