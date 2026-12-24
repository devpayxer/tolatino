/* 24 dic · El fallo de una acción en las pantallas hechas con bloques (Repartidor, Puerta, panel): la nota roja de siempre, dicha en voz alta (role="alert")
   y traída a la vista si salió fuera de ella (lib/ver-aviso.ts). */
import { PanelBloques, type PanelBloqueT } from "@tolatino/ui";
import { verAviso } from "@/lib/ver-aviso";

export const avisoPanel = (t: string): PanelBloqueT => ({ type: "pieza", el: <div role="alert" ref={verAviso}><PanelBloques bloques={[{ type: "note", tone: "danger", icon: "warning", t }]} /></div> });
