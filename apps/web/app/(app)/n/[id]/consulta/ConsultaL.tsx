"use client";
/* 30 dic (MG) · La cita con el doctor o el veterinario con el diseño nuevo (cliente.limpio): tu seguro, con quién, día y hora, y el resumen, en una página. Como Zocdoc (el seguro primero y si lo aceptan) y Housecall Pro (qué pagas
   hoy). Solo pinta: precios, seguro, plazos y lo que falta salen de useConsulta. */
import { Ic } from "@tolatino/ui/limpio-cliente";
import { AvisoLf, Kv, OpcionLf, PildoraLf, SwitchLf } from "@tolatino/ui/limpio-formas";
import { usd } from "@/lib/dinero-comun";
import { iniciales } from "@/lib/iniciales";
import { diasTxt } from "@/lib/plazo-txt";
import { nombreSeguro, precioSePregunta, traeTxt, type Fase } from "@/lib/salud-compat";
import { alSitio, preguntaMotivo } from "@/lib/salud-tipo";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { enFrase } from "../limpio/Comun";
import { Flujo, GenteL, NotaL, NotasL, PlazoL, QueEs, TotalL, Tramo } from "../limpio/Flujo";
import { corto, DiceL, HoraL, motivoDia, PilsL, sigL, useEtiqueta } from "../limpio/Pide";
import { SaSeguroL } from "../limpio/ServSalud";
import { DOW, horaL, PARA, useConsulta, WHY, type PropsConsulta } from "./Consulta";

/* En cuántas visitas va y qué cuesta cada una; qué traer y cómo prepararse. Lo dice el consultorio, nunca la app (los mismos datos y textos de Visitas y QueTraer). */
export function VisitasL({ fases, conSeguro, es }: { fases: Fase[]; conSeguro: boolean; es: boolean }) {
  if (fases.length < 2) return null;
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), precio = fases.some((f) => f.cents > 0);
  return <Tramo data-pieza="visitas" t={`${E2(`En ${fases.length} visitas`, `In ${fases.length} visits`)}${precio && conSeguro ? E2(", sin seguro", ", uninsured") : ""}`}><ol>{fases.map((f, i) => <li key={i}><Kv k={`${i + 1}. ${E2(f.es, f.en || f.es)}`} v={precio ? (f.cents > 0 ? usd(f.cents) : E2("Pregunta el precio", "Ask the price")) : null} /></li>)}</ol>
    <p className="lf-leg">{!precio ? E2("Pueden cambiar cuando te examinen.", "They may change once they examine you.") : conSeguro ? E2("Es lo que calculan sin seguro y puede cambiar cuando te examinen. Se paga allá. Si vas sin seguro, tienes derecho a pedir el estimado por escrito.", "This is their estimate without insurance and it may change once they examine you. You pay there. If you are uninsured, you have the right to ask for the estimate in writing.") : E2("Es lo que calculan y puede cambiar cuando la examinen. Se paga allá.", "This is their estimate and it may change after the exam. You pay there.")}</p></Tramo>;
}
export function QueTraerL({ trae, tele, quien, mascota, es }: { trae: string[]; tele: boolean; quien: string; mascota?: boolean; es: boolean }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), lleva = traeTxt(trae, es, false), como = traeTxt(trae, es, true);
  if (!lleva.length && !como.length) return null;
  return <div data-pieza="que-traer">{lleva.length ? <NotasL titulo={tele ? E2("Ten a mano", "Have ready") : E2("Qué traer", "What to bring")} l={lleva.map((t) => ["ok", t])} /> : null}{como.length ? <NotasL titulo={E2("Cómo prepararte", "How to get ready")} l={como.map((t) => ["ok", t])} /> : null}
    <p className="lf-leg">{E2(`Lo pide ${quien}, no To’Latino.`, `${quien} asks for this, not To’Latino.`)}{como.length ? (mascota ? E2(" Si tu mascota toma medicinas, pregunta a su veterinario antes de dejarlas.", " If your pet takes medicine, ask its vet before stopping it.") : E2(" Si tomas medicinas, pregunta a tu doctor antes de dejarlas.", " If you take medicine, ask your doctor before stopping it.")) : ""}</p></div>;
}

