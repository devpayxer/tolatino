import { usd } from "./dinero-comun";
/* Lo que ve el cliente de un servicio de Auto u Hogar: precio y detalle (diseño TLASvc.priceL / metaL y TLHogarBook.priceL /
   metaOf). Lo usan el panel («Así lo ve el cliente»), la ficha y el Booking. Sin server-only: sirve en los dos lados. */
import type { Attrs } from "./oficios";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { HOGAR } from "./cobro/hogar";
type S = { k: string; cents: number; dur: number | null; a: Attrs };
const money = usd;
/* La mano de obra por hora de fábrica de Auto y Hogar: el default de trade_settings.labor_rate_cents (0048). Para cobrar, lib/tarifa.ts. */
export const TARIFA_FABRICA = 9500;
/* GUA-1 · Dónde se puede hacer un servicio de Auto según su especialidad (subcategory_profiles.ask.ubic): «req» solo a domicilio, «no» nunca a domicilio,
   «opt» o sin perfil lo que elija el negocio. Una sola regla para el panel (lo que ofrece) y el servidor (lib/oficios.ts wPorPerfil, lo que guarda).
   La grúa («se llama») no pasa por aquí. dondeQueda: lo que queda si lo elegido no se puede (el primero permitido). */
export type Donde = "espera" | "deja" | "ambos" | "dom";
export type Ubic = "req" | "opt" | "no" | null | undefined;
const DONDE: readonly Donde[] = ["espera", "deja", "ambos", "dom"];
export const dondePermitido = (ubic: Ubic): readonly Donde[] => (ubic === "req" ? ["dom"] : ubic === "no" ? DONDE.filter((w) => w !== "dom") : DONDE);
export const dondeQueda = (ubic: Ubic, w: string): Donde => { const p = dondePermitido(ubic); return p.find((x) => x === w) ?? p[0]!; };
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
/* 24 dic (HGR-40, sobre la decisión DS) · Cómo se dice una visita que cuesta $0, igual en la ficha, la reserva, el presupuesto, la cita y el panel. «Gratis» es solo lo que el negocio marcó
   (items.is_free), que va sin depósito. A $0 sin esa marca es «Sin cargo de visita» y, si lleva depósito, se dice cuánto y que vuelve. `dep` es el que se cobra (depositoDe), nunca otra cuenta;
   `siNo`, lo que se paga si no aprueba nada (siNoDe): eso es gratis solo con el arreglo. corto = el precio; largo = la frase entera. Guardián gratisSinDeposito. */
export function visitaCero(v: { gratis?: boolean; dep?: number; siNo?: number }, es: unknown): { corto: string; largo: string; gratis: boolean } {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), dep = v.dep ?? 0;
  if (v.siNo) { const t = E2("Gratis con el arreglo", "Free with the repair"); return { corto: t, largo: dep ? `${t} · ${E2(`depósito de ${money(dep)}`, `${money(dep)} deposit`)}` : t, gratis: false }; }
  if (v.gratis && !dep) { const t = E2("Gratis", "Free"); return { corto: t, largo: t, gratis: true }; }
  const corto = E2("Sin cargo de visita", "No visit charge");
  return { corto, largo: dep ? `${corto} · ${E2(`depósito de ${money(dep)}, vuelve si no apruebas nada`, `${money(dep)} deposit, refunded if you approve nothing`)}` : corto, gratis: false };
}
const UNIT = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { pie2: E2("pie²", "sq ft"), cuarto: E2("cuarto", "room"), salida: E2("salida", "vent") }; };
/* Las unidades de «por medida» como van junto al precio («$6/pie²», «$450/cuadro»), en el orden en que se ofrecen: la ficha y el editor del panel. */
export type Medida = (typeof HOGAR.unidades)[number];
export const unidadL = (es: unknown): Record<Medida, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { pie2: E2("pie²", "sq ft"), pie: E2("pie lineal", "linear ft"), cuarto: E2("cuarto", "room"), cuadro: E2("cuadro", "square"), yarda: E2("yarda cúbica", "cubic yard"), punto: E2("punto", "outlet or light"), salida: E2("salida", "vent") }; };
/* Lo que hay que saber de una unidad que no se explica sola (null = se entiende): corto, para el detalle del servicio; y largo, donde se escribe la cantidad. */
export const unidadNota = (u: Unidad | null, es: unknown): { corta: string; larga: string } | null => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return u === "cuadro" ? { corta: E2("1 cuadro = 100 pies cuadrados", "1 square = 100 square feet"), larga: E2("1 cuadro = 100 pies cuadrados de techo. Un techo de 2,000 pies cuadrados son 20 cuadros.", "1 square = 100 square feet of roof. A 2,000 square foot roof is 20 squares.") }
    : u === "yarda" ? { corta: E2("mulch, tierra o piedra", "mulch, soil or stone"), larga: E2("1 yarda cúbica cubre unos 100 pies cuadrados con 3 pulgadas de material.", "1 cubic yard covers about 100 square feet, 3 inches deep.") }
    : u === "punto" ? { corta: E2("cada toma, luz o salida de pared", "each outlet, light or wall jack"), larga: E2("1 punto = una toma, una luz o una salida de pared.", "Count each outlet, light or wall jack.") }
    : u === "pie" ? { corta: E2("se mide el largo", "measured by length"), larga: E2("Mide solo el largo, no el ancho.", "Measure the length only, not the width.") } : null; };
