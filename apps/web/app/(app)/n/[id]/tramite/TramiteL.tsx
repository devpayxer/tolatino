"use client";
/* 30 dic (MG) · La consulta con un profesional o un trámite con el diseño nuevo (cliente.limpio): tu trámite → día y hora → revisa. Como Thumbtack (preguntas cortas, quién tiene licencia) y Calendly
   (cómo, con quién y la hora). Solo pinta: precios, plazos y lo que falta salen de useTramite. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, CampoLf, Kv, OpcionLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotasL, PlazoL, ResumenL, Tramo } from "../limpio/Flujo";
import { HoraL, PilsL, sigL, useEtiqueta } from "../limpio/Pide";
import { PreguntasL } from "../limpio/PreguntasL";
import { horaL, SIT, useTramite, type PropsTramite } from "./Tramite";

export function TramiteL(p: PropsTramite) {
  const v = useTramite(p), { pp, es, E2, nm, s, una, legal, P, H, sit } = v, et = useEtiqueta("APP-NEG-PRO-BOOKING"), neg = pp.negocio, fin = v.paso === 2, si = E2("si quieres", "optional");
  const lic = (id: string) => { const x = v.gente.find((g) => g.id === id)?.lic; return x ? nm(x).replace(/ · /g, ", ") : ""; };
  const cuentas = <>{legal ? <AvisoLf tono="vi" t={E2("¿Puede hacerlo por ley?", "Are they allowed by law?")} d={<>{nm(v.LIC.dice).replace(/ · /g, ", ")}{pp.cant ? <>. {E2("No puede: ", "Cannot: ")}{nm(pp.cant)}</> : null}</>} /> : null}
    <Tramo><PilsL t={una ? E2("¿Cómo quieres la cita?", "How do you want the appointment?") : E2("¿Cómo quieres la consulta?", "How do you want the consultation?")} L={v.modos.map(([k, a, b]) => ({ k, t: es ? a : b, on: v.modo === k, al: () => { v.setModo(k); v.setH(null); } }))} /></Tramo>
    {legal && !una ? <Tramo><PilsL t={E2(`¿Qué pasa con tu trámite? (${si})`, `What is going on with your case? (${si})`)} L={SIT.map(([k, a, b]) => ({ k, t: es ? a : b, on: sit === k, al: () => v.setSit(sit === k ? null : k) }))} />{sit === "fecha" ? <AvisoLf tono="av" t={E2("Escribe la fecha límite en la nota. Si es en menos de 3 días, llama también a la oficina.", "Write the deadline in the note. If it is within 3 days, also call the office.")} /> : null}</Tramo> : null}
    {v.grupos.map((g, gi) => <Tramo key={gi} t={nm(g.t)} d={v.elige[gi] != null ? E2("Listo", "Done") : E2("Obligatorio", "Required")}><div role="radiogroup" aria-label={nm(g.t)}>{g.o.map((o, oi) => <OpcionLf key={oi} tipo="radio" nombre={`g${gi}`} on={v.elige[gi] === oi} onCambio={() => { v.setElige(v.elige.map((x, j) => (j === gi ? oi : x))); v.setH(null); }} t={nm(o.n)} d={v.precioOp(o)} />)}</div></Tramo>)}
    {v.pide.length ? <PreguntasL es={es} pide={{ ask: {}, preguntas: v.pide }} resp={v.resp} setResp={v.setResp} seguro={null} setSeguro={() => undefined} /> : null}
    <CampoLf area l={E2(`Nota para la oficina (${si})`, `Note for the office (${si})`)} value={v.nota} onChange={(e) => v.setNota(e.target.value.slice(0, 300))} placeholder={legal && !una ? E2("Ej.: es para renovar; vence en noviembre", "E.g. it is a renewal; it expires in November") : E2("Ej.: qué necesitas y para cuándo", "E.g. what you need and by when")} ayuda={<>{v.nota.length}/300. {v.notaL}</>} /></>;
  const hora = <>{v.gente.length ? <Tramo t={E2("¿Con quién?", "With whom?")}><div role="radiogroup" aria-label={E2("¿Con quién?", "With whom?")}>{v.personas.map((o) => <OpcionLf key={o.id} tipo="radio" nombre="con" on={v.con === o.id} onCambio={() => { v.setCon(o.id); v.setH(null); }} t={o.t} d={o.id === "any" ? enFrase(o.s) : lic(o.id)} />)}</div></Tramo> : null}
    <HoraL es={es} dias={v.dias} sel={`d${v.i}`} onDia={(n) => { v.setI(n); v.setH(null); }} tope={H?.tope ? nm(H.tope) : null} espera={v.cargando && !H} ocupada={v.cargando} slots={v.slots} hora={v.hSel != null ? horaL(v.hSel) : null} onHora={v.setH} titulo={E2("Hora", "Time")} vacio={v.vacioL} sig={H?.sig ? { t: sigL(es, horaL(H.sig.m)), al: () => { v.setI(H.sig!.i); v.setH(null); } } : null}>
      {!(v.cargando && !H) && !v.hayLibres && !H?.dias.some((d) => !d.off) && neg.telefono ? <button type="button" className="lc-b2 lf-aire" onClick={() => { location.href = `tel:${neg.telefono}`; }}><Ic n="tel" s={18} />{E2("Llamar a la oficina", "Call the office")}</button> : null}{v.hSel != null ? <p className="lcf-hor"><Ic n="hora" s={20} />{v.cuandoL.replace(/ · /g, ", ")}</p> : null}</HoraL></>;
  const resumen = <Tramo t={una ? E2("Tu cita", "Your appointment") : E2("Tu consulta", "Your consultation")} d={neg.nombre}><ResumenL filas={v.filas} /></Tramo>;
  const antes = pp.auto ? null : <PlazoL negocio={neg.id} i={v.i} m={v.hSel} quien={neg.nombre} es={es} />;
  const pago = <Tramo t={E2("Precio y cómo se paga", "Price and how you pay")}><Kv k={<>{nm(s.name)}{P.s ? <small>{enFrase(P.s)}</small> : null}</>} v={P.l} />{v.como.map(([k, x]) => <Kv key={k} k={k} v={x} />)}</Tramo>;
  const bueno = <><NotasL titulo={E2("Bueno saber", "Good to know")} l={v.saber.map((t) => ["ok", t])} /><Tramo><SwitchLf t={E2("Avisos", "Alerts")} d={E2("Te avisamos cuando confirmen y el día antes.", "We let you know when confirmed and the day before.")} on={v.sms} onCambio={() => v.setSms(!v.sms)} /></Tramo></>;
  const cta = v.ocupado ? E2("Enviando…", "Sending…") : v.enviarL, hoy = { k: E2("Hoy pagas", "Today you pay"), v: s.gratis ? E2("Gratis", "Free") : "$0" };
  return <Flujo es={es} pantalla="APP-NEG-PRO-BOOKING" etiqueta={et} barraEtiqueta="Booking · barra" titulo={una ? E2("Pedir cita", "Book") : E2("Pedir consulta", "Book a consultation")} sub={`${neg.nombre}, ${nm(s.name)}`} volver={v.volver} paso={v.paso} irA={v.setPaso} error={v.error}
    pasos={[{ t: v.T[0]!, c: cuentas }, { t: v.T[1]!, c: hora }, { t: v.T[2]!, c: <>{resumen}{antes}{pago}{bueno}</> }]} izq={<>{cuentas}{hora}{bueno}</>} lado={<>{resumen}{antes}{pago}</>}
    barra={{ ...hoy, cta: fin ? cta : E2("Continuar", "Continue"), al: v.sigue, off: !v.okPaso || v.ocupado, falta: !v.okPaso ? v.falta : null }} barraLado={{ ...hoy, cta, al: () => void v.enviar(), off: !v.listo || v.ocupado, falta: !v.listo ? v.falta : null }} />;
}
