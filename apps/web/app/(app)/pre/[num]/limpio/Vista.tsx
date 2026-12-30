"use client";
/* 30 dic (MG) · El estado de lo que se pidió con el dibujo aprobado: cómo va en grande, las respuestas para comparar una al lado de la otra y, a la derecha, lo que se mandó. Como Thumbtack
   (comparar respuestas en tarjetas iguales) y Uber (buscando, ya va, nadie pudo). Solo pinta: el estado, los textos y lo que se puede hacer se deciden en Solicitud.tsx y SolicitudAuto.tsx. */
import "@tolatino/ui/limpio-formas";
import "../../../cita/[num]/limpio/cita.css";
import "../../../limpio/pedir.css";
import "./pre.css";
import { useEffect, useRef, type ReactNode } from "react";
import { fotoFondo } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, EstadoLf, FilaLf, PasosLf, type TonoLf } from "@tolatino/ui/limpio-formas";
import { enFrase, mayu } from "@tolatino/ui/limpio-frase";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { PrecioCambio } from "@/lib/urgencia-ronda";
import type { UrgenciaVista } from "@/lib/urgencia-otra";
import { verAviso } from "@/lib/ver-aviso";
import { Aviso911, CambioLimpio, FilasTel, type FilaTel } from "../../../emergencia/limpio/Piezas";
import { UrgenciaBotones, UrgenciaDireccion } from "../../../emergencia/UrgenciaEstado";

export type DibujoEstado = "msj" | "recibo" | "citas" | "tienda" | "oficio";
export type Dibujos = Record<DibujoEstado, ReactNode>;
type Lista = readonly string[] | null | undefined;
/* Una respuesta para comparar: con precio y botón, esperando, o la que ya no sirve (con su porqué). */
export type RespuestaL = { id: string; nombre: string; foto: string | null; d?: string; estado: "si" | "espera" | "no"; dice?: string; elegido?: boolean; bajo?: boolean; precio?: string; por?: string; total?: string; datos?: [string, ReactNode, string?][]; inc?: Lista; chg?: Lista; nota?: string | null; aclara?: string; boton?: { t: string; al: () => void }; preguntar?: () => void };
export type Paso = { label: string; corto?: string; time: string; state: string };
export type Accion = [string, string, () => void];

/* «VEHÍCULO» → «Vehículo»; el VIN y lo que preguntó el negocio se quedan como están. */
const clara = (k: string) => (k !== "VIN" && k === k.toUpperCase() ? enFrase(k).replace(/^([¿¡])(.)/u, (_, a: string, b: string) => a + b.toUpperCase()) : k);
const comas = (x: string) => x.replace(/\s*·\s*/g, ", ");
const TONO: Record<string, TonoLf> = { "var(--tl-action)": "vi", "var(--tl-open-text)": "ok", "var(--tl-pro-ink)": "av", "var(--tl-danger)": "ro" };

const Quien = ({ r }: { r: Pick<RespuestaL, "nombre" | "foto" | "d"> }) => <div className="sl-n"><i style={r.foto ? { backgroundImage: fotoFondo(r.foto, 48) } : undefined}>{r.foto ? null : <Ic n="tienda" s={20} />}</i><span><b>{r.nombre}</b>{r.d ? <small>{r.d}</small> : null}</span></div>;
const Varias = ({ L }: { L: readonly string[] }) => <>{L.map((x) => <span key={x}>{x}</span>)}</>;

