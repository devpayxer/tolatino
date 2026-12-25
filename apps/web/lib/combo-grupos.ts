/* C-6, pieza 5 (docs/diseno/plan/c6-menu-y-alergias.md, reglas 7 y 10) · Un combo, sin base ni cookies: la pantalla y el servidor arman aquí lo mismo. Un hueco es un grupo más de
   lib/linea-menu.ts (clave «c» + su id) y cada parte, una opción con lo que suma y los grupos de ese plato. Aquí no se suma dinero: eso es de cuentaLinea.
   Comparado (regla 4): Toast (el combo tiene su precio y cada elección puede sumar) y DoorDash (de cuántos a cuántos por grupo, y tope por opción). */
import { leerDinero } from "./dinero-comun";
import { cabe, cuentaLinea, platoAgotado, topeOpcion, type Elegida, type GrpLinea, type Grupos, type OpLinea } from "./linea-menu";

export type Bi = { es: string; en: string };
/* Por qué un plato no puede ser combo o parte: lo dice la base (0853, combo_mal y combo_parte_mal). */
export type MalCombo = "negocio" | "modulo" | "quitado" | "alcohol" | "encargo" | "libra" | "anidado" | "impuesto";
export type ParteCombo = {
  id: string; name: Bi; extra: number; max: number; grp: string[]; img: string | null; dieta: unknown;
  viva: boolean /* se ve en el menú */; pide: boolean /* se pide en línea */; ch: string[]; ago: boolean; quedan: number | null; mal: MalCombo | null;
};
export type HuecoCombo = { id: string; name: Bi; req: boolean; min: number; max: number; partes: ParteCombo[] };
export type Combo = { id: string; name: Bi; grp: string[]; on: boolean; pro: boolean; viva: boolean; pide: boolean; ago: boolean; tasa: boolean /* tiene tasa de impuesto */; mal: MalCombo | null; huecos: HuecoCombo[] };

export const claveHueco = (id: string) => `c${id}`;
export type ComoSePide = { modo?: "pick" | "dlv" | null; fuera?: ReadonlySet<string> | null /* platos fuera de su horario ahora */ };
const seVende = (p: ParteCombo, x: ComoSePide) => p.pide && !p.mal && !p.ago && (p.quedan === null || p.quedan > 0) && (!x.modo || p.ch.includes(x.modo)) && !x.fuera?.has(p.id);

/* Los huecos como grupos. Lo que ya no se ve en el menú no se enseña ni se elige; lo agotado se enseña apagado. `partes[clave][ix]` es el plato de cada opción. */
export function comboGrupos(k: Combo, grps: Grupos, x: ComoSePide = {}): { grp: string[]; grps: Record<string, GrpLinea>; partes: Record<string, string[]> } {
  const r = { grp: [] as string[], grps: {} as Record<string, GrpLinea>, partes: {} as Record<string, string[]> };
  for (const h of k.huecos) {
    const P = h.partes.filter((p) => p.viva);
    if (!P.length && !h.req) continue;
    const c = claveHueco(h.id);
    r.grp.push(c);
    r.partes[c] = P.map((p) => p.id);
    r.grps[c] = { req: h.req, min: h.min, max: h.max, o: P.map((p): OpLinea => ({ k: p.name.es, cents: p.extra, off: !seVende(p, x), max: p.quedan === null ? p.max : Math.max(1, Math.min(p.max, p.quedan)), abre: p.grp.filter((g) => grps[g]) })) };
  }
  return r;
}

/* ¿Se vende? Si no, lo primero que lo impide. Una parte agotada u oculta solo se cae ella; una que ya no puede ir en un combo (21+, otra clase de impuesto…) lo para entero hasta que
   el dueño lo arregle (regla 10). */
export type PorQueNo = "apagado" | "pro" | "oculto" | "impuesto_sin_tasa" | "sin_huecos" | "agotado" | MalCombo;
export type EstadoCombo = { ok: true } | { ok: false; por: PorQueNo; parte?: Bi };
export function estadoCombo(k: Combo, grps: Grupos, x: ComoSePide = {}): EstadoCombo {
  const no = (por: PorQueNo, parte?: Bi): EstadoCombo => ({ ok: false, por, ...(parte ? { parte } : {}) });
  if (!k.on) return no("apagado");
  if (!k.pro) return no("pro");
  if (!k.viva || !k.pide) return no("oculto");
  if (k.mal) return no(k.mal);
  if (!k.huecos.length) return no("sin_huecos");
  for (const h of k.huecos) for (const p of h.partes) if (p.viva && p.mal) return no(p.mal, p.name);
  if (!k.tasa) return no("impuesto_sin_tasa");
  const c = comboGrupos(k, grps, x);
  return k.ago || platoAgotado({ cents: 0, grp: [...k.grp.filter((g) => grps[g]), ...c.grp] }, { ...grps, ...c.grps }) ? no("agotado") : { ok: true };
}

