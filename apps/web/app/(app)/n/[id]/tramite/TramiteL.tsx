"use client";
/* 30 dic (MG) · La consulta con un profesional o un trámite con el diseño nuevo (cliente.limpio). Como Thumbtack (preguntas cortas, quién tiene licencia) y Calendly (cómo, con quién y la hora).
   Solo pinta: precios, plazos y lo que falta salen de useTramite. */
import { useState } from "react";
import { Foto } from "@tolatino/ui";
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, Ico, OpcionLf, PildoraLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { alMes, enFrase } from "../limpio/Comun";
import { Flujo, GenteL, NotaL, PlazoL, TotalL, Tramo } from "../limpio/Flujo";
import { HoraL, motivoDia, sigL, useEtiqueta } from "../limpio/Pide";
import { PreguntasL } from "../limpio/PreguntasL";
import "../limpio/pedir-a.css";
import { horaL, SIT, useTramite, type PropsTramite } from "./Tramite";

export function TramiteL(p: PropsTramite) {
  const v = useTramite(p), { pp, es, E2, nm, s, una, legal, P, H, sit } = v, et = useEtiqueta("APP-NEG-PRO-BOOKING"), neg = pp.negocio, ed = (x: string) => x.replace(/ · /g, ", "), min = (x: string) => x.charAt(0).toLowerCase() + x.slice(1), verbo = E2("Pedir la cita", "Request the appointment");
  // El día no viene escogido: las horas salen al tocarlo. Sin ningún día libre se enseña de una vez por qué y a quién llamar.
  const [toco, setToco] = useState(false), diaOk = toco || (!!H && H.dias.every((d) => d.off));
  const que = <div className="lcpa-neg"><span aria-hidden="true">{s.foto ? <Foto src={s.foto} alt="" ancho={76} /> : <Ico n="cal" s={26} />}</span><div><h2>{ed(nm(s.name))}</h2><p className="lc-gris">{neg.nombre}, {min(alMes(P.l))}{P.s ? `, ${min(ed(enFrase(P.s)))}` : ""}</p></div></div>;
  const comoT = E2("¿Cómo la quieres?", "How do you want it?"), casoT = E2("¿Qué pasa con tu trámite?", "What is going on with your case?"), conT = E2("¿Con quién?", "With whom?");
  const como = v.modos.length > 1 ? <Tramo t={comoT}><div className="lf-pils" role="group" aria-label={comoT}>{v.modos.map(([k, a, b]) => <PildoraLf key={k} on={v.modo === k} onClick={() => { v.setModo(k); v.setH(null); }}>{es ? a : b}</PildoraLf>)}</div></Tramo> : null;
  const caso = legal && !una ? <Tramo t={casoT}><div className="lf-pils" role="group" aria-label={casoT}>{SIT.map(([k, a, b]) => <PildoraLf key={k} on={sit === k} onClick={() => v.setSit(sit === k ? null : k)}>{es ? a : b}</PildoraLf>)}</div>{sit === "fecha" ? <AvisoLf tono="av" t={E2("Escribe la fecha límite en la nota. Si es en menos de 3 días, llama también a la oficina.", "Write the deadline in the note. If it is within 3 days, also call the office.")} /> : null}</Tramo> : null;
  const opciones = v.grupos.map((g, gi) => <Tramo key={gi} t={nm(g.t)}><div role="radiogroup" aria-label={nm(g.t)}>{g.o.map((o, oi) => { const d = v.precioOp(o); return <OpcionLf key={oi} tipo="radio" nombre={`g${gi}`} on={v.elige[gi] === oi} onCambio={() => { v.setElige(v.elige.map((x, j) => (j === gi ? oi : x))); v.setH(null); }} t={nm(o.n)} d={d ? ed(d) : undefined} />; })}</div></Tramo>);
  const preguntas = v.pide.length ? <PreguntasL es={es} pide={{ ask: {}, preguntas: v.pide }} resp={v.resp} setResp={v.setResp} seguro={null} setSeguro={() => undefined} /> : null;
  const suLic = v.gente.find((g) => g.id === v.con)?.lic, gente = v.gente.length ? <Tramo t={conT}><GenteL l={conT} gente={v.gente.map((g) => ({ id: g.id, name: g.nombre, image: g.foto ?? undefined }))} sel={v.con} onSel={(id) => { v.setCon(id); v.setH(null); }} cualquiera={E2("Cualquiera", "Anyone")} />{suLic ? <p className="lf-leg">{ed(nm(suLic))}</p> : null}</Tramo> : null;
  const hora = <HoraL es={es} dias={v.dias.map((d, n) => ({ ...d, nota: d.off ? motivoDia(es, H?.dias[n], v.con === "any" && !H?.tope) : undefined }))} sel={diaOk ? `d${v.i}` : null} onDia={(n) => { setToco(true); v.setI(n); v.setH(null); }} tope={H?.tope ? nm(H.tope) : null} espera={v.cargando && !H} ocupada={v.cargando} slots={v.slots} hora={v.hSel != null ? horaL(v.hSel) : null} onHora={v.setH} titulo={E2("Hora", "Time")} vacio={v.vacioL} sig={H?.sig ? { t: sigL(es, horaL(H.sig.m)), al: () => { v.setI(H.sig!.i); v.setH(null); } } : null}>
    {!(v.cargando && !H) && !v.hayLibres && !H?.dias.some((d) => !d.off) && neg.telefono ? <button type="button" className="lc-b2 lf-aire" onClick={() => { location.href = `tel:${neg.telefono}`; }}><Ic n="tel" s={18} />{E2("Llamar a la oficina", "Call the office")}</button> : null}</HoraL>;
  const nota = <><NotaL l={E2("Nota", "Note")} es={es} value={v.nota} onCambio={v.setNota} tope={300} ph={legal && !una ? E2("Es para renovar y vence en noviembre", "It is a renewal and it expires in November") : E2("Trabajé en dos sitios este año", "I worked at two places this year")} /><p className="lf-leg">{v.notaL}</p></>;
  const avisos = <SwitchLf t={E2("Avisos", "Alerts")} d={E2("Cuando confirmen y el día antes", "When they confirm and the day before")} on={v.sms} onCambio={() => v.setSms(!v.sms)} />;
  // Las filas de siempre sin el servicio, que ya está arriba. Los precios van en renglones; lo que es una frase, en gris.
  const LIC = E2("LICENCIA", "LICENSE"), L = v.filas.slice(1).filter(([k, x]) => k !== LIC && x !== "—" && !(k === E2("CUÁNDO", "WHEN") && v.hSel == null)).map(([k, x]) => [enFrase(k), ed(x)] as [string, string]), K = v.como.slice(1, -1), frase = (x: string) => /\.$/.test(x);
  const lado = <><TotalL t={E2("Resumen", "Summary")} filas={[...L, ...K.filter((x) => !frase(x[1]))]} total={[E2("Hoy", "Today"), s.gratis ? E2("Gratis", "Free") : "$0"]}>
    <p className="lf-leg">{[...K.filter((x) => frase(x[1])).map(([k, x]) => `${k}: ${min(x)}`), ...v.saber].join(" ")}</p>
    {legal ? <p className="lf-leg">{E2("¿Puede hacerlo por ley?", "Are they allowed by law?")} {ed(nm(v.LIC.dice))}.{pp.cant ? <> {E2("No puede: ", "Cannot: ")}{nm(pp.cant).replace(/([^.])$/, "$1.")}</> : null}</p> : null}</TotalL>{pp.auto ? null : <PlazoL negocio={neg.id} i={v.i} m={v.hSel} quien={neg.nombre} es={es} />}</>;
  const falta = !v.modo ? E2("Escoge cómo la quieres", "Choose how you want it") : !diaOk && v.hSel == null && /^(Elige día y hora|Choose day and time)$/.test(v.falta) ? E2("Escoge el día", "Choose the day") : v.falta.replace(/^Elige: /, "Escoge: ");
  return <Flujo es={es} pantalla="APP-NEG-PRO-BOOKING" etiqueta={et} barraEtiqueta="Booking · barra" titulo={verbo} volver={v.volver} error={v.error} izq={<>{que}{como}{caso}{opciones}{preguntas}{gente}{hora}{nota}{avisos}</>} lado={lado}
    barra={{ v: "$0", cta: v.ocupado ? E2("Enviando", "Sending") : verbo, al: () => void v.enviar(), off: !v.listo || v.ocupado, falta: !v.listo ? falta : null }} />;
}
