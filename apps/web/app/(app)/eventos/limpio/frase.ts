/* 30 dic (MF) · `enFrase` de la app nueva, con los días y los meses en mayúscula inicial cuando el texto viene en inglés («Fri Jan 1», «The first Friday»): en español van en minúscula. */
import { enFrase as comun, mayu } from "@tolatino/ui/limpio-cliente";
export const enFrase = (s: string | null | undefined): string => comun(s)
  .replace(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b/g, mayu)
  .replace(/\b(mon|tue|wed|thu|fri|sat|sun)\b(\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b)?/gi, (_, d: string, m?: string) => mayu(d) + (m ? ` ${mayu(m.trim())}` : ""));
/* 31 dic (ML) · «7 PM a 12 AM» y «Jueves 31» (con el mes: «Viernes 15 de enero»), como los dice el modelo. */
export const deA = (h0: string, h1: string, es: boolean): string => `${h0} ${es ? "a" : "to"} ${h1}`;
export function diaLargo(iso: string, es: boolean, mes = true): string {
  const d = new Date(`${iso}T00:00:00Z`), p = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString(es ? "es-US" : "en-US", { timeZone: "UTC", ...o }), w = mayu(p({ weekday: "long" })), n = d.getUTCDate();
  return !mes ? `${w} ${n}` : es ? `${w} ${n} de ${p({ month: "long" })}` : `${w}, ${p({ month: "long" })} ${n}`;
}
