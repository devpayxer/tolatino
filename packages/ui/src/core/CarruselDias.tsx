/* 17 dic · CarruselDias — la tira de días de la cartelera de Eventos (C-022): «HOY · 6 días · MÁS», cada uno con su número y cuántos eventos tiene. Tocar un día
   lo marca (tinta) y tocarlo otra vez lo quita; un día sin eventos va apagado (y sin marcar no se toca). Cada día es un enlace (`href`; el servidor decide el
   estado). En el teléfono se desliza (cajas de 72); en escritorio son 8 columnas iguales. Todo texto llega por props, ya traducido. Sin "use client". */
import type { ElementType } from "react";

export type DiaCarrusel = { id: string; /* «HOY» / «VIE» / «MÁS» */ semana: string; /* «25» o «+» */ numero: string; /* «3 eventos» / «—» */ cuenta: string; activo: boolean; vacio: boolean; href: string; etiqueta: string };
export type CarruselDiasProps = { dias: DiaCarrusel[]; ariaLabel: string; compacta?: boolean; Enlace?: ElementType };

export function CarruselDias({ dias, ariaLabel, compacta, Enlace = "a" }: CarruselDiasProps) {
  const L = Enlace as ElementType;
  return (
    <nav aria-label={ariaLabel} data-tl="CarruselDias" className={compacta ? "tl-cat tl-cat-hs" : "tl-cat"}
      style={compacta ? { gap: 6, margin: "0 -16px", padding: "0 16px" } : { display: "grid", gridTemplateColumns: "repeat(8, minmax(0, 1fr))", gap: 8 }}>
      {dias.map((d) => {
        const apagado = d.vacio && !d.activo;
        const caja = {
          boxSizing: "border-box", textAlign: "center", borderRadius: 14, border: `1px solid ${d.activo ? "var(--tl-ink)" : "var(--tl-line-strong)"}`, background: d.activo ? "var(--tl-ink)" : "var(--tl-white)",
          color: d.activo ? "var(--tl-white)" : "var(--tl-ink)", opacity: apagado ? 0.5 : 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: 44,
          ...(compacta ? { flex: "none", width: 72, padding: "9px 0 8px" } : { padding: "10px 6px 9px" }),
        } as const;
        const dentro = (
          <>
            <span style={{ font: `700 ${compacta ? 9.5 : 10}px var(--font-mono)`, letterSpacing: ".12em" }}>{d.semana}</span>
            <span style={{ font: `800 ${compacta ? 20 : 22}px/1.15 var(--font-display)`, letterSpacing: "-.03em" }}>{d.numero}</span>
            <span style={{ font: `600 ${compacta ? 10 : 11}px var(--font-body)`, whiteSpace: "nowrap", color: d.activo ? "rgba(255,255,255,.7)" : "var(--tl-text-3)" }}>{d.cuenta}</span>
          </>
        );
        return apagado
          ? <span key={d.id} role="link" aria-disabled="true" aria-label={d.etiqueta} data-dia={d.id} style={caja}>{dentro}</span>
          : <L key={d.id} href={d.href} aria-label={d.etiqueta} aria-current={d.activo ? "true" : undefined} data-dia={d.id} {...(d.activo ? { "data-dia-on": "" } : {})} style={caja}>{dentro}</L>;
      })}
    </nav>
  );
}
