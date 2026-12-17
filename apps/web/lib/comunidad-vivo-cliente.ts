"use client";
/* 16 dic (mandato «Comunidad») · El lado de la pantalla de la Comunidad en vivo (/api/comunidad/vivo, SSE propio; guardián comunidadEnVivo), como
   useMensajesVivo: una conexión EventSource por pantalla. Cada aviso dice solo QUÉ cambió:
   - pub  {p, t}           una publicación nueva en el muro de esa ciudad (el muro muestra «N publicaciones nuevas · Ver»; nada salta solo);
   - cm   {p, c, r, e}     un comentario nuevo (n), editado (e) o quitado (b) en el hilo; r = su raíz si es una respuesta;
   - voto {p, c, u, d, s}  los votos de la publicación (c = null) o de un comentario: a favor, en contra y el puntaje.
   - n    {p, n}           (solo el muro, 17 dic) la cantidad de comentarios visibles de una publicación de esa ciudad; nunca el comentario.
   La pantalla trae lo nuevo por su camino de siempre (comPagina, comHilo, comRespuestas), que vuelve a revisar el acceso. Al conectarse (y al volver
   después de un corte) avisa «listo» para traer UNA vez lo que se perdió. Si se cae, se vuelve a conectar sola con espera creciente (1 s, 2 s, 4 s…
   hasta 30 s): nunca pregunta cada N segundos. */
import { useEffect, useRef } from "react";

export type AvisoComunidad =
  | { k: "pub"; p: string; t: string }
  | { k: "cm"; p: string; c: string; r: string | null; e: "n" | "e" | "b" }
  | { k: "voto"; p: string; c: string | null; u: number; d: number; s: number }
  | { k: "n"; p: string; n: number };

export function useComunidadVivo(o: { ciudad?: string | null; post?: string | null; on: (x: AvisoComunidad) => void; listo?: () => void; apagado?: boolean }) {
  const cb = useRef(o.on), lc = useRef(o.listo);
  cb.current = o.on; lc.current = o.listo;
  useEffect(() => {
    if (o.apagado || (!o.ciudad && !o.post) || typeof EventSource === "undefined") return;
    const qs = new URLSearchParams();
    if (o.ciudad) qs.set("ciudad", o.ciudad);
    if (o.post) qs.set("post", o.post);
    let s: EventSource | null = null, otra: ReturnType<typeof setTimeout> | null = null, vivo = true, espera = 1000;
    const abrir = () => {
      if (!vivo) return;
      s = new EventSource(`/api/comunidad/vivo?${qs}`);
      s.addEventListener("listo", () => { espera = 1000; try { lc.current?.(); } catch { /* la pantalla decide */ } });
      s.addEventListener("com", (e) => { try { cb.current(JSON.parse((e as MessageEvent<string>).data) as AvisoComunidad); } catch { /* un aviso roto no cambia nada */ } });
      s.onerror = () => {
        s?.close(); s = null;
        if (vivo && !otra) otra = setTimeout(() => { otra = null; abrir(); }, espera);
        espera = Math.min(espera * 2, 30000);
      };
    };
    abrir();
    return () => { vivo = false; s?.close(); if (otra) clearTimeout(otra); };
  }, [o.ciudad, o.post, o.apagado]);
}
