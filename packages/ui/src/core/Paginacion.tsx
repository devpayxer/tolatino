/* 17 dic · Paginacion — escritorio: «1–12 de 64» a la izquierda y ‹ 1 2 3 › con círculos de 38; teléfono: «Anterior» / «Siguiente» (46 de alto) y debajo
   «Página 1 de 6 · 1–8 de 44» (C-018 → C-021). Todo son enlaces (`hrefPagina(n)`), la página actual lleva aria-current="page" y los extremos
   apagados son <span aria-disabled>. Con muchas páginas se abrevia («1 … 4 5 6 … 12»). Los textos llegan por props, ya traducidos. Sin "use client". */
import type { ElementType } from "react";

export type PaginacionProps = {
  /* Página actual, desde 1. */
  pagina: number;
  paginas: number;
  hrefPagina: (n: number) => string;
  /* «1–12 de 64» */
  rango: string;
  /* «Página 1 de 6» (solo teléfono) */
  etiquetaPagina?: string;
  anterior: string;
  siguiente: string;
  ariaLabel: string;
  /* «Ir a la página N» para el lector de pantalla. */
  irA?: (n: number) => string;
  compacta?: boolean;
  Enlace?: ElementType;
};

export function numerosPagina(actual: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const s = new Set([1, total, actual - 1, actual, actual + 1]);
  if (actual <= 3) [2, 3, 4].forEach((n) => s.add(n)); if (actual >= total - 2) [total - 3, total - 2, total - 1].forEach((n) => s.add(n));
  const l = [...s].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b), out: (number | null)[] = [];
  l.forEach((n, i) => { if (i && n - l[i - 1]! > 1) out.push(null); out.push(n); });
  return out;
}

const Flecha = ({ d, c, w = 14 }: { d: string; c: string; w?: number }) => <svg width={w} height={w} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d={d} /></svg>;

export function Paginacion({ pagina, paginas, hrefPagina, rango, etiquetaPagina, anterior, siguiente, ariaLabel, irA, compacta, Enlace = "a" }: PaginacionProps) {
  if (paginas <= 1) return null;
  const L = Enlace as ElementType, hay = { ant: pagina > 1, sig: pagina < paginas };
  if (compacta) {
    const caja = { flex: 1, height: 46, borderRadius: 23, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, font: "700 14px var(--font-body)", boxSizing: "border-box" } as const;
    return (
      <nav aria-label={ariaLabel} data-tl="Paginacion" className="tl-cat" style={{ padding: "18px 18px 6px", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        <div style={{ width: "100%", display: "flex", gap: 8 }}>
          {hay.ant ? <L href={hrefPagina(pagina - 1)} rel="prev" style={{ ...caja, border: "1px solid var(--tl-line-strong)" }}><Flecha d="m15 6-6 6 6 6" c="var(--tl-ink)" w={13} />{anterior}</L>
            : <span aria-disabled="true" style={{ ...caja, border: "1px solid var(--tl-line-strong)", opacity: 0.3 }}><Flecha d="m15 6-6 6 6 6" c="var(--tl-ink)" w={13} />{anterior}</span>}
          {hay.sig ? <L href={hrefPagina(pagina + 1)} rel="next" style={{ ...caja, background: "var(--tl-ink)", color: "var(--tl-white)" }}>{siguiente}<Flecha d="m9 6 6 6-6 6" c="var(--tl-white)" w={13} /></L>
            : <span aria-disabled="true" style={{ ...caja, background: "var(--tl-ink)", color: "var(--tl-white)", opacity: 0.3 }}>{siguiente}<Flecha d="m9 6 6 6-6 6" c="var(--tl-white)" w={13} /></span>}
        </div>
        <div style={{ font: "600 11px var(--font-mono)", letterSpacing: ".08em", color: "var(--tl-text-3)" }}>{etiquetaPagina ? `${etiquetaPagina} · ${rango}` : rango}</div>
      </nav>
    );
  }
  const c = { width: 38, height: 38, borderRadius: 19, display: "grid", placeItems: "center", boxSizing: "border-box" } as const;
  return (
    <nav aria-label={ariaLabel} data-tl="Paginacion" className="tl-cat" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 8 }}>
      <div style={{ font: "600 12px var(--font-mono)", letterSpacing: ".06em", color: "var(--tl-text-3)" }}>{rango}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {hay.ant ? <L href={hrefPagina(pagina - 1)} rel="prev" aria-label={anterior} style={{ ...c, border: "1px solid var(--tl-line-strong)" }}><Flecha d="m15 6-6 6 6 6" c="var(--tl-ink)" /></L>
          : <span aria-disabled="true" aria-label={anterior} role="link" style={{ ...c, border: "1px solid var(--tl-line-strong)", opacity: 0.3 }}><Flecha d="m15 6-6 6 6 6" c="var(--tl-ink)" /></span>}
        {numerosPagina(pagina, paginas).map((n, i) => n == null
          ? <span key={`e${i}`} aria-hidden="true" style={{ width: 20, textAlign: "center", color: "var(--tl-text-3)", font: "700 14px var(--font-body)" }}>…</span>
          : <L key={n} href={hrefPagina(n)} aria-current={n === pagina ? "page" : undefined} aria-label={irA ? irA(n) : undefined}
              style={{ ...c, background: n === pagina ? "var(--tl-ink)" : "transparent", color: n === pagina ? "var(--tl-white)" : "var(--tl-ink)", font: "700 14px var(--font-body)" }}>{n}</L>)}
        {hay.sig ? <L href={hrefPagina(pagina + 1)} rel="next" aria-label={siguiente} style={{ ...c, border: "1px solid var(--tl-line-strong)" }}><Flecha d="m9 6 6 6-6 6" c="var(--tl-ink)" /></L>
          : <span aria-disabled="true" aria-label={siguiente} role="link" style={{ ...c, border: "1px solid var(--tl-line-strong)", opacity: 0.3 }}><Flecha d="m9 6 6 6-6 6" c="var(--tl-ink)" /></span>}
      </div>
      <div style={{ width: 120 }} />
    </nav>
  );
}
