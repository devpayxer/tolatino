"use client";
/* 30 dic (MG) · La visita sin cargo (el negocio vuelve por el mismo trabajo) con el diseño nuevo (cliente.limpio). Como Thumbtack (garantía dicha antes de reservar) y Housecall Pro (la franja).
   Solo pinta: useVisitaGarantia. */
import { AvisoLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { Flujo, ResumenL, Tramo } from "../limpio/Flujo";
import { HablarL, HoraL, sigL, useEtiqueta } from "../limpio/Pide";
import { horaL } from "./CambiarHora";
import { useVisitaGarantia, type PropsVisitaGarantia } from "./VisitaGarantia";
import { AccesoL } from "./VisitaL";

export function VisitaGarantiaL(p: PropsVisitaGarantia) {
  const v = useVisitaGarantia(p), { neg, g, es, E2, nm, G, alto } = v, et = useEtiqueta("Visita sin cargo");
  const no = alto ? <AvisoLf tono="av" data-pieza="garantia-no" t={nm(alto)} d={g ? E2("Lo que te aceptaron sigue en pie. Escríbele al negocio o pide que To’Latino lo revise: te contestamos en 48 h.", "What they agreed to still stands. Message the business or ask To’Latino to review it: we reply within 48 h.") : undefined}>
    <HablarL es={es} tel={neg.telefono} mensaje={() => v.router.push(`/cuenta/mensajes/${neg.id}${g ? `?op=${encodeURIComponent(g.de)}` : ""}`)} />{g ? <button type="button" className="lc-b1" disabled={v.ocupado} onClick={() => void v.revisar()}>{E2("Pedir revisión a To’Latino", "Ask To’Latino to review")}</button> : null}</AvisoLf> : null;
  const izq = no ?? <><AvisoLf tono="ok" t={E2("Visita sin cargo", "Free visit")} d={E2(`${neg.nombre} aceptó volver por tu cita ${g?.de ?? ""}. Es por el mismo trabajo: no pagas nada ni dejas tarjeta.`, `${neg.nombre} agreed to come back for your booking ${g?.de ?? ""}. It is for the same job: you pay nothing and leave no card.`)} />
    <HoraL es={es} dias={(G?.dias ?? []).map((d) => ({ id: `d${d.i}`, dow: d.i === 0 ? E2("HOY", "TODAY") : v.DOW[d.dow]!, num: d.num, off: d.off }))} sel={`d${v.i}`} onDia={(n) => { v.setI(n); v.setH(null); }} espera={!G} ocupada={v.cargando} slots={v.slots} hora={v.hSel != null ? v.cuando(v.hSel) : null} onHora={v.setH} dos={v.franja} titulo={v.franja ? E2("Llega entre", "Arrives between") : E2("Hora", "Time")} vacio={v.vacioL} sig={G?.sig ? { t: sigL(es, horaL(G.sig.m)), al: () => { v.setI(G.sig!.i); v.setH(null); } } : null} />
    {g && !g.auto ? <Tramo t={E2("¿Vas a estar en casa?", "Will you be home?")}><AccesoL es={es} acceso={v.acceso} setAcceso={v.setAcceso} nota={v.accNota} setNota={v.setAccNota} />{g.inq ? <SwitchLf t={E2("Tengo el permiso de mi landlord", "I have my landlord’s permission")} on={v.landlord} onCambio={() => v.setLandlord(!v.landlord)} /> : null}</Tramo> : null}</>;
  const res = g ? <Tramo data-pieza="garantia-cubre" t={E2("Lo que cubre", "What it covers")} d={neg.nombre}><ResumenL filas={v.filas} /><p className="lf-leg">{E2("¿Necesitas algo más? Resérvalo en otra cita: eso sí se paga.", "Need something else? Book it separately: that one is paid.")}</p></Tramo> : null;
  const barra = alto ? null : { cta: v.ocupado ? E2("Enviando…", "Sending…") : E2("Reservar sin cargo", "Book at no charge"), al: () => void v.enviar(), off: !v.listo, falta: v.falta || null };
  return <Flujo es={es} pantalla="APP-NEG-VISITA-SIN-CARGO" etiqueta={et} barraEtiqueta="Visita sin cargo · barra" titulo={v.T} sub={`${neg.nombre}${g ? `, ${nm(g.svc)}` : ""}`} volver={v.volver} error={v.error} pasos={[{ t: v.T, c: <>{izq}{res}</> }]} izq={izq} lado={res} barra={barra} capas={v.llave.hoja} />;
}
