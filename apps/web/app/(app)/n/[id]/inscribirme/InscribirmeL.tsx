"use client";
/* 30 dic (MG) · Inscribirse o inscribir a un hijo con el diseño nuevo. Como Sawyer (para quién, qué grupo con sus cupos, lista de espera) y ClassDojo (del niño se pide lo mínimo y lo da su mamá, papá o tutor).
   Solo pinta: precio, matrícula, plan, cupos, textos de ley y lo que se envía salen de useInscribirme. Nunca se piden fecha de nacimiento, fotos ni datos médicos. */
import { AvisoLf, CampoLf, EstadoLf, OpcionLf, PildoraLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { useId, type ReactNode } from "react";
import { useAncho } from "@/app/_ancho/Ancho";
import { TUTOR } from "@/lib/inscripciones-comun";
import { GRADOS } from "@/lib/ninos-comun";
import { diaVis, FRANJAS } from "@/lib/visitas-inm-comun";
import { MetodoPago } from "../../../pago/MetodoPago";
import { TarjetasLimpias } from "../../../pago/limpio/Tarjetas";
import { enFrase } from "../limpio/Comun";
import { Flujo, NotasL, PagoL, QueEs, ResumenL, SalidasL, Tramo } from "../limpio/Flujo";
import { useInscribirme, type PropsInscribirme } from "./Inscribirme";

function Lista({ l, nombre, value, alCambiar, children }: { l: string; nombre?: string; value: string; alCambiar: (v: string) => void; children: ReactNode }) {
  const id = useId();
  return <div className="lf-campo lcf-sel"><label htmlFor={id}>{l}</label><select id={id} aria-label={nombre} value={value} onChange={(e) => alCambiar(e.target.value)}><option value="">—</option>{children}</select></div>;
}
export function InscribirmeL(p: PropsInscribirme) {
  const v = useInscribirme(p), { b, es, pago, E2, s, nm, V, para, nota } = v, ed = (x: string) => x.replace(/ · /g, ", ");
  const etiqueta = useAncho() >= 1024 ? "APP-NEG-EDU-INSCRIPCION" : "APP-NEG-EDU-INSCRIPCION · móvil";
  const linea = <AvisoLf tono="vi" t={v.linea} />;
  const que = <QueEs foto={s.foto} t={nm(s.name)} l={v.metaL} cambiar={v.volver} cambiarL={E2("Cambiar", "Change")} ic="cal" />;
  const pils = (l: string, L: { k: string; t: string; on: boolean; al: () => void }[]) => <div role="radiogroup" aria-label={l} className="lf-pils">{L.map((x) => <button key={x.k} type="button" role="radio" aria-checked={x.on} className="lf-pil lcf-pil" onClick={x.al}>{x.t}</button>)}</div>;
  const quien = <>{b.para.length > 1 ? <Tramo t={E2("¿Para quién es?", "Who is it for?")}><div role="radiogroup" aria-label={E2("Para quién", "Who it is for")}>{b.para.map((x) => <OpcionLf key={x} tipo="radio" nombre="para" on={para === x} onCambio={() => v.setPara(x)} t={v.PARA[x]} />)}</div></Tramo> : null}
    {para === "hijo" ? <Tramo t={E2("Tu niño o niña", "Your child")}><CampoLf l={E2("Nombre de pila", "First name")} value={v.nNombre} onChange={(e) => v.setNNombre(e.target.value.slice(0, 30))} autoComplete="off" />
      <div className="lf-dosi"><Lista l={E2("Edad", "Age")} value={v.nEdad} alCambiar={v.ponEdad}>{Array.from({ length: 18 }, (_, i) => <option key={i} value={i}>{i} {E2(i === 1 ? "año" : "años", i === 1 ? "year" : "years")}</option>)}</Lista>
        <Lista l={E2("o el grado", "or grade")} nombre={E2("Grado", "Grade")} value={v.nGrado} alCambiar={v.ponGrado}>{GRADOS.map((g) => <option key={g} value={g}>{g}</option>)}</Lista></div>
      {b.escuela ? <CampoLf l={E2("Escuela", "School")} ayuda={E2("Solo si los recogen ahí.", "Only if they pick up there.")} value={v.nEscuela} onChange={(e) => v.setNEscuela(e.target.value.slice(0, 60))} autoComplete="off" /> : null}
      <OpcionLf tipo="checkbox" caja on={v.tutor} onCambio={() => v.setTutor(!v.tutor)} t={nm(TUTOR)} /><p className="lf-leg">{v.noPedimosL}</p></Tramo> : null}
    {s.lvl ? <Tramo t={E2("Tu nivel", "Your level")}>{pils(E2("Nivel", "Level"), [{ k: "cero", t: E2("Desde cero", "From zero"), on: v.nivel === "cero", al: () => v.setNivel("cero") }, { k: "algo", t: E2("Sé algo", "I know some"), on: v.nivel === "algo", al: () => v.setNivel("algo") }, { k: "medio", t: E2("Intermedio", "Intermediate"), on: v.nivel === "medio", al: () => v.setNivel("medio") }])}</Tramo> : null}
    {s.team ? <CampoLf l={E2("Nombre del equipo", "Team name")} value={v.equipo} onChange={(e) => v.setEquipo(e.target.value.slice(0, 40))} /> : null}
    <CampoLf area rows={2} l={E2("Nota, si quieres", "Note, if you want")} value={nota} onChange={(e) => v.setNota(e.target.value.slice(0, 200))} ayuda={<>{v.avisoNotaL} {nota.length}/200</>} placeholder={E2("Ej.: trabajo de noche los viernes…", "E.g. I work nights on Fridays…")} /></>;
  const cupo = (k: string, on: boolean, ok: boolean, t: string, d: string, der: string, al: () => void) => <OpcionLf key={k} tipo="radio" nombre="grupo" on={on} off={!ok} onCambio={al} t={t} d={enFrase(d)}><EstadoLf tono={ok ? "ok" : ""}>{enFrase(der)}</EstadoLf></OpcionLf>;
  const grupo = <>{b.fecha ? <><Tramo t={E2("Fecha que te gustaría", "Date you would like")}>{pils(E2("Fecha", "Date"), b.fechas.slice(0, v.masFechas ? 59 : 14).map((d) => ({ k: d, t: diaVis(d, es), on: v.fecha === d, al: () => v.setFecha(d) })))}
        {!v.masFechas ? <button type="button" className="lc-b2 lcf-otra" onClick={() => v.setMasFechas(true)}>{E2("Más fechas", "More dates")}</button> : null}</Tramo>
      <Tramo t={E2("¿En qué parte del día?", "What time of day?")}>{pils(E2("Franja", "Time of day"), FRANJAS.map(([k, a, z]) => ({ k, t: es ? a : z, on: v.franja === k, al: () => v.setFranja(k) })))}<p className="lf-leg">{E2("La oficina te confirma el día y la hora, o te propone otra fecha.", "The office confirms the day and time, or proposes another date.")}</p></Tramo></>
    : v.usaBanda ? <Tramo t={E2("Edad y cupos", "Age and openings")}><div role="radiogroup" aria-label={E2("Edad", "Age")}>{b.bandas.map((x) => cupo(x.id, v.banda === x.id, x.libres > 0 || x.mia, nm(x.label), v.bandaD, v.libresL(x.libres, x.mia), () => v.setBanda(x.id)))}</div></Tramo>
    : b.necesitaGrupo ? <Tramo t={E2("Cuándo empieza", "When it starts")}>{b.grupos.length ? <div role="radiogroup" aria-label={E2("Grupo", "Group")}>{b.grupos.map((g) => cupo(g.id, v.grupo === g.id, v.libreG(g), ed(v.grupoT(g)), v.grupoD(g), v.libresL(g.libres, g.mia), () => v.setGrupo(g.id)))}</div> : <AvisoLf t={E2("Todavía no hay grupos con fecha.", "There are no dated groups yet.")} />}</Tramo>
    : <AvisoLf t={E2("Empiezas cuando el lugar te confirme; te dicen el primer día.", "You start once the place confirms; they tell you the first day.")} />}
    {v.sinCupo ? <AvisoLf tono="av" t={ed(v.cupoL)}>{!v.anotado ? <button type="button" className="lc-b2" disabled={v.ocupado} onClick={() => void v.anotarme()}>{E2("Anotarme en la lista de espera", "Join the waitlist")}</button> : null}</AvisoLf> : null}</>;
  const resumen = <Tramo t={E2("Resumen", "Summary")} d={b.negocio.nombre}><ResumenL filas={v.filas.map(([k, x]) => [k, x.replace(/^(empieza|starts|ya|already)\b/, (w) => w.charAt(0).toUpperCase() + w.slice(1))])} /></Tramo>, sal = v.salidas ? <SalidasL {...v.salidas} /> : null;
  const plan = v.hayPlan ? <Tramo t={E2("Plan de pagos", "Payment plan")} data-screen-label="Inscripción · plan de pagos"><SwitchLf {...{ "aria-label": E2("Plan de pagos", "Payment plan") }} t={v.planL} d={v.planD} on={v.plan} onCambio={v.cambiaPlan} />
    {v.plan && v.G ? <><ResumenL filas={v.cuotas.map((x) => [ed(x.k), x.v])} /><OpcionLf tipo="checkbox" caja on={v.acepto} onCambio={() => v.setAcepto(!v.acepto)} t={v.aceptoL} /></> : null}</Tramo> : null;
  const bueno = <NotasL titulo={E2("Bueno saber", "Good to know")} data-screen-label="Inscripción · bueno saber" l={v.buenoL.map((t) => ["ok", ed(t)])} />;
  const avisos = <div className="lf-aire"><SwitchLf t={E2("Avisos", "Alerts")} d={E2("Te avisamos en Avisos cuando te confirmen, si cambia el grupo y el día antes de empezar.", "We let you know in Alerts when you are confirmed, if the group changes and the day before you start.")} on={v.sms} onCambio={() => v.setSms(!v.sms)} /></div>;
  const tope = b.tope ? <AvisoLf tono="av" alerta t={v.topeL} /> : null;
  const fin = v.paso === 2, st = v.soloTarjeta, cta = v.ocupado ? E2("Enviando…", "Sending…") : st ? v.tarjetaL2 : v.enviarL, abre = () => v.setHoja(true), monto = { k: v.payK, v: v.usdI(v.mat), nota: enFrase(v.barSub) };
  return <Flujo es={es} pantalla="APP-NEG-EDU-INSCRIPCION" etiqueta={etiqueta} barraEtiqueta="Inscripción · barra" titulo={v.titulo} sub={`${b.negocio.nombre}, ${nm(s.name)}`} volver={v.volver} paso={v.paso} irA={v.setPaso} error={v.error ? <span data-insc-error="">{v.error}</span> : null}
    pasos={[{ t: v.TT[0]!, c: <>{que}{quien}{linea}{tope}</> }, { t: b.necesitaGrupo && !b.fecha && !v.usaBanda ? E2("Fecha de inicio", "Start date") : v.TT[1]!, c: <>{grupo}{linea}{tope}</> }, { t: v.TT[2]!, c: <>{resumen}<PagoL {...v.pay} />{sal}{plan}{bueno}{avisos}{tope}</> }]}
    izq={<>{que}{quien}{grupo}{linea}{sal}{plan}{bueno}{avisos}</>} lado={<>{resumen}<PagoL {...v.pay} />{tope}</>}
    barra={{ ...monto, cta: fin ? cta : E2("Continuar", "Continue"), al: fin && st ? abre : v.sigue, off: (!v.okPaso && !(fin && st)) || v.ocupado, falta: !v.okPaso && !(fin && st) ? v.falta : null }}
    barraLado={{ ...monto, cta, al: () => (st ? abre() : void v.enviar()), off: (!v.listo && !st) || v.ocupado, falta: !v.listo && !st ? v.falta : null }}
    capas={<>{v.VB.hoja}{v.llave.hoja}{v.hoja && pago ? <MetodoPago Vista={TarjetasLimpias} es={es} tarjetas={v.tarjetas} sel={v.tarjeta?.pm ?? null} declinada={v.declinada} modo={pago.modo} pk={pago.pk} nota={v.notaTarjeta} onClose={() => v.setHoja(false)} onUsar={v.usar} /> : null}</>} />;
}
