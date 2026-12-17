"use client";
/* 17 dic · HojaFiltros — los filtros en el teléfono (C-018 → C-021): el botón oscuro «Filtros» (con la cuenta de lo marcado) abre una hoja desde abajo
   con la misma lista que la columna de escritorio (CuerpoFiltros, filas de 44) y el botón «Ver N resultados». Las filas son enlaces (el servidor
   decide el estado); la hoja sigue abierta mientras se marca y se cierra con «Ver N resultados», con la X, con Esc o tocando el velo.
   Hoja del sistema: velo, asa, esquinas de 24, sin pantalla completa (como HojaTerminos). Todo texto llega por props. */
import { useEffect, useRef, useState, type ElementType } from "react";
import { CuerpoFiltros, type AccionFiltro, type CuerpoFiltrosProps } from "./ColumnaFiltros";

export type HojaFiltrosProps = CuerpoFiltrosProps & {
  /* El botón de afuera: «Filtros», con la cuenta de lo marcado (0 = sin insignia). */
  abrirEtiqueta: string;
  cantidad?: number;
  titulo: string;
  cerrarEtiqueta: string;
  /* «Ver 31 resultados» / «Sin resultados». */
  verEtiqueta: string;
  limpiar?: AccionFiltro & { label: string };
  Enlace?: ElementType;
};

export function HojaFiltros({ abrirEtiqueta, cantidad = 0, titulo, cerrarEtiqueta, verEtiqueta, limpiar, Enlace = "a", ...cuerpo }: HojaFiltrosProps) {
  const [abierta, setAbierta] = useState(false), cerrar = useRef<HTMLButtonElement | null>(null), boton = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!abierta) return;
    const previo = document.body.style.overflow; document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierta(false); };
    document.addEventListener("keydown", esc); cerrar.current?.focus();
    const b = boton.current;
    return () => { document.body.style.overflow = previo; document.removeEventListener("keydown", esc); b?.focus(); };
  }, [abierta]);
  const L = Enlace as ElementType;
  return (
    <div data-tl="HojaFiltros" className="tl-cat" style={{ display: "inline-flex" }}>
      <button ref={boton} type="button" aria-haspopup="dialog" aria-expanded={abierta} onClick={() => setAbierta(true)}
        style={{ flex: "none", minHeight: 44, padding: 0, border: 0, background: "none", display: "inline-flex", alignItems: "center" }}>
        <span style={{ height: 36, padding: "0 14px", borderRadius: 18, background: "var(--tl-ink)", color: "var(--tl-white)", display: "inline-flex", alignItems: "center", gap: 7, font: "700 13px var(--font-body)" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--tl-white)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>{abrirEtiqueta}
          {cantidad > 0 && <span style={{ minWidth: 18, height: 18, padding: "0 5px", borderRadius: 9, background: "var(--tl-signal)", color: "var(--tl-signal-ink)", display: "grid", placeItems: "center", font: "800 11px var(--font-body)", boxSizing: "border-box" }}>{cantidad}</span>}
        </span>
      </button>
      {abierta && (
        <div style={{ position: "fixed", inset: 0, zIndex: 90 }}>
          <div onClick={() => setAbierta(false)} aria-hidden="true" style={{ position: "absolute", inset: 0, background: "rgba(11,14,18,.5)" }} />
          <div role="dialog" aria-modal="true" aria-label={titulo}
            style={{ position: "absolute", left: 0, right: 0, bottom: 0, maxWidth: 560, margin: "0 auto", maxHeight: "88dvh", display: "flex", flexDirection: "column", borderRadius: "24px 24px 0 0", background: "var(--tl-white)", color: "var(--tl-ink)", boxSizing: "border-box" }}>
            <div style={{ display: "flex", justifyContent: "center", padding: "10px 0 0" }}><span aria-hidden="true" style={{ width: 40, height: 4, borderRadius: 2, background: "var(--tl-line-strong)" }} /></div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 12px 4px 20px" }}>
              <div style={{ font: "800 18px var(--font-display)", letterSpacing: "-.02em" }}>{titulo}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                {limpiar && (limpiar.href != null
                  ? <L href={limpiar.href} style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 8px", font: "700 13px var(--font-body)", color: "var(--tl-action)" }}>{limpiar.label}</L>
                  : <button type="button" onClick={limpiar.onSelect} style={{ minHeight: 44, padding: "0 8px", border: 0, background: "none", font: "700 13px var(--font-body)", color: "var(--tl-action)" }}>{limpiar.label}</button>)}
                <button ref={cerrar} type="button" aria-label={cerrarEtiqueta} onClick={() => setAbierta(false)} style={{ width: 44, height: 44, border: 0, background: "none", display: "grid", placeItems: "center" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--tl-ink)" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
              </div>
            </div>
            <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "10px 20px 16px", display: "flex", flexDirection: "column", gap: 22 }}>
              <CuerpoFiltros {...cuerpo} altoFila={44} Enlace={Enlace} />
            </div>
            <div style={{ padding: "10px 20px calc(14px + env(safe-area-inset-bottom))", borderTop: "1px solid var(--tl-line)" }}>
              <button type="button" onClick={() => setAbierta(false)} style={{ width: "100%", height: 50, borderRadius: 25, border: 0, background: "var(--tl-ink)", color: "var(--tl-white)", font: "700 15px var(--font-body)" }}>{verEtiqueta}</button>
            </div>
          </div>
        </div>)}
    </div>
  );
}
