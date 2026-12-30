import "server-only";
import { enFrase, recoger } from "@tolatino/ui/limpio-frase";
import { nombresSub, type Resultado } from "./categoria";
import type { Lang } from "./idioma";
import type { Tarjeta } from "./tarjeta";
import { armarTarjetas } from "./tarjetas";

/* 30 dic (MF) · Las tarjetas de la app nueva del cliente: las MISMAS de lib/tarjetas.ts (mismas reglas, mismos permisos) más su tipo («Barbería»), que la tarjeta vieja traía
   dentro de un rótulo. Consultas fijas: nunca una por negocio. */
export type TarjetaL = Tarjeta & { que: string };
export async function tarjetasLimpias(ciudad: string, items: Resultado[], lang: Lang, userId: string | null): Promise<TarjetaL[]> {
  const [t, nom] = await Promise.all([armarTarjetas(ciudad, items, lang, userId), nombresSub([...new Set(items.flatMap((x) => x.subs.slice(0, 1)))], lang)]);
  return t.map((x, i) => ({ ...x, que: nom.get(items[i]!.subs[0] ?? "") ?? "" }));
}
/* Las tarjetas de la lista de una categoría: la de siempre con lo que ESA categoría decidió (c/[slug]: píldoras, oferta y dato de más), dicho en una línea. Sin video, como la lista de hoy. */
type DeCategoria = { meta: string; pildoras: { texto: string; tono?: string }[] };
export function deLista(t: Tarjeta[], cards: DeCategoria[], que: string[], es: boolean): (TarjetaL & { linea: string })[] {
  return t.map((x, i) => {
    const c = cards[i]!, q = que[i] ?? "", dicho = x.open ? [enFrase(x.status.replace(/^(Abierto|Open) · /, ""))] : [];
    return { ...x, que: q, video: null, donde: c.meta.split(" · ").filter((y) => y !== q).join(" · "), offer: c.pildoras.find((y) => y.tono === "oferta")?.texto ?? null,
      linea: recoger([...dicho, ...c.pildoras.filter((y) => y.tono !== "oferta").map((y) => y.texto.replace(/ · /g, ", "))].join(", "), es) };
  });
}
