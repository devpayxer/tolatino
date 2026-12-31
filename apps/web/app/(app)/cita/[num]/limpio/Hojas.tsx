"use client";
/* Las hojas de Tu cita con el dibujo aprobado: cancelar, «¿Nadie llegó?», voy tarde y los caminos de la visita de un plan. Los textos (qué se cobra, qué se devuelve) los escribe
   Estado.tsx; aquí solo se pintan y cada botón hace lo mismo que hoy. */
import { Foto } from "@tolatino/ui";
import { Hoja, SinFoto } from "@tolatino/ui/limpio-cliente";
import { Kv } from "@tolatino/ui/limpio-formas";
import type { ReactNode } from "react";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { verAviso } from "@/lib/ver-aviso";

export type BotonHoja = { t: string; on: () => void; off?: boolean };
/* `texto` en una caja; `pie` en dos (el de volver y el principal); `lista`, cuando hay más de dos caminos; `tres`, los minutos. */
export function HojaCita({ label, t, cerrarL, onCerrar, pieza, aviso, x, cuenta, texto, pie, lista, tres, children }: { label: string; t: string; cerrarL: string; onCerrar: () => void; pieza?: string; aviso?: string | null; x?: string; cuenta?: [string, string]; texto?: string; pie?: [BotonHoja, BotonHoja]; lista?: BotonHoja[]; tres?: BotonHoja[]; children?: ReactNode }) {
  return (
    <Hoja t={t} cerrarL={cerrarL} onCerrar={onCerrar} data-screen-label={label}
      pie={pie ? <div className="ci-pie"><button type="button" className="lc-b2" disabled={pie[0].off} onClick={pie[0].on}>{pie[0].t}</button><button type="button" className="lc-gde ci-gde" disabled={pie[1].off} onClick={pie[1].on}>{pie[1].t}</button></div> : undefined}>
      <div data-pieza={pieza}>
        {aviso ? <p role="alert" ref={verAviso} className="lf-err">{aviso}</p> : null}
        {x ? <p className="ci-x">{x}</p> : null}
        {cuenta ? <div className="lf-caja"><Kv k={cuenta[0]} v={cuenta[1]} /></div> : null}
        {texto ? cuenta ? <p className="lf-leg">{texto}</p> : <p className="ci-x">{texto}</p> : null}
        {tres ? <div className="lf-props ci-mas">{tres.map((b) => <button key={b.t} type="button" disabled={b.off} onClick={b.on}>{b.t}</button>)}</div> : null}
        {lista ? <div className="ci-deci">{lista.map((b, i) => <button key={b.t} type="button" className={i === 0 ? "lc-gde ci-gde" : "lc-b2 ci-sec"} disabled={b.off} onClick={b.on}>{b.t}</button>)}</div> : null}
        {children}
      </div>
    </Hoja>);
}

/* El recibo de una cita terminada: qué se hizo, el total y cómo se pagó. */
export function HojaRecibo({ es, cerrarL, onCerrar, foto, negocio, cuando, num, lineas, total, pago, ayuda }: { es: boolean; cerrarL: string; onCerrar: () => void; foto: string | null; negocio: string; cuando: string; num: string; lineas: [string, string][]; total: string; pago: ReactNode; ayuda: () => void }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return (
    <Hoja t={E2("Recibo", "Receipt")} cerrarL={cerrarL} onCerrar={onCerrar} data-screen-label="Cita · recibo">
      <div className="ci-rec"><span className="ci-foto"><SinFoto s={34} />{foto ? <Foto src={foto} alt="" ancho={84} /> : null}</span><h2>{negocio}</h2><p>{cuando}</p><p>{num}</p></div>
      <div className="lf-caja">{lineas.map(([k, v], i) => <Kv key={i} k={k} v={v} />)}<Kv total k="Total" v={total} /></div>
      <h3>{E2("Cómo se pagó", "How it was paid")}</h3><div className="lf-caja">{pago}</div>
      <p className="lf-leg">{E2("Lo que se pagó en el local lo anotó el negocio. ¿Algo no cuadra? ", "What was paid in person was recorded by the business. Something wrong? ")}<button type="button" className="lc-lnk" onClick={ayuda}>{E2("Pedir ayuda", "Ask for help")}</button></p>
    </Hoja>);
}
