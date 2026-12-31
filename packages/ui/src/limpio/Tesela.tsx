"use client";
import type { CSSProperties } from "react";

/* Una pieza del mosaico de un mapa quieto (no es una foto de datos: no lleva variantes). Si no llega, se esconde y queda el fondo liso; también si falló antes de que la página despertara. */
export function Tesela({ src, lado, style }: { src: string; lado: number; style: CSSProperties }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={(e) => { if (e?.complete && !e.naturalWidth) e.style.visibility = "hidden"; }} src={src} alt="" width={lado} height={lado} loading="lazy" decoding="async" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
      style={{ position: "absolute", width: lado, height: lado, maxWidth: "none", ...style }} />);
}
