/* 17 dic · FilaIconos — la fila de iconos ilustrados con el nombre debajo (C-018 → C-021; Wawa la usa arriba de sus listas): cada uno es un enlace; el
   elegido lleva fondo lila suave (--tl-ds-eeebff) y letra en 800. Se desliza en horizontal (sin barra) cuando no cabe. `icono` es lo que se dibuja
   (un <IconoCategoria/>, o una bandera redonda con `redondo`); `contador` es el número chico de «Por país». En el teléfono (`compacta`) los iconos
   miden 46 y las cajas 76–96; en escritorio, 56 y 100–132 (o un ancho fijo `anchoItem`, como en «Qué se te antoja»). Sin "use client". */
import type { ElementType, ReactNode } from "react";

export type ItemIcono = { id: string; label: string; href: string; activo: boolean; icono: ReactNode; /* el icono es una foto redonda (bandera) */ redondo?: boolean; contador?: number | string };
export type FilaIconosProps = { items: ItemIcono[]; ariaLabel: string; compacta?: boolean; anchoItem?: number; Enlace?: ElementType };

/* Una palabra larga («Electrodomésticos») no se parte a mitad de sílaba: se le ponen guiones suaves (U+00AD) en los cortes de sílaba y el navegador
   corta en uno solo si no cabe («Electrodomés-ticos»). No depende de `hyphens: auto`, que necesita el diccionario del idioma (el Chrome de Linux del CI
   no lo trae). Solo palabras de 11 letras o más; reglas del español (V-CV, VC-CV, los grupos ch ll rr y consonante+l/r no se separan), con 3 letras
   mínimo a cada lado. */
const VOC = /[aeiouáéíóúü]/i, GRUPO = /^(ch|ll|rr|[pbcfgk][lr]|[dt]r)$/i, LET = /^\p{L}$/u;
export function guionar(palabra: string): string {
  const c = [...palabra];
  if (c.length < 11) return palabra;
  let out = "";
  for (let j = 0; j < c.length; j++) {
    if (j >= 3 && j <= c.length - 3 && LET.test(c[j]!) && !VOC.test(c[j]!)) {
      const ant = c[j - 1]!, sig = c[j + 1]!;
      const vCv = VOC.test(ant) && VOC.test(sig); // V-CV
      const vcCv = !VOC.test(ant) && LET.test(ant) && VOC.test(c[j - 2]!) && !GRUPO.test(ant + c[j]!) && (VOC.test(sig) || /[lr]/i.test(sig)); // VC-CV
      if (vCv || vcCv) out += "\u00AD";
    }
    out += c[j];
  }
  return out;
}
const guionarTexto = (t: string) => t.split(/(\s+|-)/).map(guionar).join("");

export function FilaIconos({ items, ariaLabel, compacta, anchoItem, Enlace = "a" }: FilaIconosProps) {
  const L = Enlace as ElementType, t = compacta ? 46 : 56;
  return (
    <nav aria-label={ariaLabel} data-tl="FilaIconos" className="tl-cat tl-cat-hs" style={{ gap: compacta ? 2 : 6, padding: compacta ? "12px 12px 4px" : "6px 0 0", margin: compacta ? 0 : "0 -6px" }}>
      {items.map((it) => (
        <L key={it.id} href={it.href} aria-label={it.label} aria-current={it.activo ? "true" : undefined} className="tl-cat-item"
          style={{ flex: "none", borderRadius: 16, background: it.activo ? "var(--tl-ds-eeebff)" : "transparent", boxSizing: "border-box", display: "flex", flexDirection: "column", alignItems: "center", gap: compacta ? 8 : 8,
            ...(anchoItem ? { width: anchoItem, padding: "8px 0 10px" } : compacta ? { minWidth: 76, maxWidth: 96, padding: "6px 6px 8px" } : { minWidth: 100, maxWidth: 132, padding: "8px 8px 10px" }) }}>
          <span style={{ width: t, height: t, display: "block", ...(it.redondo ? { borderRadius: "50%", overflow: "hidden", boxShadow: `0 0 0 ${it.activo ? 2 : 0}px var(--tl-ink), 0 2px 6px rgba(11,14,18,.15)` } : {}) }}>{it.icono}</span>
          <span style={{ font: `${it.activo ? 800 : 600} ${compacta ? 11.5 : 12.5}px/1.2 var(--font-body)`, textAlign: "center", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", hyphens: "manual", overflowWrap: "break-word", minWidth: 0, maxWidth: "100%", padding: "0 3px", boxSizing: "border-box" }}>{guionarTexto(it.label)}</span>
          {it.contador != null && <span style={{ font: "600 10px var(--font-mono)", color: "var(--tl-text-3)", marginTop: -4 }}>{it.contador}</span>}
        </L>))}
    </nav>
  );
}
