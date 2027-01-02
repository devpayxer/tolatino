"use client";
/* «Limpio» para el cliente (30 dic, DECISIONES LV y MF): las piezas del dibujo aprobado. Trae su hoja (cliente.css); se carga aparte, solo con cliente.limpio encendido. */
import "./cliente.css";
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";

import { ofertaCorta } from "./frase";
export * from "./frase";

const TRAZOS = {
  atras: "M15 5l-7 7 7 7", sig: "M9 5l7 7-7 7", abajo: "M6 9l6 6 6-6", mas: "M12 5v14M5 12h14", menos: "M5 12h14", ok: "M5 12.5l4.5 4.5L19 7.5", x: "M6 6l12 12M18 6L6 18",
  tel: "M7 4h3l1.5 4.5L9.5 10a11 11 0 0 0 4.5 4.5l1.5-2L20 14v3a3 3 0 0 1-3 3A13 13 0 0 1 4 7a3 3 0 0 1 3-3z", pin: "M12 21s7-6.3 7-11.5A7 7 0 0 0 5 9.5C5 14.7 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  hora: "M12 7v5l3.5 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", giro: "M8 20V11a3 3 0 0 1 3-3h8M15 4l4 4-4 4", tarj: "M3 7h18v11H3zM3 11h18", lupa: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5", camp: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4",
  cor: "M12 20S4 15 4 9.5A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.5C20 15 12 20 12 20z", casa: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", tienda: "M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-6h6v6", gente: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6",
  cal: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5", yo: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0", filtro: "M4 7h10M18 7h2M4 17h2M10 17h10M16 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  mapa: "M9 4L3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5M15 6.5V20", lista: "M4 6h16M4 12h16M4 18h16", mic: "M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 11a6 6 0 0 0 12 0M12 17v4", bolsa: "M5 8h14l1 12H4zM9 8a3 3 0 0 1 6 0", comp: "M12 15V4M8 7.5L12 3.5l4 4M5 12v8h14v-8",
  moto: "M6 18a2.5 2.5 0 1 0 0-.01M18 18a2.5 2.5 0 1 0 0-.01M8.5 17.5h6L17 8h-3M4 12h6l2 5.5", ale: "M12 4L2.5 20h19zM12 10v4.5M12 17.2v.01", gus: "M7 11v9H4v-9zM7 11l4-7a2.3 2.3 0 0 1 2.3 2.7L12.8 10H18a2 2 0 0 1 2 2.3l-1 6A2 2 0 0 1 17 20H7", cand: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  mira: "M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 2v3M12 19v3M2 12h3M19 12h3M12 12v.01", img: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5v.01", mal: "M4 8h16v11H4zM9 8V5h6v3M4 13h16", env: "M12 19V5M6 11l6-6 6 6", flecha: "M7 17L17 7M9 7h8v8", escu: "M12 3l7.5 3v5.5c0 4.5-3 7.5-7.5 9.5-4.5-2-7.5-5-7.5-9.5V6zM9 12l2.2 2.2L15 10",
  /* La barra de opciones de la página del negocio. */
  nov: "M4 5h16v12H9l-5 4zM8 9h8M8 13h5", menu: "M7 3v7M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M7 10v11M17 21v-7M17 14c-2 0-3-2-3-5s1.5-6 3-6z", tij: "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.5 7.5L20 18M8.5 16.5L20 6",
  estr: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9L3.5 9.7l5.9-.8z", bol: "M4 7h16v3.5a1.8 1.8 0 0 0 0 3.5V17H4v-3a1.8 1.8 0 0 0 0-3.5zM14 7v10", ayu: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.2 1-1.2 1.8M12 17v.01",
  rayo: "M13 3L5 13.5h6L10 21l8-10.5h-6z", msj: "M4 5h16v12H9l-5 4z", carro: "M4 17v-5l2.5-6h11L20 12v5zM4 12h16M7.5 17v2M16.5 17v2M7.5 14.5h1M15.5 14.5h1", pausa: "M8.5 6v12M15.5 6v12", toca: "M8 5.5l10 6.5-10 6.5z",
  /* Comunidad y Eventos. */
  cup2: "M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8.5 20h7", mon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5l1.4 2.9 3.1.4-2.3 2.2.6 3.2-2.8-1.6-2.8 1.6.6-3.2-2.3-2.2 3.1-.4z", env2: "M3.5 6h17v12h-17zM4 7l8 6 8-6", lap: "M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z", pts: "M5.5 12h.01M12 12h.01M18.5 12h.01", efec: "M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", reci: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5", cup: "M4 12V4h8l8.5 8.5-7.5 7.5zM8.5 8.5v.01",
} as const;
export type TrazoLc = keyof typeof TRAZOS;
export function Ic({ n, s = 22, lleno }: { n: TrazoLc; s?: number; lleno?: boolean }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill={lleno ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRAZOS[n]} /></svg>;
}
export const Estrella = ({ s = 15 }: { s?: number }) => <svg className="lc-est" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5l2.9 6.1 6.6.9-4.8 4.7 1.2 6.7L12 17.7 6.1 20.9l1.2-6.7L2.5 9.5l6.6-.9z" /></svg>;
export const Verificado = ({ l }: { l: string }) => <svg className="lc-ver" width="17" height="17" viewBox="0 0 24 24" role="img" aria-label={l}><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M7.5 12.3l3 3 6-6.3" stroke="var(--tl-white)" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>;
/* La nota de un negocio: «4.8 ★ (212)», «3 reseñas» o «Nuevo». Cómo se dice lo decide el servidor (lib/tarjeta.ts, resenas). */
export const Nota = ({ r, n }: { r: string; n: number }) => (/^\d(\.\d)?$/.test(r) ? <span className="lc-nt"><b>{r}</b><Estrella /> ({n})</span> : <span className="lc-nt"><b>{r}</b></span>);

