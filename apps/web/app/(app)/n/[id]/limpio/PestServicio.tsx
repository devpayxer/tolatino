"use client";
/* 30 dic (MG) · La pieza común de los servicios por categoría en la página nueva: la pestaña (chips de sección, filas «Escoger», avisos), lo tuyo (vehículo, casa, seguro, fecha), las tarjetas
   que contestan la pregunta de cada tipo y la hoja del servicio. Solo pinta: qué se dice, qué cuesta y a dónde lleva lo decide cada categoría con su gancho de siempre. */
import "./servicio.css";
import { Foto } from "@tolatino/ui";
import { Hoja, Ic, type TrazoLc } from "@tolatino/ui/limpio-cliente";
import { useState, type ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { alMes, Cara, enFrase, FilaServicio } from "./Comun";

/* Los nombres de icono que traen las notas de hoy, dichos con los trazos del estilo nuevo. */
const TRAZO: Record<string, TrazoLc> = { shield: "escu", verified: "escu", law: "escu", emergency: "ale", warning: "ale", ban: "x", language: "msj", bubble: "msj", chat: "msj", wifi: "msj", dollar: "tarj", card: "tarj", calendar: "cal", dateFree: "cal", clock: "hora",
  check: "ok", info: "ayu", truck: "moto", users: "gente", drink: "bolsa", bag: "bolsa", phone: "tel", pin: "pin", image: "img", search: "lupa", car: "carro", home: "casa", insurance: "escu", lock: "cand", globe: "flecha" };
export const trazo = (n: string): TrazoLc => TRAZO[n] ?? "ayu";

export const Aviso = ({ ic, t, tono, ...p }: { ic: string; t: ReactNode; tono?: "rojo" | "aviso"; [k: `data-${string}`]: string | undefined }) =>
  <div className="lcs-nota" data-tono={tono} {...p}><Ic n={trazo(ic)} s={20} /><span>{t}</span></div>;

/* Lo tuyo (el vehículo, la casa, el seguro, la fecha): una tarjeta que se toca para cambiarla. */
export function Tuyo({ pantalla, ic, k, t, s, estado, accion, al }: { pantalla?: string; ic: string; k: string; t: string; s?: string; estado?: { t: string; tono: "ok" | "mal" | "ojo" } | null; accion: string; al: () => void }) {
  return <button type="button" className="lcn-datos lcs-tuyo" data-screen-label={pantalla} onClick={al}><Cara nombre={k} ic={trazo(ic)} />
    <span><small>{k}</small><b>{t}</b>{s ? <small>{s}</small> : null}{estado ? <span className="lcs-est" data-tono={estado.tono}><Ic n={estado.tono === "ok" ? "ok" : "ale"} s={16} />{estado.t}</span> : null}</span><span className="lc-lnk">{accion}</span></button>;
}
/* La respuesta a la pregunta de cada tipo («¿Piden papeles?», «¿Hay cupo?»). */
export const Caja = ({ t, v, s, oscuro, pantalla, children }: { t?: string; v?: ReactNode; s?: ReactNode; oscuro?: boolean; pantalla?: string; children?: ReactNode }) =>
  <div className="lcs-caja" data-oscuro={oscuro ? "" : undefined} data-screen-label={pantalla}>{t ? <h3>{t}</h3> : null}{v ? <b>{v}</b> : null}{s ? <p>{s}</p> : null}{children}</div>;
export const Puntos = ({ L, ok = true }: { L: string[]; ok?: boolean }) => <ul>{L.map((t) => <li key={t}>{ok ? <Ic n="ok" s={18} /> : null}<span>{t}</span></li>)}</ul>;
export const Renglon = ({ a, b }: { a: ReactNode; b?: ReactNode }) => <div className="lcs-fil"><span>{a}</span>{b != null ? <b>{b}</b> : null}</div>;

export type FilaD = { id: string; nombre: string; meta?: string; desc?: string; precio?: string; foto?: string | null; cta?: string; al?: () => void; ver?: () => void; extra?: ReactNode };
export type SecD = { title: string; items: FilaD[] };
export function FilaS({ x }: { x: FilaD }) {
  const meta = x.meta ? enFrase(x.meta) : "";
  /* Sin descripción ni nada aparte, es la fila común. La descripción se recorta a 3 renglones; lo de abajo (donativo, depósito, cupo), nunca. */
  if (!x.desc && !x.extra && !(x.al && x.ver)) return <FilaServicio nombre={x.nombre} meta={meta} precio={x.precio} foto={x.foto} escoger={x.cta} al={x.al} />;
  const dentro = <><span><b>{x.nombre}</b>{x.desc ? <small className="lcs-desc">{x.desc}</small> : null}{meta ? <small>{meta}</small> : null}{x.precio ? <em>{alMes(x.precio)}</em> : null}{x.extra}</span>{x.foto ? <span className="lcs-mini" aria-hidden="true"><Foto src={x.foto} alt="" ancho={96} /></span> : null}</>;
  /* Dos toques distintos (abrir la hoja, o «Cómo llegar»/«Llamar» directo): la fila se parte en dos botones. */
  if (x.al && x.ver) return <div className="lcn-sv lcs-doble" data-servicio=""><button type="button" onClick={x.ver}>{dentro}</button><button type="button" className="lc-b2" onClick={x.al}>{x.cta}</button></div>;
  const boton = x.al && x.cta ? <span className="lc-b2">{x.cta}</span> : null;
  return x.al ? <button type="button" className="lcn-sv" data-servicio="" onClick={x.al}>{dentro}{boton}</button> : <div className="lcn-sv" data-servicio="">{dentro}</div>;
}

export function PestServicio({ pantalla, es, arriba, notas = [], secs, vacio, despues }: { pantalla: string; es: boolean; arriba?: ReactNode; notas?: [string, string][]; secs: SecD[]; vacio?: string; despues?: ReactNode }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [g, setG] = useState("");
  const urg = notas.filter((n) => n[0] === "emergency"), resto = notas.filter((n) => n[0] !== "emergency");
  return (
    <div className="lcs-pest" data-screen-label={pantalla}>
      {urg.map(([ic, t]) => <Aviso key={t} ic={ic} t={t} tono="rojo" />)}
      {arriba}
      {secs.length > 1 ? <div className="lcn-chips" role="group" aria-label={E2("Tipo de servicio", "Kind of service")}>{["", ...secs.map((x) => x.title)].map((t, i) => <button key={`${i}|${t}`} type="button" className="lcn-chip" aria-pressed={g === t} onClick={() => setG(t)}>{t ? enFrase(t) : E2("Todos", "All")}</button>)}</div> : null}
      {secs.length ? <div>{secs.filter((x) => !g || x.title === g).map((x, i) => <section key={`${i}|${x.title}`} className="lcn-g">{secs.length > 1 ? <h3>{enFrase(x.title)}</h3> : null}<div className="lcn-pls">{x.items.map((y) => <FilaS key={y.id} x={y} />)}</div></section>)}</div>
        : vacio ? <p className="lc-gris">{vacio}</p> : null}
      {resto.map(([ic, t]) => <Aviso key={t} ic={ic} t={t} />)}
      {despues}
    </div>
  );
}

/* La hoja del servicio: la foto, lo propio de cada categoría y, abajo, cuánto es y el botón. */
export type Pie = { k?: string; v?: string; cta: string; al: () => void; ic?: string; off?: boolean; rojo?: boolean; falta?: string };
export function HojaSvc({ es, pantalla, t, foto, fotos, cerrar, pie, children }: { es: boolean; pantalla: string; t: string; foto?: string | null; fotos?: string[]; cerrar: () => void; pie?: Pie | null; children: ReactNode }) {
  return (
    <Hoja t={t} cerrarL={dosIdiomas(es, "Cerrar", "Close")} onCerrar={cerrar} data-screen-label={pantalla}
      pie={pie ? <div className="lcs-pief">{pie.falta ? <span className="lcs-falta" data-te-falta="">{pie.falta.replace(/ · /g, ", ")}</span> : null}<div className="lcs-pie">{pie.v ? <span>{pie.k ? <small>{pie.k}</small> : null}<b>{alMes(pie.v)}</b></span> : null}
        <button type="button" className="lc-gde" data-rojo={pie.rojo ? "" : undefined} disabled={pie.off} onClick={pie.al}>{pie.ic ? <Ic n={trazo(pie.ic)} s={20} /> : null}{pie.cta}</button></div></div> : undefined}>
      {foto ? <span className="lcs-foto" aria-hidden="true"><Foto src={foto} alt="" ancho={560} /></span> : null}
      {fotos && fotos.length ? <div className="lcs-minis" aria-hidden="true">{fotos.map((u) => <Foto key={u} src={u} alt="" ancho={88} />)}</div> : null}
      <div className="lcs-cuerpo">{children}</div>
    </Hoja>
  );
}
export const Precio = ({ v, s, children }: { v: ReactNode; s?: ReactNode; children?: ReactNode }) => <div className="lcs-precio"><b>{typeof v === "string" ? alMes(v) : v}</b>{s ? <span>{s}</span> : null}{children}</div>;

/* Elegir uno (o marcar varios): filas con su botón redondo o su casilla. */
export type Op = { id: string; t: string; s?: string; d?: string; on: boolean; al: () => void };
export function Elegir({ t, s, nombre, varios, L, extra }: { t: string; s?: ReactNode; nombre: string; varios?: boolean; L: Op[]; extra?: ReactNode }) {
  return <div className="lcs-g" role={varios ? "group" : "radiogroup"} aria-label={t}><h3>{t}</h3>{s ? <small>{s}</small> : null}
    {L.map((o) => <label key={o.id} className="lcn-opc"><input type={varios ? "checkbox" : "radio"} name={nombre} checked={o.on} onChange={o.al} onClick={varios ? undefined : () => { if (o.on) o.al(); }} /><span><b>{o.t}</b>{o.s ? <small>{o.s}</small> : null}</span>{o.d ? <b>{alMes(o.d)}</b> : null}</label>)}{extra}</div>;
}
/* Píldoras para escoger un dato (la casa, el seguro, la fecha). */
export const Pildoras = ({ t, L, ayuda }: { t: string; L: { l: string; on: boolean; al: () => void }[]; ayuda?: ReactNode }) =>
  <div className="lcs-campo" role="group" aria-label={t}><b>{t}</b><div className="lcs-envuelve">{L.map((x) => <button key={x.l} type="button" className="lcn-chip" aria-pressed={x.on} onClick={x.al}>{x.l}</button>)}</div>{ayuda ? <small>{ayuda}</small> : null}</div>;
