"use client";
/* 30 dic (MG) · La fila de hoy de un restaurante con el diseño nuevo: cuántos son, tu lugar y «Voy». Como Yelp Waitlist y OpenTable. Todo sale de useFila. */
import { AvisoLf } from "@tolatino/ui/limpio-formas";
import { Flujo, Tramo } from "../limpio/Flujo";
import { filaAnotar, filaContestar } from "../acciones-fila";
import { useFila, type PropsFila } from "./Fila";

export function FilaL(q: PropsFila) {
  const v = useFila(q), { f, id, es, E2, m, p, P, T } = v, puede = !m && f.recibe, call = m?.st === "called";
  const c = <>{v.fin ? <div role="status"><AvisoLf tono="av" t={v.fin} /></div> : null}
    <div className="lcf-lugar" data-mio={m ? "" : undefined} aria-live="polite"><small>{m ? E2("Tu lugar", "Your place") : E2("Ahora", "Now")}</small><b>{T[0]}</b><p>{T[1]}</p>{m ? <p>{P(m.p)}</p> : null}</div>
    {puede ? <Tramo t={E2("¿Cuántos son?", "How many?")}><div className="lf-pils" role="group" aria-label={E2("¿Cuántos son?", "How many?")}>{Array.from({ length: f.max }, (_, k) => k + 1).map((k) => <button key={k} type="button" className="lcf-num" aria-pressed={p === k} onClick={() => v.setP(k)}>{String(k)}</button>)}</div><p className="lf-leg">{E2(`Para más de ${f.max}, llama al restaurante.`, `For more than ${f.max}, call the restaurant.`)}</p></Tramo> : null}
    {m ? (v.sale ? <AvisoLf tono="av" t={E2("¿Salir de la fila? Pierdes tu lugar.", "Leave the list? You lose your place.")}><button type="button" className="lc-b2" disabled={v.ocupado} onClick={() => void v.hacer(() => filaContestar(m.id, "salir"))}>{E2("Sí, salir", "Yes, leave")}</button><button type="button" className="lc-b2" onClick={() => v.setSale(false)}>{E2("Quedarme", "Stay")}</button></AvisoLf>
      : <p className="lcf-salir"><button type="button" className="lc-b2" disabled={v.ocupado} onClick={() => v.setSale(true)}>{E2("Salir de la fila", "Leave the list")}</button></p>) : null}</>;
  const b = puede ? { v: P(p), cta: E2("Anotarme", "Join"), al: () => void v.hacer(() => filaAnotar(id, p)), off: v.ocupado } : call && m ? { cta: E2("Voy", "On my way"), al: () => void v.hacer(() => filaContestar(m.id, "voy")), off: v.ocupado } : null;
  return <Flujo es={es} pantalla="APP-NEG-FILA" etiqueta="APP-NEG-FILA" titulo={E2("Fila de hoy", "Today's list")} sub={v.n} volver={() => v.router.push(`/n/${id}`)} pasos={[{ t: "", c }]} izq={c} barra={b} error={v.error || null} />;
}
