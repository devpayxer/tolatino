"use client";
/* 30 dic (MG) · Lo común de los anuncios de carros y casas: la tarjeta con foto grande, el riel del Resumen, el anuncio abierto (fotos, precio, tres datos, cajas de cuentas) y los servicios. */
import "./venta.css";
import { Foto } from "@tolatino/ui";
import { Hoja, Ic } from "@tolatino/ui/limpio-cliente";
import { useState, type ReactNode } from "react";
import { compartir } from "@/lib/nativo/compartir";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { Item } from "../Kit4i";
import { Bloque, enFrase } from "./Comun";

export type Anun = { id: string; foto: string | null; marca?: string; precio: string; al?: string; t: string; l: string[]; ojo?: string };
export const Tarjeta = ({ a, abrir }: { a: Anun; abrir?: () => void }) => { const x = <><span className="lct-af">{a.foto ? <Foto src={a.foto} alt="" ancho={420} /> : <Ic n="img" s={40} />}{a.marca ? <em>{a.marca}</em> : null}</span><span className="lct-ap">{a.precio}{a.al ? <small> {a.al}</small> : null}</span><b>{a.t}</b>{a.l.filter(Boolean).map((z) => <small key={z}>{z}</small>)}{a.ojo ? <span className="lcn-err" style={{ display: "block" }}>{a.ojo}</span> : null}</>;
  return <article className="lct-anu" data-anun={a.id}>{abrir ? <button type="button" onClick={abrir}>{x}</button> : x}</article>; };
export const Riel = ({ l, abrir }: { l: Anun[]; abrir: (id: string) => void }) => <div className="lct-rie">{l.map((a) => <button key={a.id} type="button" onClick={() => abrir(a.id)}><span className="lct-af">{a.foto ? <Foto src={a.foto} alt="" ancho={172} /> : <Ic n="img" s={34} />}{a.marca ? <em>{a.marca}</em> : null}</span><b>{a.t}</b><small>{a.precio}{a.al ? ` ${a.al}` : ""}</small>{a.ojo ? <small className="lc-cer">{a.ojo}</small> : null}</button>)}</div>;
export const Servs = ({ l, abrir, puede, es }: { l: Item[]; abrir: (id: string) => void; puede: boolean; es: boolean }) => <>{l.map((x) => { const y = <><span><b>{x.name}</b>{x.desc ? <small>{x.desc}</small> : null}<em>{x.price}</em></span></>; return puede && x.btn ? <button key={x.id} type="button" className="lcn-sv" aria-label={`${x.name}: ${x.btn}`} onClick={() => abrir(x.id)}>{y}<span className="lc-b2">{dosIdiomas(es, "Escoger", "Choose")}</span></button> : <div key={x.id} className="lcn-sv">{y}</div>; })}</>;
export const Kv = ({ l }: { l: ([string, string] | [string, string, boolean] | null | false)[] }) => <>{l.map((x) => (x && x[1] ? <div key={x[0]} className="lct-kv" data-t={x[2] ? "" : undefined}><span>{x[0]}</span><b>{x[1]}</b></div> : null))}</>;
export const Oks = ({ l }: { l: string[] }) => <ul className="lct-ok">{l.map((x) => <li key={x}><Ic n="ok" s={18} />{x}</li>)}</ul>;
export const Pregunta = ({ k, v, s }: { k: string; v: string; s: string }) => <Bloque t={enFrase(k)}><p><b>{v}.</b> {s}</p></Bloque>;
/* El anuncio abierto: en el teléfono, a pantalla completa con la foto arriba; en la computadora, una hoja ancha. */
export function Abierto({ t, fotos, precio, al, sub, tres, es, cerrar, comparte, pie, children, etiqueta }: { t: string; fotos: string[]; precio: string; al?: string; sub?: string; tres?: [string, string][]; es: boolean; cerrar: () => void; comparte?: string; pie: { t: string; s: string; cta: string; al: () => void }; children: ReactNode; etiqueta: string }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), [i, setI] = useState(0), [ya, setYa] = useState(false), n = Math.min(fotos.length, 12);
  return <Hoja t={t} cerrarL={E2("Cerrar", "Close")} onCerrar={cerrar} atras={cerrar} atrasL={E2("Volver", "Back")} data-anuncio="" data-screen-label={etiqueta} pie={<div className="lct-pie"><span style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block", fontSize: 18, fontWeight: 800 }}>{pie.t}</b><small>{pie.s}</small></span><button type="button" className="lc-b1" onClick={pie.al}>{pie.cta}</button></div>}>
    <div className="lct-fg"><div tabIndex={n > 1 ? 0 : undefined} role={n > 1 ? "group" : undefined} aria-label={n > 1 ? E2(`${n} fotos`, `${n} photos`) : undefined} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>{fotos.slice(0, 12).map((x, j) => <Foto key={x + j} src={x} alt={j ? "" : t} ancho={760} urgente={!j} />)}</div>
      {comparte ? <button type="button" className="lc-red" aria-label={ya ? E2("Enlace copiado", "Link copied") : E2("Compartir", "Share")} onClick={() => void compartir({ titulo: t, url: `${location.origin}${comparte}` }).then((r) => { if (r === "copiado") { setYa(true); setTimeout(() => setYa(false), 2400); } })}><Ic n={ya ? "ok" : "comp"} /></button> : null}{n > 1 ? <em>{i + 1} {E2("de", "of")} {n}</em> : null}</div>
    <h1>{t}</h1><div className="lct-pz"><span>{precio}</span>{al ? <small>{al}</small> : null}</div>{sub ? <p className="lc-gris">{sub}</p> : null}
    {tres?.length ? <div className="lct-tres">{tres.map(([k, v]) => <div key={k}><b>{v}</b><small>{k}</small></div>)}</div> : null}
    {children}</Hoja>;
}
/* De quién es el anuncio: tocarlo vuelve a su página, que está debajo. */
export const Quien = ({ foto, nombre, s, al }: { foto: string | null; nombre: string; s: string; al: () => void }) => <button type="button" className="lct-quien" onClick={al}><span>{foto ? <Foto src={foto} alt="" ancho={52} /> : <Ic n="tienda" />}</span><span><b>{nombre}</b><small>{s}</small></span><Ic n="sig" s={20} /></button>;
export const Caja = ({ t, children, ...p }: { t: string; children: ReactNode; [k: `data-${string}`]: string | undefined }) => <section {...p}><h2>{t}</h2><div className="lct-caj">{children}</div></section>;