/* Qué platos y cuántas unidades descuenta una línea: cantidad de la línea × veces que se eligió cada parte. En orden de id, para bloquearlos siempre igual. Una opción de un hueco que
   no se reconoce no se calla: sin saber qué plato es no se puede descontar. */
export function partesDe(ops: readonly Elegida[], partes: Readonly<Record<string, readonly string[]>>, q: number): { id: string; n: number }[] {
  if (!Number.isInteger(q) || q < 1) throw new Error("combo: la cantidad de la línea es un entero desde 1");
  const n = new Map<string, number>();
  for (const o of ops) {
    if (!/^c\d+$/.test(o.gid)) continue;
    const id = partes[o.gid]?.[o.ix];
    if (!id) throw new Error(`combo: la parte ${o.gid}/${o.ix} no está`);
    n.set(id, (n.get(id) ?? 0) + o.n * q);
  }
  return [...n].map(([id, u]) => ({ id, n: u })).sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
}
/* Las que no alcanzan: la misma parte puede salir en dos huecos o en varias líneas, y cada elección por separado no lo ve. */
export function noAlcanzan(necesita: readonly { id: string; n: number }[], k: Combo): { id: string; n: number; quedan: number }[] {
  const quedan = new Map(k.huecos.flatMap((h) => h.partes.map((p) => [p.id, p.quedan] as const)));
  return necesita.flatMap((x) => { const hay = quedan.get(x.id) ?? null; return hay !== null && hay < x.n ? [{ ...x, quedan: Math.max(0, hay) }] : []; });
}

/* ── El editor: lo que llega se revisa entero antes de tocar la base ── */
export const HUECOS_MAX = 10, PARTES_MAX = 30, ELIGE_MAX = 20, EXTRA_MAX = 100_000;
export type ParteIn = { id: string; extra: string; max: number };
export type HuecoIn = { id?: string | null; es: string; en: string; req: boolean; min: number; max: number; p: ParteIn[] };
export type HuecoOk = { id: string | null; name: Bi; req: boolean; min: number; max: number; p: { id: string; extra: number; max: number }[] };
const ID = /^[1-9]\d{0,17}$/;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
/* «1.50» o «1,50» → 150, con el lector de toda la app (lib/dinero-comun.ts). En blanco, negativo o mal escrito → null: nunca se guarda como gratis. */
export function centavosDe(v: unknown): number | null {
  const r = typeof v === "string" ? leerDinero(v, { min: 0, max: EXTRA_MAX / 100, cero: true }) : null;
  return r?.ok ? r.v : null;
}
const entero = (v: unknown, a: number, z: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= a && v <= z ? v : null);
/* ¿Se puede llenar con lo que hay, estando todo disponible? La que abre otro grupo se elige una sola vez (la misma regla que al cobrar). */
export const seLlena = (h: { req: boolean; min: number; max: number }, partes: readonly { max: number; abre: boolean }[]) => {
  const g: GrpLinea = { req: h.req, min: h.min, max: h.max, o: partes.map((p) => ({ k: "", cents: 0, off: false, max: p.abre ? 1 : p.max })) };
  return cabe({}, g);
};
export function revisarHuecos(entra: unknown): { ok: true; huecos: HuecoOk[] } | { ok: false; msg: Bi } {
  const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
  const MAL = no("Algo llegó mal escrito. Vuelve a abrir el combo.", "Something arrived malformed. Open the combo again.");
  if (!Array.isArray(entra)) return MAL;
  if (!entra.length) return no("Agrega al menos una parte al combo.", "Add at least one part to the combo.");
  if (entra.length > HUECOS_MAX) return no(`Hasta ${HUECOS_MAX} partes por combo.`, `Up to ${HUECOS_MAX} parts per combo.`);
  const huecos: HuecoOk[] = [], ids = new Set<string>();
  for (const h of entra as (Partial<HuecoIn> | null)[]) {
    if (!h || typeof h !== "object" || typeof h.req !== "boolean" || !Array.isArray(h.p)) return MAL;
    const id = h.id ?? null;
    if (id !== null && (typeof id !== "string" || !ID.test(id) || ids.has(id))) return MAL;
    if (id) ids.add(id);
    const name = { es: txt(h.es, 40), en: txt(h.en, 40) };
    if (name.es.length < 2) return no("Escribe el nombre de cada parte.", "Write the name of each part.");
    const max = entero(h.max, 1, ELIGE_MAX), min = h.req ? entero(h.min, 1, ELIGE_MAX) : 0;
    if (max === null || min === null) return MAL;
    if (min > max) return no(`En «${name.es}», el mínimo no puede pasar el máximo.`, `In “${name.es}”, the minimum cannot be over the maximum.`);
    if (!h.p.length) return no(`Elige al menos un plato en «${name.es}».`, `Pick at least one item in “${name.es}”.`);
    if (h.p.length > PARTES_MAX) return no(`Hasta ${PARTES_MAX} platos en «${name.es}».`, `Up to ${PARTES_MAX} items in “${name.es}”.`);
    const p: HuecoOk["p"] = [], vistas = new Set<string>();
    for (const x of h.p as (Partial<ParteIn> | null)[]) {
      if (!x || typeof x !== "object" || typeof x.id !== "string" || !ID.test(x.id) || vistas.has(x.id)) return MAL;
      vistas.add(x.id);
      const extra = centavosDe(x.extra), veces = entero(x.max, 1, ELIGE_MAX);
      if (extra === null) return no(`En «${name.es}», escribe cuánto suma cada plato. Si no cuesta más, escribe 0.`, `In “${name.es}”, type how much each item adds. If it costs nothing extra, type 0.`);
      if (veces === null) return MAL;
      p.push({ id: x.id, extra, max: Math.min(veces, max) });
    }
    huecos.push({ id, name, req: h.req, min, max, p });
  }
  return { ok: true, huecos };
}

