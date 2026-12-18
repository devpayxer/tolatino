"use client";
/* 18 dic · La campana en vivo (/api/avisos/vivo): una conexión EventSource por pantalla; cada «n» trae el número de avisos sin ver (lo cuenta el
   servidor). Si se cae, se vuelve a conectar sola con espera creciente (1 s, 2 s, 4 s… hasta 30 s): nunca pregunta cada N segundos. */
import { useEffect, useRef } from "react";

export function useAvisosVivo(on: (n: number) => void, apagado = false) {
  const cb = useRef(on);
  cb.current = on;
  useEffect(() => {
    if (apagado || typeof EventSource === "undefined") return;
    let s: EventSource | null = null, otra: ReturnType<typeof setTimeout> | null = null, vivo = true, espera = 1000;
    const abrir = () => {
      if (!vivo) return;
      s = new EventSource("/api/avisos/vivo");
      s.addEventListener("n", (e) => { espera = 1000; try { const x = JSON.parse((e as MessageEvent<string>).data) as { n?: unknown }; if (typeof x.n === "number") cb.current(x.n); } catch { /* un aviso roto no cambia nada */ } });
      s.onerror = () => {
        s?.close(); s = null;
        if (vivo && !otra) otra = setTimeout(() => { otra = null; abrir(); }, espera);
        espera = Math.min(espera * 2, 30000);
      };
    };
    abrir();
    return () => { vivo = false; s?.close(); if (otra) clearTimeout(otra); };
  }, [apagado]);
}
