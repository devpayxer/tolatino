"use client";
/* 9f · Super Admin › Textos y páginas: lo que comparten sus pestañas (Ayuda, Páginas, Cadenas, Rótulos, Home por ciudad): la barra de pestañas y el
   selector de idioma de quien usa el admin (cookie tl_lang, la misma del botón ES/EN de la web). El Super Admin se escribe en español primero; esta
   sección ya sale en los dos idiomas (los demás módulos del admin siguen en español: LAUNCH «Super Admin en inglés»). */
import { fechaCasa, fechaConSigla } from "@/lib/zona";
import { conRed } from "@/lib/con-red";
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque } from "@tolatino/ui";
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idiomaAdmin } from "./acciones-textos";

export type L = "es" | "en";
/* El E2 de una pantalla de esta sección (pasa por dosIdiomas): const { E2 } = par(l). */
export const par = (l: L) => ({ E2: (a: string, b: string) => dosIdiomas(l === "es", a, b) });
export const RUTAS = { ayuda: "/admin/textos", paginas: "/admin/textos/paginas", cadenas: "/admin/textos/cadenas", rotulos: "/admin/textos/rotulos", home: "/admin/textos/home" } as const;
export type Pestana = keyof typeof RUTAS;

export function pestanas(l: L, activa: Pestana, router: AppRouterInstance): Bloque {
  const { E2 } = par(l);
  const nombres: Record<Pestana, string> = { ayuda: E2("Ayuda", "Help"), paginas: E2("Páginas", "Pages"), cadenas: E2("Cadenas", "Strings"), rotulos: E2("Rótulos", "Labels"), home: E2("Home por ciudad", "City Home") };
  return { type: "tabs", items: (Object.keys(RUTAS) as Pestana[]).map((k) => ({ l: nombres[k], on: k === activa, onClick: () => router.push(RUTAS[k]) })) };
}

/* El selector de idioma del admin: guarda la cookie y recarga. */
export function selectorIdioma(l: L, router: AppRouterInstance): Bloque {
  const { E2 } = par(l);
  return { type: "chips", k: E2("IDIOMA DEL ADMIN", "ADMIN LANGUAGE"), items: [{ l: "Español", v: l === "es" ? "selected" : "filter", onClick: async () => { await conRed(() => idiomaAdmin("es")); refrescar(router); } },
    { l: "English", v: l === "en" ? "selected" : "filter", onClick: async () => { await conRed(() => idiomaAdmin("en")); refrescar(router); } }] };
}

const CUANDO: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" };
export const cuandoL = (l: L) => (iso: string | null) => (iso ? fechaCasa(iso, l === "es", CUANDO).replace(/\./g, "") : "—");
/* Lo de un lugar: en la hora de su ciudad. */
export const cuandoLugar = (l: L) => (iso: string | null, tz: string) => (iso ? fechaConSigla(iso, l === "es", tz, CUANDO).replace(/\./g, "") : "—");

export { PanelBloques };
