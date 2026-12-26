/* Lógica de «Publica tu negocio v2», llevada del diseño (To'Latino Publica tu negocio v2.dc.html) sin cambiar las reglas.
   Pura: la usan la pantalla y el servidor al publicar. Las reglas de cada categoría vienen de lib/onb/datos.ts (prototipo).
   Lo que el prototipo fijaba (hoy = jueves 12:30) aquí es la hora real de la ciudad. */
import { TLOnbFlow as Fl, TLOnbNeg as X } from "@/lib/onb/datos";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd, leerDinero, numeroDe, primerMal } from "@/lib/dinero-comun";
import { marcadas, sugeridosDe, type AutoAlta } from "@/lib/onb/alta-auto-comun";
import { retenida, type ControlAlta } from "@/lib/onb/sugerencias-comun";

export const SEQ = ["B1", "C1", "D1", "E1", "F1"] as const;
export type Paso = "A1" | (typeof SEQ)[number] | "H1";
export type Dia = { on: boolean; a: number; b: number; two: boolean; a2: number; b2: number };
export type Cust = { n: string; p: number | string; u: string; dur: number };
export type Borrador = {
  semilla?: string | null; // «Reclámalo gratis» desde una semilla (negocio que recomendó un vecino)
  v: 2; last: string; reach: number; started: boolean; t0: number; name: string; cat: string | null; subs: string[];
  own: Record<string, unknown>; sel: Record<string, { on?: boolean; p?: number | string; flag?: boolean; alt?: number | null }>; cust: Cust[];
  via: string; op: string | null; addr: string; ref: string; zone: number; join: string | null; joinName: string; days: Dia[] | null;
  tpl: string | null; cita: boolean; cover: string | null; gallery: string[]; promo: string; promoOk: boolean; promoDias?: number;
  // 9m · La dirección como DoorDash: el código postal, lo que el servidor ubicó al elegirla y el pin ajustado («la puerta está aquí»).
  zip?: string; dirOrigen?: [number, number] | null; pin?: [number, number] | null; dirLugar?: string | null; dirEstado?: string | null;
  // 9dd-6 (BP) · Quien cocina en casa acepta, al publicar, la línea «cumplo las leyes de comida de mi estado» (queda en la auditoría al publicar).
  leyes?: boolean;
  // E-1 · Auto: los servicios sugeridos marcados (ids de service_templates; sin tocar = los de fábrica), las preguntas del perfil (esp: listas e
  // interruptores; tool: 24 horas, zona y garantía). El servidor las vuelve a pasar por las reglas del panel; nunca toma lo que dice aquí.
  control?: ControlAlta; // solo el servidor lo pone (publicar): qué sugerencias están retenidas; la pantalla usa el de page.tsx
  altaCat?: boolean; // CA-5 · solo el servidor lo pone (categoría con catalog_on): D1 va por el alta del catálogo
  tpls?: string[]; esp?: Record<string, boolean | string[]>; tool?: { h24?: boolean; zone?: number; warr?: [number, number] };
};
export const D0 = (): Borrador => ({ v: 2, last: "B1", reach: 0, started: false, t0: 0, name: "", cat: null, subs: [], own: {}, sel: {}, cust: [], via: "list", op: null, addr: "", ref: "", zone: 10, join: null, joinName: "", days: null, tpl: null, cita: false, cover: null, gallery: [], promo: "", promoOk: false });
export const DAYS = [["Lun", "Mon", "Lunes", "Monday"], ["Mar", "Tue", "Martes", "Tuesday"], ["Mié", "Wed", "Miércoles", "Wednesday"], ["Jue", "Thu", "Jueves", "Thursday"], ["Vie", "Fri", "Viernes", "Friday"], ["Sáb", "Sat", "Sábado", "Saturday"], ["Dom", "Sun", "Domingo", "Sunday"]] as const;
export const TILES = [["NEG-FOOD", "Comida", "Food", "restaurant"], ["NEG-BELL", "Belleza", "Beauty", "scissors"], ["NEG-AUTO", "Auto", "Auto", "car"], ["NEG-HOGAR", "Hogar", "Home", "wrench"], ["NEG-MERC", "Mercados", "Markets", "cart"], ["NEG-TIENDA", "Tiendas", "Shops", "bag"], ["NEG-FIESTA", "Fiestas", "Parties", "party"]] as const;
export const ZERO: Record<string, [string, string]> = { cover: ["Gratis", "Free"], fee: ["Gratis", "Free"], efee: ["Gratis", "Free"], min: ["Sin mínimo", "None"], cash: ["Sin precio", "Not set"], salir: ["Nada", "Nothing"], mes: ["No vendes", "None"], dep: ["Sin depósito", "None"], day: ["No vendes", "None"] };
export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export const dig = (v: unknown) => String(v ?? "").replace(/\D/g, "");
export const fmtPh = (v: string) => { const d = dig(v).slice(0, 10); return d.length < 4 ? d : d.length < 7 ? `(${d.slice(0, 3)}) ${d.slice(3)}` : `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`; };

