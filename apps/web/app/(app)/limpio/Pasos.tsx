"use client";
/* 31 dic (MJ) · El paso entre pantallas del modelo: al entrar en una, la nueva llega un poco desde la derecha; al volver, desde la izquierda; con la barra de abajo, sin movimiento.
   La posición al volver la guarda Next. No se mueve nada en la primera carga ni con «menos movimiento». */
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

let pasos = 0, volviendo = false, seco = false;
/* ¿Hay una pantalla nuestra detrás de esta? Entonces «Volver» regresa a ella, como el del teléfono. */
export const vinoDeAqui = () => pasos > 0;
/* La barra y el menú cambian de sección: sin deslizar. */
export const sinPaso = () => { seco = true; setTimeout(() => { seco = false; }, 4000); };

export function Pasos() {
  const ruta = usePathname(), antes = useRef(ruta);
  useEffect(() => { const f = () => { volviendo = true; }; addEventListener("popstate", f); return () => removeEventListener("popstate", f); }, []);
  useLayoutEffect(() => {
    if (antes.current === ruta) return;
    antes.current = ruta; pasos = Math.max(0, pasos + (volviendo ? -1 : 1));
    const dir = seco ? 0 : volviendo ? -1 : 1; volviendo = seco = false;
    if (!dir || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.querySelector(".lc-pag")?.animate?.([{ transform: `translateX(${dir * 26}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
  }, [ruta]);
  return null;
}
