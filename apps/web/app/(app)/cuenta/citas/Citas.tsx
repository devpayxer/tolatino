"use client";
/* USR-CITAS (diseño «To'Latino Mi cuenta» · citasV / citaRow): Próximas y Pasadas, cada una con su caja de fecha, el
   negocio, el estado, qué es, cuándo y para cuántos; lo que falta (esperando respuesta, te proponen otra hora, no pudo).
   «Volver a reservar» y «Escribir reseña» en las terminadas. Cada una abre su página. */
import { lineaCobro } from "@/lib/plan-cobro-texto";
import { useRouter } from "next/navigation";
import type { EstMesa, MiOtro, MisReservas } from "@/lib/mi-cuenta";
import { Marco, useCuentaUi, type Bloque, type Fila, type Yo } from "../Marco";
import { cajaFecha, diaRel, horaDe } from "../fechas";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { useLimpio, useRotulo } from "../limpio/Interruptor";
import type { ReactNode } from "react";

export const tagMesa = (st: EstMesa, es: boolean): [string, string] => {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  return ({ pend: [E2("PENDIENTE", "PENDING"), "neutral"], alt: [E2("TE PROPONEN UN CAMBIO", "THEY PROPOSE A CHANGE"), "action"], ok: [E2("CONFIRMADA", "CONFIRMED"), "signal"], in: [E2("EN CURSO", "IN PROGRESS"), "action"],
    taller: [E2("EN EL TALLER", "AT THE SHOP"), "action"], espera: [E2("ESPERA TU OK", "WAITING FOR YOUR OK"), "action"], listo: [E2("LISTO PARA RECOGER", "READY FOR PICKUP"), "signal"], rev: [E2("TERMINADO · REVÍSALO", "DONE · CHECK IT"), "action"], nadie: [E2("NO HABÍA NADIE", "NOBODY HOME"), "danger"],
    done: [E2("TERMINADA", "DONE"), "ink"], nos: [E2("NO LLEGASTE", "NO-SHOW"), "danger"], no: [E2("NO PUDO", "COULD NOT"), "danger"], exp: [E2("SIN RESPUESTA", "NO REPLY"), "neutral"], sm: [E2("SIN MARCAR", "UNMARKED"), "neutral"], cx: [E2("CANCELADA", "CANCELED"), "neutral"] } as Record<EstMesa, [string, string]>)[st];
};

