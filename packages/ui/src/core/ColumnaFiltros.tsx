/* 17 dic · ColumnaFiltros — la columna fija de la izquierda de la página de categoría en escritorio (C-018 → C-021; DoorDash la usa así): «Filtros»
   con «Borrar todo», grupos con título en mayúsculas, filas con casilla (o círculo) y su contador, «Ver los N / Ver menos», Distancia como control
   segmentado (1 · 3 · 5 mi · Todas) y Precio en píldoras ($ · $$ · $$$).
   El ESTADO lo decide la página (servidor): cada fila es un enlace (`href`, funciona sin JavaScript) o, desde un componente de cliente, un botón
   (`onSelect`). Una fila con contador 0 y sin marcar se atenúa (.4: control inactivo, fuera del mínimo de contraste de WCAG 1.4.3).
   `CuerpoFiltros` es la misma lista sin caja: la reusa HojaFiltros (teléfono). Sin "use client". */
import type { CSSProperties, ElementType, ReactNode } from "react";

export type AccionFiltro = { href?: string; onSelect?: () => void };
export type FilaFiltro = AccionFiltro & { id: string; label: string; /* sin contador (Calificación): ni número ni atenuado */ count?: number; marcada: boolean; /* círculo en vez de casilla */ radio?: boolean };
export type GrupoFiltro = { id: string; titulo: string; filas: FilaFiltro[]; verMas?: AccionFiltro & { label: string } };
export type OpcionSegmento = AccionFiltro & { id: string; label: string; activa: boolean };
export type CuerpoFiltrosProps = {
  grupos: GrupoFiltro[];
  distancia?: { titulo: string; opciones: OpcionSegmento[] };
  precio?: { titulo: string; opciones: OpcionSegmento[] };
  /* Alto mínimo de las filas: 36 en escritorio (ratón), 44 en la hoja del teléfono. */
  altoFila?: number;
  Enlace?: ElementType;
};
export type ColumnaFiltrosProps = CuerpoFiltrosProps & {
  titulo: string;
  limpiar?: AccionFiltro & { label: string };
  ariaLabel?: string;
  style?: CSSProperties;
};

const mono = (extra?: CSSProperties): CSSProperties => ({ font: "700 10px var(--font-mono)", letterSpacing: ".18em", color: "var(--tl-text-3)", textTransform: "uppercase", ...extra });

/* Un control: enlace con href, o botón. */
function Ctl({ a, Enlace, children, style, rol, marcado, pressed, current, label, apagado }: { a: AccionFiltro; Enlace: ElementType; children: ReactNode; style: CSSProperties; rol?: "checkbox" | "radio"; marcado?: boolean; pressed?: boolean; current?: boolean; label?: string; apagado?: boolean }) {
  /* 18 dic · Una opción que daría 0 resultados (y no está marcada) va apagada: no es un enlace ni un botón, y lo dice (aria-disabled). Atenuada
     sin decirlo, axe la contaba como texto con poco contraste (/eventos en el CI). */
  if (apagado) return <span role={rol} aria-checked={rol ? false : undefined} aria-disabled="true" aria-label={label} style={{ ...style, cursor: "default" }}>{children}</span>;
  if (a.href != null) {
    const L = Enlace as ElementType;
    return <L href={a.href} role={rol} aria-checked={rol ? !!marcado : undefined} aria-current={!rol && current ? "true" : undefined} aria-label={label} style={style}>{children}</L>;
  }
  return <button type="button" role={rol} aria-checked={rol ? !!marcado : undefined} aria-pressed={!rol && pressed != null ? pressed : undefined} aria-label={label} onClick={a.onSelect} style={{ border: 0, background: "none", textAlign: "left", ...style }}>{children}</button>;
}

const Tilde = () => <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="var(--tl-white)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;

