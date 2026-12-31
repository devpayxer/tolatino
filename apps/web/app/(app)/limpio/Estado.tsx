"use client";
/* 30 dic (MG) · Las piezas de una pantalla de estado: la cabeza con su dibujo, la lista de datos y la pregunta antes de cancelar. Las usan lo que se pidió, el empleo, el viaje y el plan. Solo pinta. */
import "@tolatino/ui/limpio-formas";
import "./estado.css";
import { useEffect, useRef, type ReactNode } from "react";
import { EstadoLf, type TonoLf } from "@tolatino/ui/limpio-formas";
import { enFrase } from "@tolatino/ui/limpio-frase";

export const comas = (x: string) => x.replace(/\s*·\s*/g, ", ");
/* «TE VAN A LLAMAR» → «Te van a llamar»: el rótulo en mayúsculas de hoy, en frase. */
export const claveL = (k: string) => enFrase(k).replace(/ A(?= |$)/g, " a");
const TONO: Record<string, TonoLf> = { "var(--tl-action)": "vi", "var(--tl-open-text)": "ok", "var(--tl-pro-ink)": "av", "var(--tl-danger)": "ro" };
/* El color que ya decide la pantalla de hoy, en el tono de la pastilla. */
export const tonoDe = (color: string): TonoLf => TONO[color] ?? "";
export const CabEstado = ({ dibujo, sup, h1, d, estado, color, etq }: { dibujo: ReactNode; sup: string; h1: string; d: string; estado?: string; color?: string; etq?: string }) => <div data-screen-label={etq} className="sl-cab">{dibujo}<div><small>{sup}</small><h2>{h1}</h2><p>{comas(d)}</p>{estado ? <EstadoLf tono={tonoDe(color ?? "")}>{claveL(estado)}</EstadoLf> : null}</div></div>;
export const DatosL = ({ L }: { L: [string, ReactNode, string?][] }) => <dl className="sl-dl">{L.map(([k, v, z], i) => <div key={k + i} data-pieza={z}><dt>{k}</dt><dd>{typeof v === "string" ? comas(v) : v}</dd></div>)}</dl>;
/* La pregunta antes de cancelar, dentro de la página: al abrirse queda a la vista. Primero lo que no rompe nada. */
export function SeguroL({ pieza, t, d, no, si, ocupado, alNo, alSi, children }: { pieza?: string; t: string; d: string; no: string; si: string; ocupado: boolean; alNo: () => void; alSi: () => void; children?: ReactNode }) {
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => { r.current?.scrollIntoView({ block: "center" }); }, []);
  return <div ref={r} data-pieza={pieza} role="group" aria-label={t} className="lf-caja"><b>{t}</b><p className="lc-gris">{d}</p>{children}<div className="sl-hace"><button type="button" className="lc-gde" disabled={ocupado} onClick={alNo}>{no}</button><button type="button" className="lc-b2" disabled={ocupado} onClick={alSi}>{si}</button></div></div>;
}