export function Citas({ dib, d, f, es, yo, pagina, otros = [] }: { dib?: ReactNode; d: MisReservas; f: "up" | "past"; es: boolean; yo: Yo; pagina: boolean; otros?: MiOtro[] }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const u = useRotulo(), limpio = useLimpio();
  const router = useRouter(), ui = useCuentaUi();
  const ir = (q: string) => router.push("/cuenta/citas" + q);
  const B: Bloque[] = [{ type: "chips", items: [{ l: `${E2("Próximas", "Upcoming")} · ${d.n.up}`, on: f === "up", onClick: () => ir("") }, { l: `${E2("Pasadas", "Past")} · ${d.n.past}`, on: f === "past", onClick: () => ir("?f=past") }] }];
  if (f === "up" && d.filas.length) B.push({ type: "note", tone: "info", ic: "info", s: E2("Algunas se confirman al instante y otras esperan la respuesta del negocio. Cada una dice en qué está.", "Some are confirmed instantly and others wait for the business to reply. Each one shows where it stands.") });
  B.push(d.filas.length ? { type: "rows", rows: d.filas.map((c): Fila => {
    const x = c.st === "pend" ? E2("Solicitud enviada · esperando respuesta", "Request sent · waiting for a reply") : c.st === "alt" ? E2("Te proponen un cambio. Ábrela para decidir.", "They propose a change. Open it to decide.")
      : c.st === "no" ? (c.cita ? E2("No pudo tomarla. Ábrela para buscar otra hora.", "They could not take it. Open it to find another time.") : E2("El restaurante no pudo. Ábrela para ver otras horas.", "The restaurant could not. Open it to see other times."))
        : c.st === "taller" ? E2("Tu carro está en el taller. Ábrela para ver cada paso con su hora.", "Your car is at the shop. Open it to see each step with its time.") : c.st === "espera" ? E2("Esperan tu OK para seguir. Ábrela para revisar.", "They are waiting for your OK to go on. Open it to review.") : c.st === "listo" ? E2("Tu carro está listo. Pasa por él.", "Your car is ready. Come pick it up.") : c.st === "rev" ? E2("Terminaron. Ábrela, revisa el trabajo y confírmalo.", "They are done. Open it, check the work and confirm it.")
        : c.st === "sm" && c.plan ? E2("Nadie marcó cómo terminó. Ábrela para ver qué pasa con lo de tu plan.", "Nobody marked how it ended. Open it to see what happens with your plan.") : c.st === "sm" ? E2("Nadie marcó cómo terminó. No se cobró nada nuevo.", "Nobody marked how it ended. Nothing new was charged.") : c.st === "exp" ? (c.cita ? E2("No respondieron a tiempo. Si pagaste depósito, se devolvió.", "They did not reply in time. Any deposit was returned.") : E2("No respondieron a tiempo. No se te cobró nada.", "They did not reply in time. You were not charged.")) : "";
    const svc = c.svc ? (es ? c.svc.es : c.svc.en || c.svc.es) : "";
    return {
      key: c.num, date: cajaFecha(c.at, c.tz, es), dbg: c.up ? "var(--tl-ink)" : undefined, dfg: c.up ? "var(--tl-white)" : undefined, t: c.bname, tag: tagMesa(c.st, es),
      s: u(`${c.cita ? `${svc}${c.con ? ` ${E2("con", "with")} ${c.con}` : ""}` : `${E2("Mesa para ", "Table for ")}${c.p}`} · ${diaRel(c.dia, c.at, c.tz, es)} · ${horaDe(c.at, c.tz, es)}`), x, chev: true, on: () => router.push(c.privado ? `/privado/${c.num}` : c.noche ? `/noche/${c.num}` : c.viaje ? `/viaje/${c.num}` : c.fiesta ? `/fiesta/${c.num}` : c.cita ? `/cita/${c.num}` : `/reserva/${c.num}`),
      acts: c.st === "done" ? [[E2("Volver a reservar", "Book again"), "secondary", () => router.push(`/n/${c.biz}?tab=${c.cita ? "svc" : "rsv"}`)], ...(!c.rev ? [[E2("Escribir reseña", "Write review"), "primary", () => router.push(`/n/${c.biz}/resena?pedido=${c.num}`)] as [string, string, () => void]] : [])] : undefined,
    };
  }) } : { type: "empty", dib, ic: "calendar", t: f === "up" ? E2("No tienes reservaciones próximas", "No upcoming bookings") : E2("Todavía no hay reservaciones pasadas", "No past bookings yet"),
    s: E2("Pide una cita o reserva mesa y aquí la ves con su estado.", "Book an appointment or a table and it shows here with its status."), cta: E2("Buscar dónde", "Find a place"), onCta: () => router.push("/negocios") });
  // 4g-3: planes del hogar, rentas de herramienta y apartados (cada uno abre su página).
  if (otros.length && !pagina) {
    const ST: Record<string, [string, string, string]> = { active: ["ACTIVO", "ACTIVE", "signal"], paused: ["EN PAUSA", "PAUSED", "action"], cancelled: ["CANCELADO", "CANCELLED", "neutral"],
      held: ["APARTADA", "ON HOLD", "action"], out: ["LA TIENES", "YOU HAVE IT", "signal"], back: ["DEVUELTA", "RETURNED", "ink"], expired: ["VENCIÓ", "EXPIRED", "neutral"],
      insc_pending: ["PENDIENTE", "PENDING", "action"], insc_change_proposed: ["TE PROPONEN UN CAMBIO", "CHANGE PROPOSED", "action"], insc_confirmed: ["CONFIRMADA", "CONFIRMED", "signal"],
      insc_started: ["EN CURSO", "IN PROGRESS", "signal"], insc_cancel_req: ["CANCELACIÓN PEDIDA", "CANCELLATION REQUESTED", "action"], insc_done: ["TERMINADA", "FINISHED", "ink"], insc_declined: ["NO PUDO", "NOT POSSIBLE", "danger"],
      insc_expired: ["SIN RESPUESTA", "NO REPLY", "neutral"], insc_cancelled: ["CANCELADA", "CANCELLED", "neutral"],
      // 4ie · Visitas, pruebas de manejo, citas, precalificaciones y ofertas (D-…).
      vis_pausa: ["EN ESPERA", "ON HOLD", "action"], vis_pending: ["PENDIENTE", "PENDING", "action"], vis_change_proposed: ["TE PROPONEN UN CAMBIO", "CHANGE PROPOSED", "action"], vis_confirmed: ["CONFIRMADA", "CONFIRMED", "signal"],
      vis_done: ["PASÓ", "HAPPENED", "ink"], vis_noshow: ["NO FUISTE", "MISSED", "neutral"], vis_declined: ["NO PUDO", "NOT POSSIBLE", "danger"], vis_expired: ["SIN RESPUESTA", "NO REPLY", "neutral"], vis_cancelled: ["CANCELADA", "CANCELLED", "neutral"],
      pending: ["ENVIADO", "SENT", "action"], change_proposed: ["FALTA ALGO", "ITEM MISSING", "action"], confirmed: ["TE LO GUARDAN", "HELD", "signal"], declined: ["NO LO TIENEN", "NOT IN STOCK", "danger"], done: ["RECOGIDO", "PICKED UP", "ink"] };
    const K = { plan: [E2("Plan", "Plan"), "calendar", "/plan/"], rental: [E2("Renta", "Rental"), "wrench", "/renta/"], hold: [E2("Apartado", "Hold"), "bag", "/apartado/"], enrollment: [E2("Inscripción", "Enrollment"), "calendar", "/insc/"], visit: [E2("Visita", "Visit"), "key", "/vis/"] } as const;
    B.push({ type: "sec", t: E2("Inscripciones, planes, rentas y apartados", "Enrollments, plans, rentals and holds"), mt: "8px" }); // 4ie: también las visitas (VISITA P-…)
    B.push({ type: "rows", rows: otros.map((o): Fila => { const t = ST[o.st] ?? [u(o.st), u(o.st), "neutral"]; return {
      key: o.num, ic: K[o.kind][1], t: o.bname, tag: [es ? t[0] : t[1], t[2]], s: `${u(`${K[o.kind][0]} ${o.num}${o.svc ? ` · ${es ? o.svc.es : o.svc.en || o.svc.es}` : ""}`)}${o.cobro && !o.cobro.fijos ? ` · ${es ? lineaCobro(o.cobro).es : lineaCobro(o.cobro).en}` : ""}`, chev: true, on: () => router.push(`${K[o.kind][2]}${o.num}`) }; }) });
  }
  if (d.sig) B.push({ type: "more", l: E2("Ver más", "See more"), on: () => ir(`?f=past&antes=${d.sig}`) });
  if (pagina) B.push({ type: "more", l: E2("Volver a las más recientes", "Back to the latest"), on: () => ir("?f=past") });
  return <Marco es={es} code="USR-CITAS" t={E2("Citas y reservas", "Bookings")} s={limpio ? "" : `${d.n.up}${E2(" PRÓXIMAS · ", " UPCOMING · ")}${d.n.past}${E2(" PASADAS", " PAST")}`} blocks={B} yo={yo} ui={ui} />;
}