/* Hoy (lunes = 0) y la hora con fracción en la zona de la ciudad donde publica (la manda page.tsx). */
export function ahora(tz: string) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "0";
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(g("weekday"));
  return { hoy: wd < 0 ? 0 : wd, hora: (Number(g("hour")) % 24) + Number(g("minute")) / 60 };
}

export const F = (d: Borrador) => (d.cat ? Fl.of(d.cat) : null);
export const own = (d: Borrador): Record<string, unknown> => (d.cat ? Fl.answers(d.cat, d.own, d) : d.own || {});
/* 23 dic · Lo que se guarda y se publica: solo las respuestas de las preguntas que esta persona ve hoy (Fl.dichas). */
export const dichas = (d: Borrador): Record<string, unknown> => (d.cat ? Fl.dichas(d.cat, d.own, d) : {});
/* Lo mismo, revisado por el servidor: cada valor tiene que ser uno de los que la pregunta ofrece (opción, dentro de su mínimo y su máximo, sí o no). Lo que no, queda sin
   contestar y el paso lo vuelve a pedir. */
type Preg = { k: string; type: string; min?: number; max?: number; step?: number; opts?: { v: string | number }[] };
export function limpiasC1(d: Borrador): Record<string, unknown> {
  const o = dichas(d), out: Record<string, unknown> = {};
  for (const q of (F(d)?.own.qs ?? []) as Preg[]) {
    if (!(q.k in o)) continue;
    const v = o[q.k], de = (x: unknown) => q.opts?.find((y) => String(y.v) === String(x))?.v;
    if (q.type === "yn") out[q.k] = v === true;
    else if (q.type === "chips") out[q.k] = Array.isArray(v) ? [...new Set(v.map(de).filter((x) => x !== undefined))] : [];
    else if (q.type === "opt" || q.type === "one") out[q.k] = v == null ? null : de(v) ?? null;
    else { const n = typeof v === "number" ? v : NaN; out[q.k] = Number.isInteger(n) && n >= (q.min ?? 0) && n <= (q.max ?? 99) && (n - (q.min ?? 0)) % (q.step ?? 1) === 0 ? n : null; }
  }
  return out;
}
/* 9n · El Catálogo del Super Admin manda sobre la lista del diseño (es lo que el servidor guarda: subcategorias_vivas por nombre): una
   subcategoría nueva sale en el paso de subcategorías y en la búsqueda de Publica, una apagada o renombrada deja de salir con su nombre viejo.
   Se rehace cada vez desde la copia del diseño (su orden primero); sin lista viva de una categoría, queda la del diseño. */
export type SubsVivas = Record<string, [string, string][]>;
let SUBS0: Record<string, string[][]> | null = null;
const nS = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export function catalogoVivo(c: SubsVivas) {
  const S = X.SUBS as Record<string, string[][]>;
  if (!SUBS0) SUBS0 = Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v.slice()]));
  for (const k of Object.keys(SUBS0)) {
    const vivas = c[k];
    if (!vivas?.length) { S[k] = SUBS0[k]!; continue; }
    const llaves = new Set(vivas.map((x) => nS(x[0])));
    const base = SUBS0[k]!.filter((x) => llaves.has(nS(x[0]!)));
    S[k] = [...base, ...vivas.filter((x) => !base.some((y) => nS(y[0]!) === nS(x[0]))).map((x) => [x[0], x[1]])];
  }
}
/* 9n · Lo que el Catálogo del Super Admin decide para Publica (page.tsx lo lee de la base; al publicar, el servidor lo vuelve a leer): la
   plantilla de horario y los ejemplos (placeholders) de cada categoría, y los límites del plan (Configuración). Son iguales en todas las
   ciudades; las categorías apagadas en la ciudad viajan aparte (prop catsOff), porque cambian con la ciudad de quien publica. */
