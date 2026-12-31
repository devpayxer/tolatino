"use client";
/* 30 dic (MG) · Lo que va debajo de «Hoy» en el Resumen de Salud, Profesionales, Fiestas y Transporte: los datos y «Cómo funciona».
   Los textos salen de cada categoría (saDatos, prDatos, fiDatos, viDatos): los mismos de la vista de siempre. */
import { recoger } from "@tolatino/ui/limpio-cliente";
import { enFrase } from "./Comun";

export type Extra = { facts: [string, string, string][]; pasos: string[] };
export type QueHace = "ir" | "llamar" | "cita" | "ver" | null;
const bien = (t: string, es: boolean) => recoger(t, es).replace(/ · /g, ", ");

/* `hoy`: lo que ya dice la tarjeta de arriba, para no repetirlo palabra por palabra. */
export function ExtraServ({ d, hoy, es, como, titulo, arriba, pie }: { d: Extra; hoy: { k: string; v: string }[]; es: boolean; como: string; titulo?: string; arriba?: { t: string; d: string } | null; pie?: string }) {
  const L = d.facts.map(([, k, v]) => ({ k: enFrase(k), v: bien(v, es) })).filter((x) => x.v && !hoy.some((y) => y.k === x.k && y.v === x.v));
  return <>
    {arriba ? <div className="lcn-ext" data-screen-label="Resumen · cuánto es en total"><h2 className="lcn-t">{arriba.t}</h2><p>{arriba.d}</p></div> : null}
    {L.length ? <dl className="lcn-dts" data-screen-label="Resumen · datos" aria-label={titulo}>{L.map((x, i) => <div key={`${x.k}${i}`}><dt>{x.k}</dt><dd>{x.v}</dd></div>)}</dl> : null}
    {d.pasos.length ? <div className="lcn-ext" data-screen-label="Resumen · cómo funciona"><h2 className="lcn-t">{como}</h2><ol className="lcn-como">{d.pasos.map((x) => <li key={x}><span>{x}</span></li>)}</ol></div> : null}
    {pie ? <p className="lc-gris lcn-leg">{pie}</p> : null}
  </>;
}
