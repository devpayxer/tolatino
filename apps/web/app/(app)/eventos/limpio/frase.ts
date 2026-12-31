/* 30 dic (MF) · `enFrase` de la app nueva, con los días y los meses en mayúscula inicial cuando el texto viene en inglés («Fri Jan 1», «The first Friday»): en español van en minúscula. */
import { enFrase as comun, mayu } from "@tolatino/ui/limpio-cliente";
export const enFrase = (s: string | null | undefined): string => comun(s)
  .replace(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b/g, mayu)
  .replace(/\b(mon|tue|wed|thu|fri|sat|sun)\b(\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b)?/gi, (_, d: string, m?: string) => mayu(d) + (m ? ` ${mayu(m.trim())}` : ""));