export type PlantillaCat = { horario?: { on: boolean; a: number; b: number }[] | null; ph_nombre?: { es: string; en: string }; ph_item?: { es: string; en: string } };
export type CatalogoPublica = { plantillas: Record<string, PlantillaCat>; limites: { items: number; fotos: number; ops: number }; control: Record<string, ControlAlta> /* lo que el alta no sugiere (lib/onb/sugerencias.ts) */; casaPide?: boolean /* COM-42 · hoy se pide el permiso a quien cocina en casa (cocina_de_casa_control) */ };
let VIVO: CatalogoPublica = { plantillas: {}, limites: { items: 0, fotos: 0, ops: 0 }, control: {} };
export function plantillasVivas(c: CatalogoPublica) { VIVO = c; }
export const limites = () => VIVO.limites;
export const phDe = (cat: string | null, k: "ph_nombre" | "ph_item", es: boolean, def: [string, string]) => { const v = cat ? VIVO.plantillas[cat]?.[k] : null; return v ? (es ? v.es : v.en || v.es) : es ? def[0] : def[1]; };
/* La plantilla de horario de la categoría (Iglesias no lleva: sale de sus cultos). Sin plantilla en la base, la del diseño. */
export const plantillaHoras = (h: PlantillaCat["horario"]): Dia[] | null =>
  Array.isArray(h) && h.length === 7 ? h.map((x) => ({ on: !!x.on, a: Number(x.a), b: Number(x.b), two: false, a2: 17, b2: 21 })) : null;
export const horasDe = (cat: string, own: Record<string, unknown>): Dia[] => (cat === "NEG-TRANS" && own?.h24 ? [0, 1, 2, 3, 4, 5, 6].map(() => ({ on: true, a: 0, b: 24, two: false, a2: 17, b2: 21 })) : null) || (cat !== "NEG-FE" && plantillaHoras(VIVO.plantillas[cat]?.horario)) || Fl.hours(cat, own);
export const subL = (cat: string | null, sub: string, es: boolean) => { const s = cat ? Fl.subsOf(cat).find((x: string[]) => x[2] === sub) : null; return s ? (es ? s[0] : s[1]) : sub; };
export function opOf(d: Borrador): string {
  const f = F(d); if (!f) return d.op || "local";
  const o = Fl.opFrom(d.cat, d.own); if (o) return o;
  if (d.op === "rento" && (!f.ops || f.ops.some((x: { v: string }) => x.v === "rento") || d.cat === "NEG-BELL")) return "rento";
  if (!f.ops) return "local";
  if (d.op && f.ops.some((x: { v: string }) => x.v === d.op)) return d.op;
  return f.opDef || f.ops[0].v;
}
export const needZone = (op: string) => op === "casa" || op === "ambos";
export function zoneOf(d: Borrador) { const f = F(d); if (f && f.zoneFrom) { const z = Number(own(d)[f.zoneFrom]); if (z) return z; } return Number(d.zone) || 10; }
export const daysOf = (d: Borrador): Dia[] => d.days || (d.cat ? horasDe(d.cat, d.own) : [0, 1, 2, 3, 4, 5, 6].map((i) => ({ on: i < 5, a: 9, b: 18, two: false, a2: 17, b2: 21 })));
export function fmt(h: number) { const H = ((h % 24) + 24) % 24, hh = Math.floor(H), m = Math.round((H - hh) * 60); return `${hh % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${hh < 12 ? "AM" : "PM"}`; }

