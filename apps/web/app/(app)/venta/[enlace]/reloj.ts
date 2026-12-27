"use client";
/* F-3 (regla 2 del plan) · El reloj lo lleva el servidor: la pantalla recibe los segundos que faltan y los cuenta con el reloj monótono del teléfono
   (performance.now, nunca Date: cambiar la hora del teléfono no lo mueve). Al volver a la pestaña, y al llegar a 0, pide el estado otra vez. */
import { useEffect, useRef, useState } from "react";

export function useReloj(x: { segundos: number } | null, pedir: () => void): string {
  const base = useRef<{ x: object; fin: number } | null>(null), pedido = useRef<object | null>(null), f = useRef(pedir);
  f.current = pedir;
  if (x && base.current?.x !== x) base.current = { x, fin: performance.now() + x.segundos * 1000 };
  const [, tic] = useState(0);
  const quedan = x && base.current ? Math.max(0, Math.ceil((base.current.fin - performance.now()) / 1000 - 0.05)) : 0;
  useEffect(() => {
    if (!x) return;
    const mira = () => {
      tic((n) => n + 1);
      // A 0 se pide una vez por estado; si el servidor aún no lo suelta, contesta con otro estado y se vuelve a mirar.
      if (base.current && performance.now() >= base.current.fin + 400 && pedido.current !== x) { pedido.current = x; f.current(); }
    };
    const vuelve = () => { if (document.visibilityState === "visible") { tic((n) => n + 1); f.current(); } };
    const t = setInterval(mira, 250);
    document.addEventListener("visibilitychange", vuelve);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vuelve); };
  }, [x]);
  const dos = (n: number) => String(n).padStart(2, "0"), h = Math.floor(quedan / 3600);
  return h ? `${h}:${dos(Math.floor(quedan / 60) % 60)}:${dos(quedan % 60)}` : `${Math.floor(quedan / 60)}:${dos(quedan % 60)}`; // un pedido a mano dura horas
}
