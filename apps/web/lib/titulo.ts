import "server-only";
import type { Metadata } from "next";
import { idioma } from "@/lib/idioma";

/* ING-4 · El título de la pestaña en el idioma de quien mira (cookie tl_lang). Lo demás de la metadata (robots, referrer…) va en `extra`.
   No se usa en las páginas estáticas que se guardan para abrir sin señal: leer la cookie las volvería dinámicas. */
export function titulo(es: string, en: string, extra?: Metadata) {
  return async function generateMetadata(): Promise<Metadata> {
    return { title: (await idioma()) === "en" ? en : es, ...extra };
  };
}