export function status(d: Borrador, es: boolean, days: Dia[], t: ReturnType<typeof ahora>) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), TODAY = t.hoy, NOW = t.hora;
  if (!days.some((x) => x.on)) return { k: "none", l: E2("Horario", "Hours"), n: E2("POR DEFINIR", "NOT SET"), s: E2("Horario por definir", "Hours not set"), c: "rgba(11,14,18,.6)", dot: "rgba(11,14,18,.25)" };
  if (d.cita) return { k: "cita", l: E2("Por cita", "By appt."), n: E2("SOLO CITA", "APPOINTMENT ONLY"), s: E2("Solo con cita", "By appointment only"), c: "var(--tl-ink)", dot: "var(--tl-action)" };
  const x = days[TODAY]!, y = days[(TODAY + 6) % 7]!;
  const open = (cl: number) => ({ k: "open", l: E2("Abierto", "Open"), n: E2("CIERRA ", "CLOSES ") + fmt(cl), s: E2("Abierto · cierra ", "Open · closes ") + fmt(cl), c: "var(--tl-open-text)", dot: "var(--tl-open)" });
  if (x.on && x.a === 0 && x.b === 24) return { ...open(24), n: E2("24 HORAS", "24 HOURS"), s: E2("Abierto 24 horas", "Open 24 hours") };
  if (y.on && y.b > 24 && NOW < y.b - 24) return open(y.b);
  if (x.on && NOW >= x.a && NOW < x.b) return open(x.b);
  let nx: string | null = null; if (x.on && NOW < x.a) nx = E2("hoy ", "today ") + fmt(x.a);
  for (let i = 1; !nx && i <= 7; i++) { const j = (TODAY + i) % 7; if (days[j]!.on) nx = (i === 1 ? E2("mañana ", "tomorrow ") : (es ? DAYS[j]![2].toLowerCase() : DAYS[j]![3]) + " ") + fmt(days[j]!.a); }
  return { k: "closed", l: E2("Cerrado", "Closed"), n: (E2("ABRE ", "OPENS ") + nx).toUpperCase(), s: E2("Cerrado · abre ", "Closed · opens ") + nx, c: "var(--tl-danger)", dot: "var(--tl-danger)" };
}

export type Fila = { key: string; n: [string, string]; u: string; dur: number; lo: number; hi: number; p: number; on: boolean; m?: [string, string]; praw?: string | null; flag?: boolean; alt?: number | null; cust?: 1; bind?: string; oc?: 1 };
/* E-1 · Lo que el Catálogo tiene para el alta de Auto (subcategorías con perfil y sus sugeridos): Publica lo pide al elegir Auto (sugeridosAuto). En el
   servidor no hay copia: publicar() vuelve a leer las plantillas. */