export function CuerpoFiltros({ grupos, distancia, precio, altoFila = 36, Enlace = "a" }: CuerpoFiltrosProps) {
  return (
    <>
      {grupos.map((g) => (
        <div key={g.id} role="group" aria-labelledby={`tl-fg-${g.id}`} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div id={`tl-fg-${g.id}`} style={mono({ marginBottom: 6 })}>{g.titulo}</div>
          {g.filas.map((r) => (
            <Ctl key={r.id} a={r} Enlace={Enlace} rol={r.radio ? "radio" : "checkbox"} marcado={r.marcada} apagado={r.count === 0 && !r.marcada}
              style={{ display: "flex", alignItems: "center", gap: 10, minHeight: altoFila, padding: "0 8px", margin: "0 -8px", borderRadius: 9, boxSizing: "border-box", width: "calc(100% + 16px)", opacity: r.count === undefined || r.count || r.marcada ? 1 : 0.4, color: "var(--tl-ink)", cursor: "pointer" }}>
              <span aria-hidden="true" style={{ width: 18, height: 18, flex: "none", borderRadius: r.radio ? "50%" : 5, border: `1.6px solid ${r.marcada ? "var(--tl-ink)" : "var(--tl-line-strong)"}`, background: r.marcada ? "var(--tl-ink)" : "var(--tl-white)", display: "grid", placeItems: "center", boxSizing: "border-box" }}>{r.marcada && <Tilde />}</span>
              <span style={{ flex: 1, font: `${r.marcada ? 700 : 500} 14px var(--font-body)` }}>{r.label}</span>
              {r.count !== undefined && <span style={{ font: "600 12px var(--font-mono)", color: "var(--tl-text-3)" }}>{r.count}</span>}
            </Ctl>))}
          {g.verMas && <Ctl a={g.verMas} Enlace={Enlace} style={{ display: "inline-flex", alignItems: "center", minHeight: altoFila, marginTop: 2, font: "700 13px var(--font-body)", color: "var(--tl-action)", cursor: "pointer" }}>{g.verMas.label}</Ctl>}
        </div>))}
      {distancia && (
        <div role="group" aria-labelledby="tl-fg-dist" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div id="tl-fg-dist" style={mono()}>{distancia.titulo}</div>
          <div style={{ display: "flex", gap: 4, padding: 3, borderRadius: 11, background: "var(--tl-paper-2)" }}>
            {distancia.opciones.map((d) => (
              <Ctl key={d.id} a={d} Enlace={Enlace} current={d.activa} pressed={d.activa}
                style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", minHeight: Math.max(altoFila - 6, 30), borderRadius: 8, background: d.activa ? "var(--tl-white)" : "transparent", boxShadow: d.activa ? "0 1px 3px rgba(11,14,18,.15)" : "none", font: "700 12px var(--font-body)", color: "var(--tl-ink)", cursor: "pointer" }}>{d.label}</Ctl>))}
          </div>
        </div>)}
      {precio && (
        <div role="group" aria-labelledby="tl-fg-precio" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div id="tl-fg-precio" style={mono()}>{precio.titulo}</div>
          <div style={{ display: "flex", gap: 6 }}>
            {precio.opciones.map((p) => (
              <Ctl key={p.id} a={p} Enlace={Enlace} current={p.activa} pressed={p.activa}
                style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", minHeight: Math.max(altoFila, 36), borderRadius: 10, border: `1.5px solid ${p.activa ? "var(--tl-ink)" : "var(--tl-line-strong)"}`, background: p.activa ? "var(--tl-ink)" : "var(--tl-white)", color: p.activa ? "var(--tl-white)" : "var(--tl-ink)", font: "800 13px var(--font-body)", boxSizing: "border-box", cursor: "pointer" }}>{p.label}</Ctl>))}
          </div>
        </div>)}
    </>
  );
}

export function ColumnaFiltros({ titulo, limpiar, ariaLabel, style, Enlace = "a", ...cuerpo }: ColumnaFiltrosProps) {
  return (
    <aside data-tl="ColumnaFiltros" aria-label={ariaLabel ?? titulo} className="tl-cat"
      style={{ width: 264, flex: "none", padding: "26px 18px 40px 28px", borderRight: "1px solid var(--tl-line)", display: "flex", flexDirection: "column", gap: 22, boxSizing: "border-box", background: "var(--tl-white)", color: "var(--tl-ink)", ...style }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ font: "800 18px var(--font-display)", letterSpacing: "-.02em" }}>{titulo}</div>
        {limpiar && <Ctl a={limpiar} Enlace={Enlace} style={{ display: "inline-flex", alignItems: "center", minHeight: 36, font: "700 13px var(--font-body)", color: "var(--tl-action)", cursor: "pointer" }}>{limpiar.label}</Ctl>}
      </div>
      <CuerpoFiltros {...cuerpo} Enlace={Enlace} />
    </aside>
  );
}
