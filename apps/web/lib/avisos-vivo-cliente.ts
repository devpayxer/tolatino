"use client";
/* 18 dic · La campana en vivo (/api/avisos/vivo): UNA conexión EventSource por pestaña, la comparten todos los que escuchan (la barra de arriba y la
   bandeja; revisión del 18 dic: antes, en /avisos, eran dos). Cada «n» trae el número de avisos sin ver (lo cuenta el servidor). Si se cae, se vuelve a
   conectar sola con espera creciente (1 s, 2 s, 4 s… hasta 30 s): nunca pregunta cada N segundos. Sin nadie escuchando, se cierra. */
import { useEffect, useRef } from "react";

type Cb = (n: number) => void;
const oyentes = new Set<{ current: Cb }>();
let s: EventSource | null = null, otra: ReturnType<typeof setTimeout> | null = null, espera = 1000;

function abrir() {
  if (s || !oyentes.size) return;
  s = new EventSource("/api/avisos/vivo");
  s.addEventListener("n", (e) => {
    espera = 1000;
    try { const x = JSON.parse((e as MessageEvent<string>).data) as { n?: unknown }; if (typeof x.n === "number") for (const o of oyentes) o.current(x.n as number); } catch { /* un aviso roto no cambia nada */ }
  });
  s.onerror = () => {
    s?.close(); s = null;
    if (oyentes.size && !otra) otra = setTimeout(() => { otra = null; abrir(); }, espera);
    espera = Math.min(espera * 2, 30000);
  };
}
function cerrar() {
  if (oyentes.size) return;
  s?.close(); s = null;
  if (otra) { clearTimeout(otra); otra = null; }
  espera = 1000;
}

export function useAvisosVivo(on: Cb, apagado = false) {
  const cb = useRef(on);
  cb.current = on;
  useEffect(() => {
    if (apagado || typeof EventSource === "undefined") return;
    oyentes.add(cb);
    abrir();
    return () => { oyentes.delete(cb); cerrar(); };
  }, [apagado]);
}