function Respuesta({ r, es }: { r: RespuestaL; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  if (r.estado === "espera") return <div className="sl-e"><Quien r={{ ...r, d: r.dice }} /><i className="sl-gira" aria-hidden="true" /></div>;
  if (r.estado === "no") return <div className="sl-e"><Quien r={{ ...r, d: [r.dice, r.nota].filter(Boolean).join(". ") }} /></div>;
  const filas: [string, ReactNode, string?][] = [...(r.datos ?? []), ...(r.inc?.length ? [[E2("Incluye", "Includes"), <Varias key="i" L={r.inc} />, "cot-inc"] as [string, ReactNode, string]] : []), ...(r.chg?.length ? [[E2("Puede cambiarlo", "Can change it"), <Varias key="c" L={r.chg} />, "cot-chg"] as [string, ReactNode, string]] : [])];
  return <article className="sl-t" data-si={r.elegido ? "" : undefined}>{r.elegido ? <EstadoLf tono="ok">{E2("Elegido", "Chosen")}</EstadoLf> : r.bajo ? <EstadoLf tono="vi">{E2("El más bajo", "Lowest")}</EstadoLf> : null}
    <Quien r={r} />{r.precio ? <b className="sl-p">{r.precio}{r.por ? <small data-por-llanta="">{r.por}</small> : null}</b> : null}{r.total ? <p data-total-llantas="">{r.total}</p> : null}{r.aclara ? <p>{r.aclara}</p> : null}{r.nota ? <p>{r.nota}</p> : null}
    {filas.length ? <dl className="sl-dl">{filas.map(([k, v, z]) => <div key={k} data-pieza={z}><dt>{k}</dt><dd>{typeof v === "string" ? comas(v) : v}</dd></div>)}</dl> : null}
    {r.boton ? <div className="sl-dos">{r.preguntar ? <button type="button" className="lc-b2" aria-label={`${E2("Preguntar", "Ask")}, ${r.nombre}`} onClick={r.preguntar}>{E2("Preguntar", "Ask")}</button> : null}<button type="button" className="lc-b1" aria-label={`${r.boton.t}, ${r.nombre}`} onClick={r.boton.al}>{r.boton.t}</button></div> : null}</article>;
}

export function EstadoLimpio(p: {
  es: boolean; pantalla: string; etqEstado: string; etqLista: string; t: string; volver: () => void; dibujo: ReactNode; sup: string; estado: string; color: string; h1: string; d: string; error: string | null; pasos: Paso[];
  em?: { t911: string; urg: UrgenciaVista | null; cita?: { t: string; al: () => void } | null; lista: FilaTel[]; listaT: string } | null;
  respuesta?: { de: string; at: string; nota?: string | null; datos: [string, ReactNode][] } | null; cta?: { l: string; on: () => void } | null;
  tituloLista?: string; extra?: ReactNode; respuestas?: RespuestaL[]; otros?: { id: string; nombre: string; foto: string | null; meta: string }[]; acts: Accion[]; buscar?: (() => void) | null;
  cambio?: PrecioCambio | null; onSi?: () => void; onNo?: () => void; seguro: boolean; onSeguro: (x: boolean) => void; cancelar: () => void; ocupado: boolean; filas: [string, string][]; fotos: string[]; nota: string;
}) {
  const { es, em } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), preg = useRef<HTMLDivElement>(null);
  useEffect(() => { if (p.seguro) preg.current?.scrollIntoView({ block: "center" }); }, [p.seguro]);
  const ahora = p.pasos.findIndex((x) => x.state === "current"), ya = ahora >= 0 ? ahora : p.pasos.filter((x) => x.state === "done").length - 1, hecho = ahora < 0;
  const grandes = p.acts.filter(([i]) => i !== "close" && i !== "bubble"), filas = p.acts.filter(([i]) => i === "close"), pregunta = p.acts.find(([i]) => i === "bubble");
  const varias = (p.respuestas ?? []).filter((r) => r.estado === "si").length > 1;
  return (
    <div data-lc="" data-screen-label={p.pantalla} className="lf-raiz">
      <div className="lf-pag lf-media">
        <BarraLf t={p.t} atrasL={E2("Volver al negocio", "Back to the business")} onAtras={p.volver} />
        <div className="lf-dosc"><div className="lf-izq">
          <div data-screen-label={p.etqEstado} className="sl-cab">{p.dibujo}<div><small>{p.sup}</small><h1>{p.h1}</h1><p>{comas(p.d)}</p><EstadoLf tono={TONO[p.color] ?? ""}>{enFrase(p.estado)}</EstadoLf></div></div>
          <PasosLf l={E2("Cómo va", "Progress")} pasos={p.pasos.map((x) => (x.corto ?? comas(x.label)))} horas={p.pasos.some((x) => x.time) ? p.pasos.map((x) => x.time) : undefined} ya={ya} avance={hecho ? 1 : 0.5} />
          {p.error ? <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} /> : null}
          {em?.urg ? <UrgenciaBotones u={em.urg} es={es} limpio /> : null}
          {em?.cita || (p.cta && !p.respuesta) || (grandes.length && !p.cambio && !p.seguro) ? <div className="sl-hace">
            {em?.cita ? <button type="button" className="lc-gde" onClick={em.cita.al}>{em.cita.t}</button> : null}
            {p.respuesta ? null : p.cta ? <button type="button" className="lc-gde" onClick={p.cta.on}>{comas(p.cta.l)}</button> : null}
            {p.cambio || p.seguro ? null : grandes.map(([, l, al], n) => <button key={l} type="button" className={n || em?.cita ? "lc-b2" : "lc-gde"} disabled={p.ocupado} onClick={al}>{l}</button>)}
          </div> : null}
          {p.cambio ? <div className="lf-caja"><CambioLimpio p={p.cambio} es={es} ocupado={p.ocupado} onSi={() => p.onSi?.()} onNo={() => p.onNo?.()} /></div> : null}
          {em ? <Aviso911 t={em.t911} es={es} /> : null}
          {em?.urg ? <UrgenciaDireccion u={em.urg} es={es} limpio /> : null}
          {em && em.lista.length ? <section data-screen-label="Emergencia · a quién"><h2>{em.listaT}</h2><FilasTel L={em.lista} es={es} /></section> : null}
          {p.respuesta ? <div data-screen-label="Pre-estimado · respuesta" className="lf-caja"><b>{E2(`Respuesta de ${p.respuesta.de}`, `Reply from ${p.respuesta.de}`)}</b>{p.respuesta.at ? <p className="lc-gris">{p.respuesta.at}</p> : null}{p.respuesta.nota ? <p>{p.respuesta.nota}</p> : null}
            <dl className="sl-dl">{p.respuesta.datos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{typeof v === "string" ? comas(v) : v}</dd></div>)}</dl>
            {p.cta ? <div className="sl-hace"><button type="button" className="lc-gde" onClick={p.cta.on}>{comas(p.cta.l)}</button>{pregunta ? <button type="button" className="lc-b2" onClick={pregunta[2]}>{pregunta[1]}</button> : null}</div> : null}</div> : null}
          {p.respuestas?.length ? <section data-screen-label={p.etqLista}>{p.tituloLista ? <h2>{p.tituloLista}</h2> : null}{p.extra}<div className="sl-cmp" data-varias={varias ? "" : undefined}>{p.respuestas.map((r) => <Respuesta key={r.id} r={r} es={es} />)}</div></section> : null}
          {p.otros?.length ? <section><h2>{E2("Lo hacen en tu ciudad", "Businesses in your city that do it")}</h2><div className="lf-gru">{p.otros.map((o) => <FilaLf key={o.id} foto={o.foto} i="tienda" t={o.nombre} d={comas(o.meta)} href={`/n/${o.id}?tab=svc`} />)}</div></section> : null}
          {!p.cambio && p.seguro ? <div ref={preg} data-pieza="cancelar-solicitud" role="group" className="lf-caja"><b>{E2("¿Cancelar esta solicitud?", "Cancel this request?")}</b><p className="lc-gris">{E2("Los negocios dejan de verla y lo que contestaron ya no se puede usar.", "Businesses stop seeing it and their replies can no longer be used.")}</p>
            <div className="sl-hace"><button type="button" className="lc-gde" disabled={p.ocupado} onClick={() => p.onSeguro(false)}>{E2("No, dejarla abierta", "No, keep it open")}</button><button type="button" className="lc-b2" disabled={p.ocupado} onClick={p.cancelar}>{E2("Sí, cancelarla", "Yes, cancel it")}</button></div></div> : null}
          <div className="lf-gru sl-filas">{!p.respuesta && pregunta ? <FilaLf i="msj" t={pregunta[1]} onClick={pregunta[2]} /> : null}
            {p.buscar ? <FilaLf i="tienda" t={E2("Buscar otro negocio", "Find another business")} onClick={p.buscar} /> : null}
            <FilaLf i="ayu" t={E2("Ayuda", "Help")} href="/ayuda" />
            {!p.seguro && !p.cambio ? filas.map(([, l, al]) => <FilaLf key={l} i="x" t={l} d={E2("Es gratis", "It is free")} onClick={al} off={p.ocupado} />) : null}</div>
        </div>
        <aside className="lf-lado"><h2>{E2("Lo que mandaste", "What you sent")}</h2>{p.fotos.length ? <div className="sl-ft">{p.fotos.map((u) => <span key={u} style={{ backgroundImage: fotoFondo(u, 84) }} />)}</div> : null}
          <dl className="sl-dl">{p.filas.map(([k, v], i) => <div key={k + i}><dt>{clara(k)}</dt><dd>{mayu(comas(v))}</dd></div>)}</dl><p className="lf-leg">{p.nota}</p></aside></div>
      </div>
    </div>
  );
}
