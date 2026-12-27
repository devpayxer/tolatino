"use client";
/* 24 dic (S-75) · La búsqueda de la dirección venció, o es de otra cuenta (lib/busqueda.ts la quitó y dejó ?bv=1): se dice, en vez de enseñar la lista entera como si nada. */
import { PanelBloques } from "@tolatino/ui";
import { useSearchParams } from "next/navigation";
import { dosIdiomas } from "@/lib/dos-idiomas";

export const vencida = (es: boolean) => dosIdiomas(es, "Esa búsqueda venció. Esta es la lista completa: escribe otra vez lo que buscabas.", "That search expired. This is the full list: type what you were looking for again.");
export function AvisoBusqueda({ en }: { en: boolean }) {
  return useSearchParams().get("bv") ? <div role="status" data-screen-label="Búsqueda vencida"><PanelBloques bloques={[{ type: "note", tone: "warn", icon: "warning", t: vencida(!en) }]} /></div> : null;
}
