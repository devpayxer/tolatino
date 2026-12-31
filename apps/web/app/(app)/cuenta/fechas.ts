/* Fechas de Mi cuenta, en la zona de la ciudad: «lun 2 nov», «Noviembre 2026», la caja de fecha (NOV · 2) y la hora. */
const fmt = (iso: string, tz: string, es: boolean, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(es ? "es-US" : "en-US", { timeZone: tz, ...o }).format(new Date(iso)).replace(/\./g, "");
export const diaCorto = (iso: string, tz: string, es: boolean) => fmt(iso, tz, es, { weekday: "short", day: "numeric", month: "short" });
export const mesLargo = (iso: string, tz: string, es: boolean) => { const s = fmt(iso, tz, es, { month: "long", year: "numeric" }).replace(" de ", " "); return s.charAt(0).toUpperCase() + s.slice(1); };
export const horaDe = (iso: string, tz: string, es: boolean) => fmt(iso, tz, es, { hour: "numeric", minute: "2-digit" }).replace(/\s?([ap])\.?\s?m\.?/i, (_, x: string) => ` ${x.toUpperCase()}M`);
export const cajaFecha = (iso: string, tz: string, es: boolean) => ({ mo: fmt(iso, tz, es, { month: "short" }).toUpperCase(), dd: fmt(iso, tz, es, { day: "numeric" }) });
export const diaRel = (dia: number, iso: string, tz: string, es: boolean) => (dia === 0 ? (es ? "HOY" : "TODAY") : dia === 1 ? (es ? "MAÑANA" : "TOMORROW") : diaCorto(iso, tz, es).toUpperCase());

/* 31 dic (MJ) · Las fechas del dibujo aprobado: «Hoy», «Mañana», «Ayer», «Viernes 25» en los siete días de al lado, «12 de diciembre» en lo pasado y «Sábado 23 de enero» en lo que falta. */
const ymdDe = (ms: number, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
export function diaL(iso: string, tz: string, es: boolean, ahora: number, seguido = false): string {
  const solo = /^\d{4}-\d{2}-\d{2}$/.test(iso), z = solo ? "UTC" : tz, i = solo ? `${iso}T12:00:00Z` : iso, a = solo ? iso : ymdDe(Date.parse(iso), tz), h = ymdDe(ahora, tz);
  const n = Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${h}T00:00:00Z`)) / 86400000), sube = (s: string) => (seguido && es ? s : s.charAt(0).toUpperCase() + s.slice(1));
  if (n === 0) return seguido ? (es ? "hoy" : "today") : es ? "Hoy" : "Today";
  if (n === 1) return seguido ? (es ? "mañana" : "tomorrow") : es ? "Mañana" : "Tomorrow";
  if (n === -1) return seguido ? (es ? "ayer" : "yesterday") : es ? "Ayer" : "Yesterday";
  const anio = a.slice(0, 4) !== h.slice(0, 4) && Math.abs(n) > 90 ? { year: "numeric" as const } : {};
  if (!es) return fmt(i, z, false, Math.abs(n) <= 7 || n > 0 ? { weekday: "long", month: "short", day: "numeric", ...anio } : { month: "short", day: "numeric", ...anio });
  if (Math.abs(n) <= 7) return sube(`${fmt(i, z, true, { weekday: "long" })} ${fmt(i, z, true, { day: "numeric" })}`);
  return sube(`${n > 0 ? `${fmt(i, z, true, { weekday: "long" })} ` : ""}${fmt(i, z, true, { day: "numeric", month: "long", ...anio })}`);
}
export const diaHoraL = (iso: string, tz: string, es: boolean, ahora: number) => `${diaL(iso, tz, es, ahora)}, ${horaDe(iso, tz, es)}`;
/* Con «el» delante cuando es un día con nombre: «del viernes 25», «para el jueves 31», «de hoy». */
export const elDia = (s: string, es: boolean) => (!es || /^(hoy|mañana|ayer)$/i.test(s) ? s : `el ${s}`);
/* El dinero con sus dos decimales, como en el dibujo. */
export const usd2 = (c: number) => `$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
