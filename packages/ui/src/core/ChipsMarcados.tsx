/* 17 dic · ChipsMarcados — lo que está marcado, como chips con «×» que lo quitan, y «Borrar todo» (C-018 → C-021; Yelp los pone arriba de la lista).
   Escritorio: píldoras de tinta de 32; teléfono (`compacta`): píldoras lila suave de 30 dentro de una caja de 44, en una fila que se desliza. Cada chip es
   un enlace a la misma lista sin ese filtro (o un botón con `onQuitar` desde cliente), con nombre «Quitar …» para el lector. Sin "use client". */
import type { ElementType } from "react";

export type ChipMarcado = { id: string; label: string; href?: string; onQuitar?: () => void };
export type ChipsMarcadosProps = {
  chips: ChipMarcado[];
  /* «Quitar Dominicana» */
  etiquetaQuitar: (label: string) => string;
  limpiar?: { label: string; href?: string; onSelect?: () => void };
  compacta?: boolean;
  Enlace?: ElementType;
};

export function ChipsMarcados({ chips, etiquetaQuitar, limpiar, compacta, Enlace = "a" }: ChipsMarcadosProps) {
  if (!chips.length && !limpiar) return null;
  const L = Enlace as ElementType;
  const pil = compacta
    ? { height: 30, padding: "0 9px 0 12px", borderRadius: 15, background: "var(--tl-ds-eeebff)", color: "var(--tl-action-hover)", gap: 6, font: "700 12px var(--font-body)" }
    : { height: 32, padding: "0 10px 0 14px", borderRadius: 16, background: "var(--tl-ink)", color: "var(--tl-white)", gap: 8, font: "700 13px var(--font-body)" };
  const caja = { flex: "none", minHeight: compacta ? 44 : 32, display: "inline-flex", alignItems: "center", padding: 0, border: 0, background: "none" } as const;
  const x = <svg width={compacta ? 10 : 12} height={compacta ? 10 : 12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
  return (
    <div data-tl="ChipsMarcados" className={compacta ? "tl-cat tl-cat-hs" : "tl-cat"} style={{ display: "flex", alignItems: "center", gap: compacta ? 6 : 10, flexWrap: compacta ? "nowrap" : "wrap", padding: compacta ? "0 18px" : 0 }}>
      {chips.map((c) => {
        const dentro = <span style={{ display: "inline-flex", alignItems: "center", ...pil }}>{c.label}{x}</span>;
        return c.href != null
          ? <L key={c.id} href={c.href} aria-label={etiquetaQuitar(c.label)} style={caja}>{dentro}</L>
          : <button key={c.id} type="button" aria-label={etiquetaQuitar(c.label)} onClick={c.onQuitar} style={caja}>{dentro}</button>;
      })}
      {limpiar && (limpiar.href != null
        ? <L href={limpiar.href} style={{ ...caja, padding: "0 6px", font: "700 12px var(--font-body)", color: "var(--tl-action)" }}>{limpiar.label}</L>
        : <button type="button" onClick={limpiar.onSelect} style={{ ...caja, padding: "0 6px", font: "700 12px var(--font-body)", color: "var(--tl-action)" }}>{limpiar.label}</button>)}
    </div>
  );
}
