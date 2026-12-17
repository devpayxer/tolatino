/* 17 dic · PestanasCategoria — las pestañas sobre la fila de iconos: «Qué se te antoja · Por país · Tipo de lugar» (C-018 Comida) y «Qué buscas · Tipo de
   lugar» (C-019 Belleza). Cada una es un enlace (la pestaña viva va en la dirección, así funciona sin JavaScript); la activa lleva la raya de abajo en
   tinta. Letra mono en mayúsculas; la caja mide 44 de alto con el texto pegado a la raya. Sin "use client". */
import type { ElementType } from "react";

export type PestanaCategoria = { id: string; label: string; href: string; activa: boolean };
export type PestanasCategoriaProps = { pestanas: PestanaCategoria[]; ariaLabel: string; Enlace?: ElementType };

export function PestanasCategoria({ pestanas, ariaLabel, Enlace = "a" }: PestanasCategoriaProps) {
  const L = Enlace as ElementType;
  return (
    <nav aria-label={ariaLabel} data-tl="PestanasCategoria" className="tl-cat tl-cat-hs" style={{ gap: 26, borderBottom: "1px solid var(--tl-line)" }}>
      {pestanas.map((p) => (
        <L key={p.id} href={p.href} aria-current={p.activa ? "page" : undefined}
          style={{ flex: "none", minHeight: 44, display: "inline-flex", alignItems: "flex-end", padding: "0 0 11px", marginBottom: -1, borderBottom: `2px solid ${p.activa ? "var(--tl-ink)" : "transparent"}`,
            font: "700 11px var(--font-mono)", letterSpacing: ".14em", textTransform: "uppercase", whiteSpace: "nowrap", color: p.activa ? "var(--tl-ink)" : "var(--tl-text-3)" }}>{p.label}</L>))}
    </nav>
  );
}
