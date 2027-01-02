"use client";
/* 1 ene · El pedido en vivo, del dibujo aprobado (comida, tanda 1b): la hoja que se sube y baja sobre el mapa (dedo, teclado o botón; en computadora es la columna de al lado),
   los pasos con su icono y su hora, y las marcas y etiquetas del mapa. Solo pintan: lo que dicen lo pone quien las usa. Los estilos, en camino.css. */
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Ic, type TrazoLc } from "./Cliente";

const ancho = () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
const alturas = (H: number) => [Math.min(150, H), Math.max(330, Math.round(H * 0.6)), H - 22];

/* El alto que ocupa la pantalla (de donde empieza hasta abajo), la hoja y lo que tapa del mapa. fondo: lo que va detrás, con los píxeles que la hoja le tapa. */
export function VivoLc({ cabeza, fondo, cab, children, etiqueta, subir, bajar, inicial = 1 }: { cabeza: ReactNode; fondo: (tapa: number) => ReactNode; cab: ReactNode; children: ReactNode; etiqueta: string; subir: string; bajar: string; inicial?: 0 | 1 | 2 }) {
  const raiz = useRef<HTMLDivElement>(null), zona = useRef<HTMLDivElement>(null), caja = useRef<HTMLElement>(null), desde = useRef<{ y: number; id: number } | null>(null);
  const [pos, setPos] = useState<number>(inicial), [dy, setDy] = useState(0), [m, setM] = useState({ top: 0, H: 600, col: false });
  useLayoutEffect(() => {
    const f = () => { if (raiz.current && zona.current) setM({ top: Math.round(raiz.current.getBoundingClientRect().top + window.scrollY), H: zona.current.clientHeight, col: ancho() }); };
    f(); const o = new ResizeObserver(f); if (zona.current) o.observe(zona.current); window.addEventListener("resize", f);
    return () => { o.disconnect(); window.removeEventListener("resize", f); };
  }, []);
  const A = alturas(m.H), h = Math.max(A[0]!, Math.min(A[2]!, A[pos]! - dy)), pon = (n: number) => setPos(Math.max(0, Math.min(2, n)));
  const suelta = () => {
    if (desde.current === null) return; desde.current = null;
    if (Math.abs(dy) < 6) { setDy(0); return; }
    const j = A.reduce((b, x, q) => (Math.abs(x - h) < Math.abs(A[b]! - h) ? q : b), 0);
    pon(j === pos && Math.abs(dy) > 46 ? pos + (dy < 0 ? 1 : -1) : j); setDy(0);
  };
  const tecla = (e: KeyboardEvent) => { const d = ({ ArrowUp: 1, ArrowDown: -1, Enter: pos === 2 ? -1 : 1, " ": pos === 2 ? -1 : 1 } as Record<string, number>)[e.key]; if (d) { e.preventDefault(); pon(pos + d); } };
  return (
    <div className="lv-pag" ref={raiz} style={{ "--lv-top": `${m.top}px` } as CSSProperties}>
      {cabeza}
      <div className="lv-z" ref={zona}>
        {fondo(m.col ? 0 : alturas(m.H)[Math.min(pos, 1)]!)}
        <section ref={caja} className="lv-hoja" data-pos={pos} data-ya={desde.current !== null ? "" : undefined} style={{ "--h": `${h}px` } as CSSProperties} aria-label={etiqueta}>
          <div className="lv-t" onPointerDown={(e: PointerEvent<HTMLDivElement>) => { const x = e.target as HTMLElement; if (ancho() || (x.closest("button,a") && !x.closest(".lv-g"))) return; desde.current = { y: e.clientY, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerMove={(e) => { const i = desde.current; if (!i || e.pointerId !== i.id) return; if (e.pointerType === "mouse" && e.buttons === 0) suelta(); else setDy(e.clientY - i.y); }} onLostPointerCapture={suelta}
            onPointerUp={(e) => { const toque = desde.current !== null && Math.abs(dy) < 6 && e.clientY - caja.current!.getBoundingClientRect().top < 34; suelta(); if (toque) pon(pos === 2 ? 1 : pos + 1); }} onPointerCancel={suelta}>
            <button type="button" className="lv-g" aria-label={pos === 2 ? bajar : subir} aria-expanded={pos === 2} onKeyDown={tecla} onClick={(e) => { if (e.detail === 0) pon(pos === 2 ? 1 : pos + 1); }}><i /></button>{cab}</div>
          <div className="lv-x">{children}</div>
        </section>
      </div>
    </div>);
}

export type PasoLv = { i: TrazoLc; t: string; h: string; ya: boolean; aq: boolean; lleno: number /* 0 a 100: la raya hacia el siguiente */ };
export function PasosIconoLc({ l, pasos }: { l: string; pasos: PasoLv[] }) {
  return <ol className="lv-pasos" aria-label={l}>{pasos.map((p, q) => <li key={p.t} data-ya={p.ya ? "" : undefined} data-aq={p.aq ? "" : undefined} aria-current={p.aq ? "step" : undefined}>
    <span className="lv-ci"><Ic n={p.i} s={19} /></span>{q < pasos.length - 1 ? <u aria-hidden="true"><i style={{ width: `${p.lleno}%` }} /></u> : null}<b>{p.t}</b><small>{p.h}</small></li>)}</ol>;
}

/* Las marcas del mapa: un punto redondo con su icono, y la etiqueta negra que lo acompaña. x, y: píxeles dentro del mapa. */
export const PinLc = ({ x, y, n, l, tipo }: { x: number; y: number; n: TrazoLc; l: string; tipo?: "moto" | "vieja" }) =>
  <span className="lv-pin" data-tipo={tipo} style={{ left: x, top: y }} role="img" aria-label={l}><Ic n={n} s={tipo ? 20 : 19} /></span>;
export const EtiquetaLc = ({ x, y, children, onClick }: { x: number; y: number; children: ReactNode; onClick?: () => void }) =>
  onClick ? <button type="button" className="lv-et" style={{ left: x, top: y }} onClick={onClick}>{children}</button> : <span className="lv-et" style={{ left: x, top: y }}>{children}</span>;
