import { dosIdiomas } from "@/lib/dos-idiomas";
/* Tu herramienta de Transporte (4w · fase4-fiestas-transporte.md §4w y §5 · dash2-cat.js TOOLS['NEG-TRANS'], tT L158, state L194,
   summary L324–325): tipos y textos que comparten el servidor, el panel y el Super Admin (sin acceso a la base). */
export type KindTrans = "van" | "air" | "caja" | "mud" | "med" | "emp" | "taxi" | "courier" | "cdl" | "grua" | "renta" | "escolar";
export const KINDS_TRANS: KindTrans[] = ["van", "air", "caja", "mud", "med", "emp", "taxi", "courier", "cdl", "grua", "renta", "escolar"];
export type SalidaHoy = { run: string; item: string; svc: { es: string; en: string }; m: number; total: number; fuera: number; reservados: number; quedan: number; cancelada: boolean; futura: boolean };
export type HerrTrans = {
  kind: KindTrans; tipos: KindTrans[]; tieneCaja: boolean; forzado: boolean; bags: number; extraBag: number | null; hoy: boolean; nino: boolean; rampa: boolean;
  shipDay: "sab" | "mie" | "15d" | null; shipWeeks: "2-3" | "3-4" | "4-6" | null; salidas: SalidaHoy[]; tieneAsiento: boolean; fecha: string;
  esperan: number; // 1235 · horas de sus rutas que no se abren hasta tener su licencia verificada con su fecha
  // Las próximas salidas: las de hoy que faltan; si ya salieron todas, las de mañana.
  cuando: "hoy" | "manana";
};
/* TR-2 · Un negocio puede hacer varias cosas (rutas, privados y cajas): ve los ajustes de todas. Si el equipo le forzó un tipo, manda ese, más lo que ya vende. */
export const haceCaja = (h: Pick<HerrTrans, "tipos" | "tieneCaja">) => h.tieneCaja || h.tipos.includes("caja");
export const tituloHerrTrans = (h: Pick<HerrTrans, "kind" | "tipos" | "tieneCaja" | "tieneAsiento">, es: boolean) => {
  const n = [h.tieneAsiento || h.tipos.includes("van"), haceCaja(h), h.tipos.some((k) => k !== "van" && k !== "caja")].filter(Boolean).length;
  return n > 1 ? (es ? "Salidas y servicio" : "Departures and service") : tituloTrans(h.kind, es);
};
/* El título de Tu herramienta según el tipo (tT): van «Salidas y asientos», caja «Salidas de la caja», el resto «Disponibilidad y servicio». */
export const tituloTrans = (k: KindTrans, es: boolean) => (k === "van" ? (es ? "Salidas y asientos" : "Departures and seats") : k === "caja" ? (es ? "Salidas de la caja" : "Box departures") : es ? "Disponibilidad y servicio" : "Availability and service");
const SALE = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { sab: E2("el sábado", "on Saturday"), mie: E2("el miércoles", "on Wednesday"), "15d": E2("cada 15 días", "every 2 weeks") }; };
/* La línea de Lo que vendes y del 360 del Super Admin (summary L324–325). */
export function resumenTrans(h: HerrTrans, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const caja = haceCaja(h) && h.shipDay ? `${E2("Sale ", "Ships ")}${SALE(es)[h.shipDay]!}${h.shipWeeks ? E2(` · llega en ${h.shipWeeks.replace("-", " a ")} semanas`, ` · arrives in ${h.shipWeeks.replace("-", " to ")} weeks`) : ""}` : "";
  if (h.kind === "van" || h.tieneAsiento) {
    const vivas = h.salidas.filter((s) => !s.cancelada), quedan = vivas.reduce((n, s) => n + s.quedan, 0);
    const H = h.cuando === "hoy";
    return [H ? E2(`${vivas.length} salidas más hoy`, `${vivas.length} more departures today`) : E2(`${vivas.length} salidas mañana`, `${vivas.length} departures tomorrow`), H ? E2(`${quedan} asientos libres hoy`, `${quedan} seats left today`) : E2(`${quedan} asientos libres mañana`, `${quedan} seats left tomorrow`), h.bags ? E2(`${h.bags} maletas incluidas`, `${h.bags} bags included`) : ""].filter(Boolean).join(" · ");
  }
  return [caja,
    h.hoy ? E2("disponible hoy", "available today") : "", h.nino ? E2("asiento de niño", "child seat") : "", h.rampa ? E2("rampa", "ramp") : ""].filter(Boolean).join(" · ") || E2("Sin ajustes todavía", "No settings yet");
}

