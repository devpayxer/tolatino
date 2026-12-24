import { usd } from "./dinero-comun";
/* Lo que ve el cliente de un servicio de Auto u Hogar: precio y detalle (diseño TLASvc.priceL / metaL y TLHogarBook.priceL /
   metaOf). Lo usan el panel («Así lo ve el cliente»), la ficha y el Booking. Sin server-only: sirve en los dos lados. */
import type { Attrs } from "./oficios";
import { dosIdiomas } from "@/lib/dos-idiomas";
type S = { k: string; cents: number; dur: number | null; a: Attrs };
const money = usd;
/* La mano de obra por hora de fábrica de Auto y Hogar: el default de trade_settings.labor_rate_cents (0048). Para cobrar, lib/tarifa.ts. */
export const TARIFA_FABRICA = 9500;
/* 22 dic (D2 de docs/diseno/plan/citas-dinero-salidas.md) · Regla fija, sin interruptor: el diagnóstico (Auto) y la visita (Hogar) con precio se descuentan SIEMPRE si el
   cliente aprueba un trabajo del estimado, diga lo que diga svc_attrs.cred (un servicio viejo puede no traerlo). La usan el cobro (lib/estimados.ts) y todo texto que lo dice. */
export const seDescuenta = (k: string): boolean => k === "diag" || k === "visita";
/* 24 dic · «Gratis si lo arreglan»: la visita (Hogar) con esa opción, y el diagnóstico (Auto) en $0 con su «si no hace el arreglo contigo». Lo que paga quien no aprueba nada; 0 = no lleva
   esa opción y rige «lo mínimo es la visita». `visita` = lo que cuesta la visita con sus opciones, sin los extras. Se copia en la cita al reservar (details.siNo, lib/visitas.ts). */
export const siNoDe = (s: { k: string; a: Attrs | null; gratis?: boolean }, visita: number): number =>
  s.gratis ? 0 : s.k === "visita" ? (s.a?.free ? visita : 0) : s.k === "diag" && !visita ? s.a?.alt ?? 0 : 0;
/* Lo que se le dice al cliente de esa opción, igual en la reserva, en la cita y en el estimado. */
export const gratisSiL = (auto: boolean, siNo: number, E2: (es: string, en: string) => string): string => auto
  ? E2(`Gratis si apruebas el arreglo; si no, el diagnóstico cuesta ${money(siNo)}.`, `Free if you approve the repair; otherwise the diagnosis costs ${money(siNo)}.`)
  : E2(`Gratis si apruebas el arreglo; si no, la visita cuesta ${money(siNo)}.`, `Free if you approve the work; otherwise the visit costs ${money(siNo)}.`);
