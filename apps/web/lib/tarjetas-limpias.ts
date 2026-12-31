import "server-only";
import { enLinea, horaAbierto, lineaNegocio } from "@tolatino/ui/limpio-frase";
import { ICONO_DE_CATEGORIA, IconoCliente } from "@tolatino/ui/limpio-iconos";
import { createElement, type ReactNode } from "react";
import { nombresSub, type Resultado } from "./categoria";
import type { Lang } from "./idioma";
import type { Tarjeta } from "./tarjeta";
import { armarTarjetas } from "./tarjetas";

/* 30 dic (MF) · Las tarjetas de la app nueva del cliente: las MISMAS de lib/tarjetas.ts (mismas reglas, mismos permisos) más su tipo («Barbería»), que la tarjeta vieja traía
   dentro de un rótulo. Consultas fijas: nunca una por negocio. */
export type TarjetaL = Tarjeta & { que: string; razon?: string /* en Buscar: por qué sale («Tiene Mofongo de chicharrón · $14») */; dibujo?: ReactNode /* la ilustración de su categoría, solo si no tiene foto */ };
export async function tarjetasLimpias(ciudad: string, items: Resultado[], lang: Lang, userId: string | null): Promise<TarjetaL[]> {
  const [t, nom] = await Promise.all([armarTarjetas(ciudad, items, lang, userId), nombresSub([...new Set(items.flatMap((x) => x.subs.slice(0, 1)))], lang)]);
  return t.map((x, i) => ({ ...x, que: nom.get(items[i]!.subs[0] ?? "") ?? "", ...sinFoto(x, items[i]!.cat) }));
}
const sinFoto = (t: Tarjeta, cat: string): { dibujo?: ReactNode } => (t.photo || t.video ? {} : { dibujo: createElement(IconoCliente, { k: ICONO_DE_CATEGORIA[cat] ?? "k-pagina", n: 84 }) });
/* Las tarjetas de la lista de una categoría: la de siempre con lo que ESA categoría decidió (c/[slug]: píldoras, oferta y dato de más), dicho en una línea. Sin video, como la lista de hoy. */
type DeCategoria = { meta: string; pildoras: { texto: string; tono?: string }[] };
export function deLista(t: Tarjeta[], cards: DeCategoria[], que: string[], es: boolean, cat: string): (TarjetaL & { linea: string })[] {
  return t.map((x, i) => {
    const c = cards[i]!, q = que[i] ?? "", dicho = x.open ? [horaAbierto(x.status)] : [];
    /* «Camión» y «Hecho en casa» van sobre la foto; la hora de cierre, solo si no hay delivery, recoger ni otro dato que decir. */
    const tipo = c.pildoras.find((y) => /^(Camión|Food truck|Hecho en casa|Home-made)$/.test(y.texto)), datos = c.pildoras.filter((y) => y !== tipo && y.tono !== "oferta").map((y) => enLinea(y.texto));
    return { ...x, que: q, ...sinFoto({ ...x, video: null }, cat), video: null, donde: c.meta.split(" · ").filter((y) => y !== q && !/^\d+ (años|years)$/i.test(y)).join(" · "), offer: c.pildoras.find((y) => y.tono === "oferta")?.texto ?? (tipo ? tipo.texto : null),
      linea: lineaNegocio(datos.length ? datos : x.chips.length ? x.chips.map((y) => enLinea(y.label)) : dicho, es) };
  });
}
