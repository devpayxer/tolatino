"use client";
/* 30 dic (MG), 31 dic (MJ) · El marco de pedir un precio, igual para la casa, el taller, el traslado y la flota: lo tuyo a la izquierda, «Es gratis» con los pasos a la derecha y un solo botón, que
   dice lo primero que falta. Como Thumbtack (una pregunta detrás de otra y a quién se lo mandas) y uShip (la misma solicitud a varios). Solo pinta. */
import "@tolatino/ui/limpio-formas";
import "../n/[id]/limpio/flujo.css";
import "./pedir.css";
import { useId, type ReactNode } from "react";
import { Estrella, Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, BarraLf, CampoLf, Ico, OpcionLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import type { AskServicio } from "@/lib/catalogo-sub";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import type { YaAbierta } from "./pedir-comun";

export const OpcL = ({ es }: { es: boolean }) => <em className="pd-op">{dosIdiomas(es, "si quieres", "optional")}</em>;
export const ComoL = ({ L }: { L: string[] }) => <ol className="pd-como">{L.map((t, i) => <li key={t}><i aria-hidden="true">{i + 1}</i><span>{t}</span></li>)}</ol>;
export const SiNoL = ({ es, t, v, al, opc }: { es: boolean; t: string; v: boolean | null; al: (x: boolean) => void; opc?: boolean }) => <div className="pd-sn" role="group" aria-label={t}><b>{t}{opc ? <> <OpcL es={es} /></> : null}</b><div className="lf-pils"><PildoraLf on={v === true} onClick={() => al(true)}>{dosIdiomas(es, "Sí", "Yes")}</PildoraLf><PildoraLf on={v === false} onClick={() => al(false)}>No</PildoraLf></div></div>;
export const PilsPd = ({ l, ops }: { l: string; ops: { k: string; t: string; on: boolean; al: () => void }[] }) => <div className="lf-pils pd-pils" role="group" aria-label={l}>{ops.map((x) => <PildoraLf key={x.k} on={x.on} onClick={x.al}>{x.t}</PildoraLf>)}</div>;
/* Un campo opcional: su nombre en negrita y «si quieres» en gris, como en el modelo. */
export const CampoOpc = ({ es, l, ...p }: { es: boolean; l: string; value: string; onChange: (x: string) => void; placeholder?: string; area?: boolean; ayuda?: string }) => { const { area, onChange, ...x } = p, c = { ...x, l, oculta: true };
  return <div className="pd-opc"><p aria-hidden="true"><b>{l}</b> <OpcL es={es} /></p>{area ? <CampoLf area rows={2} {...c} onChange={(e) => onChange(e.target.value)} /> : <CampoLf {...c} onChange={(e) => onChange(e.target.value)} />}</div>; };
/* Lo que pide ese servicio y su aviso: el seguro y hasta 3 preguntas, todo opcional. */
export function PreguntasPd({ es, pide, resp, setResp, seguro, setSeguro }: { es: boolean; pide: AskServicio | null; resp: string[]; setResp: (r: string[]) => void; seguro: boolean | null; setSeguro: (x: boolean | null) => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), L = pide?.preguntas.slice(0, 3) ?? [];
  if (!pide) return null;
  return <>{pide.ask.seguro ? <><SiNoL es={es} t={E2("¿Lo paga un seguro?", "Is insurance paying?")} v={seguro} al={(x) => setSeguro(seguro === x ? null : x)} />{seguro ? <p className="pd-no">{E2("El negocio confirma con tu aseguradora; aquí no se promete cobertura.", "The business confirms with your insurer; no coverage is promised here.")}</p> : null}</> : null}
    {L.map((q, i) => <CampoOpc key={i} es={es} l={es ? q.es : q.en || q.es} value={resp[i] ?? ""} onChange={(x) => setResp(L.map((_, j) => (j === i ? x.slice(0, 200) : resp[j] ?? "")))} />)}
    {pide.aviso ? <AvisoLf t={es ? pide.aviso.es : pide.aviso.en || pide.aviso.es} /> : null}</>;
}
export const YaL = ({ es, ya, t, i = "reci" }: { es: boolean; ya: YaAbierta; t?: string; i?: "reci" | "rayo" }) => (ya ? <a className="pd-mia" href={`/pre/${ya.numero}`}><Ico n={i} /><span><b>{t ?? dosIdiomas(es, "Ya tienes una abierta", "You already have one open")}</b><small>{es ? ya.svc.es : ya.svc.en || ya.svc.es}</small></span><Ic n="sig" s={20} /></a> : null);
export type QuienPd = { id: string; nombre: string; foto?: string | null; est?: number | null; millas?: number | null; d: string; on: boolean; off: boolean; al: () => void };
/* «★ 4.8, a 0.6 mi. Visita $25»: solo con lo que se sabe. */
export const DeQuien = ({ es, est, millas, d }: { es: boolean; est?: number | null; millas?: number | null; d?: string }) => { const mi = millas != null ? dosIdiomas(es, `a ${millas} mi`, `${millas} mi`) : ""; return <>{est ? <><Estrella s={14} /> {est.toFixed(1)}{mi ? ", " : ""}</> : null}{est ? mi : mi.charAt(0).toUpperCase() + mi.slice(1)}{d ? `${est || mi ? ". " : ""}${d}` : ""}</>; };
export const QuienesL = ({ es, l, L }: { es: boolean; l: string; L: QuienPd[] }) => { const id = useId(); return <div role="group" aria-label={l} className="pd-quien" id={id}>{L.map((c) => <OpcionLf key={c.id} tipo="checkbox" on={c.on} off={c.off} onCambio={() => { if (!c.off) c.al(); }} foto={c.foto ?? undefined} t={c.nombre} d={<DeQuien es={es} est={c.est} millas={c.millas} d={c.d} />} />)}</div>; };

export function MarcoPedir({ es, pantalla, etqBarra, t, volver, children, gratis, como, nota, leg, falta, error, boton, ocupado, off, enviar, capas }: { es: boolean; pantalla: string; etqBarra: string; t: string; volver: () => void; children: ReactNode;
  gratis: { t: string; d: string }; como: string[]; leg?: string; nota?: string; falta: string | null; error: string | null; boton: string; ocupado: boolean; off?: boolean; enviar: () => void; capas?: ReactNode }) {
  const pie = <button type="button" className="lc-gde" data-falta={falta ? "" : undefined} disabled={!!falta || ocupado || off} onClick={enviar}>{ocupado ? dosIdiomas(es, "Enviando", "Sending") : falta || boton}</button>;
  return (
    <div data-lc="" data-screen-label={pantalla} className="lf-raiz pd-raiz">
      <div className="lf-pag lf-media">
        <BarraLf t={t} atrasL={dosIdiomas(es, "Volver", "Back")} onAtras={volver} />
        <div className="lf-dosc">
          <div className="lf-izq">
            {children}
            {error ? <AvisoLf tono="ro" alerta data-pieza="error-envio" caja={verAviso} t={error} /> : null}
          </div>
          <aside className="lf-lado"><h2>{gratis.t}</h2><p className="lc-gris">{gratis.d}</p><ComoL L={como} />{leg ? <p className="lf-leg">{leg}</p> : null}{nota ? <p className="lf-leg">{nota}</p> : null}<div className="lf-solo-c">{pie}</div></aside>
        </div>
      </div>
      <div data-screen-label={etqBarra} className="lf-barra">{pie}</div>
      {capas}
    </div>
  );
}
