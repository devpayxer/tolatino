/* 24 dic · El fallo de una acción en las pantallas hechas con bloques (Repartidor, Puerta, panel): la nota roja de siempre, dicha en voz alta (role="alert")
   y traída a la vista si salió fuera de ella (lib/ver-aviso.ts). */
import { PanelBloques, type PanelBloqueT } from "@tolatino/ui";
import { verAviso } from "@/lib/ver-aviso";

export const avisoPanel = (t: string): PanelBloqueT => ({ type: "pieza", el: <div role="alert" ref={verAviso}><PanelBloques bloques={[{ type: "note", tone: "danger", icon: "warning", t }]} /></div> });
/* El porqué de un campo que no sirve: va justo debajo de él (quien arma los bloques lo pone ahí) y se ve aunque se esté escribiendo en ese campo. */
export const avisoCampo = (t: string): PanelBloqueT => ({ type: "pieza", el: <div role="alert" data-bajo-campo="" ref={verAviso}><PanelBloques bloques={[{ type: "note", tone: "warn", t }]} /></div> });