const UNIT = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { pie2: E2("pie²", "sq ft"), cuarto: E2("cuarto", "room"), salida: E2("salida", "vent") }; };
const WL = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { espera: E2("Esperas", "You wait"), deja: E2("Lo dejas", "Drop off"), ambos: E2("Esperas o lo dejas", "Wait or drop off"), dom: E2("A domicilio", "Mobile"), call: E2("Llamas", "You call") }; };
export function precioL(s: Pick<S, "k" | "cents" | "a"> & { gratis?: boolean }, es: boolean) {
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y), a = s.a ?? {};
  if (s.k === "cotiza") return E2("Se cotiza", "Quoted");
  if (s.k === "lav" && a.sz) return `${E2("Desde ", "From ")}${money(a.sz[0])}`;
  if (s.gratis) return E2("Gratis", "Free");
  if (s.k === "hora") return `${money(s.cents)}/h`;
  if (s.k === "area") return `${money(s.cents)}/${UNIT(es)[a.u ?? "pie2"]!}`;
  if (s.k === "plan") return `${money(s.cents)}${{ mes: E2("/mes", "/mo"), temp: E2("/temporada", "/season"), semana: "", quincena: "", nevada: "" }[a.fr ?? "mes"]}`;
  if (!s.cents) return E2("Gratis", "Free");
  return `${s.k === "desde" ? E2("Desde ", "From ") : ""}${money(s.cents)}`;
}
export const cuandoL = (s: Pick<S, "dur" | "a">, es: boolean) => { const d = s.a?.days, E2 = (x: string, y: string) => dosIdiomas(es, x, y); if (d) return d[0] === d[1] ? `${d[0]}${d[0] === 1 ? E2(" día", " day") : E2(" días", " days")}` : `${d[0]}–${d[1]}${E2(" días", " days")}`; const m = s.dur ?? 0; return m ? (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`) : ""; };
export function detalleL(r: "auto" | "hogar", s: S, es: boolean) {
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y), a = s.a ?? {}, L: string[] = [];
  if (r === "auto") {
    L.push(cuandoL(s, es), a.walk ? E2("Sin cita", "Walk-in") : WL(es)[a.w ?? "espera"]!);
    if (a.per) L.push({ eje: E2("por eje", "per axle"), goma: E2("por goma", "per tire"), sensor: E2("por sensor", "per sensor") }[a.per]);
    if (s.k === "desde") L.push(E2("final en el estimado", "final in the estimate"));
    if (s.k === "cotiza" && a.rng) L.push(`${E2("suele ser ", "usually ")}${money(a.rng[0])}–${money(a.rng[1])}`);
    if (seDescuenta(s.k) && s.cents) L.push(E2("se descuenta si lo arreglas aquí", "credited if fixed here"), E2("mínimo, el diagnóstico", "the diagnosis is the minimum"));
    if (s.k === "diag" && !s.cents && a.alt) L.push(`${E2("gratis con el arreglo · si no, ", "free with the repair · otherwise ")}${money(a.alt)}`);
  } else {
    if (s.k === "visita") L.push(a.free && s.cents ? `${E2("gratis si lo arreglan · si no, ", "free with the repair · otherwise ")}${money(s.cents)}` : `${E2("visita", "visit")}${s.cents ? E2(" · se descuenta si lo arreglan · mínimo, la visita", " · credited if they fix it · the visit is the minimum") : ""}`);
    if (s.k === "fijo") L.push(cuandoL(s, es), E2("precio cerrado", "fixed price"));
    if (s.k === "hora") L.push(`${E2("mínimo ", "minimum ")}${a.mh ?? 1} h`, E2("materiales aparte", "materials extra"));
    if (s.k === "area") L.push(cuandoL(s, es), `${E2("mínimo ", "minimum ")}${money(a.min ?? s.cents)}`);
    if (s.k === "pres") L.push(E2("presupuesto en tu casa", "estimate at your home"), a.rng ? `${E2("suele ser ", "usually ")}${money(a.rng[0])}–${money(a.rng[1])}` : "", cuandoL(s, es));
    if (s.k === "emer") L.push("24/7", a.sur ? E2(`incluye recargo de ${money(a.sur)}`, `includes ${money(a.sur)} surcharge`) : "");
    if (s.k === "plan") L.push({ mes: E2("cada mes", "monthly"), temp: E2("por temporada", "per season"), semana: E2("cada semana", "every week"), quincena: E2("cada dos semanas", "every two weeks"), nevada: E2("por nevada", "per snowfall") }[a.fr ?? "mes"],
      // H-1b (P3) · «Cancelas cuando quieras» solo donde se cancela en la app: el plan de cada mes. Los demás se arreglan llamando al negocio.
      (a.fr ?? "mes") === "mes" ? E2("cancelas cuando quieras", "cancel any time") : "");
  }
  return L.filter(Boolean).join(" · ");
}


/* Qué servicios admiten pre-estimado (diseño: Auto «desde» y «se cotiza»; Hogar visita, por hora y por medida). Una sola regla para el servidor
   (lib/solicitudes.ts pedirPre), la página del pre-estimado y la hoja del servicio. */
export const PRE_K: Record<string, string[]> = { auto: ["desde", "cotiza"], hogar: ["visita", "hora", "area"] };
export const puedePre = (rubro: string | null | undefined, k: string): boolean => !!rubro && (PRE_K[rubro] ?? []).includes(k);

/* 22 dic (decisión CZ, 0531; en todos los motores con la 0536) · Qué formas puede marcar «Gratis» el negocio (items.is_free), por motor. Es un dato que pone él,
   nunca un precio en $0. Una sola regla para el panel (Oficios.tsx, Servicios.tsx), el servidor (oficioGuardar, servicioGuardar) y la base (gratis_admite de la
   0536, que dice lo mismo: guardián servicioSinPrecioOculto). `gen` = los servicios sin forma de cobrar (Belleza y las demás). Nunca lo que se cotiza, lo que va
   por medida o por unidad, los planes, la emergencia, la grúa, el VIP ni la entrada; y el donativo de una iglesia no es gratis. */
export const GRATIS_K: Record<string, string[]> = { gen: [""], auto: ["fijo", "diag", "insp"], hogar: ["visita", "pres"], salud: ["cons", "tele", "walk", "proc"], pro: ["cons", "fijo", "walk"],
  fiesta: ["visita", "fijo"], trans: ["asiento", "priv", "caja"], noche: ["lista", "mesa"], edu: ["curso", "mes", "clase", "hora"], ninos: ["curso", "semana", "mes", "clase"], dep: ["curso", "mes", "clase", "hora"], fe: ["clase", "curso"], bell: ["", "fijo", "cons"] };
export const puedeGratis = (rubro: string | null | undefined, k: string): boolean => !!rubro && (GRATIS_K[rubro] ?? []).includes(k);

/* Cierre de Auto (decisión CT) · La cantidad de un servicio que se cobra por unidad: por goma (svc_kind 'goma' sin otra unidad, o per 'goma'), por
   sensor o por eje (per, solo en fijo, desde y goma, como lo guarda lib/oficios.ts). Una sola regla para la pantalla y el servidor (lib/visitas.ts
   calcularVisita). Sin unidad, la cantidad es 1. Comparado: Discount Tire y Costco Tire (se elige cuántas, precio por llanta instalada).
   23 dic (Hogar H-1a) · También por medida (pie², cuartos, salidas de aire; con el mínimo del servicio) y por hora (desde su mínimo, hasta lo que cabe en un día de agenda).
   Comparado: Thumbtack (se dice cuánto mide antes de ver el precio) y Housecall Pro (precio por unidad con cargo mínimo). */
export type Unidad = "goma" | "sensor" | "eje" | "pie2" | "cuarto" | "salida" | "hora";
export const TOPE_UNIDAD: Record<Unidad, number> = { goma: 6, sensor: 6, eje: 3, pie2: 20000, cuarto: 20, salida: 60, hora: 10 };
const MEDIDAS = ["pie2", "cuarto", "salida"] as const;
export const porMedida = (u: Unidad | null): boolean => !!u && (MEDIDAS as readonly string[]).includes(u);
/* Por medida o por hora la persona puede no saber cuánto (sin cantidad): el total es el mínimo y lo final sale del estimado que aprueba en su casa. */
export const puedeNoSaber = (u: Unidad | null): boolean => porMedida(u) || u === "hora";
/* Ninguna reserva pasa de lo que admite el cierre de una cita (FINAL_MAX de lib/cita-cierre.ts): un trabajo más grande se pide como presupuesto. */
export const TOTAL_MAX = 2_000_000;
export function unidadDe(s: Pick<S, "k" | "a">): Unidad | null {
  const per = s.a?.per;
  if (s.k === "hora") return "hora";
  if (s.k === "area") return MEDIDAS.find((x) => x === s.a?.u) ?? "pie2";
  if (!["fijo", "desde", "goma"].includes(s.k)) return null;
  if (per === "goma" || per === "sensor" || per === "eje") return per;
  return s.k === "goma" ? "goma" : null;
}
/* Lo menos que se reserva: por hora, el mínimo de horas del servicio; lo demás, 1. */
export const minimoUnidad = (s: Pick<S, "k" | "a">): number => (unidadDe(s) === "hora" ? Math.max(1, Math.min(TOPE_UNIDAD.hora, Math.trunc(Number(s.a?.mh)) || 1)) : 1);
/* Por medida, el cobro mínimo del servicio (svc_attrs.min, en centavos); lo demás no tiene. */
export const cobroMinimo = (s: Pick<S, "k" | "a">): number => (porMedida(unidadDe(s)) ? Math.max(0, Math.trunc(Number(s.a?.min)) || 0) : 0);
/* La cantidad vale si es un número entero del mínimo al tope de su unidad (sin unidad, solo 1). Un texto, un decimal o NaN no valen. */
export function cantidadValida(s: Pick<S, "k" | "a">, n: unknown): n is number {
  const u = unidadDe(s);
  return typeof n === "number" && Number.isInteger(n) && n >= minimoUnidad(s) && n <= (u ? TOPE_UNIDAD[u] : 1);
}
/* La cantidad guardada en una cita (details.n y details.u, que escribe lib/visitas.ts solo si hay unidad), para la cita del cliente, el panel y el
   Super Admin. Una cita sin unidad, o de antes de la cantidad, se lee como 1. */
export function cantidadDe(det: unknown): { n: number; u: Unidad | null } {
  const d = (det && typeof det === "object" ? det : {}) as { n?: unknown; u?: unknown };
  const u = typeof d.u === "string" && Object.hasOwn(TOPE_UNIDAD, d.u) ? (d.u as Unidad) : null;
  return { n: u && typeof d.n === "number" && Number.isInteger(d.n) && d.n >= 1 && d.n <= TOPE_UNIDAD[u] ? d.n : 1, u };
}

/* H-1a · La persona no dijo cuánto mide o cuántas horas (details.nose, que escribe lib/visitas.ts): el total es el mínimo y falta el estimado. */
export const sinMedida = (det: unknown): boolean => (det as { nose?: unknown } | null)?.nose === true && puedeNoSaber(cantidadDe(det).u);

/* H-1a · La misma puerta para una visita: sin cantidad (undefined, una pantalla de antes) o «no sé» (null) pasan como tales; cuantasUnidades dice qué valen. */
export const cantidadPedida = (x: unknown): number | null | undefined => (x == null ? (x as null | undefined) : Number.isInteger(Number(x)) ? cantidadEntrada(x) : NaN); // 500.9 no es 500: no vale
/* La cantidad con la que se calcula: la pedida; sin cantidad, el mínimo de su unidad; «no sé» (null) solo vale por medida o por hora. */
export const cuantasUnidades = (s: Pick<S, "k" | "a">, n: number | null | undefined): number | null => (n === undefined || (n === null && puedeNoSaber(unidadDe(s))) ? minimoUnidad(s) : n);
/* C-2b · La cantidad que manda una pantalla: Number() y Math.trunc, nunca el objeto crudo (sin cantidad, 1). Luego cantidadValida decide si vale
   (NaN, 0 y lo que pasa del tope no valen). La usan lib/visitas.ts (horasVisita y enviarVisita) y lib/solicitudes.ts (preguntar precio de llantas). */
export const cantidadEntrada = (x: unknown): number => (x === undefined ? 1 : Math.trunc(Number(x)));

/* C-2b · La medida de una llanta (la que va escrita en el costado: 225/65R17). Se aceptan «P225/65R17», «225 65 17», «225/65r17», «225-65-R17»;
   sale normalizada a NNN/NNRNN, que es la misma regla de la base (user_vehicles_tire_size_check y el check de la cita). Vacío o «No la sé» = null
   (vale: el precio de un servicio por llanta no depende de la medida); lo que no es una medida = false. Medidas LT y de flotación: fuera (DESPUÉS). */
export const MEDIDA_RE = /^[0-9]{3}\/[0-9]{2}R[0-9]{2}$/;
export function normalizarMedida(x: unknown): string | null | false {
  if (x == null) return null;
  if (typeof x !== "string") return false;
  const t = x.trim().toUpperCase().replace(/\s+/g, " ");
  if (!t) return null;
  if (t.length > 20) return false;
  const m = /^P? ?(\d{3}) ?[/ -]? ?(\d{2}) ?[ -]? ?R? ?[ -]? ?(\d{2})$/.exec(t);
  if (!m) return false;
  const v = `${m[1]}/${m[2]}R${m[3]}`;
  return MEDIDA_RE.test(v) ? v : false;
}
/* La medida guardada en una cita (details.medida, que escribe lib/visitas.ts solo en un servicio por llanta): null si falta o no cumple la regla. */
export function medidaCita(det: unknown): string | null {
  const d = (det && typeof det === "object" ? det : {}) as { medida?: unknown; u?: unknown };
  return d.u === "goma" && typeof d.medida === "string" && MEDIDA_RE.test(d.medida) ? d.medida : null;
}
/* La cantidad y la medida de una cita, juntas (la cita del cliente, el panel y el Super Admin leen por aquí). */
export type CantMedida = { n: number; u: Unidad | null; m: string | null; nose?: true };
export const cantidadMedidaDe = (det: unknown): CantMedida => ({ ...cantidadDe(det), m: medidaCita(det), ...(sinMedida(det) ? { nose: true as const } : {}) });

/* El texto de una cantidad («4 llantas», «1 eje», «2 sensores»; en EN «4 tires», «1 axle»; con medida, «4 llantas · 225/65R17»): la cita del cliente,
   el panel, el Super Admin y el Booking. Sin unidad, vacío. */
const U_TXT: Record<Unidad, [[string, string], [string, string]]> = { goma: [["llanta", "llantas"], ["tire", "tires"]], sensor: [["sensor", "sensores"], ["sensor", "sensors"]], eje: [["eje", "ejes"], ["axle", "axles"]],
  pie2: [["pie²", "pie²"], ["sq ft", "sq ft"]], cuarto: [["cuarto", "cuartos"], ["room", "rooms"]], salida: [["salida de aire", "salidas de aire"], ["vent", "vents"]], hora: [["hora", "horas"], ["hour", "hours"]] };
export function cantidadTexto(c: { n: number; u: Unidad | null; m?: string | null; nose?: boolean } | null | undefined, es: unknown): string {
  if (!c || !c.u) return "";
  if (c.nose) return c.u === "hora" ? dosIdiomas(es, "Horas por confirmar", "Hours to be confirmed") : dosIdiomas(es, "Medida por confirmar", "Size to be confirmed");
  const [e, i] = U_TXT[c.u];
  return `${c.n.toLocaleString("en-US")} ${dosIdiomas(es, c.n === 1 ? e[0] : e[1], c.n === 1 ? i[0] : i[1])}${c.u === "goma" && c.m ? ` · ${c.m}` : ""}`;
}
/* El rótulo de la pregunta del Booking («¿Cuántas llantas?») y la cantidad de partida (4 llantas, 4 sensores, 1 eje; Discount Tire y Costco Tire parten de 4). */
export const cantidadPregunta = (u: Unidad, es: unknown): string => u === "hora" ? dosIdiomas(es, "¿CUÁNTAS HORAS?", "HOW MANY HOURS?") : u === "pie2" ? dosIdiomas(es, "¿CUÁNTO MIDE? · PIE²", "HOW BIG IS IT? · SQ FT")
  : u === "cuarto" ? dosIdiomas(es, "¿CUÁNTOS CUARTOS?", "HOW MANY ROOMS?") : u === "salida" ? dosIdiomas(es, "¿CUÁNTAS SALIDAS DE AIRE?", "HOW MANY VENTS?") : dosIdiomas(es, u === "goma" ? "¿CUÁNTAS LLANTAS?" : u === "sensor" ? "¿CUÁNTOS SENSORES?" : "¿CUÁNTOS EJES?", u === "goma" ? "HOW MANY TIRES?" : u === "sensor" ? "HOW MANY SENSORS?" : "HOW MANY AXLES?");
export const cantidadInicial = (u: Unidad | null): number => (u === "goma" || u === "sensor" ? 4 : 1);

/* El «desde $N» de un taller (la ficha y la tarjeta de la categoría, lib/categoria.ts EXTRAS): fuera lo que se cotiza, lo que va por hora, los
   planes, la grúa y la emergencia; el lavado cuenta con su precio del tamaño chico (a.sz[0]) y lo que va por medida, con su cobro mínimo. null = ese servicio no cuenta. */
export const SIN_DESDE = ["cotiza", "hora", "plan", "grua", "emer"];
export function desdeDe(s: Pick<S, "k" | "cents" | "a">): number | null {
  if (SIN_DESDE.includes(s.k)) return null;
  const c = s.k === "lav" && Array.isArray(s.a?.sz) ? Number(s.a.sz[0] ?? 0) : s.cents;
  return c > 0 ? Math.max(c, cobroMinimo(s)) : null; // por medida, nadie paga menos que el mínimo
}
/* 23 dic · Lo cotizado, como se dice en la reserva y en la cita: «$300–$400», o «$300» si es uno solo. */
export const rangoCot = (lo: number, hi: number): string => (hi > lo ? `${usd(lo)}–${usd(hi)}` : usd(lo));