const WL = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { espera: E2("Esperas", "You wait"), deja: E2("Lo dejas", "Drop off"), ambos: E2("Esperas o lo dejas", "Wait or drop off"), dom: E2("A domicilio", "Mobile"), call: E2("Llamas", "You call") }; };
export function precioL(s: Pick<S, "k" | "cents" | "a"> & { gratis?: boolean }, es: boolean) {
  const E2 = (x: string, y: string) => dosIdiomas(es, x, y), a = s.a ?? {};
  if (s.k === "cotiza") return E2("Se cotiza", "Quoted");
  if (s.k === "lav" && a.sz) return `${E2("Desde ", "From ")}${money(a.sz[0])}`;
  if (s.gratis) return visitaCero({ gratis: true }, es).corto;
  if (s.k === "hora") return `${money(s.cents)}/h`;
  if (s.k === "area") return `${money(s.cents)}${medidaDe(a.u) ? `/${unidadL(es)[medidaDe(a.u)!]}` : ""}`;
  if (s.k === "plan") return `${money(s.cents)}${{ mes: E2("/mes", "/mo"), temp: E2("/temporada", "/season"), semana: "", quincena: "", nevada: "" }[a.fr ?? "mes"]}`;
  if (!s.cents) return visitaCero({ siNo: siNoDe({ k: s.k, a }, 0) }, es).corto;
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
    if (s.k === "area") L.push(cuandoL(s, es), unidadNota(medidaDe(a.u), es)?.corta ?? "", `${E2("mínimo ", "minimum ")}${money(a.min ?? s.cents)}`);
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
export { PRE_K, puedePre } from "./solicitudes-comun";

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
   23 dic (Hogar H-2, pieza 3) · Y pie lineal, cuadro de techo (100 pies cuadrados), yarda cúbica y punto (toma, luz o salida de pared). «Por medida» sin una unidad que exista no
   vale pie²: no tiene unidad, no calcula y no se reserva (lo publicado de antes la lleva escrita desde la 0753).
   Comparado: Thumbtack (se dice cuánto mide antes de ver el precio) y Housecall Pro (precio por unidad con cargo mínimo). */
export type Unidad = "goma" | "sensor" | "eje" | Medida | "hora";
export const TOPE_UNIDAD: Record<Unidad, number> = { goma: 6, sensor: 6, eje: 3, pie2: 20000, pie: 5000, cuarto: 20, cuadro: 200, yarda: 200, punto: 100, salida: 60, hora: 10 };
function medidaDe(u: unknown): Medida | null { return HOGAR.unidades.find((x) => x === u) ?? null; }
export const porMedida = (u: Unidad | null): boolean => medidaDe(u) !== null;
/* Por medida o por hora la persona puede no saber cuánto (sin cantidad): el total es el mínimo y lo final sale del estimado que aprueba en su casa. */
export const puedeNoSaber = (u: Unidad | null): boolean => porMedida(u) || u === "hora";
/* Ninguna reserva pasa de lo que admite el cierre de una cita (FINAL_MAX de lib/cita-cierre.ts): un trabajo más grande se pide como presupuesto. */
export const TOTAL_MAX = 2_000_000;
export function unidadDe(s: Pick<S, "k" | "a">): Unidad | null {
  const per = s.a?.per;
  if (s.k === "hora") return "hora";
  if (s.k === "area") return medidaDe(s.a?.u);
  if (!["fijo", "desde", "goma"].includes(s.k)) return null;
  if (per === "goma" || per === "sensor" || per === "eje") return per;
  return s.k === "goma" ? "goma" : null;
}
/* Lo menos que se reserva: por hora, el mínimo de horas del servicio; lo demás, 1. */
export const minimoUnidad = (s: Pick<S, "k" | "a">): number => (unidadDe(s) === "hora" ? Math.max(1, Math.min(TOPE_UNIDAD.hora, Math.trunc(Number(s.a?.mh)) || 1)) : 1);
/* Por medida, el cobro mínimo del servicio (svc_attrs.min, en centavos); lo demás no tiene. */
export const cobroMinimo = (s: Pick<S, "k" | "a">): number => (porMedida(unidadDe(s)) ? Math.max(0, Math.trunc(Number(s.a?.min)) || 0) : 0);
/* La cantidad vale si es un número entero del mínimo al tope de su unidad (sin unidad, solo 1; por medida sin una unidad que exista, ninguna). Un texto, un decimal o NaN no valen. */
export function cantidadValida(s: Pick<S, "k" | "a">, n: unknown): n is number {
  const u = unidadDe(s);
  return typeof n === "number" && Number.isInteger(n) && n >= minimoUnidad(s) && n <= (u ? TOPE_UNIDAD[u] : s.k === "area" ? 0 : 1);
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
   el panel, el Super Admin y el Booking. Un cuadro de techo dice también sus pies cuadrados. Sin unidad, vacío. */
const U_TXT: Record<Unidad, [[string, string], [string, string]]> = { goma: [["llanta", "llantas"], ["tire", "tires"]], sensor: [["sensor", "sensores"], ["sensor", "sensors"]], eje: [["eje", "ejes"], ["axle", "axles"]],
  pie2: [["pie²", "pie²"], ["sq ft", "sq ft"]], pie: [["pie lineal", "pies lineales"], ["linear ft", "linear ft"]], cuadro: [["cuadro de techo", "cuadros de techo"], ["roofing square", "roofing squares"]],
  yarda: [["yarda cúbica", "yardas cúbicas"], ["cubic yard", "cubic yards"]], punto: [["toma o luz", "tomas o luces"], ["outlet or light", "outlets or lights"]], cuarto: [["cuarto", "cuartos"], ["room", "rooms"]], salida: [["salida de aire", "salidas de aire"], ["vent", "vents"]], hora: [["hora", "horas"], ["hour", "hours"]] };
export function cantidadTexto(c: { n: number; u: Unidad | null; m?: string | null; nose?: boolean } | null | undefined, es: unknown): string {
  if (!c || !c.u) return "";
  if (c.nose) return c.u === "hora" ? dosIdiomas(es, "Horas por confirmar", "Hours to be confirmed") : dosIdiomas(es, "Medida por confirmar", "Size to be confirmed");
  const [e, i] = U_TXT[c.u];
  return `${c.n.toLocaleString("en-US")} ${dosIdiomas(es, c.n === 1 ? e[0] : e[1], c.n === 1 ? i[0] : i[1])}${c.u === "goma" && c.m ? ` · ${c.m}` : ""}${c.u === "cuadro" ? ` (${(c.n * 100).toLocaleString("en-US")} ${dosIdiomas(es, "pie²", "sq ft")})` : ""}`;
}
/* El rótulo de la pregunta del Booking («¿Cuántas llantas?») y la cantidad de partida (4 llantas, 4 sensores, 1 eje; Discount Tire y Costco Tire parten de 4). */
export function cantidadPregunta(u: Unidad, es: unknown): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), P: Record<Unidad, string> = { goma: E2("¿CUÁNTAS LLANTAS?", "HOW MANY TIRES?"), sensor: E2("¿CUÁNTOS SENSORES?", "HOW MANY SENSORS?"), eje: E2("¿CUÁNTOS EJES?", "HOW MANY AXLES?"),
    pie2: E2("¿CUÁNTO MIDE? · PIE²", "HOW BIG IS IT? · SQ FT"), pie: E2("¿CUÁNTO MIDE? · PIES LINEALES", "HOW LONG IS IT? · LINEAR FT"), cuarto: E2("¿CUÁNTOS CUARTOS?", "HOW MANY ROOMS?"), cuadro: E2("¿CUÁNTOS CUADROS DE TECHO?", "HOW MANY ROOFING SQUARES?"),
    yarda: E2("¿CUÁNTAS YARDAS CÚBICAS?", "HOW MANY CUBIC YARDS?"), punto: E2("¿CUÁNTAS TOMAS O LUCES?", "HOW MANY OUTLETS OR LIGHTS?"), salida: E2("¿CUÁNTAS SALIDAS DE AIRE?", "HOW MANY VENTS?"), hora: E2("¿CUÁNTAS HORAS?", "HOW MANY HOURS?") };
  return P[u];
}
export const cantidadInicial = (u: Unidad | null): number => (u === "goma" || u === "sensor" ? 4 : 1);

