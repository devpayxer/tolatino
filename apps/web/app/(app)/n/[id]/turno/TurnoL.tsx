"use client";
/* 30 dic (MG) · Apartar un turno (la ayuda de un lugar de fe) con el diseño nuevo: día, hora, un apodo y cuántos. Como Plentiful. Todo sale de useTurno. */
import { AvisoLf, CampoLf, CantidadLf, DiasLf, HorasLf, VacioLf } from "@tolatino/ui/limpio-formas";
import { horaFe } from "@/lib/fe-comun";
import { fechaCorta } from "@/lib/inscripciones-comun";
import { limpiaApodo, PERSONAS_MAX, personasTexto } from "@/lib/turnos-comun";
import { Flujo, NotasL, Tramo } from "../limpio/Flujo";
import { diaSemana } from "@/lib/plazo-txt";
import { useTurno, type PropsTurno } from "./Turno";

export function TurnoL(p: PropsTurno) {
  const v = useTurno(p), { es, E2, dia, dias, n } = v, dow = (y: string) => diaSemana(new Date(`${y}T12:00:00Z`).getUTCDay(), es).slice(0, 3);
  const arriba = <>{v.vuelve ? <AvisoLf t={E2(`Aquí puedes volver desde el ${fechaCorta(v.vuelve, es)}. Solo tú lo ves y no te impide apartar.`, `You can come back here from ${fechaCorta(v.vuelve, es)}. Only you see this and it does not stop you from booking.`)} /> : null}
    {v.primero ? <AvisoLf t={E2("Se canceló tu turno anterior: por 24 horas eliges primero el próximo día.", "Your last turn was canceled: for 24 hours you pick first for the next day.")} /> : null}</>;
  const caso = !v.yo ? { c: <AvisoLf t={E2("Entra con tu teléfono para apartar. El lugar no ve tu cuenta ni tu número.", "Sign in with your phone to book. The place does not see your account or number.")} />, cta: E2("Entrar", "Sign in"), al: () => v.router.push(`/entrar?volver=${encodeURIComponent(`/n/${v.negocio.id}/turno`)}`) }
    : v.tengo ? { c: <AvisoLf t={E2("Ya tienes un turno. Se aparta uno a la vez.", "You already have a turn. You can book one at a time.")} />, cta: E2("Ver mis turnos", "See my turns"), al: () => v.router.push("/cuenta/turnos") }
      : !dia ? { c: <VacioLf t={E2("No hay turnos en los próximos 7 días", "No turns in the next 7 days")} d={E2("Puedes ir en su horario: te atienden igual.", "You can go during their hours: you are helped too.")} />, cta: "", al: () => {} } : null;
  const form = !caso && dia ? <><Tramo t={E2("Qué día", "Which day")}><DiasLf l={E2("Qué día", "Which day")} dias={dias.map((d) => ({ id: d.ymd, dow: dow(d.ymd), num: String(Number(d.ymd.slice(8))) }))} sel={dia.ymd} onSel={(y) => { v.setYmd(y); v.setMin(null); }} />
      <h3>{E2("Hora", "Time")}</h3><HorasLf l={E2("Hora", "Time")} dos horas={dia.horas.map((h) => ({ id: String(h.min), t: horaFe(h.min), off: !h.quedan || v.ocupado, nota: h.quedan ? E2(`Quedan ${h.quedan}`, `${h.quedan} left`) : E2("Lleno", "Full") }))} sel={v.min != null ? String(v.min) : null} onSel={(m) => { v.setMin(Number(m)); v.setErr(null); }} /></Tramo>
    <CampoLf l={E2("Un apodo", "A nickname")} value={v.apodo} maxLength={20} onChange={(e) => { v.setApodo(limpiaApodo(e.target.value)); v.setErr(null); }} placeholder={E2("Por ejemplo, Lupita", "For example, Lupita")} ayuda={E2("No pongas tu nombre completo. Es para llamarte en la puerta.", "Do not use your full name. It is to call you at the door.")} />
    <Tramo t={E2("Para cuántas personas", "For how many people")}><div className="lcf-cta"><span><b>{personasTexto(n, es)}</b></span><CantidadLf q={n} menosL={E2("Menos", "Fewer")} masL={E2("Más", "More")} onMenos={() => v.setN(Math.max(1, n - 1))} onMas={() => v.setN(Math.min(PERSONAS_MAX, n + 1))} offMenos={n <= 1} offMas={n >= PERSONAS_MAX} /></div></Tramo>
    <NotasL l={[["ayu", E2("El lugar ve tu apodo, la hora y para cuántos, solo ese día. No ve tu nombre, tu teléfono ni tu cuenta. Se borra a los 7 días.", "The place sees your nickname, the time and how many, only that day. It does not see your name, phone or account. It is erased after 7 days.")]]} /></> : null;
  const c = <>{arriba}{caso?.c}{form}</>, b = caso ? (caso.cta ? { cta: caso.cta, al: caso.al } : null) : { cta: E2("Apartar turno", "Book turn"), al: v.apartar, off: !v.listo || v.ocupado };
  return <Flujo es={es} pantalla="APP-NEG-TURNO" etiqueta="Iglesia · apartar turno" titulo={E2("Apartar turno", "Book a turn")} sub={`${v.negocio.nombre}. ${E2("Para no hacer fila. No es obligatorio: sin turno te atienden igual.", "So you skip the line. It is not required: you are helped without a turn too.")}`} volver={() => v.router.push(`/n/${v.negocio.id}`)} pasos={[{ t: "", c }]} izq={c} barra={b} error={v.err} />;
}
