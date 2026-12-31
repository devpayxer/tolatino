import { deFabrica } from "./categorias-nuevo";
import { T } from "./textos";
/* 30 dic (MF) · Las pocas frases que el dibujo aprobado dice de otra manera. Si el equipo cambió esa frase en el Super Admin (Textos), sale la suya. Solo la app nueva (cliente.limpio). */
type L = "es" | "en";
type Base = { searchIn: string; searchDesk: string; featTitle: string; freshTitle: string; publishTitle: string; publishBody: string };
const N = {
  es: { busca: "¿Qué buscas?", buscaC: "Busca un negocio, un plato o un servicio", destacados: "Destacados", nuevos: "Nuevos en To'Latino", publicaT: "¿Tienes un negocio?", publicaB: "Ponlo en To'Latino gratis, aunque estés empezando." },
  en: { busca: "Find anything", buscaC: "Find a business, a dish or a service", destacados: "Featured", nuevos: "New on To'Latino", publicaT: "Own a business?", publicaB: "List it on To'Latino for free, even if you are just starting." },
} as const;
export function textosNuevos(t: Base, lang: L) {
  const f = T[lang], n = N[lang];
  return { busca: deFabrica(t.searchIn, f.searchIn, n.busca), buscaC: deFabrica(t.searchDesk, f.searchDesk, n.buscaC), destacados: deFabrica(t.featTitle, f.featTitle, n.destacados), nuevos: deFabrica(t.freshTitle, f.freshTitle, n.nuevos),
    publicaT: deFabrica(t.publishTitle, f.publishTitle, n.publicaT), publicaB: deFabrica(t.publishBody, f.publishBody, n.publicaB) };
}
/* Las familias de Comida («Qué necesitas»), con el nombre corto del dibujo; la que el equipo renombró sale con el suyo. */
const FAMILIAS: Record<L, Record<string, string>> = { es: { "Para llevar y al paso": "Para llevar", "Pan, pasteles y encargos": "Pan y pasteles", "Cocina casera y por semana": "Casera y por semana", "Camión y ambulante": "Camión", "Catering, chef y barra": "Catering" }, en: {} };
export const familiaNueva = (l: string, lang: L) => FAMILIAS[lang][l] ?? l;
/* Los negocios que todavía no manejan su página, al final de la lista. */
export const semillasNuevas = (t: { freeTitle: string; freeSub: string }, lang: L) => ({ titulo: deFabrica(t.freeTitle, T[lang].freeTitle, lang === "es" ? "También en {c}" : "Also in {c}"), sub: deFabrica(t.freeSub, T[lang].freeSub, lang === "es" ? "Todavía no manejan su página. Llama o pasa." : "They don't run their page yet. Call or stop by.") });
/* Los accesos de Negocios y «Ver 44 negocios», como los dice el modelo. */
export const atajosNuevos = <I extends { cita: string; domicilio: string }>(i: I, lang: L): I => (lang === "es" ? { ...i, cita: deFabrica(i.cita, T.es.intents.cita, "Con cita en línea"), domicilio: deFabrica(i.domicilio, T.es.intents.domicilio, "Va a tu casa") } : i);
export const verNNuevo = (seeN: string, n: number, lang: L) => deFabrica(seeN, T[lang].seeN, lang === "es" ? (n === 1 ? "Ver {n} negocio" : "Ver {n} negocios") : n === 1 ? "See {n} business" : "See {n} businesses");
