/* 23 dic · La hora en el Super Admin se escribe de una sola forma, en los dos idiomas: «4:53 PM» (como el resto de la app: horaL, mapa-ruta › horaCorta y la base con
   FMHH12:MI AM). El español de los navegadores da «4:53 p.m.» y cada pantalla lo arreglaba a su modo. Sin opciones: «22 dic, 4:53 PM», hora de las ciudades (del este);
   `x` agrega o cambia partes ({ year: "numeric" }, { timeZone }) y SOLO_HORA deja la hora sola. Prueba: admin-retirar-y-anular. */
import { ZONA_CIUDADES } from "./fecha-local";

export const SOLO_HORA: Intl.DateTimeFormatOptions = { day: undefined, month: undefined };
export function horaAdmin(iso: string | Date, en: boolean, x: Intl.DateTimeFormatOptions = {}): string {
  const f = new Intl.DateTimeFormat(en ? "en-US" : "es-US", { timeZone: ZONA_CIUDADES, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, ...x });
  return f.formatToParts(new Date(iso)).map((p) => (p.type === "dayPeriod" ? (/^p/i.test(p.value) ? "PM" : "AM") : p.value.replace(/\./g, "").replace(/\s/g, " "))).join("");
}
