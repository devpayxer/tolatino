"use client";
/* 31 dic (paquete 23) · Con la pantalla ya quieta, deja guardados el código y las hojas de las secciones de la barra (lib/adelanto.ts dice cuáles), con la prioridad
   más baja y sin ejecutarlos: el toque solo pide los datos. Como X Lite y Pinterest, que guardan el código de las otras pestañas después de pintar la primera; los datos
   no se adelantan (son varias consultas por pantalla). Con «Ahorro de datos» o una red lenta (3G o menos) no baja nada. */
import { useEffect } from "react";

type Red = { saveData?: boolean; effectiveType?: string };
export function Adelanto({ archivos }: { archivos: string[] }) {
  useEffect(() => {
    const red = (navigator as Navigator & { connection?: Red }).connection;
    if (red?.saveData || (red?.effectiveType && red.effectiveType !== "4g")) return;
    let espera = 0, fuera = false;
    const baja = () => {
      if (fuera) return;
      // Lo que ya está en la página no se vuelve a pedir.
      const hay = new Set(performance.getEntriesByType("resource").map((e) => new URL(e.name).pathname));
      for (const f of archivos) { const u = new URL(`/_next/${f}`, location.href); if (!hay.has(u.pathname)) void fetch(u, { priority: "low" } as RequestInit).then((r) => r.arrayBuffer()).catch(() => undefined); }
    };
    // «Quieta»: la página cargó del todo y el procesador tiene un respiro (Safari no tiene requestIdleCallback).
    const cargada = () => { espera = window.setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(baja, { timeout: 3000 }) : baja()), 600); };
    if (document.readyState === "complete") cargada(); else window.addEventListener("load", cargada, { once: true });
    return () => { fuera = true; window.clearTimeout(espera); window.removeEventListener("load", cargada); };
  }, [archivos]);
  return null;
}
