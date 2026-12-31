"use client";
/* 30 dic (MG) · Cambiar la hora de una visita o consulta con el diseño nuevo (cliente.limpio). Como Housecall Pro: la hora de ahora sigue tuya hasta que confirmen la otra. Solo pinta: useCambiarHora. */
import { AvisoLf } from "@tolatino/ui/limpio-formas";
import { Flujo, PlazoL, QueEs, TotalL } from "../limpio/Flujo";
import { enFrase } from "../limpio/Comun";
import { corto, HablarL, HoraL, sigL, useEtiqueta } from "../limpio/Pide";
import { horaL, useCambiarHora, type PropsCambiarHora } from "./CambiarHora";

export function CambiarHoraL(p: PropsCambiarHora) {
  const v = useCambiarHora(p), { c, es, E2, nm, neg, G, alto } = v, et = useEtiqueta("Cambiar la hora");
  const no = alto ? <AvisoLf tono="av" data-pieza="no-cambia" t={nm(alto)}><HablarL es={es} tel={neg.telefono} mensaje={() => v.router.push(`/cuenta/mensajes/${neg.id}?op=${encodeURIComponent(c.numero)}`)} /></AvisoLf> : null;
  const que = <QueEs t={nm(c.svc)} neg={neg.nombre} ic="cal" />;
  const izq = no ? <>{que}{no}</> : <>{que}<AvisoLf tono="vi" t={v.avisoT.replace(/ · /g, ", ")} d={v.avisoD} />
    <HoraL es={es} dias={(G?.dias ?? []).map((d) => ({ id: `d${d.i}`, dow: d.i === 0 ? E2("Hoy", "Today") : v.DOW[d.dow]!, num: d.num, off: d.off }))} sel={`d${v.i}`} onDia={(n) => { v.setI(n); v.setH(null); }} espera={!G} ocupada={v.cargando} slots={v.slots} hora={v.hSel != null ? v.cuando(v.hSel) : null} onHora={v.setH} dos={v.franja} titulo={v.franja ? E2("Llega entre", "Arrives between") : E2("¿A qué hora?", "What time?")} vacio={v.vacioL} sig={G?.sig ? { t: sigL(es, horaL(G.sig.m)), al: () => { v.setI(G.sig!.i); v.setH(null); } } : null} /></>;
  const res = <TotalL t={E2("Resumen", "Summary")} filas={v.filas.slice(1).map(([k, x]) => [enFrase(k), x === "—" ? E2("Falta la hora", "Time missing") : x.replace(/ · /g, ", ")])} leg={v.igualL} />;
  const barra = alto ? null : { cta: v.ocupado ? E2("Enviando…", "Sending…") : v.enviarL, al: () => void v.enviar(), off: !v.listo, falta: corto(v.falta) };
  return <Flujo es={es} pantalla="APP-NEG-CAMBIAR-HORA" etiqueta={et} barraEtiqueta="Cambiar la hora · barra" titulo={v.T} volver={v.volver} error={alto ? null : v.error} izq={izq} lado={alto ? undefined : <>{res}{G && !G.auto ? <PlazoL negocio={neg.id} i={v.i} m={v.hSel} cambiar={c.numero} vigente={c.st !== "pend"} quien={neg.nombre} es={es} /> : null}</>} barra={barra} />;
}
