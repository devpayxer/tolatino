import "server-only";
import { db } from "./db";
import { ESP } from "./catalogo-sub-comun";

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
/* Para quien pinte una etiqueta (panel, ficha): el rótulo vigente de una clave. */
export async function etiquetaEsp(k: string, en: boolean): Promise<string> {
  const x = (await etiquetasEsp()).find((e) => e.clave === k);
  return x ? (en ? x.en : x.es) : ESP[k] ? (en ? ESP[k]!.en : ESP[k]!.es) : k;
}