/* Lo menos que paga alguien por el combo: lo más barato de cada hueco obligatorio, contado por la función del precio. null = no se puede llenar. */
export function desdeCombo(cents: number, huecos: readonly { req: boolean; min: number; max: number; p: readonly { extra: number; max: number }[] }[]): number | null {
  const grps: Record<string, GrpLinea> = {}, ch: Record<string, number[]> = {};
  huecos.forEach((h, i) => {
    const g: GrpLinea = { req: h.req, min: h.min, max: h.max, o: h.p.map((p) => ({ k: "", cents: p.extra, off: false, max: p.max })) }, sel: number[] = [];
    if (h.req) for (const ix of g.o.map((_, j) => j).sort((a, b) => g.o[a]!.cents - g.o[b]!.cents)) for (let v = topeOpcion(g, g.o[ix]!); v > 0 && sel.length < h.min; v--) sel.push(ix);
    grps[`c${i}`] = g;
    if (sel.length) ch[`c${i}`] = sel;
  });
  const r = cuentaLinea({ cents, grp: Object.keys(grps) }, grps, { ch, q: 1 });
  return r.mal ? null : r.total;
}

/* Lo que se le dice al dueño (el panel) cuando algo no puede ir o el combo no se vende. */
export const POR_QUE_NO: Record<PorQueNo, Bi> = {
  apagado: { es: "Los combos todavía no están disponibles.", en: "Combos are not available yet." },
  pro: { es: "Los combos son del plan Pro.", en: "Combos are part of the Pro plan." },
  oculto: { es: "No se ve en tu menú o no se pide en línea.", en: "It is not shown on your menu or not ordered online." },
  impuesto_sin_tasa: { es: "Falta decir qué es para el impuesto.", en: "What it is for tax has not been set." },
  sin_huecos: { es: "No tiene partes para elegir.", en: "It has no parts to choose from." },
  agotado: { es: "No queda bastante para completarlo.", en: "There is not enough left to complete it." },
  negocio: { es: "Es de otro negocio.", en: "It belongs to another business." },
  modulo: { es: "No es un plato del menú.", en: "It is not a menu item." },
  quitado: { es: "Ya no está en tu menú.", en: "It is no longer on your menu." },
  alcohol: { es: "El alcohol y lo de 21+ no van en un combo.", en: "Alcohol and 21+ items cannot go in a combo." },
  encargo: { es: "Lo que se hace por encargo no va en un combo.", en: "Made-to-order items cannot go in a combo." },
  libra: { es: "Lo que se vende por libra no va en un combo.", en: "Items sold by the pound cannot go in a combo." },
  anidado: { es: "Un combo no puede ir dentro de otro.", en: "A combo cannot go inside another combo." },
  impuesto: { es: "Paga un impuesto distinto al del combo.", en: "It is taxed differently from the combo." },
};
