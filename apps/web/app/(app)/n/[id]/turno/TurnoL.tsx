"use client";
/* 30 dic (MG) · Apartar un turno (la ayuda de un lugar de fe) con el diseño nuevo: día, hora, un apodo y cuántos. Como Plentiful. Todo sale de useTurno. */
import { volverA } from "@/lib/volver-atras";
import { Foto } from "@tolatino/ui";
import { AvisoLf, CampoLf, CantidadLf, DiasLf, HorasLf, Ico, VacioLf } from "@tolatino/ui/limpio-formas";
import { horaFe } from "@/lib/fe-comun";
import { fechaCorta } from "@/lib/inscripciones-comun";
import { diaSemana } from "@/lib/plazo-txt";
import { limpiaApodo, PERSONAS_MAX, personasTexto } from "@/lib/turnos-comun";
import { Flujo, TotalL, Tramo } from "../limpio/Flujo";
import "../limpio/pedir-a.css";
import { useTurno, type ExtraTurno, type PropsTurno } from "./Turno";

export function TurnoL({ foto, mio, ...p }: PropsTurno & ExtraTurno) {
  const v = useTurno(p), { es, E2, dia, dias, n } = v, sem = (y: string) => diaSemana(new Date(`${y}T12:00:00Z`).getUTCDay(), es), may = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const que = <div className="lcpa-neg"><span aria-hidden="true">{foto ? <Foto src={foto} alt="" ancho={76} /> : <Ico n="cal" s={26} />}</span><div>{/* los turnos son solo para la despensa (lib/turnos.ts) */}<h2>{E2("Despensa de comida", "Food pantry")}</h2><p className="lc-gris">{v.negocio.nombre.replace(/ · /g, ", ")}</p><p className="lc-gris">{E2("Para no hacer fila. Sin turno te atienden igual.", "So you skip the line. You are helped without a turn too.")}</p></div></div>;
  const arriba = <>{v.vuelve ? <AvisoLf t={E2(`Aquí puedes volver desde el ${fechaCorta(v.vuelve, es)}. Solo tú lo ves y no te impide apartar.`, `You can come back here from ${fechaCorta(v.vuelve, es)}. Only you see this and it does not stop you from booking.`)} /> : null}
    {v.primero ? <AvisoLf t={E2("Se canceló tu turno anterior: por 24 horas eliges primero el próximo día.", "Your last turn was canceled: for 24 hours you pick first for the next day.")} /> : null}</>;
  const caso = !v.yo ? { c: <AvisoLf t={E2("Entra con tu teléfono para apartar. El lugar no ve tu cuenta ni tu número.", "Sign in with your phone to book. The place does not see your account or number.")} />, cta: E2("Entrar", "Sign in"), al: () => v.router.push(`/entrar?volver=${encodeURIComponent(`/n/${v.negocio.id}/turno`)}`) }
    : v.tengo ? { c: <p className="lcpa-avi"><Ico n="hora" s={20} /><span>{`${mio ? E2(`Ya tienes un turno el ${sem(mio.ymd)} ${fechaCorta(mio.ymd, es)}, ${horaFe(mio.min)}${mio.aqui ? "" : `, en ${mio.nombre.replace(/ · /g, ", ")}`}.`, `You already have a turn on ${sem(mio.ymd)}, ${fechaCorta(mio.ymd, es)}, ${horaFe(mio.min)}${mio.aqui ? "" : `, at ${mio.nombre.replace(/ · /g, ", ")}`}.`) : E2("Ya tienes un turno.", "You already have a turn.")} ${E2("Es uno a la vez.", "It is one at a time.")}`}</span></p>, cta: E2("Ver mis turnos", "See my turns"), al: () => v.router.push("/cuenta/turnos") }
      : !dia ? { c: <VacioLf t={E2("No hay turnos en los próximos 7 días", "No turns in the next 7 days")} d={E2("Puedes ir en su horario: te atienden igual.", "You can go during their hours: you are helped too.")} />, cta: "", al: () => {} } : null;
  const diaT = E2("¿Qué día?", "What day?"), cuantosT = E2("¿Para cuántas personas?", "For how many people?"), form = !caso && dia;
  const izq = form ? <><Tramo t={diaT}><DiasLf bajo l={diaT} dias={dias.map((d) => ({ id: d.ymd, dow: sem(d.ymd).slice(0, 3), num: String(Number(d.ymd.slice(8))) }))} sel={form.ymd} onSel={(y) => { v.setYmd(y); v.setMin(null); }} />
      <HorasLf l={E2("Hora", "Time")} horas={form.horas.map((h) => ({ id: String(h.min), t: horaFe(h.min), off: !h.quedan || v.ocupado, nota: h.quedan ? E2(h.quedan === 1 ? "Queda 1" : `Quedan ${h.quedan}`, `${h.quedan} left`) : E2("Lleno", "Full") }))} sel={v.min != null ? String(v.min) : null} onSel={(m) => { v.setMin(Number(m)); v.setErr(null); }} /></Tramo>
    <div className="lcpa-cam"><CampoLf l={E2("Un apodo", "A nickname")} ayuda={E2("No pongas tu nombre completo", "Do not use your full name")} value={v.apodo} maxLength={20} onChange={(e) => { v.setApodo(limpiaApodo(e.target.value)); v.setErr(null); }} placeholder={E2("La vecina", "The neighbor")} /></div>
    <div className="lcpa-cu"><span><b>{cuantosT}</b></span><CantidadLf q={n} menosL={E2("Menos", "Fewer")} masL={E2("Más", "More")} onMenos={() => v.setN(Math.max(1, n - 1))} onMas={() => v.setN(Math.min(PERSONAS_MAX, n + 1))} offMenos={n <= 1} offMas={n >= PERSONAS_MAX} /></div></> : null;
  const lado = form ? <TotalL t={E2("Resumen", "Summary")} filas={[!!v.apodo.trim() && [E2("Apodo", "Nickname"), v.apodo.trim()], [E2("Para", "For"), personasTexto(n, es)], v.min != null && [E2("Cuándo", "When"), `${may(sem(form.ymd))} ${fechaCorta(form.ymd, es)}, ${horaFe(v.min)}`]]} total={[E2("Hoy", "Today"), E2("Gratis", "Free")]}
    leg={E2("El lugar ve tu apodo, la hora y para cuántos, solo ese día. No ve tu nombre, tu teléfono ni tu cuenta. El turno se borra a los 7 días.", "The place sees your nickname, the time and how many, only that day. It does not see your name, phone or account. The turn is erased after 7 days.")} /> : undefined;
  const b = caso ? (caso.cta ? { cta: caso.cta, al: caso.al } : null) : { v: "$0", cta: v.ocupado ? E2("Apartando", "Booking") : E2("Apartar turno", "Book turn"), al: v.apartar, off: !v.listo || v.ocupado, falta: v.listo || v.ocupado ? null : v.min == null ? E2("Escoge la hora", "Choose the time") : E2("Pon un apodo", "Add a nickname") };
  return <Flujo es={es} pantalla="APP-NEG-TURNO" etiqueta="Iglesia · apartar turno" titulo={E2("Apartar turno", "Book a turn")} volver={() => volverA(v.router, `/n/${v.negocio.id}`)} izq={<>{que}{arriba}{caso?.c}{izq}</>} lado={lado} barra={b} error={v.err} />;
}