let AUTO: AutoAlta | null = null;
export function autoVivo(a: AutoAlta | null) { AUTO = a; }
export const autoDatos = () => AUTO;
/* CA-5 · ¿Esta categoría va por el alta del catálogo (Auto, o una con catalog_on cuyos datos ya llegaron)? Sin los datos, la lista de siempre. */
export const altaCat = (d: Pick<Borrador, "cat" | "altaCat">) => !!d.cat && (d.cat === "NEG-AUTO" || d.altaCat === true || (!!AUTO && AUTO.cat === d.cat));
/* El precio se guarda como se escribió y lo lee UNA regla (lib/dinero-comun), la misma aquí y en publicar(). Mal escrito cuenta 0 solo en la vista previa: precioMal no deja seguir. */
const leePrecio = (t: unknown) => leerDinero(t, { min: 0, max: 1_000_000 });
export const pesos = (p: unknown): number => (numeroDe(p, leePrecio, 0) || 0) / 100;
export const precioFrase = (p: unknown) => primerMal([p, leePrecio]);
export const precioMal = (d: Borrador) => {
  if (altaCat(d)) return primerMal(...(d.cust || []).map((c) => [c.p, leePrecio] as const)); // los del catálogo se ponen en el panel; los propios se escriben aquí
  const S = d.sel || {}, L = rows(d).filter((r) => r.on && r.u !== "gratis" && S[r.key]?.p != null).map((r) => S[r.key]!.p);
  return primerMal(...[...L, ...(d.cust || []).map((c) => c.p)].map((p) => [p, leePrecio] as const));
};
const controlDe = (d: Borrador) => d.control ?? (d.cat ? VIVO.control[d.cat] : null);
/* ¿La lista de esta persona dejó algo fuera por su control? La pantalla lo dice, y el paso no la obliga a marcar otra cosa. */
export const hayRetenidas = (d: Borrador) => !!d.cat && !altaCat(d) && Fl.list(d.cat, d.subs, d.own).some((it: Fila) => retenida(controlDe(d), d.subs || [], it.n[0]));
export function rows(d: Borrador): Fila[] {
  if (!d.cat) return [];
  if (AUTO && (AUTO.cat ?? "NEG-AUTO") === d.cat) {
    const on = new Set(marcadas(AUTO, d.subs, d.tpls));
    return sugeridosDe(AUTO, d.subs).map((t) => ({ key: "t:" + t.id, n: t.n, u: "pon", dur: t.dur ?? 0, lo: 0, hi: 0, p: 0, on: on.has(t.id) }));
  }
  const S = d.sel || {}, C = controlDe(d);
  return Fl.list(d.cat, d.subs, d.own).filter((it: Fila) => !retenida(C, d.subs || [], it.n[0])).map((it: Fila) => { const s = S[it.key]; return { ...it, on: s && s.on != null ? !!s.on : it.on, p: s && s.p != null ? pesos(s.p) : it.p, praw: s && typeof s.p === "string" ? s.p : null, flag: !!(s && s.flag), alt: s && s.alt }; });
}
export const items = (d: Borrador): Fila[] => rows(d).filter((r) => r.on).concat((d.cust || []).map((c, i) => ({ key: "c:" + i, n: [c.n, c.n] as [string, string], u: c.u || "fijo", dur: Number(c.dur) || 0, p: pesos(c.p), lo: 0, hi: 0, on: true, cust: 1 as const })));
/* Un precio que ya contestó en el paso 2 (cuota al mes, consulta sin seguro, pase, entrada) y cuyo artículo está retenido no se pierde: publicar() lo guarda en su
   panel, oculto y con ese precio. No es una sugerencia: no sale en el paso 3 ni en su página. */
