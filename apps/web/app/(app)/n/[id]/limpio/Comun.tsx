"use client";
/* 30 dic (LV, MG) · Lo que comparten las pestañas de la página nueva del negocio: el rótulo con «Ver…», la fila de un servicio, la cara de alguien, la nota con sus barras, la barra de abajo
   y la tarjeta de la derecha. Solo pinta: qué dice y a dónde lleva lo decide cada pestaña con lo que manda el servidor. */
import { Foto } from "@tolatino/ui";
import { enFrase as frase, Estrella, Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import type { ReactNode } from "react";
import { iniciales } from "@/lib/iniciales";

/* Como enFrase, y además baja las palabras de una letra en medio («LISTO A LA HORA» → «Listo a la hora»). */
export const enFrase = (x: string | null | undefined): string => frase(x).replace(/(?<=(?:\p{Ll}|[AP]M)[,.]? )[AEOUY](?= [\p{Ll}\d])/gu, (c) => c.toLowerCase());

/* «$150/mes» se lee «$150 al mes». */
export const alMes = (x: string): string => x.replace(/\s?\/\s?mes\b/g, " al mes").replace(/\s?\/\s?mo\b/g, " a month");

export type Dato = { k: string; v: string };
export const Bloque = ({ t, ver, alVer, children, ...p }: { t?: string; ver?: string; alVer?: () => void; children: ReactNode; [k: `data-${string}`]: string | undefined }) =>
  <section className="lcn-blq" {...p}>{t ? <div className="lc-st"><h2>{t}</h2>{ver && alVer ? <button type="button" className="lc-lnk" aria-label={`${ver}: ${t}`} onClick={alVer}>{ver}</button> : null}</div> : null}{children}</section>;

export const Cara = ({ foto, nombre, ic }: { foto?: string | null; nombre: string; ic?: TrazoLc }) => <span className="lcn-cir" aria-hidden="true">{foto ? <Foto src={foto} alt="" ancho={84} /> : ic ? <Ic n={ic} /> : iniciales(nombre)}</span>;

export const Estrellas = ({ n, s = 15 }: { n: number; s?: number }) => <span className="lcn-es5" aria-hidden="true">{[1, 2, 3, 4, 5].map((i) => <span key={i} data-no={i > n ? "" : undefined} style={i > n ? { filter: "grayscale(1)", opacity: 0.28 } : undefined}><Estrella s={s} /></span>)}</span>;

/* Un servicio: qué es, cuánto dura y cuánto cuesta; «Escoger» abre lo suyo. */
export function FilaServicio({ nombre, meta, precio, escoger, al, foto }: { nombre: string; meta?: string; precio?: string; escoger?: string; al?: () => void; foto?: string | null }) {
  const x = <><span><b>{nombre}</b>{meta ? <small>{meta}</small> : null}{precio ? <em>{alMes(precio)}</em> : null}</span>{foto ? <span className="lcn-cir" aria-hidden="true" style={{ borderRadius: 14, width: 64, height: 64 }}><Foto src={foto} alt="" ancho={64} /></span> : null}{al && escoger ? <span className="lc-b2">{escoger}</span> : null}</>;
  return al ? <button type="button" className="lcn-sv" data-servicio="" onClick={al}>{x}</button> : <div className="lcn-sv" data-servicio="">{x}</div>;
}

export type BarraD = { t: string; s?: string; cta: string; al: () => void; ic?: TrazoLc; /* con algo escogido: un solo botón ancho con el total */ total?: string };
/* La barra de abajo del teléfono: un dato y un botón. */
export const BarraAbajo = ({ d }: { d: BarraD }) => d.total ? <div className="lcn-barra" data-screen-label="Ficha · barra"><button type="button" className="lc-gde lcn-gb" onClick={d.al}><span>{d.cta}</span><span>{d.total}</span></button></div> : <div className="lcn-barra" data-screen-label="Ficha · barra"><span><b>{d.t}</b>{d.s ? <small>{d.s}</small> : null}</span><button type="button" className="lc-b1" onClick={d.al}>{d.ic ? <Ic n={d.ic} s={20} /> : null}{d.cta}</button></div>;

/* La tarjeta de la derecha en la computadora. */
export const Lado = ({ t, estado, abierto, datos = [], nota, cta, al, otra, children }: { t: string; estado?: string; abierto?: boolean; datos?: Dato[]; nota?: string; cta?: string; al?: () => void; otra?: { t: string; al: () => void }; children?: ReactNode }) =>
  <div className="lcn-caja" data-screen-label="Ficha · columna"><h2>{t}</h2>{estado ? <p className={abierto ? "lc-abi" : "lc-cer"}>{estado}</p> : null}{nota ? <p className="lc-gris">{nota}</p> : null}
    {datos.length ? <dl>{datos.map((x) => <div key={x.k}><dt>{x.k}</dt><dd>{x.v}</dd></div>)}</dl> : null}{children}{cta && al ? <button type="button" className="lc-gde" onClick={al}>{cta}</button> : null}{otra ? <button type="button" className="lc-b2" onClick={otra.al}>{otra.t}</button> : null}</div>;

/* La columna de la derecha cuando todavía no hay nada escogido. */
export const LadoVacio = ({ dib, t, s }: { dib?: ReactNode; t: string; s: string }) => <div className="lcn-caja lcn-vac" data-screen-label="Ficha · columna">{dib}<b>{t}</b><p className="lc-gris">{s}</p></div>;

/* La nota grande con lo que importa, en barras. */
export const Notas = ({ nota, n, l, datos }: { nota: number; n: number; l: string; datos: Dato[] }) => <div className="lcn-notas" data-notas={n}><div><b>{nota.toFixed(1)}</b><Estrellas n={Math.round(nota)} /><small>{l}</small></div>
  {datos.length ? <dl>{datos.map((x) => { const p = x.v.endsWith("%") ? parseFloat(x.v) : (parseFloat(x.v) || 0) * 20; return <div key={x.k}><dt>{x.k}</dt><dd>{x.v}</dd><u><i style={{ width: `${Math.min(100, Math.max(0, p))}%` }} /></u></div>; })}</dl> : null}</div>;
