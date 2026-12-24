"use client";
/* 24 dic · El fallo de una acción en las pantallas hechas con bloques (Repartidor, Puerta, panel): la nota roja de siempre, dicha en voz alta (role="alert")
   y traída a la vista si salió fuera de ella (lib/ver-aviso.ts). */
import { useEffect, useState } from "react";
import { PanelBloques, type PanelBloqueT } from "@tolatino/ui";
import { verAviso } from "@/lib/ver-aviso";

export const avisoPanel = (t: string): PanelBloqueT => ({ type: "pieza", el: <div role="alert" ref={verAviso}><PanelBloques bloques={[{ type: "note", tone: "danger", icon: "warning", t }]} /></div> });
/* El porqué de un campo que no sirve: va justo debajo de él (quien arma los bloques lo pone ahí) y se ve aunque se esté escribiendo en ese campo. No sale a
   media cifra: espera a que la persona pare de teclear un momento o salga del campo («Guardar» sigue apagado mientras tanto). Hasta entonces no ocupa sitio
   (globals.css › pieza vacía). `campo` es su llave: el aviso de otro campo vuelve a esperar. */
const PAUSA = 1000;
function AvisoCampo({ t }: { t: string }) {
  const [ya, setYa] = useState(false);
  useEffect(() => {
    if (ya) return;
    const sale = () => setYa(true), escribe = () => { clearTimeout(r); r = setTimeout(sale, PAUSA); };
    let r = setTimeout(sale, document.activeElement instanceof HTMLInputElement ? PAUSA : 0);
    document.addEventListener("input", escribe, true); document.addEventListener("focusout", sale, true);
    return () => { clearTimeout(r); document.removeEventListener("input", escribe, true); document.removeEventListener("focusout", sale, true); };
  }, [ya]);
  return ya ? <div role="alert" data-bajo-campo="" ref={verAviso}><PanelBloques bloques={[{ type: "note", tone: "warn", t }]} /></div> : null;
}
export const avisoCampo = (campo: string, t: string): PanelBloqueT => ({ type: "pieza", el: <AvisoCampo key={campo} t={t} /> });
