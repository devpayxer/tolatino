"use client";
/* 30 dic (MF) · Más piezas comunes del dibujo aprobado (las usa quien las necesite: Comunidad, Eventos, boletos…). Traen su hoja, mas.css, y solo se bajan con las pantallas nuevas. */
import "./cliente.css";
import "./mas.css";
import type { ComponentType, ReactNode } from "react";
import { Ic, type TrazoLc } from "./Cliente";

/* Una etiqueta corta: gris, «vi» (morada), «ok» (verde), «av» (ámbar), «ro» (roja). */
export const Pildora = ({ c, children }: { c?: "vi" | "ok" | "av" | "ro"; children: ReactNode }) => <span className={`lc-pil${c ? ` lc-${c}` : ""}`}>{children}</span>;

/* Un interruptor con su texto. Con `fijo` no se toca y dice por qué. */
export function Interruptor({ t, d, si, al, fijo, off }: { t: string; d?: string; si: boolean; al?: () => void; fijo?: string; off?: boolean }) {
  return <button type="button" className="lc-fsw" role="switch" aria-checked={si} aria-label={t} disabled={!!fijo || off} onClick={al}><span>{t}{d ? <small>{d}</small> : null}</span>{fijo ? <Pildora>{fijo}</Pildora> : <i className={`lc-sw${si ? " lc-si" : ""}`} />}</button>;
}

/* El enlace de la app (las pantallas pasan el suyo): lo que solo lleva a otra pantalla abre aunque la app todavía no haya arrancado. */
type EnlaceMas = ComponentType<{ href: string; className?: string; onClick?: () => void; "aria-label"?: string; children?: ReactNode }>;

/* Un vacío: el dibujo, qué pasa y qué hacer. */
export function Vacio({ icono, t, d, b, al, href, Enlace, chico, ...p }: { icono?: ReactNode; t: string; d?: ReactNode; b?: string; al?: () => void; href?: string; Enlace?: EnlaceMas; chico?: boolean; [k: `data-${string}`]: string | undefined }) {
  return <div className={`lc-nada${chico === false ? "" : " lc-chi"}`} {...p}>{icono ? <span className="lc-nai" aria-hidden="true">{icono}</span> : null}<h2>{t}</h2>{d ? <p>{d}</p> : null}{b && href && Enlace ? <Enlace href={href} className="lc-gde">{b}</Enlace> : b && al ? <button type="button" className="lc-gde" onClick={al}>{b}</button> : null}</div>;
}

/* Un grupo con su título y, si hay más, «Ver». */
export function Grupo({ t, ver, al, id, children, ...p }: { t?: string; ver?: string; al?: () => void; id?: string; children: ReactNode; [k: `data-${string}`]: string | undefined }) {
  return <section className="lc-grc" id={id} {...p}>{t ? <div className="lc-st"><h2>{t}</h2>{ver && al ? <button type="button" className="lc-lnk" aria-label={`${ver}: ${t}`} onClick={al}>{ver}</button> : null}</div> : null}{children}</section>;
}

/* Un renglón que se toca: icono (o lo que venga en `cara`), título, detalle y a la derecha una flecha u otra cosa. Con `href` es un enlace. */
export function Renglon({ ic, cara, t, d, der, al, href, Enlace, k, peligro, off, ...p }: { ic?: TrazoLc; cara?: ReactNode; t: ReactNode; d?: ReactNode; der?: ReactNode; al?: () => void; href?: string; Enlace?: EnlaceMas; k?: string; peligro?: boolean; off?: boolean; [k: `data-${string}`]: string | undefined; "aria-label"?: string }) {
  const c = `lc-fcon${k ? ` ${k}` : ""}${peligro ? " lc-peli2" : ""}`, x = <>{cara ?? (ic ? <span className="lc-cir"><Ic n={ic} /></span> : null)}<span className="lc-fct"><b>{t}</b>{d ? <small>{d}</small> : null}</span>{der !== undefined ? der : al || href ? <Ic n="sig" s={20} /> : null}</>;
  if (href && Enlace) return <Enlace className={c} href={href} onClick={al} {...p}>{x}</Enlace>;
  if (href) return <a className={c} href={href} onClick={al} {...p}>{x}</a>;
  return al ? <button type="button" className={c} disabled={off} onClick={al} {...p}>{x}</button> : <div className={c} {...p}>{x}</div>;
}

/* La barra de arriba de una pantalla de dentro: volver, el título y, si hace falta, algo a la derecha. */
export function BarraAtras({ t, volver, al, h1 = true, children }: { t: string; volver: string; al: () => void; h1?: boolean; children?: ReactNode }) {
  return <div className="lc-ata"><button type="button" className="lc-red" aria-label={volver} onClick={al}><Ic n="atras" /></button>{h1 ? <h1>{t}</h1> : <b className="lc-atb">{t}</b>}{children}</div>;
}

/* Quitar uno y agregar otro. */
export function Cantidad({ q, min = 0, max = 99, on, menos, mas, l }: { q: number; min?: number; max?: number; on: (n: number) => void; menos: string; mas: string; l?: string }) {
  return <div className="lc-cant" role="group" aria-label={l}><button type="button" aria-label={menos} disabled={q <= min} onClick={() => on(q - 1)}><Ic n="menos" s={18} /></button><b aria-live="polite">{q}</b><button type="button" aria-label={mas} disabled={q >= max} onClick={() => on(q + 1)}><Ic n="mas" s={18} /></button></div>;
}
