"use client";
/* 30 dic (MG) · Tu viaje, tu caja o tu mudanza con el estilo nuevo: cómo va en grande, lo que hay que decidir justo debajo, y a la derecha tus datos y tu dinero. Como FlixBus (la salida y qué
   hacer si cambia) y uShip (el precio cerrado para aceptar). Solo pinta: los textos, los montos y las reglas salen de ViajeEstado.tsx. */
import type { ReactNode } from "react";
import { fotoFondo } from "@tolatino/ui";
import { AvisoLf, BarraLf, DiceLf, FilaLf, Kv, PasosLf, type TrazoLf } from "@tolatino/ui/limpio-formas";
import { enFrase, mayu } from "@tolatino/ui/limpio-frase";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";
import "../../../pre/[num]/limpio/pre.css";
import { SeguroHoja } from "../../../pre/[num]/limpio/Vista";
import { CabEstado, claveL, comas, DatosL } from "../../../limpio/Estado";

type Boton = { t: string; al: () => void; off?: boolean };
/* Algo que decidir: la pregunta y sus botones. etq = el nombre de hoy de ese bloque. */
export type DecideV = { etq: string; t: string; d?: (string | null | undefined)[]; tarjeta?: { t: string; hay: boolean; dice: string; abrir: () => void } | null; botones: Boton[] };
export type AccionV = { i: TrazoLf; t: string; d?: string; al: () => void };
export const DecideL = ({ x, ocupado }: { x: DecideV; ocupado: boolean }) => <div data-screen-label={x.etq} className="lf-caja"><b>{comas(x.t)}</b>{x.d?.map((t) => (t ? <p key={t} className="lc-gris">{comas(t)}</p> : null))}
  {x.tarjeta ? <div className="lf-gru"><FilaLf i="tarj" t={x.tarjeta.t.replace(" ·· ", " ")} onClick={x.tarjeta.abrir} der={<DiceLf>{x.tarjeta.dice}</DiceLf>} /></div> : null}
  {x.botones.length ? <div className="sl-hace">{x.botones.map((b, n) => <button key={b.t} type="button" className={n ? "lc-b2" : "lc-gde"} disabled={ocupado || b.off} onClick={b.al}>{b.t}</button>)}</div> : null}</div>;

export function ViajeLimpio(p: { es: boolean; t: string; numero: string; negocio: string; volver: () => void; dibujo: ReactNode; franja: ReactNode; flash: string | null; aviso: string | null; error: string | null; sup: string; estado: string; color: string; h1: string; d: string; pasos: { label: string; time: string; state: string }[];
  decide: DecideV[]; grande: Boton | null; acciones: AccionV[]; cancelar: { t: string; d: string; no: string; si: string; abre: string; abierto: boolean; onAbre: (x: boolean) => void; al: () => void } | null; filas: [string, string][]; fotos: string[]; dinero: { v: string | null /* sin precio todavía, ningún monto */; est: string; tarjeta: string | null; incluye: string | null }; ocupado: boolean; hojas: ReactNode }) {
  const { es } = p, E2 = (a: string, b: string) => dosIdiomas(es, a, b), ahora = p.pasos.findIndex((x) => x.state === "current"), cx = p.cancelar;
  return (
    <div data-lc="" data-screen-label="APP-NEG-TRANS-ESTADO" className="lf-raiz"><div className="lf-pag lf-media">
      <BarraLf t={`${p.t} ${p.numero}`} atrasL={E2("Volver al negocio", "Back to the business")} onAtras={p.volver} />
      <div className="lf-dosc"><div className="lf-izq">
        {p.franja}{p.flash ? <AvisoLf tono="ok" t={p.flash} /> : p.aviso ? <AvisoLf tono="ok" t={p.aviso} /> : null}{p.error ? <AvisoLf tono="ro" alerta caja={verAviso} t={p.error} /> : null}
        <CabEstado etq="Viaje · estado" dibujo={p.dibujo} sup={p.sup} h1={mayu(comas(p.h1))} d={p.d} estado={p.estado} color={p.color} />
        {p.pasos.length ? <PasosLf l={E2("Cómo va", "Progress")} pasos={p.pasos.map((x) => x.label)} horas={p.pasos.map((x) => x.time)} ya={ahora < 0 ? p.pasos.length - 1 : ahora} avance={ahora < 0 ? 1 : 0.5} /> : null}
        {p.decide.map((x) => <DecideL key={x.etq} x={x} ocupado={p.ocupado} />)}
        {p.grande ? <div className="sl-hace"><button type="button" className="lc-gde" onClick={p.grande.al}>{p.grande.t}</button></div> : null}
        {cx?.abierto ? <SeguroHoja es={es} pieza="cancelar-viaje" t={cx.t} d={cx.d} no={cx.no} si={cx.si} ocupado={p.ocupado} alNo={() => cx.onAbre(false)} alSi={cx.al} /> : null}
        <div className="lf-gru sl-filas">{p.acciones.map((a) => <FilaLf key={a.t} i={a.i} t={a.t} d={a.d} onClick={a.al} />)}{cx && !cx.abierto ? <FilaLf i="x" t={cx.abre} onClick={() => cx.onAbre(true)} /> : null}</div>
      </div>
      <aside className="lf-lado"><section data-screen-label="Viaje · tu viaje"><h2>{p.t}</h2><DatosL L={p.filas.map(([k, v]) => [claveL(k), mayu(comas(v))])} /></section>
        {p.fotos.length ? <div data-screen-label="Mudanza · fotos" className="sl-ft">{p.fotos.map((u) => <span key={u} style={{ backgroundImage: fotoFondo(u, 84) }} />)}</div> : null}
        {p.dinero.v || p.dinero.est || p.dinero.incluye ? <section data-screen-label="Viaje · tu dinero"><h2>{E2("Tu dinero", "Your money")}</h2>{p.dinero.v ? <Kv k={E2("Precio cerrado", "Fixed price")} v={p.dinero.v} /> : null}{p.dinero.est ? <p className="lc-gris">{[enFrase(p.dinero.est), p.dinero.tarjeta].filter(Boolean).join(", ")}</p> : null}{p.dinero.incluye ? <p className="lf-leg">{comas(p.dinero.incluye)}</p> : null}</section> : null}</aside></div>
    </div>{p.hojas}</div>
  );
}
