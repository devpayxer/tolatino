"use client";
/* 30 dic (MG) · La fila de hoy de un restaurante con el diseño nuevo: cuántos son, tu lugar y «Voy». Como Yelp Waitlist y OpenTable. Todo sale de useFila. */
import { volverA } from "@/lib/volver-atras";
import { AvisoLf, CantidadLf } from "@tolatino/ui/limpio-formas";
import { Flujo } from "../limpio/Flujo";
import "../limpio/pedir-a.css";
import { useFila, type PropsFila } from "./Fila";

export function FilaL(q: PropsFila) {
  const v = useFila(q), { f, id, es, E2, m, p, P, T } = v, puede = !m && f.recibe, call = m?.st === "called";
  const c = <>{v.fin ? <div role="status"><AvisoLf tono="av" t={v.fin} /></div> : null}
    <div className="lcf-lugar" data-mio={m ? "" : undefined} aria-live="polite"><small>{m ? E2("Tu lugar", "Your place") : E2("Ahora", "Now")}</small><b>{T[0]}</b><p>{T[1]}</p>{m ? <p>{P(m.p)}</p> : null}</div>
    {puede ? <div className="lcpa-cu"><span><b>{E2("¿Cuántos son?", "How many?")}</b><small>{E2(`Hasta ${f.max}. Para más, llama al restaurante.`, `Up to ${f.max}. For more, call the restaurant.`)}</small></span><CantidadLf q={p} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={() => v.setP(Math.max(1, p - 1))} onMas={() => v.setP(Math.min(f.max, p + 1))} offMenos={p <= 1} offMas={p >= f.max} /></div> : null}
    {m ? (v.sale ? <AvisoLf tono="av" t={E2("¿Salir de la fila? Pierdes tu lugar.", "Leave the list? You lose your place.")}><button type="button" className="lc-b2" disabled={v.ocupado} onClick={() => v.contestar("salir")}>{E2("Sí, salir", "Yes, leave")}</button><button type="button" className="lc-b2" onClick={() => v.setSale(false)}>{E2("Quedarme", "Stay")}</button></AvisoLf>
      : <p className="lcf-salir"><button type="button" className="lc-b2" disabled={v.ocupado} onClick={() => v.setSale(true)}>{E2("Salir de la fila", "Leave the list")}</button></p>) : null}</>;
  const b = puede ? { v: "$0", cta: E2("Anotarme", "Join"), al: v.anotar, off: v.ocupado } : call && m ? { cta: E2("Voy", "On my way"), al: () => v.contestar("voy"), off: v.ocupado } : null;
  return <Flujo es={es} pantalla="APP-NEG-FILA" etiqueta="APP-NEG-FILA" titulo={E2("Fila de hoy", "Today's list")} sub={v.n} volver={() => volverA(v.router, `/n/${id}`)} izq={c} barra={b} error={v.error || null} />;
}
