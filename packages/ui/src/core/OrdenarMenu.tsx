"use client";
/* 17 dic · OrdenarMenu — «Ordenar: Relevancia ⌄» (C-018 → C-021): Relevancia, Más cerca, Mejor calificados, Más reseñas. Un botón abre la lista (role="menu");
   cada opción es un enlace (el servidor ordena) y la elegida lleva aria-checked. Esc y tocar afuera la cierran. En el teléfono (`compacta`) el botón es solo
   «Relevancia ⌄» en una caja de 44. Los textos llegan traducidos. */
import { useEffect, useRef, useState, type ElementType } from "react";

export type OpcionOrdenCategoria = { id: string; label: string; href: string };
export type OrdenarMenuProps = { opciones: OpcionOrdenCategoria[]; valor: string; /* «Ordenar:» */ prefijo?: string; ariaLabel: string; compacta?: boolean; Enlace?: ElementType };

export function OrdenarMenu({ opciones, valor, prefijo, ariaLabel, compacta, Enlace = "a" }: OrdenarMenuProps) {
  const [abierto, setAbierto] = useState(false), caja = useRef<HTMLDivElement | null>(null), L = Enlace as ElementType;
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", esc); };
  }, [abierto]);
  const actual = opciones.find((o) => o.id === valor) ?? opciones[0];
  const chev = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;
  return (
    <div ref={caja} data-tl="OrdenarMenu" className="tl-cat" style={{ position: "relative", flex: "none" }}>
      <button type="button" aria-haspopup="menu" aria-expanded={abierto} aria-label={`${ariaLabel}: ${actual?.label ?? ""}`} onClick={() => setAbierto((a) => !a)}
        style={compacta ? { minHeight: 44, padding: 0, border: 0, background: "none", display: "inline-flex", alignItems: "center", gap: 5, font: "700 12px var(--font-body)", color: "var(--tl-ink)" }
          : { height: 36, padding: "0 14px", borderRadius: 18, border: "1px solid var(--tl-line-strong)", background: "var(--tl-white)", display: "inline-flex", alignItems: "center", gap: 8, font: "700 13px var(--font-body)", color: "var(--tl-ink)" }}>
        {!compacta && prefijo ? `${prefijo} ` : ""}{actual?.label}{chev}</button>
      {abierto && (
        <div role="menu" aria-label={ariaLabel} style={{ position: "absolute", right: 0, top: compacta ? 46 : 42, zIndex: 20, width: 210, padding: 6, borderRadius: 14, background: "var(--tl-white)", boxShadow: "0 18px 40px -16px rgba(11,14,18,.35)", border: "1px solid var(--tl-line)" }}>
          {opciones.map((o) => (
            <L key={o.id} href={o.href} role="menuitemradio" aria-checked={o.id === valor} onClick={() => setAbierto(false)} className="tl-cat-op"
              style={{ display: "flex", alignItems: "center", minHeight: 44, padding: "0 12px", borderRadius: 9, font: `${o.id === valor ? 800 : 500} 14px var(--font-body)`, color: "var(--tl-ink)" }}>{o.label}</L>))}
        </div>)}
    </div>
  );
}
