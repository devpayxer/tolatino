/* Carril PAÍS (DG; docs/diseno/plan/todo-el-pais.md) · De quién es la hora. ÚNICO sitio que nombra la zona de la casa y que da formato a una fecha con hora.
   Todo cae en uno de cuatro dueños:
     · un LUGAR (cita, evento, horario, plazo, licencia, turno): cities.timezone de su ciudad. En la base, zona_ciudad() y zona_negocio().
     · una PERSONA (fechas de su cuenta, horas de silencio, topes por día): la de su ciudad. En la base, zona_persona().
     · la CASA (tareas globales, reporte diario, conciliación, certificados): ZONA_CASA.
     · una fecha sin hora («YYYY-MM-DD», una columna date): ninguna; se muestra tal cual (fechaEn lo hace sola).
   La zona la manda el servidor con los datos; ninguna pantalla la adivina del teléfono. Pura: sirve en el servidor y en el teléfono. */
import { deParedAInstante } from "./periodo-pro";

export const ZONA_CASA = "America/New_York";

const formatos = new Map<string, Intl.DateTimeFormat>();
function formato(loc: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const k = loc + JSON.stringify(o);
  let f = formatos.get(k);
  if (!f) { f = new Intl.DateTimeFormat(loc, o); if (formatos.size < 300) formatos.set(k, f); }
  return f;
}

/* ¿La conoce este equipo? Una zona vacía o mal escrita no puede tumbar una pantalla: se usa la de la casa. */
const buenas = new Map<string, boolean>();
export function zonaBuena(tz: string | null | undefined): string {
  if (!tz) return ZONA_CASA;
  let b = buenas.get(tz);
  if (b === undefined) { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); b = true; } catch { b = false; } if (buenas.size < 300) buenas.set(tz, b); }
  return b ? tz : ZONA_CASA;
}

/* Para calcular (no para mostrar) la zona es obligatoria: agendar o vencer en la zona equivocada es peor que fallar. */
export function zonaExacta(tz: string): string {
  if (!tz || (tz !== ZONA_CASA && zonaBuena(tz) !== tz)) throw new RangeError("Falta la zona horaria del lugar o no existe");
  return tz;
}

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
/* Un instante, escrito en la zona de su dueño. `o` son las opciones de Intl, sin timeZone. Una fecha sin hora sale con su día, sin convertir. */
export function fechaEn(t: string | number | Date, es: boolean, tz: string | null | undefined, o: Intl.DateTimeFormatOptions): string {
  const dia = typeof t === "string" && SOLO_FECHA.test(t), d = dia ? new Date(`${t}T12:00:00Z`) : new Date(t);
  if (Number.isNaN(d.getTime())) return ""; // una fecha rota no tumba la pantalla
  return formato(es ? "es-US" : "en-US", { ...o, timeZone: dia ? "UTC" : zonaBuena(tz) }).format(d);
}

/* Día y mes cortos en los dos idiomas: la pantalla que cambia de idioma sin volver al servidor elige el suyo. */
export const diaMes2 = (t: string | number | Date, tz: string | null | undefined): { es: string; en: string } => {
  const f = (es: boolean) => fechaEn(t, es, tz, { day: "numeric", month: "short" }).replace(".", "");
  return { es: f(true), en: f(false) };
};

