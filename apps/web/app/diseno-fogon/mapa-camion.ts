import type { PanelBloqueT as Bloque } from "@tolatino/ui";
import { teselas } from "@/lib/mapa-geo";
import { PUNTO } from "./ClienteCamion";

/* C-9 · El bloque «mapa» del panel con el punto de la parada en el centro (datos de ejemplo). */
export const mapaDe = (k: string, towns?: string): Bloque => ({ type: "mapa", k, dots: [], towns, tiles: teselas(PUNTO, 17, 720, 220, 1).map(({ src, left, top }) => ({ src, left: Math.round(left), top: Math.round(top) })) });
