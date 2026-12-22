import "server-only";
import { cache } from "react";
import { db } from "./db";
import { ESP } from "./catalogo-auto-comun";

/* E-3 (LAUNCH «Auto · mandato A (2)») · Los rótulos de las etiquetas ASE, inspector autorizado de PA y trabaja con seguros: los escribe el Super Admin
   (Catálogo › Etiquetas de Auto → tabla esp_etiquetas, 0516). Sin fila, el texto fijo de ESP (lib/catalogo-sub-comun.ts) sigue valiendo. */
export const ETIQUETAS_EDITABLES = ["ase", "inspector_pa", "seguro_choques"] as const;
export type EtiquetaClave = (typeof ETIQUETAS_EDITABLES)[number];
export type EtiquetaFila = { clave: EtiquetaClave; es: string; en: string; porDefecto: { es: string; en: string }; cambiada: boolean };

export async function etiquetasEsp(): Promise<EtiquetaFila[]> {
  const r = (await db().query<{ clave: string; es: string; en: string }>(`select clave, es, en from esp_etiquetas`)).rows;
  const por = new Map(r.map((x) => [x.clave, x]));
  return ETIQUETAS_EDITABLES.map((k) => {
    const d = { es: ESP[k]!.es, en: ESP[k]!.en }, x = por.get(k);
    return { clave: k, es: x?.es ?? d.es, en: x?.en ?? d.en, porDefecto: d, cambiada: !!x && (x.es !== d.es || x.en !== d.en) };
  });
}
/* Revisión E · El rótulo vigente de las tres, UNA lectura por petición (cache de React): lo pasan al panel («Datos de tu especialidad»), a la ficha
   (oficiosPublico) y a CatalogoSub; los filtros de la categoría lo leen en su misma consulta (lib/categoria.ts filtros, FILTRO_ETIQUETA). */
export const rotulosEsp = cache(async (): Promise<Record<EtiquetaClave, { es: string; en: string }>> =>
  Object.fromEntries((await etiquetasEsp()).map((x) => [x.clave, { es: x.es, en: x.en }])) as Record<EtiquetaClave, { es: string; en: string }>);
/* La etiqueta de filtro (filter_values y filter_options.key de NEG-AUTO) que corresponde a cada clave: la que To’Latino verifica y pone al negocio. */
export const FILTRO_ETIQUETA: Record<EtiquetaClave, string> = { ase: "ase", inspector_pa: "inspector", seguro_choques: "seguro" };
/* Las etiquetas verificadas de un negocio (sus filter_values), con el rótulo vigente, en el orden de la lista. */
export async function etiquetasDeNegocio(fv: string[]): Promise<{ es: string; en: string }[]> {
  const ks = ETIQUETAS_EDITABLES.filter((k) => fv.includes(FILTRO_ETIQUETA[k]));
  if (!ks.length) return [];
  const r = await rotulosEsp();
  return ks.map((k) => r[k]);
}
/* Para quien pinte una etiqueta suelta: el rótulo vigente de una clave. */
export async function etiquetaEsp(k: string, en: boolean): Promise<string> {
  const x = (await rotulosEsp())[k as EtiquetaClave];
  return x ? (en ? x.en : x.es) : ESP[k] ? (en ? ESP[k]!.en : ESP[k]!.es) : k;
}
