"use client";
/* POR-4 (23 dic) · «Guardar» sin sesión se completa al volver de entrar (como Yelp y DoorDash): antes volvía con el corazón vacío y sin decirlo.
   El corazón anota aquí qué quería guardar, en esta pestaña (nunca en el enlace: un enlace ajeno no guarda nada en tu cuenta), y al volver con sesión lo guarda una
   vez. Dura 30 minutos y se borra al tomarlo. Siempre «poner»: si ya lo tenía guardado, se queda guardado. */
import { useEffect, useRef } from "react";
type Clase = "negocio" | "evento" | "plato";
const LLAVE = "tl:guardar-al-volver", DURA = 30 * 60_000;

export function dejarGuardar(clase: Clase, id: string) {
  try { sessionStorage.setItem(LLAVE, JSON.stringify({ clase, id, at: Date.now() })); } catch { /* sin almacenamiento: vuelve sin guardar, como antes */ }
}
function tomar(clase: Clase, id: string | null): string | null {
  try {
    const x = JSON.parse(sessionStorage.getItem(LLAVE) ?? "null") as { clase?: string; id?: string; at?: number } | null;
    if (!x || x.clase !== clase || typeof x.id !== "string" || (id !== null && x.id !== id)) return null;
    sessionStorage.removeItem(LLAVE);
    return Date.now() - Number(x.at) < DURA ? x.id : null;
  } catch { return null; }
}
/* `id`: el de esta tarjeta, o null si la pantalla atiende a todos los de su clase. Sin sesión el servidor contesta «entrar» y no pasa nada. */
export function useGuardarAlVolver(clase: Clase, id: string | null, poner: (id: string) => void) {
  const f = useRef(poner);
  f.current = poner;
  useEffect(() => { const x = tomar(clase, id); if (x) f.current(x); }, [clase, id]);
}
