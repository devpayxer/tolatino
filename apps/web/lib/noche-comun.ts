import { usd } from "./dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
/* Noche · «Esta noche» (4na · fase4-noche.md §2, §4na y §5 · dash2-cat.js blocksC L387–396, summary L322, apply L283–286):
   tipos y textos que comparten el servidor, el panel, la ficha y el Super Admin (sin acceso a la base).
   Las horas de la noche van en minutos desde las 12 PM (540 = 9 PM, 660 = 11 PM, 780 = 1 AM): la noche pasa de las 24. */
export type Bi = { es: string; en: string };
export type KindNoche = "club" | "salsa" | "urbano" | "banda" | "bar" | "sport" | "karaoke" | "billar" | "cerve" | "lounge" | "show" | "dj" | "promo" | "salon";
/* DJ, promotor y salón trabajan por fecha: no tienen «Esta noche» (sin cover, sin fila). */
export const POR_FECHA: KindNoche[] = ["dj", "promo", "salon"];
/* La fila «ahora» vale lo que diga Configuración (noche_fila_viva_min, 60 min de fábrica) desde que el local la puso; después sale con
   su hora (Preguntas #4). Nunca se inventa. La base decide (lib/noche.ts). */
export const MUSICA = (es: unknown): [string, string][] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [["m:bachata", E2("Bachata", "Bachata")], ["m:salsa", E2("Salsa", "Salsa")], ["m:tipico", E2("Típico", "Típico")], ["m:reggaeton", E2("Reguetón", "Reggaeton")], ["m:banda", E2("Banda y norteño", "Banda and norteño")], ["m:envivo", E2("En vivo", "Live")], ["m:mixto", E2("Mixto", "Mixed")]]; };
export const FILAS: [number, string, string][] = [[0, "Sin fila", "No line"], [10, "10 min", "10 min"], [20, "20 min", "20 min"], [35, "30 min o más", "30+ min"]];
export const LISTA_HORAS = [540, 600, 660, 720, 780];
// «Después de cierta hora»: de 9 PM a 2 AM, cada 30 minutos (el check de la 1101).
export const AFTER_HORAS = Array.from({ length: 11 }, (_, i) => 540 + i * 30);

/* La semana (1101 · night_program): quién toca cada noche. Un programa de una fecha gana al fijo de ese día. `evento` es el del local; `href`
   solo si ese evento está en vivo y tiene una fecha esa noche. */
export type ProgramaNoche = { id: string; fijo: boolean; artista: Bi; nota: Bi | null; evento: string | null; href: string | null; boletos: boolean };
export type NocheSemana = { fecha: string; dow: number; cover: number; prog: ProgramaNoche | null; eventos: { id: string; titulo: Bi }[] };
export type ProgramaIn = { fecha: string; fijo: boolean; es: string; en?: string; notaEs?: string; notaEn?: string; evento?: string | null };

export type NocheDia = { fecha: string; dow: number; abre: boolean; cover: number; distinto: boolean };
/* Lo de una noche: el cover que se paga en la puerta, si sube después de cierta hora, la edad, la lista y a qué hora cierra. */
export type EstaNoche = { fecha: string; dow: number; cuando: "hoy" | "manana" | "dia"; cover: number; after: { min: number; cents: number } | null; edad: 18 | 21;
  lista: number | null; cierra: number | null };
export type FilaNoche = { min: number; at: string; viva: boolean; hoy: boolean; anoche: boolean; dow: number; hora: number };
export type HerrNoche = {
  kind: KindNoche; forzado: boolean; porFecha: boolean;
  cover: number; afterMin: number | null; afterCents: number | null; byDow: Record<string, number>; edad: 18 | 21;
  lista: boolean; listaHasta: number | null; listaTope: number | null;
  fila: FilaNoche | null; musica: string[]; musicaNota: Bi | null; vestimenta: Bi | null;
  hoy: string; abreHoy: boolean;
  // Las 7 noches desde hoy (hoy incluida) y la próxima que abre (hoy si abre).
  noches: NocheDia[]; prox: EstaNoche | null;
  // Las horas de HOY (las propias de un día especial o las de la semana; vacío = no abre) y, solo en el panel, el programa de las noches que abre.
  rangosHoy: [string, string][]; semana?: NocheSemana[];
};