/* El «desde $N» de un taller (la ficha y la tarjeta de la categoría, lib/categoria.ts EXTRAS): fuera lo que se cotiza, lo que va por hora, los
   planes, la grúa y la emergencia; el lavado cuenta con su precio del tamaño chico (a.sz[0]) y lo que va por medida, con su cobro mínimo. null = ese servicio no cuenta.
   24 dic (H-2) · Con opciones, la combinación más barata: el cliente elige una de cada grupo, así que ningún otro precio menor se puede reservar. La lista (precioLista,
   lib/opciones-svc.ts) y la ficha de Belleza dicen el mismo. En SQL, para la tarjeta: MAS_BARATA_SQL, que hace la misma cuenta (prueba: hogar-desde.cjs). */
export const SIN_DESDE = ["cotiza", "hora", "plan", "grua", "emer"];
type ConOpc = { opts?: readonly { o: readonly { p: number }[] }[] | null };
export const masBarata = (opts: ConOpc["opts"]): number => (opts ?? []).reduce((t, g) => t + (g.o.length ? Math.min(...g.o.map((o) => o.p)) : 0), 0);
export const MAS_BARATA_SQL = (i: string): string => `coalesce((select sum((select min((o->>'p')::int) from jsonb_array_elements(g->'o') o))::int from jsonb_array_elements(case when jsonb_typeof(${i}.svc_opts) = 'array' then ${i}.svc_opts else '[]'::jsonb end) g), 0)`;
export function desdeDe(s: Pick<S, "k" | "cents" | "a"> & ConOpc): number | null {
  if (SIN_DESDE.includes(s.k)) return null;
  const c = s.k === "lav" && Array.isArray(s.a?.sz) ? Number(s.a.sz[0] ?? 0) : s.cents, lo = c + masBarata(s.opts);
  return c > 0 && lo > 0 ? Math.max(lo, cobroMinimo(s)) : null;
}
/* 23 dic · Lo cotizado, como se dice en la reserva y en la cita: «$300–$400», o «$300» si es uno solo. */
export const rangoCot = (lo: number, hi: number): string => (hi > lo ? `${usd(lo)}–${usd(hi)}` : usd(lo));

