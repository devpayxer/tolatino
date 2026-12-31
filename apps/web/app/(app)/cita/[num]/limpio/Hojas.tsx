"use client";
/* Las hojas de Tu cita con el dibujo aprobado: cancelar, «¿Nadie llegó?», voy tarde y los caminos de la visita de un plan. Los textos (qué se cobra, qué se devuelve) los escribe
   Estado.tsx; aquí solo se pintan y cada botón hace lo mismo que hoy. */
import { Hoja } from "@tolatino/ui/limpio-cliente";
import type { ReactNode } from "react";
import { verAviso } from "@/lib/ver-aviso";

export type BotonHoja = { t: string; on: () => void; off?: boolean };
/* `texto` en una caja; `pie` en dos (el de volver y el principal); `lista`, cuando hay más de dos caminos; `tres`, los minutos. */
export function HojaCita({ label, t, cerrarL, onCerrar, pieza, aviso, texto, pie, lista, tres, children }: { label: string; t: string; cerrarL: string; onCerrar: () => void; pieza?: string; aviso?: string | null; texto?: string; pie?: [BotonHoja, BotonHoja]; lista?: BotonHoja[]; tres?: BotonHoja[]; children?: ReactNode }) {
  return (
    <Hoja t={t} cerrarL={cerrarL} onCerrar={onCerrar} data-screen-label={label}
      pie={pie ? <div className="ci-pie"><button type="button" className="lc-b2" disabled={pie[0].off} onClick={pie[0].on}>{pie[0].t}</button><button type="button" className="lc-gde ci-gde" disabled={pie[1].off} onClick={pie[1].on}>{pie[1].t}</button></div> : undefined}>
      <div data-pieza={pieza}>
        {aviso ? <p role="alert" ref={verAviso} className="lf-err">{aviso}</p> : null}
        {texto ? <div className="lf-caja ci-caja"><p>{texto}</p></div> : null}
        {tres ? <div className="lf-props ci-mas">{tres.map((b) => <button key={b.t} type="button" disabled={b.off} onClick={b.on}>{b.t}</button>)}</div> : null}
        {lista ? <div className="ci-deci">{lista.map((b, i) => <button key={b.t} type="button" className={i === 0 ? "lc-gde ci-gde" : "lc-b2 ci-sec"} disabled={b.off} onClick={b.on}>{b.t}</button>)}</div> : null}
        {children}
      </div>
    </Hoja>);
}
