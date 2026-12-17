/* 17 dic · TarjetaCategoria — la tarjeta «A» de la lista de una categoría (C-018 → C-021; el fundador la eligió el 17 dic): foto redonda, nombre con el
   sello de verificado, ★ calificación y reseñas, la línea meta en mayúsculas mono (tipo · distancia · años o $$), el estado («Abierto · cierra 9 PM» en
   verde, «Cerrado» en rojo) y hasta 3 píldoras (verde, oferta, gris, ámbar). Es UN solo enlace a la ficha: dentro no hay botones ni enlaces.
   Igual para Pro y Free (decisión del fundador); `pro` solo marca la tarjeta (data-pro) para el orden y las pruebas, sin estilo distinto.
   `compacta` = la fila del teléfono (foto de 56, separador de abajo); sin ella, la tarjeta de escritorio (en rejilla de 3).
   Todo texto llega por props, ya traducido. Sin "use client": sirve en servidor y en cliente. */
import type { ElementType } from "react";
import { Foto } from "./Foto";

export type TonoPildora = "verde" | "oferta" | "gris" | "ambar";
export type PildoraCategoria = { texto: string; tono: TonoPildora };
export type TarjetaCategoriaProps = {
  href: string;
  nombre: string;
  foto?: string | null;
  verificado?: boolean;
  verificadoEtiqueta?: string;
  /* «4.8» ya armada; `resenas` es el número («212»). Sin reseñas (0): «Nuevo», sin estrella ni paréntesis. */
  calificacion: string;
  resenas: number;
  /* «DOMINICANA · 0.3 MI · 8 AÑOS» o con «$$»; se muestra en mayúsculas. */
  meta?: string;
  /* «Abierto · cierra 9 PM» / «Cerrado»; `abierto` decide verde o rojo. */
  estado: string;
  abierto: boolean;
  pildoras?: PildoraCategoria[];
  pro?: boolean;
  compacta?: boolean;
  /* Para pasar el enlace de next/link; por omisión, <a>. */
  Enlace?: ElementType;
};

const TONO: Record<TonoPildora, { bg: string; fg: string }> = {
  verde: { bg: "var(--tl-ds-e3f4f1)", fg: "var(--tl-open-text)" },
  oferta: { bg: "var(--tl-action-tint)", fg: "var(--tl-action)" },
  gris: { bg: "var(--tl-paper-2)", fg: "var(--tl-ink)" },
  ambar: { bg: "var(--tl-ds-fff4d6)", fg: "var(--tl-pro-ink)" },
};

export function TarjetaCategoria({ href, nombre, foto, verificado, verificadoEtiqueta, calificacion, resenas, meta, estado, abierto, pildoras = [], pro, compacta, Enlace = "a" }: TarjetaCategoriaProps) {
  const L = Enlace as ElementType, f = compacta ? 56 : 60, s = compacta ? 15 : 15;
  return (
    <L href={href} data-tl="TarjetaCategoria" data-pro={pro ? "1" : undefined} className={compacta ? "tl-cat" : "tl-cat tl-cat-tarjeta"}
      style={{ display: "flex", gap: compacta ? 12 : 14, padding: compacta ? "12px 0" : 14, borderRadius: compacta ? 0 : 16, border: compacta ? 0 : "1px solid var(--tl-line-strong)",
        borderBottom: compacta ? "1px solid var(--tl-line)" : undefined, background: "var(--tl-white)", color: "var(--tl-ink)", minWidth: 0, boxSizing: "border-box" }}>
      <span style={{ width: f, height: f, flex: "none", borderRadius: "50%", overflow: "hidden", background: "var(--tl-photo-bg)", boxShadow: compacta ? undefined : "0 0 0 1px var(--tl-line)", display: "block" }}>
        {foto ? <Foto src={foto} alt="" ancho={f * 2} width={f} height={f} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null}
      </span>
      <span style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", gap: compacta ? 2 : 3 }}>
        <span style={{ display: "flex", alignItems: "center", gap: compacta ? 5 : 6, minWidth: 0 }}>
          <span style={{ font: `800 ${s}px/17px var(--font-body)`, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{nombre}</span>
          {verificado && (
            <svg width={compacta ? 14 : 15} height={compacta ? 14 : 15} viewBox="0 0 24 24" style={{ flex: "none" }} role="img" aria-label={verificadoEtiqueta ?? "Verificado"}>
              <circle cx="12" cy="12" r="10" fill="var(--tl-action)" /><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="var(--tl-white)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>)}
        </span>
        {meta ? <span style={{ font: `600 ${compacta ? 10.5 : 11}px/14px var(--font-mono)`, letterSpacing: compacta ? ".05em" : ".06em", color: "var(--tl-text-3)", textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{meta}</span> : null}
        <span style={{ font: `600 ${compacta ? 12.5 : 13}px/16px var(--font-body)` }}>
          {resenas > 0 && <><span aria-hidden="true" style={{ color: "var(--tl-pro)" }}>★</span>{" "}</>}{calificacion}{resenas > 0 && <>{" "}<span style={{ color: "var(--tl-text-3)" }}>({resenas})</span></>} · <span style={{ color: abierto ? "var(--tl-open-text)" : "var(--tl-danger)" }}>{estado}</span>
        </span>
        {pildoras.length > 0 && (
          <span style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: compacta ? 3 : 4 }}>
            {pildoras.slice(0, 3).map((p, i) => (
              <span key={i} style={{ height: compacta ? 22 : 24, padding: compacta ? "0 8px" : "0 9px", borderRadius: compacta ? 6 : 7, background: TONO[p.tono].bg, color: TONO[p.tono].fg, display: "inline-flex", alignItems: "center",
                font: `700 ${compacta ? 11 : 11.5}px var(--font-body)`, maxWidth: "100%", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.texto}</span>))}
          </span>)}
      </span>
    </L>
  );
}