/* 24 dic (Seguridad · S-107) · Cuánto vale una cita de Auto u Hogar: UNA cuenta para la ficha, el Booking y lo que guarda el servidor (lib/visitas.ts). Con la cotización de ese servicio
   manda lo cotizado, no el precio de lista: un solo precio es el total; un rango, o «hay que verlo», queda abierto y el total es desde cuánto. Sin cotización, «desde» y «se cotiza» también
   quedan abiertos. Los extras y las opciones con precio que elige la persona se suman en los dos lados, como en cualquier reserva; si la opción va por unidad (por llanta, por pie²), lo que
   suma no se sabe todavía y el precio queda abierto. El diagnóstico, la visita y la visita de un presupuesto (conVisitaCot) cuestan lo suyo.
   Comparado (regla 4): Uber (el precio que se enseña es el que se cobra, salvo que cambie el viaje) y RepairPal (un rango se dice como rango, y pasar de él no se da por hecho). */
export type Cotizado = { lo: number; hi: number; ver?: boolean };
export type ValeCita = { total: number; hasta: number | null; abierto: boolean; cot: boolean };
export function valeCita(s: { k: string; visita?: number | null; a?: { rng?: unknown } | null }, lista: number, extras: number, cot: Cotizado | null | undefined, ops: readonly number[] = []): ValeCita {
  if (s.visita != null || seDescuenta(s.k)) return { total: lista, hasta: null, abierto: false, cot: false };
  if (cot && cot.lo > 0) {
    const op = ops.reduce((t, p) => t + p, 0), falta = op !== 0 && (unidadDe(s as Pick<S, "k" | "a">) !== null || cot.lo + op <= 0), mas = extras + (falta ? 0 : op);
    return { total: cot.lo + mas, hasta: cot.hi > cot.lo && !falta ? cot.hi + mas : null, abierto: cot.hi > cot.lo || cot.ver === true || falta, cot: true };
  }
  const r = s.k === "cotiza" && Array.isArray(s.a?.rng) ? s.a.rng.map(Number) : [], mas = (r[1] ?? 0) - (r[0] ?? 0);
  return { total: lista, hasta: mas > 0 && lista > 0 ? lista + mas : null, abierto: s.k === "desde" || s.k === "cotiza", cot: false };
}
/* Lo que se le pasa a depositoDe: con precio cotizado o abierto, el depósito no pasa de lo que se sabe que va a pagar. */
export const paraDeposito = <S extends { visita?: number | null }>(s: S, v: ValeCita): S & { visita?: number } => ((v.cot || v.abierto) && v.total > 0 ? { ...s, visita: v.total } : s) as S & { visita?: number };
/* Con lo cotizado por el trabajo no se pregunta cuántas (llantas, ejes, sensores): el precio es del trabajo entero, y la cita no guarda una cantidad que nadie dijo. */
export const sinContar = (u: Unidad | null, cot: boolean): Unidad | null => (cot && !puedeNoSaber(u) ? null : u);
/* Cómo se cobra ESTA cita (details.k, lo que leen el estimado y «Empezar»): un solo precio contestado es un precio cerrado, y lo que falte se suma con «Algo más»; con el precio abierto, una
   forma que pide el estimado, y el estimado lo reemplaza, aunque el servicio haya cambiado de forma después de cotizarlo. */
