/* 27 dic · La fila de un negocio en Mi cuenta y en Ajustes: la misma regla que el menú del avatar (lib/panel.ts negociosMenu: el que puede abrir, primero el último
   que abrió). A quien es del equipo no se le dice que el negocio es suyo. */
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { NegocioMenu } from "@/lib/panel";
import type { Fila } from "./Marco";

export const filaNegocio = (es: boolean, n: NegocioMenu, ir: (h: string) => void): Fila => ({ key: `neg-${n.id}`, ic: "store", ibg: "rgba(0,229,196,.16)", ifg: "var(--tl-open-text)", t: n.name,
  s: n.dueno ? dosIdiomas(es, "TU NEGOCIO · ABRIR MI PANEL", "YOUR BUSINESS · OPEN MY DASHBOARD") : dosIdiomas(es, "ERES DEL EQUIPO · ABRIR EL PANEL", "YOU’RE ON THE TEAM · OPEN THE DASHBOARD"), chev: true, on: () => ir(`/panel/${n.id}`) });