/* Minutos de una zona respecto a UTC en un instante (Hazleton en invierno: -300). */
export function desfaseMin(t: string | number | Date, tz: string | null | undefined): number {
  const d = new Date(t), p: Record<string, number> = {};
  for (const x of formato("en-US", { timeZone: zonaBuena(tz), hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(d))
    if (x.type !== "literal") p[x.type] = Number(x.value);
  return Math.round((Date.UTC(p.year!, p.month! - 1, p.day!, p.hour! % 24, p.minute!) - Math.floor(d.getTime() / 60_000) * 60_000) / 60_000);
}

/* La sigla («PST», «MST»), solo si a esa hora los relojes de las dos zonas no marcan lo mismo; si no, "". Entre dos sitios con la misma hora no se añade nada. */
export function sigla(t: string | number | Date, tz: string | null | undefined, respectoA: string = ZONA_CASA): string {
  if ((typeof t === "string" && SOLO_FECHA.test(t)) || Number.isNaN(new Date(t).getTime())) return "";
  if (desfaseMin(t, tz) === desfaseMin(t, respectoA)) return "";
  return nombreZona(t, tz);
}
/* El nombre corto del reloj de un lugar a esa hora, sin comparar: para quien no se sabe en qué reloj vive. */
export function nombreZona(t: string | number | Date, tz: string | null | undefined): string {
  return formato("en-US", { timeZone: zonaBuena(tz), timeZoneName: "short" }).formatToParts(new Date(t)).find((x) => x.type === "timeZoneName")?.value ?? "";
}
/* fechaEn con su sigla detrás cuando hace falta: «3:00 PM PST». Para el Super Admin, que ve sitios de varias zonas. */
export function fechaConSigla(t: string | number | Date, es: boolean, tz: string | null | undefined, o: Intl.DateTimeFormatOptions, respectoA: string = ZONA_CASA): string {
  const s = o.hour || o.timeStyle ? sigla(t, tz, respectoA) : ""; // un día sin hora no lleva sigla
  return fechaEn(t, es, tz, o) + (s ? ` ${s}` : "");
}

/* Una hora YA escrita («4:00 PM»): le pone detrás la sigla `s` (de `sigla`), una sola vez. Sin sigla o sin texto, igual. */
export const pegaSigla = <T extends string | null | undefined>(h: T, s: string): T => (h && s && !h.endsWith(` ${s}`) ? (`${h} ${s}` as T) : h);
/* OA · Lo ya escrito que se manda (aviso, correo, SMS): cada hora («4:00 PM», «7 p. m.») lleva la sigla `s` detrás, una vez; donde ya hay una, no. En un rango
   («4:00 PM – 6:00 PM», «4:00 PM a 6:00 PM») va solo al final. */
const HORA = String.raw`\b(?:1[0-2]|0?[1-9])(?::[0-5]\d)?\s?(?:[AP]M\b|[ap]\.\s?m\.)`;
const HORA_SIN_SIGLA = new RegExp(`${HORA}(?!\\s*(?:AK|[AECMPH])[SD]T\\b)(?!\\s*(?:–|-|a|to|y|and)\\s*(?:las\\s)?${HORA})`, "g");
const SIGLA_TRAS_HORA = new RegExp(`(${HORA}) (?:AK|[AECMPH])[SD]T\\b`, "g");
export const siglaEnTexto = (t: string, s: string): string => (s ? t.replace(HORA_SIN_SIGLA, (h) => `${h} ${s}`) : t);
export const llevaHora = (...t: string[]): boolean => t.some((x) => siglaEnTexto(x, "X") !== x);
export const sinSiglas = (t: string): string => t.replace(SIGLA_TRAS_HORA, "$1");

/* Los plazos ({h, dias, ymd}: lib/plazo-txt › Limite) que haya dentro de lo que se le manda al cliente salen con la sigla en su hora, cuando los dos relojes no marcan lo mismo. Copia; no toca lo demás. */
export function conSiglas<T>(valor: T, tz: string, yo: string): T {
  if (Array.isArray(valor)) return valor.map((x) => conSiglas(x, tz, yo)) as T;
  if (!valor || typeof valor !== "object" || Object.getPrototypeOf(valor) !== Object.prototype) return valor;
  const o = valor as Record<string, unknown>;
  if (typeof o.h === "string" && typeof o.dias === "number" && typeof o.ymd === "string") return { ...o, h: pegaSigla(o.h, sigla(`${o.ymd}T12:00:00Z`, tz, yo)) } as T;
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, conSiglas(x, tz, yo)])) as T;
}

/* «2027-03-14» y minutos desde la medianoche, en la hora de un lugar → el instante. La hora que se salta en marzo cae después del salto; la que se repite en
   noviembre, en la primera. 1440 es la medianoche del día siguiente. */
export function instanteEn(ymd: string, min: number, tz: string): Date {
  if (!SOLO_FECHA.test(ymd) || !Number.isFinite(min)) throw new RangeError("instanteEn: la fecha va como AAAA-MM-DD y la hora en minutos");
  const w = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8), 0, Math.trunc(min)));
  return new Date(deParedAInstante({ y: w.getUTCFullYear(), m: w.getUTCMonth() + 1, d: w.getUTCDate(), h: w.getUTCHours(), mi: w.getUTCMinutes(), s: 0, ms: 0 }, zonaExacta(tz)));
}
/* Los minutos que lleva el día en un lugar (0 a 1439). */
export function minutoEn(t: string | number | Date, tz: string): number {
  const p = formato("en-US", { timeZone: zonaExacta(tz), hourCycle: "h23", hour: "numeric", minute: "numeric" }).formatToParts(new Date(t)), n = (k: string) => Number(p.find((x) => x.type === k)?.value ?? 0);
  return (n("hour") % 24) * 60 + n("minute");
}

/* Un acto de To'Latino (quién del equipo lo hizo y cuándo, una tarea global, una conciliación): la hora de la casa. Solo en el Super Admin, y solo si la fila no es de un lugar. */
export const fechaCasa = (t: string | number | Date, es: boolean, o: Intl.DateTimeFormatOptions): string => fechaEn(t, es, ZONA_CASA, o);

/* Lo que el servidor manda a una pantalla del cliente: la zona del lugar (`tz`) y la de la ciudad de la persona (`yo`), contra la que sale la sigla. */
export type Zonas = { tz: string; yo: string };

/* En cuántas partes sale (y se cobra) un SMS: GSM-7 160 caracteres (153 si va en varias); con una letra fuera de ese alfabeto, UCS-2 70 (67). */
const GSM = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà", DOBLES = "^{}\\[~]|€";
export function partesSms(t: string): number {
  let n = 0;
  for (const c of t) { if (GSM.includes(c)) n++; else if (DOBLES.includes(c)) n += 2; else return t.length <= 70 ? 1 : Math.ceil(t.length / 67); }
  return n <= 160 ? 1 : Math.ceil(n / 153);
}
