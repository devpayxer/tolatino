"use client";
/* 30 dic (MF) · Lo que comparten recuperar, pasar y recibir un negocio en la app nueva: el negocio arriba, las casillas del código, los pasos, la pregunta de sí o no y la lista de puntos. Solo pintan. */
import "@tolatino/ui/limpio-traspaso.css";
import { fotoFondo } from "@tolatino/ui";
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import type { ReactNode } from "react";
import { verAviso } from "@/lib/ver-aviso";

export const FotoN = ({ src, chica }: { src: string | null; chica?: boolean }) => <span className="lc-tr-fo" data-chica={chica ? "" : undefined} aria-hidden="true" style={src ? { backgroundImage: fotoFondo(src, 76) } : undefined}>{src ? null : <Ic n="tienda" s={chica ? 22 : 32} />}</span>;
export const NegocioN = ({ foto = null, t, d }: { foto?: string | null; t: ReactNode; d?: ReactNode }) => <div className="lc-tr-neg"><FotoN src={foto} /><div><h2>{t}</h2>{d ? <p className="lc-gris">{d}</p> : null}</div></div>;

/* Un solo campo, invisible, sobre seis casillas: se escribe, se pega y lo llena el teléfono como en cualquier campo. */
export function Casillas({ l, ph, v, on }: { l: string; ph: string; v: string; on: (v: string) => void }) {
  return <label className="lc-tr-cdg"><input value={v} onChange={(e) => on(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder={ph} aria-label={l} />{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} aria-hidden="true" className={i === Math.min(v.length, 5) ? "lc-aq" : undefined}>{v[i] ?? ""}</i>)}</label>;
}
export const ErrorN = ({ children }: { children: ReactNode }) => <p role="alert" ref={verAviso} className="lc-err">{children}</p>;

export type PasoN = { t: string; d?: string; e?: "ya" | "aq" | "mal" };
export const Pasos = ({ l }: { l: PasoN[] }) => <ol className="lc-tr-pas">{l.map((p) => <li key={p.t} className={p.e ? `lc-${p.e}` : undefined} aria-current={p.e === "aq" ? "step" : undefined}><i aria-hidden="true">{p.e === "ya" ? <Ic n="ok" s={15} /> : p.e === "mal" ? <Ic n="x" s={14} /> : null}</i><span><b>{p.t}</b>{p.d ? <small>{p.d}</small> : null}</span></li>)}</ol>;
export const Puntos = ({ l }: { l: string[] }) => <ul className="lc-tr-pun">{l.map((x) => <li key={x}><Ic n="ok" s={20} />{x}</li>)}</ul>;

/* Antes de algo que no se deshace: decir qué pasa y dejar volver. */
export function Pregunta({ t, d, si, no, cerrarL, alSi, cerrar }: { t: string; d: string; si: string; no: string; cerrarL: string; alSi: () => void; cerrar: () => void }) {
  return <Hoja t={t} cerrarL={cerrarL} onCerrar={cerrar} pie={<><button type="button" className="lc-b2" onClick={cerrar}>{no}</button><button type="button" className="lc-gde" onClick={() => { cerrar(); alSi(); }}>{si}</button></>}><p className="lc-tr-hoja">{d}</p></Hoja>;
}
