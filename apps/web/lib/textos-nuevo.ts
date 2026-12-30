import { deFabrica } from "./categorias-nuevo";
import { T } from "./textos";
/* 30 dic (MF) · Las pocas frases que el dibujo aprobado dice de otra manera. Si el equipo cambió esa frase en el Super Admin (Textos), sale la suya. Solo la app nueva (cliente.limpio). */
type L = "es" | "en";
type Base = { searchIn: string; searchDesk: string; featTitle: string; freshTitle: string; publishTitle: string; publishBody: string };
const N = {
  es: { busca: "¿Qué buscas?", buscaC: "Negocio, plato o servicio", destacados: "Destacados", nuevos: "Nuevos en To'Latino", publicaT: "¿Tienes un negocio?", publicaB: "Ponlo en To'Latino gratis, aunque estés empezando." },
  en: { busca: "What are you looking for?", buscaC: "Business, dish or service", destacados: "Featured", nuevos: "New on To'Latino", publicaT: "Own a business?", publicaB: "List it on To'Latino for free, even if you are just starting." },
} as const;
export function textosNuevos(t: Base, lang: L) {
  const f = T[lang], n = N[lang];
  return { busca: deFabrica(t.searchIn, f.searchIn, n.busca), buscaC: deFabrica(t.searchDesk, f.searchDesk, n.buscaC), destacados: deFabrica(t.featTitle, f.featTitle, n.destacados), nuevos: deFabrica(t.freshTitle, f.freshTitle, n.nuevos),
    publicaT: deFabrica(t.publishTitle, f.publishTitle, n.publicaT), publicaB: deFabrica(t.publishBody, f.publishBody, n.publicaB) };
}
