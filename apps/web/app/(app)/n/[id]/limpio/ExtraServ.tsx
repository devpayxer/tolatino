"use client";
/* 31 dic (MG, MJ) · Lo común de Salud, Profesionales, Fiestas y Transporte en la página nueva: las piezas de lo primero del Resumen y el pie de su pestaña (los datos, «Cómo funciona» y los avisos).
   Los textos del pie salen de cada categoría (saDatos, prDatos, fiDatos, viDatos): los mismos de la vista de siempre. */
import "./propio-b.css";
import { Ic, recoger } from "@tolatino/ui/limpio-cliente";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { enFrase } from "./Comun";

export type Extra = { facts: [string, string, string][]; pasos: string[] };
export type QueHace = "ir" | "llamar" | "cita" | "ver" | null;
const bien = (t: string, es: boolean) => recoger(t, es).replace(/ · /g, ", ").replace("Booking es una solicitud", "La cita es una solicitud");
const punto = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
/* La descripción y lo que hay que saber antes de abrir, como frases: «Salón 6 horas. Hasta 150 invitados». */
export const juntar = (...L: string[]) => { const x = L.map((t) => t.trim()).filter(Boolean); return x.map((t, i) => (i < x.length - 1 ? punto(t) : t)).join(" "); };
/* «3 HORAS · MONTAJE INCLUIDO» → «3 horas, montaje incluido». */
export const enLinea = (t: string) => enFrase(t).replace(/ · /g, ", ");
/* Lo que sigue al precio va en minúscula: «$35 por persona». */
export const trasPrecio = (t: string) => enLinea(t).replace(/^\p{Lu}/u, (c) => c.toLowerCase());

export const Kaj = ({ t, x, pantalla, children }: { t?: string; x?: string; pantalla?: string; children: ReactNode }) => <section data-screen-label={pantalla}>{t ? <h2 className="lcn-t">{t}</h2> : null}{x ? <p className="lc-gris lcs-sb">{x}</p> : null}{children}</section>;
export const Lista = ({ L, no }: { L: string[]; no?: boolean }) => <ul className="lcs-amen" data-no={no ? "" : undefined}>{L.map((x) => <li key={x}><Ic n={no ? "x" : "ok"} s={18} /><span>{x}</span></li>)}</ul>;
export const Pil = ({ ok, children }: { ok?: boolean; children: ReactNode }) => <span className="lcs-pil" data-ok={ok ? "" : undefined}>{children}</span>;
export const Incluye = ({ t, L, no }: { t: string; L: string[]; no?: boolean }) => (L.length ? <div className="lcs-inc" data-screen-label={no ? undefined : "Servicio · incluye"}><h3>{t}</h3><Lista L={L} no={no} /></div> : null);
export const Kv = ({ L, total, pantalla }: { L: [string, string][]; total?: [string, string]; pantalla?: string }) => <div className="lcs-kv" data-screen-label={pantalla}>{L.map(([k, v]) => <div key={k} className="lcs-fil"><span>{k}</span><b>{v}</b></div>)}{total ? <div className="lcs-fil" data-t=""><span>{total[0]}</span><b>{total[1]}</b></div> : null}</div>;

/* El pie de la pestaña: la nota del modelo y, debajo, lo que se pregunta antes de pedir. */
export function PieServ({ es, leg, notas = [], d }: { es: boolean; leg?: string; notas?: string[]; d?: Extra }) {
  const L = (d?.facts ?? []).map(([, k, v]) => ({ k: enFrase(k), v: bien(v, es) })).filter((x) => x.v), P = [leg ?? "", ...notas].filter(Boolean).map((t) => bien(t, es));
  return <div className="lcs-pieb">
    {P.map((t) => <p key={t} className="lc-gris lcs-leg">{t}</p>)}
    {L.length ? <dl className="lcn-dts" data-screen-label="Servicios · datos">{L.map((x, i) => <div key={`${x.k}${i}`}><dt>{x.k}</dt><dd>{x.v}</dd></div>)}</dl> : null}
    {d?.pasos.length ? <div className="lcn-ext" data-screen-label="Servicios · cómo funciona"><h2 className="lcn-t">{dosIdiomas(es, "Cómo funciona", "How it works")}</h2><ol className="lcn-como">{d.pasos.map((x) => <li key={x}><span>{x}</span></li>)}</ol></div> : null}
  </div>;
}
