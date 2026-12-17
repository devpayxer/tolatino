"use client";
/* 16 dic · ChipOrden — el orden del hilo como en Facebook: una píldora «Más relevantes ⌄» que abre la lista («Más relevantes» / «Más recientes»).
   La lista es un menú accesible (role="menu"; Esc cierra; el teclado llega a cada opción). Los textos llegan traducidos. */
import { useEffect, useRef, useState } from "react";
import { Icon } from "../ds/index";

export type OpcionOrden = { id: string; label: string };

export function ChipOrden({ opciones, valor, onElegir, label }: { opciones: OpcionOrden[]; valor: string; onElegir: (id: string) => void; label: string }) {
  const [abierto, setAbierto] = useState(false), caja = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", esc); };
  }, [abierto]);
  const actual = opciones.find((o) => o.id === valor) ?? opciones[0];
  return (
    <div ref={caja} data-tl="ChipOrden" style={{ position: "relative", flex: "none" }}>
      <button type="button" aria-haspopup="menu" aria-expanded={abierto} aria-label={label} onClick={() => setAbierto((a) => !a)}
        style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 8px 7px 12px", borderRadius: 99, background: "var(--tl-paper)", border: 0, font: "700 12.5px Manrope,sans-serif", color: "var(--tl-ink)", cursor: "pointer" }}>
        {actual?.label}<Icon name="chevronDown" size={15} color="var(--tl-ink)" /></button>
      {abierto && (
        <div role="menu" aria-label={label} style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 20, minWidth: 190, padding: 6, borderRadius: 14, background: "var(--tl-white)", boxShadow: "0 8px 28px rgba(11,14,18,.16)", border: "1px solid rgba(11,14,18,.08)" }}>
          {opciones.map((o) => (
            <button key={o.id} type="button" role="menuitemradio" aria-checked={o.id === valor} onClick={() => { setAbierto(false); if (o.id !== valor) onElegir(o.id); }}
              style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 12px", borderRadius: 10, border: 0, background: o.id === valor ? "var(--tl-paper)" : "transparent", font: "700 13px Manrope,sans-serif", color: "var(--tl-ink)", cursor: "pointer", textAlign: "left" }}>
              {o.label}{o.id === valor && <Icon name="check" size={15} color="var(--tl-action)" />}</button>))}
        </div>)}
    </div>
  );
}
