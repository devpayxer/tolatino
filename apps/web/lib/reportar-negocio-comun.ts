/* 23 dic (carril Confianza, pieza 1; docs/diseno/plan/carril-confianza.md §1) · Los motivos para reportar un negocio («Report this business» de Yelp) o una
   propiedad («Report listing» de Zillow): cortos, y ya dicen la gravedad. La misma lista en la pantalla, el servidor y Colas › Negocios reportados; la base
   tiene los mismos (content_reports_reason_check, 1223). Sin servidor: la leen también las pantallas. Guardián reporteDeNegocio. */
export type CosaRep = "business" | "property";
type Bi = { es: string; en: string };
export const MOTIVOS_NEG: Record<CosaRep, Record<string, Bi>> = {
  business: {
    cerrado: { es: "No existe o cerró", en: "Doesn’t exist or closed" }, falso: { es: "Datos falsos", en: "False information" }, suplanta: { es: "Se hace pasar por otro", en: "Pretends to be another business" },
    estafa: { es: "Es una estafa", en: "It’s a scam" }, off: { es: "Es ofensivo", en: "It’s offensive" }, otro: { es: "Otra cosa", en: "Something else" },
  },
  property: {
    nodisp: { es: "Ya no está disponible", en: "No longer available" }, estafa: { es: "Es una estafa", en: "It’s a scam" }, falso: { es: "Datos o precio falsos", en: "False details or price" },
    discrimina: { es: "Discrimina", en: "It discriminates" }, otro: { es: "Otra cosa", en: "Something else" },
  },
};
/* Entran con prioridad alta. */
export const MOTIVOS_GRAVES: readonly string[] = ["estafa", "discrimina"];
export const esMotivoNeg = (k: CosaRep, m: string) => Object.hasOwn(MOTIVOS_NEG[k], m);
/* El candado de una cosa: reportarla y decidir su caso van de una en una (lib/reportar-contenido.ts y decidirRepNeg). */
export const LLAVE_REP = (k: string, id: string) => `repneg:${k}:${id}`;