export function Seccion({ t, ver, href, Enlace, id, extra, children, ...p }: { t: string; ver?: string; /* a dónde lleva «Ver todo», con el enlace de la app */ href?: string; Enlace?: ComponentType<{ href: string; className?: string; "aria-label"?: string; children?: ReactNode }>; id?: string; extra?: ReactNode; children: ReactNode; [k: `data-${string}`]: string | undefined }) {
  return <section className="lc-sec" id={id} {...p}><div className="lc-st"><h2>{t}</h2>{extra}{href && Enlace && ver ? <Enlace href={href} className="lc-lnk" aria-label={`${ver}: ${t}`}>{ver}</Enlace> : null}</div>{children}</section>;
}

/* Una fila que se corre con el dedo; en la computadora, con flechas a los lados, que solo salen si hay más de ese lado. */
export function Riel({ className = "", antes, despues, children }: { className?: string; antes: string; despues: string; children: ReactNode }) {
  const r = useRef<HTMLDivElement>(null), [b, setB] = useState<[boolean, boolean]>([false, false]);
  const mide = () => { const e = r.current; if (e) setB([e.scrollLeft > 4, e.scrollLeft + e.clientWidth < e.scrollWidth - 4]); };
  useEffect(() => { const e = r.current; if (!e) return; mide(); const ro = new ResizeObserver(mide); ro.observe(e); return () => ro.disconnect(); }, []);
  const va = (k: number) => r.current?.scrollBy({ left: k * r.current.clientWidth * 0.8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  return <div className="lc-rc"><div ref={r} className={`lc-riel ${className}`} onScroll={mide}>{children}</div>
    {b[0] ? <button type="button" className="lc-rf" data-a="" aria-label={antes} onClick={() => va(-1)}><Ic n="atras" /></button> : null}{b[1] ? <button type="button" className="lc-rf" data-d="" aria-label={despues} onClick={() => va(1)}><Ic n="sig" /></button> : null}</div>;
}

/* La hoja: sube desde abajo en el teléfono y sale en el centro en la computadora. Escape la cierra, el foco entra en ella y vuelve a donde estaba. */
export function Hoja({ t, cerrarL, onCerrar, atras, atrasL, pie, children, ...p }: { t: string; cerrarL: string; onCerrar: () => void; atras?: () => void; atrasL?: string; pie?: ReactNode; children: ReactNode; [k: `data-${string}`]: string | undefined }) {
  const caja = useRef<HTMLElement>(null), fin = useRef(onCerrar); fin.current = onCerrar;
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null, o = document.body.style.overflow;
    if (!caja.current?.contains(document.activeElement)) caja.current?.focus({ preventScroll: true });
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); fin.current(); return; }
      if (e.key !== "Tab" || !caja.current) return;
      const f = [...caja.current.querySelectorAll<HTMLElement>("a[href],button:not(:disabled),input,select,textarea,[tabindex='0']")].filter((x) => x.offsetParent !== null), a = f[0], z = f.at(-1), yo = document.activeElement;
      if (e.shiftKey && (yo === a || yo === caja.current)) { e.preventDefault(); z?.focus(); } else if (!e.shiftKey && yo === z) { e.preventDefault(); a?.focus(); }
    };
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; if (antes?.isConnected) antes.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div data-lc="" className="lc-velo" onClick={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <section ref={caja} role="dialog" aria-modal="true" aria-label={t} tabIndex={-1} data-escape="propio" className="lc-hoja" {...p}>
        <header className="lc-hj">{atras ? <button type="button" className="lc-red" aria-label={atrasL} onClick={atras}><Ic n="atras" /></button> : <span />}<b>{t}</b><button type="button" className="lc-red" aria-label={cerrarL} onClick={onCerrar}><Ic n="x" /></button></header>
        <div className="lc-hc">{children}</div>{pie ? <footer className="lc-hp">{pie}</footer> : null}
      </section>
    </div>);
}

