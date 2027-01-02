"use client";
/* 30 dic (MG) · «Voy para allá» en una clínica sin cita, con el diseño nuevo: apartar un lugar de hoy y ver cómo va. Como Solv y Zocdoc. Siempre dice que no es una cita. Todo sale de useFilaSalud. */
import { volverA } from "@/lib/volver-atras";
import { AvisoLf, CantidadLf, FilaLf, PildoraLf } from "@tolatino/ui/limpio-formas";
import { FILA_PERSONAS } from "@/lib/salud-fila-comun";
import { Flujo, Tramo } from "../limpio/Flujo";
import { QueTraerL } from "../limpio/QueTraerL";
import "../limpio/pedir-a.css";
import { useFilaSalud, type PropsFilaSalud } from "./FilaSalud";

export function FilaSaludL(p: PropsFilaSalud) {
  const v = useFilaSalud(p), { es, E2, nm, mio, vivo, on, n, espera, negocio, servicios, svc } = v, ya = mio && vivo;
  const linea = [vivo ? "" : n === 0 ? E2("Nadie en la fila", "No one in line") : n === 1 ? E2("1 lugar en la fila", "1 spot in line") : E2(`${n} lugares en la fila`, `${n} spots in line`), espera ? E2(`Espera de unos ${espera.min} min, dicho hace ${espera.hace} min`, `About ${espera.min} min wait, as of ${espera.hace} min ago`) : ""].filter(Boolean).join(". ");
  const c = <>{linea ? <p className="lc-gris">{linea}</p> : null}<AvisoLf tono="ro" t={E2("Si es grave, llama al 911. No esperes en la fila.", "If it is serious, call 911. Do not wait in line.")} />
    {mio && !vivo ? <div role="status"><AvisoLf t={mio.st === "done" ? E2("Ya te atendieron. Gracias por venir.", "You have been seen. Thanks for coming.") : E2("Tu lugar se soltó: no estabas cuando te llamaron o pasaron 3 horas. Si todavía vienes, aparta otro.", "Your spot was released: you were not there when they called you, or 3 hours passed. If you are still coming, save another.")} /></div> : null}
    {!vivo && on ? <QueTraerL trae={servicios.find((s) => s.id === svc)?.trae ?? []} tele={false} quien={negocio.nombre} es={es} /> : null}
    {ya ? <div data-pieza="mi-lugar" role="status"><div className="lcf-lugar" data-mio=""><small>{E2("Tu número de hoy", "Your number today")}</small><strong>{mio.n}</strong><b>{mio.st === "called" ? E2("Es tu turno: pasa", "It is your turn: come in") : v.antes}</b><p>{[mio.svc ? nm(mio.svc) : "", mio.personas > 1 ? E2(`${mio.personas} personas`, `${mio.personas} people`) : ""].filter(Boolean).join(", ")}</p></div>
        <p>{mio.st === "called" ? E2("Di tu número en el mostrador.", "Tell them your number at the front desk.") : mio.st === "here" ? E2("Ya saben que llegaste. Te avisamos cuando falte poco y cuando te llamen.", "They know you are here. We tell you when it is close and when they call you.")
          : E2("Cuando llegues, toca «Ya llegué». Si llaman antes de que llegues, pasa quien ya está ahí y tú guardas tu número. Sin llegar en 3 horas, tu lugar se suelta.", "When you arrive, tap “I’m here”. If your turn comes before you arrive, someone already there goes first and you keep your number. After 3 hours without arriving, your spot is released.")}</p>
        {mio.st === "coming" ? <FilaLf i="giro" t={E2("Cómo llegar", "Directions")} d={negocio.direccion ?? undefined} onClick={v.ir} /> : null}<p className="lcf-salir"><button type="button" className="lc-b2" disabled={v.ocupado} onClick={() => v.mover("nove")}>{E2("Soltar mi lugar", "Release my spot")}</button></p></div>
      : !vivo && on ? <div data-pieza="apartar">{servicios.length > 1 ? <Tramo t={E2("¿Para qué vienes?", "What are you coming for?")}><div className="lf-pils">{servicios.map((s) => <PildoraLf key={s.id} on={svc === s.id} onClick={() => v.setSvc(s.id)}>{nm(s.name)}</PildoraLf>)}</div></Tramo> : null}
        <div className="lcpa-cu"><span><b>{E2("¿A cuántos van a atender?", "How many will be seen?")}</b><small>{E2(`Hasta ${FILA_PERSONAS}`, `Up to ${FILA_PERSONAS}`)}</small></span><CantidadLf q={v.personas} menosL={E2("Uno menos", "One less")} masL={E2("Uno más", "One more")} onMenos={() => v.setPersonas(Math.max(1, v.personas - 1))} onMas={() => v.setPersonas(Math.min(FILA_PERSONAS, v.personas + 1))} offMenos={v.personas <= 1} offMas={v.personas >= FILA_PERSONAS} /></div>
        <p className="lf-leg">{E2("No es una cita ni una hora fija: te da un número de hoy. Lo más grave pasa primero. Solo este lugar ve que vienes, y se borra al terminar el día.", "This is not an appointment or a set time: it gives you a number for today. The most serious cases go first. Only this place sees you are coming, and it is deleted at the end of the day.")}</p></div>
        : <AvisoLf t={E2("Ahora no se puede apartar un lugar aquí. Llama o ve directo.", "You can’t save a spot here right now. Call or just walk in.")} />}
    {negocio.telefono ? <FilaLf i="tel" t={E2("Llamar", "Call")} d={negocio.nombre} onClick={() => { location.href = `tel:${negocio.telefono}`; }} /> : null}</>;
  const b = ya && mio.st === "coming" ? { cta: E2("Ya llegué", "I’m here"), al: () => v.mover("llegue"), off: v.ocupado } : !vivo && on ? { cta: v.ocupado ? E2("Apartando…", "Saving…") : v.yo ? E2("Apartar mi lugar", "Save my spot") : E2("Entra y aparta tu lugar", "Sign in and save your spot"), al: v.apartar, off: v.ocupado || !svc } : null;
  return <Flujo es={es} pantalla="APP-NEG-FILA-SALUD" etiqueta="Fila de hoy" titulo={E2("Sin cita, hoy", "Walk-in, today")} sub={negocio.nombre} volver={() => volverA(v.router, `/n/${negocio.id}`)} izq={c} barra={b} error={v.error} />;
}