const DIA = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")]; };
const DIA3 = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("dom", "Sun"), E2("lun", "Mon"), E2("mar", "Tue"), E2("mié", "Wed"), E2("jue", "Thu"), E2("vie", "Fri"), E2("sáb", "Sat")]; };
export const diaNoche = (dow: number, es: boolean) => DIA(es)[dow]!;
export const dia3Noche = (dow: number, es: boolean) => DIA3(es)[dow]!;
/* 540 → «9 PM» · 690 → «11:30 PM» · 780 → «1 AM». */
export function hNoche(m: number): string {
  const t = (720 + m) % 1440, h = Math.floor(t / 60), mm = t % 60;
  return `${h % 12 || 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}
export const usdN = usd;

/* La línea de la tarjeta del buscador (eta, L39–40): «Hoy: cover $10 · $15 después de las 11 PM · 21+» / «Mañana: sin cover · 21+». */
export function etaNoche(e: EstaNoche, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const cuando = e.cuando === "hoy" ? E2("Hoy", "Tonight") : e.cuando === "manana" ? E2("Mañana", "Tomorrow") : E2(`El ${diaNoche(e.dow, true)}`, diaNoche(e.dow, false));
  const cv = e.cover ? E2(`cover ${usdN(e.cover)}`, `${usdN(e.cover)} cover`) : E2("sin cover", "no cover");
  const af = e.after ? E2(` · ${usdN(e.after.cents)} después de las ${hNoche(e.after.min)}`, ` · ${usdN(e.after.cents)} after ${hNoche(e.after.min)}`) : "";
  return `${cuando}: ${cv}${af} · ${e.edad}+`;
}
/* La fila con su hora real (fee, L41): «Fila ahora: ~10 min» solo si la puso hace 60 min o menos; si no, «Fila anoche a las 11:30 PM:
   ~15 min» o «Fila el sáb a las …». Sin fila publicada, nada. */
export function filaTexto(f: FilaNoche | null, es: boolean): string | null {
  if (!f) return null;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (f.viva) return f.min ? E2(`Fila ahora: ~${f.min} min`, `Line now: ~${f.min} min`) : E2("Sin fila ahora", "No line now");
  const cuando = f.hoy ? E2(`a las ${hNoche(f.hora)}`, `at ${hNoche(f.hora)}`) : f.anoche ? E2(`anoche a las ${hNoche(f.hora)}`, `last night at ${hNoche(f.hora)}`)
    : E2(`el ${dia3Noche(f.dow, true)} a las ${hNoche(f.hora)}`, `on ${dia3Noche(f.dow, false)} at ${hNoche(f.hora)}`);
  return f.min ? E2(`Fila ${cuando}: ~${f.min} min`, `Line ${cuando}: ~${f.min} min`) : E2(`Sin fila ${cuando}`, `No line ${cuando}`);
}
/* La línea de Lo que vendes y del 360 del Super Admin (summary L322): «Cover $10 · 21+ · lista hasta las 11 PM · fila 15 min · vie $15». */
export function resumenNoche(h: HerrNoche, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (h.porFecha) return E2("Trabajas por fecha: sin cover ni fila.", "You work by date: no cover or line.");
  const dist = Object.entries(h.byDow).filter(([, v]) => v !== h.cover).map(([d, v]) => `${dia3Noche(Number(d), es)} ${v ? usdN(v) : E2("gratis", "free")}`);
  return [h.cover ? `${E2("Cover", "Cover")} ${usdN(h.cover)}` : E2("Sin cover", "No cover"), `${h.edad}+`,
    h.lista && h.listaHasta != null ? E2(`lista hasta las ${hNoche(h.listaHasta)}`, `list until ${hNoche(h.listaHasta)}`) : E2("sin lista", "no list"),
    h.fila ? (h.fila.min ? E2(`fila ${h.fila.min} min`, `line ${h.fila.min} min`) : E2("sin fila", "no line")) : E2("fila sin poner", "line not set"), ...dist].join(" · ");
}
/* Lo que el panel manda al guardar «Esta noche» (el servidor valida todo). igual = «Igual todas las noches» (borra los distintos). */
export type NocheIn = { cover?: number; after?: { min: number; cents: number } | null; byDow?: { d: number; cents: number | null }; igual?: boolean; edad?: number; lista?: number | null;
  tope?: number | null; fila?: number; musica?: string[]; nota?: string | null; vestimenta?: string | null };
export const tituloNoche = (es: boolean) => (es ? "Esta noche" : "Tonight");

/* Una línea del historial de lo publicado (Super Admin y Ayuda): «Cover $15» · «Fila 20 min» · «Lista hasta las 11 PM»… */
export function postTexto(field: string, v: unknown, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), o = (v ?? {}) as Record<string, unknown>;
  if (field === "cover") return `${E2("Cover", "Cover")} ${Number(o.cents) ? usdN(Number(o.cents)) : E2("gratis", "free")}`;
  if (field === "after") return v == null ? E2("Igual toda la noche", "Same all night") : E2(`${usdN(Number(o.cents))} después de las ${hNoche(Number(o.min))}`, `${usdN(Number(o.cents))} after ${hNoche(Number(o.min))}`);
  if (field === "by_dow") return o.igual ? E2("Igual todas las noches", "Same every night") : `${E2("El", "On")} ${diaNoche(Number(o.d), es)}: ${o.cents == null ? E2("igual que esta noche", "same as tonight") : Number(o.cents) ? usdN(Number(o.cents)) : E2("gratis", "free")}`;
  if (field === "age") return `${E2("Edad", "Age")} ${Number(v)}+`;
  if (field === "list") return v == null ? E2("Sin lista", "No list") : o.until != null ? E2(`Lista hasta las ${hNoche(Number(o.until))}`, `List until ${hNoche(Number(o.until))}`) : o.cap == null ? E2("Lista sin tope", "List with no cap") : E2(`Tope de la lista: ${o.cap}`, `List cap: ${o.cap}`);
  if (field === "line") return Number(v) ? E2(`Fila ${Number(v)} min`, `Line ${Number(v)} min`) : E2("Sin fila", "No line");
  if (field === "music") return Array.isArray(v) ? `${E2("Música", "Music")}: ${v.map((m) => MUSICA(es).find((x) => x[0] === m)?.[1] ?? m).join(", ")}` : `${E2("Quién toca", "Who plays")}: ${o.nota ?? E2("(quitado)", "(removed)")}`;
  if (field === "dress") return `${E2("Vestimenta", "Dress code")}: ${v ?? E2("(quitado)", "(removed)")}`;
  return field;
}
export const KINDS_LOCAL: [KindNoche, string][] = [["club", "Discoteca"], ["salsa", "Salsa y bachata"], ["urbano", "Urbano"], ["banda", "Banda y cantina"], ["bar", "Bar"], ["sport", "Bar deportivo"],
  ["karaoke", "Karaoke"], ["billar", "Billar"], ["cerve", "Cervecería"], ["lounge", "Lounge"], ["show", "Espectáculos"], ["dj", "DJ (por fecha)"], ["promo", "Promotor (por fecha)"], ["salon", "Salón (por fecha)"]];

/* ── Ficha de Noche (4nb · neg-noche.js line L77–78, neg-noche-listing.js priceFor L108–113) ── */
/* Una mesa «Gratis» no paga por apartarla, pero la entrada es otra cosa: si el local cobra cover esa noche, se dice aparte (con el que toca a la hora que llegan). */
export const coverAl = (cover: number, after: { min: number; cents: number } | null, llega: number | null): number => (after && llega != null && llega >= after.min ? after.cents : cover);
export function mesaGratisL(cover: number, after: { min: number; cents: number } | null, llega: number | null, es: boolean): string {
  const c = coverAl(cover, after, llega);
  return c > 0 ? (es ? `La mesa es gratis; el cover es aparte: ${usdN(c)} por persona` : `The table is free; the cover is separate: ${usdN(c)} per person`) : es ? "La mesa es gratis; sin cover" : "The table is free; no cover";
}
export const LINEA_NOCHE: Bi = { es: "El cover que ves es el que pagas en la puerta.", en: "The cover you see is the one you pay at the door." };
export function precioNoche(s: { k: string; cents: number; gratis?: boolean; until: number | null; pax: number | null; hr: boolean; evDesde?: number | null; evDia?: string | null }, es: boolean): { l: string; s: string } {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (s.k === "lista") return { l: s.cents ? usdN(s.cents) : E2("Gratis", "Free"), s: s.until != null ? E2(`CON LA LISTA HASTA LAS ${hNoche(s.until)}`, `ON THE LIST UNTIL ${hNoche(s.until)}`) : "" };
  if (s.k === "cover") return { l: s.cents ? usdN(s.cents) : E2("Sin cover", "No cover"), s: s.cents ? E2("EN LA PUERTA", "AT THE DOOR") : "" };
  if (s.k === "mesa") return { l: s.gratis ? E2("Gratis", "Free") : s.hr ? `${usdN(s.cents)}${E2("/hora", "/hr")}` : s.cents ? `${E2("Mínimo ", "Minimum ")}${usdN(s.cents)}` : E2("Sin mínimo", "No minimum"), s: s.pax ? E2(`HASTA ${s.pax} PERSONAS`, `UP TO ${s.pax} PEOPLE`) : "" };
  if (s.k === "vip") return { l: s.cents ? `${E2("Mínimo ", "Minimum ")}${usdN(s.cents)}` : E2("Sin mínimo", "No minimum"), s: s.pax ? E2(`HASTA ${s.pax} PERSONAS`, `UP TO ${s.pax} PEOPLE`) : "" };
  if (s.k === "fecha") return { l: s.cents ? `${E2("Desde ", "From ")}${usdN(s.cents)}` : E2("Por cotización", "By quote"), s: s.pax ? E2(`HASTA ${s.pax} PERSONAS`, `UP TO ${s.pax} GUESTS`) : E2("POR FECHA", "PER DATE") };
  // 9n-4 · La noche especial con boleto: el precio y la fecha salen de su evento (lo que de verdad se vende en Eventos).
  if (s.k === "evento" && s.evDesde != null) {
    const dia = s.evDia ? new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${s.evDia}T12:00:00Z`)).replace(/\./g, "").replace(/,/g, "").replace(/ de /g, " ").toUpperCase() : "";
    return { l: `${E2("Desde ", "From ")}${usdN(s.evDesde)}`, s: `${E2("BOLETO", "TICKET")}${dia ? ` · ${dia}` : ""}` };
  }
  return { l: usdN(s.cents), s: E2("BOLETO", "TICKET") };
}
/* «$10 · $15 después de las 11 PM» / «Sin cover». */
export const coverTexto = (e: EstaNoche, es: boolean) => (e.cover ? `${usdN(e.cover)}${e.after ? (es ? ` · ${usdN(e.after.cents)} después de las ${hNoche(e.after.min)}` : ` · ${usdN(e.after.cents)} after ${hNoche(e.after.min)}`) : ""}` : es ? "Sin cover" : "No cover");
/* La fila en la ficha: «~15 min» / «Sin fila», cuándo la puso (solo «Ahora» si es viva) y la etiqueta del riel. */
export const filaCorta = (f: FilaNoche, es: boolean) => (f.min ? `~${f.min} min` : es ? "Sin fila" : "No line");
export function filaCuando(f: FilaNoche, es: boolean): string {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (f.viva) return E2(`Ahora · lo puso el local a las ${hNoche(f.hora)}.`, `Now · posted by the venue at ${hNoche(f.hora)}.`);
  const c = f.hoy ? E2(`Hoy a las ${hNoche(f.hora)}`, `Today at ${hNoche(f.hora)}`) : f.anoche ? E2(`Anoche a las ${hNoche(f.hora)}`, `Last night at ${hNoche(f.hora)}`)
    : E2(`El ${dia3Noche(f.dow, true)} a las ${hNoche(f.hora)}`, `On ${dia3Noche(f.dow, false)} at ${hNoche(f.hora)}`);
  return `${c}${E2(". En vivo desde que abren.", ". Live from opening.")}`;
}
export const filaEtiqueta = (f: FilaNoche, es: boolean) => (f.viva ? (es ? "FILA AHORA" : "LINE NOW") : f.hoy ? (es ? "FILA HOY" : "LINE TODAY") : f.anoche ? (es ? "FILA ANOCHE" : "LINE LAST NIGHT")
  : es ? `FILA EL ${dia3Noche(f.dow, true).toUpperCase()}` : `LINE ON ${dia3Noche(f.dow, false).toUpperCase()}`);