export function ConsultaL(p: PropsConsulta) {
  const v = useConsulta(p), { sa, es, E2, nm, s, conSeg, sitio, Sitio, cp, P, H, para, edadMin, llenos, espero } = v, et = useEtiqueta("APP-NEG-SALUD-BOOKING"), neg = sa.negocio;
  const seguro = <>{conSeg ? <Tramo t={E2("Tu seguro", "Your insurance")}><div role="radiogroup" aria-label={E2("Tu seguro", "Your insurance")}>
      {sa.segs.filter((x) => x.kind !== "none").map((x) => <OpcionLf key={x.id} tipo="radio" nombre="seg" on={v.segSel === x.id} onCambio={() => v.elegirSeg(x.id)} t={nombreSeguro(x, sa.cat, es)} d={[x.last4 ? `••• ${x.last4}` : "", PARA.find((z) => z[0] === x.para)?.[es ? 1 : 2] ?? "", E2("en tu cuenta", "in your account")].filter(Boolean).join(", ")} />)}
      <OpcionLf tipo="radio" nombre="seg" on={v.segSel === "none"} onCambio={() => v.elegirSeg("none")} t={E2("No tengo seguro", "No insurance")} d={enFrase(v.sinSegL)} /></div>
      {v.yo ? <button type="button" className="lc-b2 lf-aire" onClick={() => { if (v.segSel) v.v.elegir(v.segSel); v.v.setSegHoja("form"); }}><Ic n="mas" s={18} />{sa.segs.length ? E2("Agregar otro seguro", "Add another insurance") : E2("Agrega tu seguro", "Add your insurance")}</button> : <button type="button" className="lc-b2 lf-aire" onClick={v.entrar}>{E2("Entra para usar tu seguro", "Sign in to use your insurance")}</button>}
      {cp ? <DiceL tono={cp.ok ? "ok" : "av"}>{cp.t}.</DiceL> : null}
      {cp && !cp.ok ? <div data-screen-label="Booking · no aceptan tu seguro">{v.pideSin ? <OpcionLf tipo="radio" caja on={v.pagoSin} onCambio={() => v.setPagoSin(!v.pagoSin)} t={E2("Pagar el precio sin seguro", "Pay the uninsured price")} d={enFrase(v.pagoSinL)} /> : null}<button type="button" className="lc-b2 lf-aire" onClick={() => v.router.push("/c/doctores")}><Ic n="lupa" s={18} />{E2("Buscar otro lugar", "Find another place")}</button></div> : null}</Tramo> : null}
    {conSeg ? <><PilsL t={E2("¿Para quién es?", "Who is it for?")} L={PARA.map(([k, a, b]) => ({ k, t: es ? a : b, on: para === k, al: () => { v.setPara(k); v.setMayor(false); } }))} />
      {para === "hijo" ? <AvisoLf tono="av" t={E2("Escribe su nombre y edad en la nota. Un adulto responsable va con el niño o la niña.", "Write their name and age in the note. A responsible adult comes with the child.")} /> : null}
      {edadMin > 0 && para === "hijo" ? <AvisoLf tono="ro" alerta t={E2(`Este servicio es solo para mayores de ${edadMin} años.`, `This service is only for people ${edadMin} or older.`)} /> : null}
      {edadMin > 0 && para && para !== "hijo" ? <OpcionLf tipo="checkbox" caja on={v.mayor} onCambio={() => v.setMayor(!v.mayor)} t={para === "yo" ? E2(`Tengo ${edadMin} años o más`, `I am ${edadMin} or older`) : E2(`La persona tiene ${edadMin} años o más`, `The person is ${edadMin} or older`)} d={E2("Pueden pedir identificación al llegar.", "They may ask for ID on arrival.")} /> : null}
      {para === "otro" ? <AvisoLf tono="av" t={E2("La persona tiene que estar de acuerdo con la cita.", "The person has to agree to the visit.")} /> : null}</> : null}
    {preguntaMotivo(sa.tipo) ? <PilsL t={E2("¿Para qué es la cita?", "What is the visit for?")} op es={es} ayuda={E2("Solo lo ve el consultorio; nunca sale en reseñas.", "Only the clinic sees it; never in reviews.")} L={WHY.map(([k, a, b]) => ({ k, t: es ? a : b, on: v.why === k, al: () => v.setWhy(v.why === k ? null : k) }))} /> : null}</>;
  const nota = <NotaL l={E2("Nota", "Note")} es={es} value={v.nota} onCambio={v.setNota} tope={300} ph={conSeg ? E2("Es mi primera vez", "It is my first visit") : E2("Es un perro mediano, 4 años", "It is a medium dog, age 4")}
    ayuda={E2(`Solo la lee ${sitio}, cifrada; se borra ${diasTxt(v.notaDias, true)} después. No mandes documentos ni resultados.`, `Only ${sitio} reads it, encrypted; deleted ${diasTxt(v.notaDias, false)} after. Do not send documents or results.`)} />;
  const hora = <>{sa.gente.length ? <div className="lcpb-gente"><Tramo t={E2("¿Con quién?", "With whom?")}><GenteL l={E2("¿Con quién?", "With whom?")} cualquiera={E2("Cualquiera", "Anyone")} sel={v.con} onSel={(id) => { v.setCon(id); v.setH(null); }} gente={v.personas.filter((o) => o.id !== "any").map((o) => { const g = sa.gente.find((x) => x.id === o.id); return { id: o.id, name: o.t.replace(/^(\S+\.) (\S+).*$/, "$1 $2").replace(/^([^. ]+) .*$/, "$1"), image: g?.foto ?? undefined, initials: iniciales(o.t), next: o.s }; })} /></Tramo></div> : null}
    <HoraL es={es} dias={v.dias.map((d, n) => ({ ...d, nota: d.off ? motivoDia(es, H?.dias[n], v.con === "any" && !H?.tope) : undefined }))} sel={`d${v.i}`} onDia={(n) => { v.setI(n); v.setH(null); }} tope={H?.tope ? nm(H.tope) : null} espera={v.cargando && !H} ocupada={v.cargando} slots={v.slots} hora={v.hSel != null ? horaL(v.hSel) : null} onHora={v.setH} titulo={E2("Hora", "Time")} junto={E2("Día y hora", "Day and time")} vacio={v.vacioL} sig={H?.sig ? { t: sigL(es, horaL(H.sig.m)), al: () => { v.setI(H.sig!.i); v.setH(null); } } : null}>
    </HoraL>
    {llenos.length ? <Tramo data-pieza="lista-de-espera" t={E2("Días llenos, lista de espera", "Full days, waitlist")} d={E2("Toca un día y te avisamos si se libera una hora.", "Tap a day and we tell you if a time opens up.")}><div className="lf-pils">{llenos.map((d) => <PildoraLf key={d.ymd} on={espero.includes(d.ymd)} onClick={() => void v.esperaDia(d.ymd)}>{enFrase(`${d.i === 0 ? E2("Hoy", "Today") : DOW(es)[d.dow]} ${d.num}`)}</PildoraLf>)}</div>
      {v.esperaMsg ? <AvisoLf tono="ro" alerta t={v.esperaMsg} /> : null}{llenos.some((d) => espero.includes(d.ymd)) ? <p role="status" className="lf-leg">{E2(`Estás en la lista. Avisamos por orden y la hora no queda apartada: entra pronto a pedirla. ${Sitio} solo ve cuántas personas esperan, y tu lugar se borra al pasar el día.`, `You are on the list. We notify people in order and the time is not held: come in soon to request it. ${Sitio} only sees how many people are waiting, and your spot is deleted once the day passes.`)}</p> : null}</Tramo> : null}</>;
  const emer = conSeg ? <AvisoLf tono="ro" t={E2("Si es una emergencia, llama al 911. No esperes una cita.", "If it is an emergency, call 911. Do not wait for an appointment.")} /> : null;
  const que = <QueEs t={nm(s.name)} neg={neg.nombre} d={enFrase(v.duraL)} l={P.l} ic="cal" />;
  const trae = <><VisitasL fases={s.fases} conSeguro={conSeg} es={es} /><QueTraerL trae={s.trae} tele={v.tele} quien={neg.nombre} mascota={!conSeg} es={es} /></>;
  const antes = v.alInstante ? null : <PlazoL negocio={neg.id} i={v.i} m={v.hSel} quien={neg.nombre} es={es} />;
  const sinS = /^(sin seguro|uninsured|no insurance)$/i.test(P.s ?? ""), noVan = [E2("IDIOMA", "LANGUAGE")], filas = v.filas.filter(([k, x]) => !noVan.includes(k) && x !== "—").map(([k, x]) => [enFrase(k), v.hSel == null && /^(CUÁNDO|WHEN)$/.test(k) ? E2("Falta la hora", "Time missing") : x.replace(/ · /g, ", ")] as [string, string]);
  const pago = <TotalL data-cobro="" t={E2("Resumen", "Summary")} filas={[...filas, [`${conSeg ? E2("En la consulta", "At the visit") : E2("Ese día", "That day")}${sinS ? `, ${P.s!.toLowerCase()}` : ""}`, v.delPaquete ? E2("Del paquete", "Part of the package") : P.l]]} total={[E2("Hoy", "Today"), "$0"]}
    leg={[P.s && !sinS ? `${enFrase(P.s)}.` : "", E2("No se cobra nada al pedir la cita.", "Nothing is charged when you request."), P.declarado || P.copago ? E2(`Lo confirma ${sitio} con tu seguro.`, `${Sitio} confirms it with your insurance.`) : E2("Se paga en el local.", "Paid in person."), ...v.saber].filter(Boolean).join(" ")}>
    {v.sesion ? <p data-pieza="sesion" className="lcf-aviso">{E2(`Sería tu sesión ${v.sesion.n} de ${v.sesion.de}.`, `This would be session ${v.sesion.n} of ${v.sesion.de}.`)}{v.delPaquete ? E2(" El precio es del paquete completo, no de cada sesión.", " The price is for the whole package, not for each session.") : ""}</p> : null}
    {v.pideSin ? <AvisoLf tono="av" t={<>{cp!.t}{E2(". Elegiste pagar el precio sin seguro.", ". You chose to pay the uninsured price.")}</>} /> : null}
    {precioSePregunta(s, P) ? <AvisoLf tono="av" data-pieza="precio-se-pregunta" t={E2(`Este servicio no tiene precio puesto. ${Sitio} te lo dice: pregúntalo antes de ir. En la app no se cobra nada.`, `This service has no price set. ${Sitio} tells you: ask before you go. Nothing is charged in the app.`)} /> : null}
  </TotalL>;
  const extras = <>{!v.hablaEs ? <SwitchLf t={E2("Necesito intérprete", "I need an interpreter")} d={sa.h.interp ? E2(`${Sitio} lo ofrece sin costo.`, `${Sitio} offers it for free.`) : E2(`Se lo decimos ${alSitio(sa.tipo)}. Pregúntale si lo tiene antes de ir.`, `We tell ${sitio}. Ask if they have one before you go.`)} on={v.interp} onCambio={() => v.setInterp(!v.interp)} /> : null}
    <SwitchLf t={E2("Avisos", "Alerts")} d={E2("Te avisamos cuando confirmen y el día antes. Sin el nombre del lugar.", "We let you know when confirmed and the day before. Without the name of the place.")} on={v.sms} onCambio={() => v.setSms(!v.sms)} /></>;
  const cta = v.ocupado ? E2("Enviando…", "Sending…") : v.enviarL;
  return <Flujo es={es} pantalla="APP-NEG-SALUD-BOOKING" etiqueta={et} barraEtiqueta="Booking · barra" titulo={E2("Pedir cita", "Book a visit")} volver={v.volver} error={v.error}
    izq={<>{que}{emer}{seguro}{hora}{nota}{extras}{trae}</>} lado={<>{pago}{antes}</>}
    barra={{ v: "$0", cta, al: () => void v.enviar(), off: !v.listo || v.ocupado, falta: !v.listo ? corto(v.falta) : null }}
    capas={v.v.segHoja ? <SaSeguroL v={v.v} /> : null} />;
}