export const guardadas = (d: Borrador): Fila[] => (!d.cat || altaCat(d) ? [] : Fl.list(d.cat, d.subs, d.own).filter((it: Fila) => !!it.bind && it.on && it.p > 0 && retenida(controlDe(d), d.subs || [], it.n[0])));
// 26 nov · p está en DÓLARES (lo que se teclea en Publica); usd recibe centavos: × 100 explícito.
export const money = (p: number | string) => usd(Math.round(pesos(p) * 100));
/* Bienes Raíces y Venta de Autos: aquí no se marca nada; cada propiedad o carro se agrega en su panel, con sus fotos y su precio (el texto va en la config). */
export const panelDe = (d: Pick<Borrador, "cat">): { t: [string, string]; s: [string, string] } | null => (d.cat ? Fl.FLOW[d.cat]?.panel ?? null : null);
export function priceL(it: Fila, es: boolean) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), p = money(it.p);
  if (!(Number(it.p) > 0) && it.u !== "gratis") return E2("Sin precio", "No price"); // marcado y todavía sin precio: se lo pone en su panel, nunca «$0»
  return ({ pon: E2("Sin precio", "No price"), gratis: E2("Gratis", "Free"), desde: E2("Desde ", "From ") + p, lb: p + "/lb", hora: p + E2("/hora", "/hr"), visita: E2("Visita ", "Visit ") + p, mes: p + E2("/mes", "/mo"), semana: p + E2("/semana", "/wk"), dia: p + E2("/día", "/day"), clase: p + E2("/clase", "/class"), asiento: p + E2("/asiento", "/seat"), don: E2("Donativo ", "Donation ") + p } as Record<string, string>)[it.u] || p;
}
export const durL = (m: number) => { if (!m) return ""; if (m < 60) return m + " MIN"; const h = Math.floor(m / 60), r = m % 60; return h + " H" + (r ? " " + r : ""); };
export function uL(u: string, es: boolean) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return ({ desde: E2("DESDE", "FROM"), lb: E2("POR LIBRA", "PER POUND"), hora: E2("POR HORA", "PER HOUR"), visita: E2("POR VISITA", "PER VISIT"), mes: E2("AL MES", "MONTHLY"), semana: E2("POR SEMANA", "WEEKLY"), dia: E2("POR DÍA", "PER DAY"), clase: E2("POR CLASE", "PER CLASS"), asiento: E2("POR ASIENTO", "PER SEAT"), viaje: E2("POR VIAJE", "PER TRIP"), curso: E2("EL CURSO", "PER COURSE"), venta: E2("PRECIO", "PRICE"), don: E2("DONATIVO", "DONATION") } as Record<string, string>)[u] || "";
}
export function metaOf(it: Fila, typ: boolean, es: boolean) {
  const m = it.m ? it.m[es ? 0 : 1] : durL(it.dur), u = it.u === "gratis" ? "" : uL(it.u, es);
  const tp = typ && it.hi > 0 ? (es ? "TÍPICO " : "TYPICAL ") + money(it.lo) + "–" + money(it.hi).slice(1) : "";
  return [m, u, tp].filter(Boolean).join(" · ");
}
export function stepOf(p: number | string, it?: Fila) { if (it && (Number(it.lo) % 1 || Number(it.hi) % 1 || Number(it.p) % 1)) return 0.1; const n = pesos(p); return n < 20 ? 1 : n < 100 ? 5 : n < 500 ? 10 : n < 2000 ? 50 : n < 10000 ? 100 : 500; }
export function descEs(it: Fila) {
  const m = it.m ? cap(it.m[0].toLowerCase()) : it.dur ? it.dur + " min" : "";
  const U: Record<string, string> = { desde: "El precio final depende del trabajo", lb: "Por libra", hora: "Por hora", visita: "Por visita", mes: "Al mes", semana: "Por semana", dia: "Por día", clase: "Por clase", asiento: "Por asiento", viaje: "Por viaje", curso: "Precio del curso completo", gratis: "Gratis", don: "Donativo sugerido" };
  return [m, U[it.u] || ""].filter(Boolean).join(" · ");
}
/* 9dd-6 (BP) · ¿Cocina en casa? (Comida con «Cocino en mi casa»: lo que luego guarda businesses.works_from_home.) Esa persona acepta la línea de las leyes de comida. */
export const cocinaCasa = (d: Borrador) => d.cat === "NEG-FOOD" && opOf(d) === "home";
/* COM-42 · Quien se da de alta cocinando en casa todavía no tiene su permiso verificado: su página no recibirá pedidos hasta tenerlo, y la vista previa lo dice igual. */
export const casaSinPermiso = (d: Borrador) => cocinaCasa(d) && !!VIVO.casaPide;
/* H-3 · Quien va a domicilio en Auto o en Hogar pone su punto base (casi siempre, su casa): se guarda solo como punto, nunca como dirección. */
export const puntoBase = (d: Borrador) => (d.cat === "NEG-AUTO" || d.cat === "NEG-HOGAR") && opOf(d) === "casa";
/* HGR-53 · El de Hogar no se publica sin que su punto base se encuentre (el servidor lo exige: sin punto no hay zona). */
export const puntoObligado = (d: Borrador) => d.cat === "NEG-HOGAR" && puntoBase(d);
export function locOk(d: Borrador) {
  const op = opOf(d); if (op === "casa") return !puntoBase(d) || (d.addr || "").trim().length >= 4; // E-1 (cambio 1) · el taller a domicilio pone su punto base
  if (cocinaCasa(d) && d.leyes !== true) return false;
  if (op === "rento") return !!(d.join || (d.joinName || "").trim().length >= 2) && (d.addr || "").trim().length >= 4;
  return (d.addr || "").trim().length >= 4;
}
/* Lo que falta contestar en C1, con las respuestas ya revisadas: una de un borrador viejo que la pregunta ya no ofrece cuenta como sin contestar, igual en la pantalla y en
   publicar(). Si la pantalla la diera por buena, publicar lo devolvería aquí una y otra vez sin decirle qué cambiar. */