/* «2026-11-07» → «sáb 7 nov» (nunca la fecha en crudo en pantalla). */
export function nocheCorta(fecha: string, es: boolean): string {
  const d = new Date(`${fecha}T12:00:00Z`), M = es ? ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return es ? `${dia3Noche(d.getUTCDay(), true)} ${d.getUTCDate()} ${M[d.getUTCMonth()]}` : `${dia3Noche(d.getUTCDay(), false)} ${M[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/* ── No-1 · Las cuentas de una mesa (noche-completa.md §1 D1, D5, D7 y §4) ── Las leen el servidor, el cliente y el panel: una sola cuenta, sin acceso a la base. */
type Despues = { min: number; cents: number } | null;
/* Lo que se paga en el local por una mesa, dicho igual antes de enviar (Reservar) y después (la copia guardada). `cov`: true = el cover va dentro del mínimo, false = aparte;
   sin él (el local no lo ha dicho, o una reserva de antes) no se dice nada del cover ni se suma. Una mesa por hora sin precio guardado lo dice así: nunca «Sin mínimo». */
export type MesaCuenta = { gratis: boolean; hr: boolean; cents: number | null; cover: number; after: Despues; llega: number | null; cov?: boolean; pax: number };
export function mesaPuertaL(m: MesaCuenta, es: boolean): string {
  if (m.gratis) return mesaGratisL(m.cover, m.after, m.llega, es);
  const base = m.hr ? (m.cents ? `${usdN(m.cents)}${es ? "/hora" : "/hr"}` : es ? "Por hora: pregunta el precio al local" : "Hourly: ask the venue for the price")
    : m.cents ? (es ? `Mínimo ${usdN(m.cents)} en consumo` : `${usdN(m.cents)} minimum spend`) : es ? "Sin mínimo" : "No minimum";
  if (m.cov === undefined) return base;
  const c = coverAl(m.cover, m.after, m.llega);
  if (!c) return base;
  return m.cov ? `${base}${es ? "; el cover va incluido" : "; cover included"}` : `${base}${es ? `; cover aparte: ${usdN(c)} por persona` : `; cover separate: ${usdN(c)} per person`}`;
}
/* El total esperado: mínimo + cover (si va aparte) − lo que ya pagaste en la app. Siempre «aproximado»: el impuesto y la propina no van dentro. Por hora no hay total (depende del tiempo). */
export type FilaCuenta = { k: Bi; v: string };
export type CuentaNoche = { filas: FilaCuenta[]; total: number | null; resta: number | null; pie: Bi };
export const PIE_CUENTA: Bi = { es: "Aproximado: no incluye impuesto ni propina. Se paga en el local.", en: "Approximate: tax and tip are not included. Paid at the venue." };
export function cuentaNoche(m: MesaCuenta, pagado: number): CuentaNoche {
  const c = coverAl(m.cover, m.after, m.llega), aparte = m.cov === false ? c * m.pax : 0, min = m.gratis || m.hr ? 0 : m.cents ?? 0, filas: FilaCuenta[] = [];
  if (m.hr) filas.push({ k: { es: "Por hora", en: "Per hour" }, v: m.cents ? usdN(m.cents) : "—" });
  else if (min) filas.push({ k: { es: "Mínimo en consumo", en: "Minimum spend" }, v: usdN(min) });
  if (c && m.cov === true) filas.push({ k: { es: "Cover incluido", en: "Cover included" }, v: usdN(0) });
  else if (aparte) filas.push({ k: { es: `Cover aparte · ${m.pax} × ${usdN(c)}`, en: `Cover separate · ${m.pax} × ${usdN(c)}` }, v: usdN(aparte) });
  if (m.hr) return { filas, total: null, resta: null, pie: { es: "El total depende de cuántas horas estén. No incluye impuesto ni propina. Se paga en el local.", en: "The total depends on how many hours you stay. Tax and tip are not included. Paid at the venue." } };
  const total = min + aparte;
  if (total && pagado > 0) filas.push({ k: { es: "Tu depósito", en: "Your deposit" }, v: `−${usdN(Math.min(pagado, total))}` });
  return { filas, total, resta: Math.max(0, total - Math.max(0, pagado)), pie: PIE_CUENTA };
}

/* Para arrepentirse (decisión 3): si al confirmarse el corte ya pasó (o le queda menos), quedan 15 minutos, y nunca después de la hora de llegada. Los minutos de la noche vienen
   redondeados al más cercano: el minuto de más hace que nunca sean menos de 15 de verdad. */
export const ARREPENTIRSE_MIN = 15;
export const corteAlConfirmar = (corte: number, ahora: number, llega: number) => Math.max(corte, Math.min(ahora + ARREPENTIRSE_MIN + 1, llega));

/* La mesa con depósito que nadie marcó (decisión 1): se pregunta a los dos. Iguales → como dicen; distintas → Ayuda; al vencer el plazo, uno solo decide y, si callan los dos,
   vuelve al cliente. null = todavía se espera. «entro» y «nollegaron»: el depósito es del local.
   KB · El «no llegaron» del local con el cliente callado solo vale si el aviso le llegó (`avisado`); si no, lo decide el equipo. */
export type FinClaro = "entro" | "nollegaron" | "en_ayuda";
export type FinDuda = FinClaro | "nadie_dijo";
export function decidirDuda(cliente: boolean | null, local: boolean | null, vencio: boolean, enAyuda = false, avisado = false): FinDuda | null {
  if (cliente !== null && local !== null) return cliente !== local ? "en_ayuda" : cliente ? "entro" : "nollegaron";
  if (!vencio) return null;
  if (enAyuda || (cliente === null && local === false && !avisado)) return "en_ayuda";
  const uno = cliente ?? local;
  return uno === null ? "nadie_dijo" : uno ? "entro" : "nollegaron";
}

/* ¿Sube lo que se paga en la puerta esa noche, a alguna hora? El cover, lo de «después de», o que empiece antes. */
export type CoverDe = { cover: number; after: Despues };
export function coverSube(antes: CoverDe, ahora: CoverDe): boolean {
  const horas = [0, antes.after?.min ?? 0, ahora.after?.min ?? 0];
  return horas.some((m) => coverAl(ahora.cover, ahora.after, m) > coverAl(antes.cover, antes.after, m));
}
/* «$15 · $20 después de las 11 PM» de cualquier noche. */
export const coverDeL = (c: CoverDe, es: boolean): string => `${c.cover ? usdN(c.cover) : es ? "gratis" : "free"}${c.after ? (es ? ` · ${usdN(c.after.cents)} después de las ${hNoche(c.after.min)}` : ` · ${usdN(c.after.cents)} after ${hNoche(c.after.min)}`) : ""}`;

/* Seguridad · S-48 · Lo que la pantalla enseña antes de enviar, en montos: la usan la pantalla (que lo manda) y el servidor (que lo compara, lib/monto-visto.ts).
   `total`: el de «La cuenta» (mínimo + cover si va aparte); por hora, el precio de la hora; en la lista, lo de la puerta por las personas que van. `cover`: el de cada persona a su hora
   (0 si va incluido); en la lista, el de «después». `hr`: si es por hora (otra unidad no se compara). */
export type VistoNoche = { total: number; deposito: number; cover: number; hr: boolean };
export const coverDespues = (cover: number, after: Despues, hasta: number | null): number => (after && hasta != null && after.min <= hasta ? after.cents : cover);
export function montosNoche(m: MesaCuenta, dep: number, lista?: { hasta: number | null }): VistoNoche {
  if (lista) return { total: (m.cents ?? 0) * m.pax, deposito: 0, cover: coverDespues(m.cover, m.after, lista.hasta), hr: false };
  return { total: m.hr ? m.cents ?? 0 : cuentaNoche(m, 0).total ?? 0, deposito: dep, cover: m.cov === true ? 0 : coverAl(m.cover, m.after, m.llega), hr: m.hr };
}
/* Seguridad · S-62 · Lo que se pierde al cancelar: solo una mesa confirmada, después del corte, y lo que queda de lo cobrado. Lo retenido se suelta. */
export const pierdeAlCancelar = (x: { lista: boolean; confirmada: boolean; ahora: number; corte: number; cobrado: boolean; queda: number }): number =>
  !x.lista && x.confirmada && x.ahora >= x.corte && x.cobrado ? Math.max(0, x.queda) : 0;