const CON_ESTIMADO: Record<string, readonly string[]> = { auto: ["cotiza", "desde"], hogar: ["area", "hora"] };
export const kDeCita = (rubro: string, k: string, v: ValeCita | null): string => (!v ? k : v.abierto ? (CON_ESTIMADO[rubro]?.includes(k) === false ? CON_ESTIMADO[rubro]![0]! : k) : v.cot ? "fijo" : k);
/* La cita guardada: details.desde = su precio sigue abierto; details.hasta = el tope del rango (sin él, solo se sabe desde cuánto). Todos leen por aquí. */
export type PrecioCita = { desde: boolean; hasta: number | null };
export const precioDe = (det: unknown): PrecioCita => { const d = (det && typeof det === "object" ? det : {}) as { desde?: unknown; hasta?: unknown }, desde = d.desde === true;
  return { desde, hasta: desde && typeof d.hasta === "number" && Number.isInteger(d.hasta) && d.hasta > 0 ? d.hasta : null }; };
/* Una sola cita, con su estimado ya leído (la del cliente y la del panel): lo mismo que CITA_DESDE, CITA_HASTA y CITA_APROBADO (lib/cita-precio.ts). Solo uno contestado cierra el precio. */
export const precioVivo = (total: number, det: unknown, est: { estimado: { st: string } | null; extras: readonly unknown[]; dinero: { final: number } } | null | undefined, cerrada: boolean): PrecioCita & { total: number } =>
  est && (est.estimado?.st === "answered" || est.extras.length) ? { total: cerrada ? total : est.dinero.final, desde: false, hasta: null } : { total, ...precioDe(det) };
/* «$600–$800», «Desde $165», «Se cotiza» (sin ningún número) o «$200». */
export const precioCitaL = (total: number, p: { desde?: boolean; hasta?: number | null }, es: unknown): string =>
  p.desde && total <= 0 ? dosIdiomas(es, "Se cotiza", "Quoted") : p.desde && p.hasta != null ? rangoCot(total, p.hasta) : `${p.desde ? dosIdiomas(es, "Desde ", "From ") : ""}${usd(total)}`;
/* Sin un precio que cerrar: no se supo la medida, o el precio sigue abierto. No se termina sin que el cliente apruebe uno (lib/citas-flujo.ts). En Belleza, lo pone el negocio al cerrar. */
export const sinPrecio = (det: unknown): boolean => sinMedida(det) || (precioDe(det).desde && ["auto", "hogar"].includes(String((det as { rubro?: unknown }).rubro)));