/* ── Ficha de Transporte (4x · neg-trans-listing.js priceFor L71–75, listingAdd L77–97) ── */
export type Bi = { es: string; en: string };
/* Seguridad · S-122 · Lo que lee quien no tiene «Cobros»: el servidor (viajes-cambios › proponerCambio) y el panel, que lo dice en el sitio del botón. */
export const PRECIO_CON_COBROS: Bi = { es: "Bajar el precio lo hace el dueño o quien tiene «Cobros».", en: "Lowering the price is for the owner or someone with “Payouts”." };
export const DEVOLVER_CON_COBROS: Bi = { es: "Bajar el precio o cancelar lo hace el dueño o quien tiene «Cobros».", en: "Lowering the price or cancelling is for the owner or someone with “Payouts”." }; // S-148 · sin decir cómo va el pago
export const LINEA_TRANS: Bi = { es: "El precio del viaje es cerrado antes de salir.", en: "The trip price is fixed before you leave." };
/* La misma promesa con el nombre de lo que se vende: una caja o una mudanza no son «tu viaje», y lo que se cotiza puede ser una mudanza o el traslado de un carro. Recibe las formas del negocio, o la de un servicio. */
export const lineaTrans = (formas: string[]): Bi => {
  const caja = formas.includes("caja"), mud = formas.includes("cotiza"), otras = formas.some((k) => k !== "caja" && k !== "cotiza");
  return otras || (!caja && !mud) ? LINEA_TRANS : caja && mud ? { es: "El precio es cerrado antes de salir.", en: "The price is fixed beforehand." }
    : caja ? { es: "El precio del envío es cerrado antes de salir.", en: "The shipping price is fixed before it leaves." } : { es: "El precio es cerrado antes de salir.", en: "The price is fixed beforehand." };
};
export type SvcTrans = { id: string; sec: string | null; name: Bi; desc: Bi; cents: number; gratis?: boolean; k: string; sal: number[]; pax: number | null; child: number | null; to: Bi | null; from: Bi | null;
  dmin: number | null; wait: number | null; inc: Bi[]; foto: string | null; u?: Bi | null; /* TR-2 · por unidad: parada, libra… */
  // La próxima salida con asientos (por asiento): hora, si es hoy y cuántos quedan (el servidor la calcula).
  prox: { m: number; hoy: boolean; quedan: number } | null };
import { usd as m$ } from "./dinero-comun";
const hT = (m: number) => `${Math.floor(m / 60) % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${m < 720 ? "AM" : "PM"}`;
export function precioTrans(s: SvcTrans, es: boolean): { l: string; s: string } {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (s.gratis) return { l: E2("Gratis", "Free"), s: s.k === "priv" && s.pax ? E2(`HASTA ${s.pax} ${s.pax === 1 ? "PERSONA" : "PERSONAS"}`, `UP TO ${s.pax} ${s.pax === 1 ? "PERSON" : "PEOPLE"}`) : "" };
  if (s.k === "asiento") return { l: m$(s.cents), s: `${E2("POR PERSONA", "PER PERSON")}${s.child ? E2(` · NIÑO ${m$(s.child)}`, ` · CHILD ${m$(s.child)}`) : ""}` };
  if (s.k === "caja") return { l: m$(s.cents), s: E2("POR CAJA O ENVÍO", "PER BOX OR DELIVERY") };
  if (s.k === "cotiza") return { l: `${E2("Desde ", "From ")}${m$(s.cents)}`, s: E2("CERRADO CON FOTOS", "FIXED FROM PHOTOS") };
  if (s.k === "unid") return { l: m$(s.cents), s: s.u ? E2(`POR ${s.u.es}`, `PER ${s.u.en || s.u.es}`).toUpperCase() : E2("POR UNIDAD", "PER UNIT") };
  if (s.k === "semana") return { l: m$(s.cents), s: E2("POR SEMANA", "PER WEEK") };
  if (s.k === "mes") return { l: m$(s.cents), s: E2("POR MES", "PER MONTH") };
  if (s.k === "visita") return { l: m$(s.cents), s: E2("LA VISITA", "THE VISIT") };
  return { l: m$(s.cents), s: s.k === "priv" && s.pax ? E2(`HASTA ${s.pax} ${s.pax === 1 ? "PERSONA" : "PERSONAS"}`, `UP TO ${s.pax} ${s.pax === 1 ? "PERSON" : "PEOPLE"}`) : "" };
}
export function metaTrans(s: SvcTrans, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), a: string[] = [];
  if (s.k === "asiento") {
    if (s.sal.length) a.push(`${E2("SALE ", "DEPARTS ")}${s.sal.map((h) => hT(h * 60)).join(" · ")}`);
    if (s.prox) a.push(s.prox.quedan ? `${s.prox.hoy ? E2("HOY ", "TODAY ") : E2("MAÑANA ", "TOMORROW ")}${hT(s.prox.m)} · ${E2(`QUEDAN ${s.prox.quedan}`, `${s.prox.quedan} LEFT`)}` : E2("LLENO", "FULL"));
  }
  if (s.k === "priv" && s.wait && !s.inc.some((z) => /espera|wait/i.test(z.es))) a.push(E2(`ESPERA ${s.wait >= 60 ? `${s.wait / 60} H` : `${s.wait} MIN`}`, `${s.wait >= 60 ? `${s.wait / 60} H` : `${s.wait} MIN`} WAIT`));
  if (s.inc.length) a.push(`${E2("INCLUYE ", "INCLUDES ")}${s.inc.slice(0, 3).map((z) => (es ? z.es : z.en || z.es)).join(" · ")}`);
  return a.join(" · ").toUpperCase();
}
/* Lo que «hay en el negocio» de Transporte y sale de sus ajustes, su horario y sus destinos (recalcularFiltrosTrans): no se marca a mano. En el orden de nino, equipaje, 24h y estados. */
export const AMEN_TRANS = ["asiento-de-nino", "equipaje", "24-7", "cruza-estados"];