export const pendientesC1 = (d: Borrador): string[] => (d.cat ? Fl.faltan(d.cat, limpiasC1(d), d) : []);
function nombresC1(d: Borrador): [string, string][] {
  const f = F(d); if (!f) return [["Tu categoría", "Your category"]];
  const alt = f.own.alt && f.own.alt.si(d.subs) ? f.own.alt.t : null, W: string[] = (f.word && f.word(d.subs)) || ["tu negocio", "your business"];
  const paso: [string, string] = alt ? [alt[0], alt[1]] : [f.own.t[0].replace("{w}", W[0]), f.own.t[1].replace("{w}", W[1])];
  // «Elige una o varias» no dice cuál es la pregunta: ahí, la del paso.
  const k = pendientesC1(d);
  return (f.own.qs as { k: string; t?: [string, string] }[]).filter((q) => k.includes(q.k)).map((q) => (q.t && !/^(ELIGE|MARCA)/.test(q.t[0]) ? q.t : paso));
}
/* Qué falta en un paso, por su nombre (null = nada). Lo dice publicar() al devolver a la persona a ese paso. */
export function falta(st: string, d: Borrador): { es: string; en: string } | null {
  if (ok(st, d)) return null;
  const m = (es: string, en: string) => ({ es, en });
  if (st === "B1") return !d.cat ? m("Elige tu categoría.", "Pick your category.") : !(d.subs || []).length ? m("Elige qué haces.", "Pick what you do.") : m("Falta el nombre de tu negocio.", "Your business name is missing.");
  if (st === "C1") { const q = nombresC1(d); return m(`Falta contestar: ${q.map((x) => `«${x[0]}»`).join(", ")}.`, `Still to answer: ${q.map((x) => `“${x[1]}”`).join(", ")}.`); }
  if (st === "D1") return m("Marca al menos una cosa de lo que vendes, o agrega la tuya.", "Check at least one thing you sell, or add your own.");
  if (st === "E1") {
    const op = opOf(d), dir = (d.addr || "").trim().length >= 4;
    if (cocinaCasa(d) && d.leyes !== true) return m("Falta aceptar «Cumplo las leyes de comida de mi estado».", "You still need to accept “I comply with my state’s food laws”.");
    if (op === "rento" && !(d.join || (d.joinName || "").trim().length >= 2)) return m("Falta decir en qué negocio rentas.", "Tell us which business you rent from.");
    if (!dir && puntoBase(d)) return m("Falta tu punto base: la dirección desde donde sales. No se publica.", "Your home base is missing: the address you leave from. It is not published.");
    if (!dir && op !== "casa") return m("Falta tu dirección.", "Your address is missing.");
    return m("Marca al menos un día en tu horario.", "Turn on at least one day in your hours.");
  }
  return m("Falta tu foto.", "Your photo is missing.");
}
/* ¿Se puede seguir? (mismas reglas del prototipo; el servidor las vuelve a pasar al publicar). */
export function ok(st: string, d: Borrador, dupPendiente = false) {
  if (st === "B1") return !!d.cat && (d.subs || []).length > 0 && (d.name || "").trim().length >= 2 && !dupPendiente;
  if (st === "C1") return !!d.cat && !pendientesC1(d).length;
  if (st === "D1") return !precioMal(d) && (altaCat(d) ? okAuto(d) : !!panelDe(d) || items(d).length > 0 || hayRetenidas(d));
  if (st === "E1") return locOk(d) && daysOf(d).some((x) => x.on);
  if (st === "F1") return !!d.cover;
  return true;
}
/* E-1 · D1 de Auto: algún sugerido marcado o algo propio (una especialidad sin sugeridos encendidos no deja atascado: se agrega lo suyo). Sin los datos
   del Catálogo (el servidor), basta con que no haya desmarcado todo: publicar() vuelve a resolver las plantillas y rechaza un alta sin servicios. */
function okAuto(d: Borrador) {
  const propios = (d.cust || []).length;
  return AUTO ? marcadas(AUTO, d.subs, d.tpls).length + propios > 0 : !Array.isArray(d.tpls) || d.tpls.length > 0 || propios > 0;
}
export const derive = (d: Borrador) => (d.cat ? Fl.derive({ ...d, op: opOf(d) }) : { mods: {}, amen: [], tags: [], cx: {}, tool: {} });
export { Fl, X };