/* El aviso corto de abajo («Guardado»), que se va solo. */
export function useAvisoCorto() {
  const [t, setT] = useState<string | null>(null), r = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (r.current) clearTimeout(r.current); }, []);
  const avisar = useCallback((x: string) => { if (r.current) clearTimeout(r.current); setT(x); r.current = setTimeout(() => setT(null), 2800); }, []);
  return { avisar, aviso: t ? <div data-lc=""><div role="status" className="lc-avi">{t}</div></div> : null };
}
/* El salto corto del corazón; nada si la persona pidió menos movimiento. */
export const salta = (el: Element | null) => { if (el?.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) el.animate([{ transform: "scale(1)" }, { transform: "scale(1.3)" }, { transform: "scale(1)" }], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" }); };
export { Tesela } from "./Tesela";
/* Sin foto: fondo claro de la marca con la ilustración de su categoría (la pinta el servidor con IconoCliente y llega como `dibujo`) o, si no hay, un trazo. Va dentro de una caja con position:relative. */
export function SinFoto({ dibujo, n = "tienda", s = 46 }: { dibujo?: ReactNode; n?: TrazoLc; s?: number }) {
  const r = useRef<HTMLSpanElement>(null);
  // Va debajo de la foto: si el archivo no carga, la foto se esconde (sin el icono de imagen rota) y queda esto.
  useEffect(() => {
    const c = r.current?.parentElement; if (!c) return;
    const ve = (e: EventTarget | null, si: boolean) => { if (e instanceof HTMLImageElement) e.style.visibility = si ? "" : "hidden"; };
    const mal = (e: Event) => ve(e.target, false), bien = (e: Event) => ve(e.target, true);
    c.querySelectorAll("img").forEach((x) => { if (x.complete && x.currentSrc && !x.naturalWidth) ve(x, false); });
    c.addEventListener("error", mal, true); c.addEventListener("load", bien, true);
    return () => { c.removeEventListener("error", mal, true); c.removeEventListener("load", bien, true); };
  }, []);
  return <span ref={r} className="lc-sinf" aria-hidden="true">{dibujo ?? <Ic n={n} s={s} />}</span>;
}
/* La etiqueta de una oferta sobre la foto: siempre corta y entera (ofertaCorta), nunca con «…». Lo que dice completo va en su aria-label o en el texto oculto. */
export const Etiqueta = ({ t, es, oculto = true }: { t: string; es: boolean; oculto?: boolean }) => { const c = ofertaCorta(t, es); return c === t || !oculto ? <>{c}</> : <><span aria-hidden="true">{c}</span><span className="lc-oculto">{t}</span></>; };
