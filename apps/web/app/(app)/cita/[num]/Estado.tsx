"use client";
/* APP-NEG-CITA · móvil (prototipo citaVals): «Cita · estado» (Solicitud enviada / Cita confirmada / Te propone otra hora
   / No pudo tomarla / Sin respuesta / Cita cancelada / Cita terminada), el camino (OrderTracker), los detalles, el dinero
   y Llamar · Mensaje. Se actualiza solo mientras espera respuesta. Compuesto con el sistema de diseño. */
import { sigla, type Zonas } from "@/lib/zona";
import { cubierta } from "@/lib/cita-cubierta";
import { dicePago, quedoCobro } from "@/lib/como-se-pago";
import { cancelaCitaOk } from "@/lib/puede-cancelar";
import { refrescar } from "@/lib/nativo/senal";
import { notaAlSoltar } from "@/lib/devolucion-cancelar";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { citaAccion, visitaPlanAccion } from "./acciones";
import type { VisitaPlan } from "@/lib/plan-botones";
import { DiaFija } from "./DiaFija";
import { cabezaSalida, CasoPro, totalConExtras } from "./CasoPro";
import { BorrarNino } from "../../BorrarNino";
import { conGob, gobDe } from "@/lib/pro-camino";
import type { CitaVista } from "@/lib/citas";
import type { Yo } from "../../cuenta/Marco";
import type { DatosCita } from "./limpio/tipos";
import { dia12, diaFrase } from "./limpio/comun";
import { antesDe, cierraSola, horasTxt, plazoFrase, sueleContestar } from "@/lib/plazo-txt";
import { noCambiaTxt, paginaCambiar, vpDosDe, vpTardeDe } from "@/lib/cambio-cita";
import { EstimadoCliente, type PagoEst } from "./EstimadoCliente";
import { ReciboCita } from "./ReciboCita";
import { reciboLocal } from "@/lib/pago-local";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { queLlevar } from "@/lib/salud-compat";
import { QueTraer } from "../../n/[id]/QueTraer";
import { ProximaCita } from "./ProximaCita";
import { OtrosConsultorios } from "./OtrosConsultorios";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { cantidadTexto, gratisSiL, precioCitaL, rangoCot, visitaCero } from "@/lib/oficios-texto";
import { cuentaTxt, faltaCon, pagaAlResponder, partePersona, type CuentaCita } from "@/lib/cita-cuenta";
import { siNadieContesta } from "@/lib/silencio-texto";
import { fotoFondo } from "@tolatino/ui";
import { cabezaCita, UrgenciaEnCita } from "../../emergencia/UrgenciaEstado";
import type { UrgenciaVista } from "@/lib/urgencia-otra";

/* cliente.limpio: la vista nueva se baja solo cuando el interruptor está encendido. */
const CitaNueva = dynamic(() => import("./limpio/Vista").then((m) => m.CitaNueva), { loading: () => null });
const HojaRecibo = dynamic(() => import("./limpio/Hojas").then((m) => m.HojaRecibo), { loading: () => null });
const CambiarHoraHoja = dynamic(() => import("./limpio/CambiarHora").then((m) => m.CambiarHoraHoja), { loading: () => null });
const DineroCita = dynamic(() => import("./limpio/Vista").then((m) => m.DineroCita), { loading: () => null });
const HojaCita = dynamic(() => import("./limpio/Hojas").then((m) => m.HojaCita), { loading: () => null });

type N = "Icon" | "Button" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;

import { usd as dinero } from "@/lib/dinero-comun";
import { verAviso } from "@/lib/ver-aviso";
const horaSola = (m: number) => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const DL = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")]; };
const DS = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("Dom", "Sun"), E2("Lun", "Mon"), E2("Mar", "Tue"), E2("Mié", "Wed"), E2("Jue", "Thu"), E2("Vie", "Fri"), E2("Sáb", "Sat")]; };
const MO = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});

const diaCorto = (es: boolean, ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
export function Estado({ c, cuenta: q, yo, es, cambio, pago = null, franja = null, seguridad = null, urg = null, presu = null, pagada = false, vp = null, limpio = false, yoM = null, cara = null, z }: { z: Zonas; limpio?: boolean; yoM?: Yo | null; cara?: string | null; pagada?: boolean; vp?: VisitaPlan | null; presu?: { numero: string; hay: boolean } | null; urg?: UrgenciaVista | null; franja?: ReactNode; seguridad?: ReactNode; c: CitaVista; cuenta: CuentaCita | null; yo: string; es: boolean; cambio?: boolean; pago?: PagoEst }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const router = useRouter();
  const nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [hoja, setHoja] = useState<"cx" | "late" | "nl" | "hora" | "recibo" | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [cxCambio, setCxCambio] = useState<string | null>(null); // S-62 · cancelar cambió de costo con la hoja abierta: se dice ahí mismo y se decide otra vez
  // CAT-2 (23 dic) · Lo que no se pudo casi siempre es porque la cita ya cambió (la canceló el negocio a la vez): la pantalla se pone al día sola y el aviso se trae a la vista.
  const fallo = (m: { es: string; en: string }) => { setError(es ? m.es : m.en); refrescar(router); };
  const aviso = (t: string) => { setFlash(t); setTimeout(() => setFlash(null), 3200); };
  const hacer = async (que: "sehizo" | "cancelar" | "nollego" | "aceptar" | "nogracias" | "tarde" | "recibi" | "sinseguro", ok: string, extra?: number, luego?: () => void) => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await citaAccion(c.numero, que, extra, que === "cancelar" ? c.cancelar.queda : undefined).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (!r.ok && "cargo" in r && r.cargo != null) { setCxCambio(es ? r.msg.es : r.msg.en); setHoja("cx"); refrescar(router); return; }
    setHoja(null); setCxCambio(null);
    // 9v (sexta tanda) · Cancelar o «No me sirve» con la retención que la pasarela no soltó todavía (retenida): se dice, nunca como si se hubiera soltado.
    // 26 nov (LAUNCH (2)) · Y la que Stripe ya había cobrado: la acción devuelve soltada y la nota es la del aviso (devolucion-cancelar › notaAlSoltar).
    if (r.ok) { if (luego) return luego(); aviso("soltada" in r && r.soltada ? notaAlSoltar(r.soltada, "cliente", E2) : ok); refrescar(router); } else fallo(r.msg);
  };
  // Mientras espera respuesta, se mira cada 15 s (la respuesta también llega a Avisos).
  // 21 dic (Auto D-3, cambio 23) · También mientras el carro está en el taller (in, est, work, xtra, ready): cada 15 s, y se corta al llegar a «done» (st ya no es «ok»).
  const enTaller = c.st === "ok" && (c.i <= 0 /* AUT-78 · el día de la cita, aunque todavía no la hayan recibido */ || ["in", "est", "work", "xtra", "ready"].includes(c.paso ?? ""));
  useEffect(() => { if (c.st !== "pend" && c.st !== "alt" && !(c.st === "ok" && c.alt) && !enTaller) return; const t = setInterval(() => refrescar(router), 15000); return () => clearInterval(t); }, [c.st, c.alt, enTaller, router]);
  const d = new Date(`${c.ymd}T12:00:00Z`);
  const sg = sigla(d, z.tz, z.yo), enTz = sg ? ` ${sg}` : ""; // OA · la hora es la del negocio: quien vive con otro reloj lee de cuál es
  const horaL = (m: number) => `${horaSola(m)}${enTz}`;
  const diaL = es ? `${DL(es)[d.getUTCDay()]} ${d.getUTCDate()} ${MO(es)[d.getUTCMonth()]}` : `${DL(es)[d.getUTCDay()]}, ${MO(es)[d.getUTCMonth()]} ${d.getUTCDate()}`;
  const diaS = c.i === 0 ? E2("Hoy", "Today") : c.i === 1 ? E2("Mañana", "Tomorrow") : `${DS(es)[d.getUTCDay()]} ${d.getUTCDate()}`;
  const silla = c.model === "chair";
  const who1 = silla && c.con ? c.con.corto : c.negocio.nombre;
  const withL = c.con ? (silla ? `${c.con.nombre} · ${nm(c.silla).toLowerCase()} ${c.con.silla ?? ""}` : c.con.nombre) : c.negocio.nombre;
  const mins = c.resp >= 60 ? `${Math.round(c.resp / 60)} h` : `${c.resp} min`;
  // 9v (sexta tanda) · Lo que de verdad pasó con el depósito, leído de la base (citaVista › pago, cobro, devuelto, devolucion): soltado o todavía retenido,
  // devuelto, en camino o que no salió; nunca «Te devolvemos» sin mirar. Lo que se queda el negocio al cancelar tarde es lo que queda (menos lo devuelto).
  const camino = c.devolucion.camino, fallida = c.devolucion.fallida, queda = Math.max(0, c.cobro - c.devuelto - c.banco.devolvio);
  // S-98 · Con una disputa, el dinero lo decide el banco: nadie tiene que escribir a Soporte.
  const bancoT = c.banco.abierta ? E2("Tu banco está revisando la disputa de este cobro. Cuando la cierre, mira aquí si todavía te toca algo.", "Your bank is reviewing the dispute on this charge. Once it closes, check here whether anything is still due to you.")
    : c.banco.devolvio ? E2(`Tu banco ya te devolvió ${dinero(c.banco.devolvio)} de este cobro por la disputa.`, `Your bank already returned ${dinero(c.banco.devolvio)} of this charge to you through the dispute.`) : "";
  const soloBanco = !!bancoT && (c.banco.abierta || queda <= 0); // si queda algo que no devolvió el banco, se puede pedir como siempre
  const pendT = [camino ? E2(`La devolución de ${dinero(camino)} va en camino a tu tarjeta.`, `The ${dinero(camino)} refund is on its way to your card.`) : "",
    fallida ? E2(`La devolución de ${dinero(fallida)} no salió: escríbenos en Soporte y lo resolvemos.`, `The ${dinero(fallida)} refund did not go through: write to us in Support and we will sort it out.`) : ""].filter(Boolean).join(" ");
  // HGR-6 · La visita de un plan: lo que pasó con el dinero sale de lo cobrado de su mes, nunca «No se cobró nada» sin mirar.
  const repL = c.repuestaDia ? diaCorto(es, c.repuestaDia) : "", fijoQueda = vp?.fijo ? vp.fijo.cobrado - vp.fijo.devuelto - vp.fijo.camino : 0, volvioFijo = !!vp?.fijo && fijoQueda <= 0 /* meses fijos: todo volvió o va en camino, aunque el cobro siga «cobrado» hasta que la devolución termine */, finMes = !!vp && (volvioFijo || (!vp.pagada && (vp.estado === "refunded" || vp.estado === "review"))), devPlan = !vp || c.dep ? null // lo devuelto o en revisión manda sobre «se repone» y «cuenta»
    : c.repuesta && !finMes ? (vp.pagada ? E2(`Tu plan ya la pagó; se repone el ${repL}.`, `Your plan already paid for it; it is made up on ${repL}.`) : E2(`Se repone el ${repL}. Todavía no se ha cobrado.`, `It is made up on ${repL}. It has not been charged yet.`))
    : c.planCuenta && !finMes ? (vp.pagada ? E2(`Cuenta como hecha. Ya pagaste ${dinero(vp.monto)}.`, `It counts as done. You already paid ${dinero(vp.monto)}.`) : E2(`Cuenta como hecha: ese mes (${dinero(vp.monto)}) se cobra.`, `It counts as done: that month (${dinero(vp.monto)}) is charged.`))
    : vp.estado === "moved" ? (vp.pasoA ? E2(`Lo que pagaste (${dinero(vp.monto)}) pasó a tu visita del ${diaCorto(es, vp.pasoA)}.`, `What you paid (${dinero(vp.monto)}) moved to your visit on ${diaCorto(es, vp.pasoA)}.`) : E2(`Lo que pagaste (${dinero(vp.monto)}) pasó a otra visita de tu plan.`, `What you paid (${dinero(vp.monto)}) moved to another plan visit.`))
    : vp.estado === "refunded" ? E2(`Te devolvimos ${dinero(vp.monto)} a tu tarjeta.`, `We refunded ${dinero(vp.monto)} to your card.`)
    : vp.estado === "review" ? E2("To'Latino está revisando ese mes.", "To'Latino is reviewing that month.")
    : vp.fijo ? [vp.fijo.devuelto ? E2(`Te devolvimos ${dinero(vp.fijo.devuelto)} a tu tarjeta.`, `We refunded ${dinero(vp.fijo.devuelto)} to your card.`) : "", vp.fijo.camino ? E2(`${dinero(vp.fijo.camino)} van en camino a tu tarjeta.`, `${dinero(vp.fijo.camino)} is on its way to your card.`) : "",
        vp.fijo.cobrado > vp.fijo.devuelto + vp.fijo.camino ? (vp.cancelado ? E2(`Quedan ${dinero(vp.fijo.cobrado - vp.fijo.devuelto - vp.fijo.camino)} sin devolver de lo que pagaste para esta visita. Si no te cuadra, escríbenos en Soporte.`, `${dinero(vp.fijo.cobrado - vp.fijo.devuelto - vp.fijo.camino)} of what you paid for this visit has not been refunded. If that looks wrong, write to us in Support.`) : E2(`Lo que pagaste para esta visita (${dinero(vp.fijo.cobrado - vp.fijo.devuelto - vp.fijo.camino)}) no se pierde: míralo en tu plan.`, `What you paid for this visit (${dinero(vp.fijo.cobrado - vp.fijo.devuelto - vp.fijo.camino)}) is not lost: see it in your plan.`)) : ""].filter(Boolean).join(" ")
    : vp.pagada ? (vp.conFilas ? E2(`Lo que pagaste (${dinero(vp.monto)}) no se pierde: míralo en tu plan.`, `What you paid (${dinero(vp.monto)}) is not lost: see it in your plan.`) : E2("Tu plan ya pagó ese mes.", "Your plan already paid for that month."))
    : vp.estado === "open" ? E2(`Ese mes de tu plan (${dinero(vp.monto)}) todavía no se ha cobrado.`, `That month of your plan (${dinero(vp.monto)}) has not been charged yet.`)
    : null;
  // HGR-61 · «Tu dinero» de una visita de plan que no se dio: [icono, qué pasó, cuánto]; la frase es devPlan. null: ese mes no se cobró nada.
  const plataPlan: [string, string, string, string] | null = !vp || !devPlan ? null
    : vp.estado === "review" && !vp.pagada ? ["clock", E2("En revisión", "Under review"), dinero(vp.monto), "var(--tl-pro-ink)"]
    : vp.estado === "refunded" || volvioFijo ? ["check", vp.fijo?.camino ? E2("Va en camino a tu tarjeta", "On its way to your card") : E2("Volvió a tu tarjeta", "Back on your card"), dinero(vp.fijo ? vp.fijo.devuelto + vp.fijo.camino : vp.monto), "var(--tl-open-text)"]
    : vp.pagada || vp.estado === "moved" || fijoQueda > 0 ? ["check", E2("Lo pagaste con tu plan", "Paid with your plan"), dinero(vp.fijo && fijoQueda > 0 ? fijoQueda : vp.monto), "var(--tl-ink)"]
    : c.planCuenta ? ["clock", E2("Se cobra con tu plan", "Charged with your plan"), dinero(vp.monto), "var(--tl-ink)"]
    : ["clock", E2("Todavía no se ha cobrado", "Not charged yet"), dinero(0), "var(--tl-ink)"];
  const dev = devPlan ? devPlan : !c.dep || !c.pago ? E2("No se cobró nada.", "Nothing was charged.")
    : c.pago === "held" ? E2(`No se cobró nada, pero la retención de ${dinero(c.cobro)} todavía no se soltó de tu tarjeta: la seguimos soltando sola.`, `Nothing was charged, but the ${dinero(c.cobro)} hold has not come off your card yet: we keep releasing it automatically.`)
      : c.pago === "released" ? E2(`No se cobró nada: se soltó la retención de ${dinero(c.cobro)} de tu tarjeta.`, `Nothing was charged: the ${dinero(c.cobro)} hold came off your card.`)
        : c.pago === "failed" ? E2(`El cobro del depósito de ${dinero(c.cobro)} no se hizo: no se te cobró nada.`, `The ${dinero(c.cobro)} deposit charge did not go through: you were not charged.`)
        : [c.devuelto ? E2(`Te devolvimos ${dinero(c.devuelto)} a tu tarjeta · 3 a 5 días hábiles.`, `We refunded ${dinero(c.devuelto)} to your card · 3 to 5 business days.`) : "", pendT, bancoT].filter(Boolean).join(" ")
          || E2(`El depósito de ${dinero(c.cobro)} sigue cobrado: escríbenos en Soporte y lo resolvemos.`, `The ${dinero(c.cobro)} deposit is still charged: write to us in Support and we will sort it out.`);
  // 25 nov (restos de la clase) · Lo que se va a INTENTAR con el depósito si cancelas o no te sirve la otra hora, dicho como un intento y según lo que está en
  // la base (retenido: se pide soltarlo; cobrado: se pide la devolución de lo que queda); nunca «Te devolvemos» antes de actuar. Lo que de verdad pasó lo dice
  // «dev» después (cobros › devolverAlCancelar / soltarRetencion). Guardián devueltoSoloSiSalio (13).
  const cobrado = c.pago === "captured" || c.pago === "partially_refunded", alCerrar = c.est?.dinero.cierre ?? { tarjeta: 0, local: 0 };
  // 23 dic (DS) · Auto y Hogar: lo que sobra del depósito vuelve al cerrar (lib/deposito-sobra.ts). Lo que ya salió lo dice c.devuelto; antes, «vuelven», nunca «te devolvimos».
  const vuelve = c.est?.dinero.vuelve ?? 0, volvio = Math.min(vuelve, c.est?.dinero.volvio ?? 0);
  const pideCx = !c.dep ? "" : c.pago === "held" ? E2(`Pedimos que se suelte la retención de ${dinero(c.cobro)} de tu tarjeta; aquí ves cuando se suelte.`, `We ask for the ${dinero(c.cobro)} hold to come off your card; you see here when it does.`)
    : soloBanco && cobrado ? bancoT : cobrado && queda > 0 ? E2(`Pedimos la devolución de ${dinero(queda)} a tu tarjeta; aquí ves cuando salga.`, `We request a refund of ${dinero(queda)} to your card; you see here when it goes through.`) : "";
  // «No, gracias» y la otra hora que vence solo sueltan la retención (citas-flujo › soltarRetencion): con la otra hora no se promete ninguna devolución.
  const pideAlt = !c.dep ? "" : c.pago === "held" ? E2(`Si no te sirve, pedimos que se suelte la retención de ${dinero(c.cobro)} de tu tarjeta.`, `If it does not work for you, we ask for the ${dinero(c.cobro)} hold to come off your card.`) : "";
  // Reglas 6 y 7 · Hasta cuándo contesta (con su día) y, con el local abierto, lo que suele tardar. Nada de «en 2 horas».
  const cuando = c.plazo ? `${plazoFrase(c.plazo, who1, !!es)}${c.plazo.abierto && !c.plazo.poco ? ` ${sueleContestar(c.resp, !!es)}` : ""}` : E2(`${who1} todavía no contestó.`, `${who1} has not replied yet.`);
  // HGR-14 · Si una parte del depósito volvió antes de terminar, se dice lo que de verdad se descontó (cuenta del servidor).
  // HGR-49 · Con la disputa perdida, lo del banco va primero: ese dinero ya volvió.
  const descontado = c.banco.devolvio ? ` ${bancoT}` : cobrado && q && q.deposito < c.cobro ? (q.deposito ? E2(` Se descontaron ${dinero(q.deposito)} de tu depósito del total.`, ` ${dinero(q.deposito)} of your deposit came off the total.`) : "")
    : `${c.dep && cobrado ? E2(` El depósito de ${dinero(c.dep)} se descontó del total.`, ` The ${dinero(c.dep)} deposit came off the total.`) : ""}`;
  const H: Record<CitaVista["st"], [string, string, string, string, string, string, string, string]> = {
    pend: ["clock", "bg-pro/[.18]", "var(--tl-pro-ink)", E2("Solicitud enviada", "Request sent"), `${cuando} ${E2("Te avisamos en Avisos apenas responda.", "We notify you in Alerts as soon as they do.")}`, E2("PENDIENTE DE CONFIRMAR", "WAITING FOR CONFIRMATION"), "bg-pro/20", "var(--tl-pro-ink)"],
    ok: ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("Cita confirmada", "Booking confirmed"), `${cap(diaL)}${E2(" a las ", " at ")}${horaL(c.m)}${E2(" con ", " with ")}${withL}.`, `${E2("CONFIRMADA POR ", "CONFIRMED BY ")}${silla ? who1 : E2("EL NEGOCIO", "THE BUSINESS")}`.toUpperCase(), "bg-signal/20", "var(--tl-open-text)"],
    alt: ["calendar", "bg-action/10", "var(--tl-action)", E2("Te propone otra hora", "A new time was proposed"), `${E2(`${who1} no puede a las ${horaL(c.m)}. `, `${who1} cannot do ${horaL(c.m)}. `)}${pideAlt || E2("Decide abajo.", "Decide below.")}`, E2("TE PROPONEN UN CAMBIO", "THEY PROPOSE A CHANGE"), "bg-action/10", "var(--tl-action)"],
    no: ["close", "bg-danger/10", "var(--tl-danger)", E2("No pudo tomarla", "Could not take it"), `${E2(`${who1} no pudo tomar tu cita. `, `${who1} could not take your booking. `)}${dev}`, E2("NO PUDO", "COULD NOT"), "bg-danger/10", "var(--tl-danger)"],
    exp: ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("Sin respuesta", "No reply"), `${E2(`${who1} no contestó a tiempo. `, `${who1} did not reply in time. `)}${dev}`, E2("VENCIDA", "EXPIRED"), "bg-ink/[.06]", "rgba(11,14,18,.6)"],
    cx: ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", c.salud?.parada ? E2("Tu cita cambió", "Your appointment changed") : c.cxRazon === "negocio" ? E2("El negocio canceló tu cita", "The business cancelled your booking") : c.cxRazon === "no_llego" ? E2("Nadie llegó", "Nobody came") : c.cxRazon === "alt_no" ? E2("No aceptaste la otra hora", "You declined the new time") : c.cxRazon === "alt_vencida" ? E2("Venció la otra hora", "The new time expired") : E2("Cita cancelada", "Booking cancelled"),
      c.salud?.parada ? E2("Este consultorio no puede atenderte ese día. No es por algo que hiciste y no cuenta como que cancelaste ni faltaste.", "This office cannot see you that day. It is not because of anything you did, and it does not count as you cancelling or missing it.") : c.cxRazon === "negocio" ? `${c.motivoNeg ? `«${c.motivoNeg.replace(/[.\s]+$/, "")}». ` : ""}${dev}`
        : c.cxRazon === "lic_vencida" ? `${E2("Cancelaste sin costo: venció la licencia del negocio. ", "Cancelled at no cost: the business license expired. ")}${dev}`
        : c.perdio && c.paso === "road" ? E2(`Cancelaste cuando ya iban en camino: ${queda === c.cobro ? "el depósito" : "lo que quedaba del depósito"} (${dinero(queda)}) se queda con ${who1}.`, `You cancelled when they were already on the way: ${queda === c.cobro ? "the deposit" : "what was left of the deposit"} (${dinero(queda)}) stays with ${who1}.`)
        : c.cxPor === "user" && c.paso === "road" && c.cxRazon !== "no_llego" ? `${E2("Cancelaste cuando ya iban en camino. ", "You cancelled when they were already on the way. ")}${dev}`
        : c.perdio ? (queda === c.cobro ? E2(`Cancelaste con menos de ${c.cxh} h: el depósito de ${dinero(queda)} se queda con ${who1}.`, `Cancelled less than ${c.cxh} h before: the ${dinero(queda)} deposit stays with ${who1}.`)
        : E2(`Cancelaste con menos de ${c.cxh} h: lo que quedaba del depósito (${dinero(queda)}) se quedó con ${who1}.`, `Cancelled less than ${c.cxh} h before: what was left of the deposit (${dinero(queda)}) stayed with ${who1}.`))
        : c.cxRazon === "alt_no" || c.cxRazon === "alt_vencida" ? `${E2("No hay cita. ", "No booking. ")}${dev}` : c.cxRazon === "no_llego" ? `${c.dom && !c.rubro ? E2(`${c.negocio.nombre} no llegó a tu cita. `, `${c.negocio.nombre} did not come to your booking. `) : E2(`${c.negocio.nombre} no llegó en tu franja. `, `${c.negocio.nombre} did not come within your window. `)}${dev}` : c.cxPor === "user" ? `${E2("Cancelaste a tiempo. ", "Cancelled in time. ")}${dev}` : dev, E2("CANCELADA", "CANCELLED"), "bg-ink/[.06]", "rgba(11,14,18,.6)"],
    done: ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("Cita terminada", "Appointment done"), `${cap(diaL)}${E2(" con ", " with ")}${withL}.${descontado}${vuelve > 0 ? (volvio >= vuelve ? E2(` Lo que sobró, ${dinero(vuelve)}, volvió a tu tarjeta.`, ` What was left, ${dinero(vuelve)}, went back to your card.`) : E2(` Lo que sobró, ${dinero(vuelve)}, vuelve a tu tarjeta.`, ` What was left, ${dinero(vuelve)}, goes back to your card.`)) : ""}`, E2("TERMINADA", "DONE"), "bg-signal/20", "var(--tl-open-text)"],
  };
  // 22 dic · Confirmada y nadie marcó cómo terminó: el negocio sí contestó, y el depósito cobrado sigue como está.
  const vuelveSolo = c.vuelve && (c.pago === "captured" || c.pago === "partially_refunded") && queda > 0 && !camino && !fallida; // KC · ya está anotado que vuelve y todavía no salió
  if (c.sinMarcar) H.exp = [H.exp[0], H.exp[1], H.exp[2], c.hablada ? E2("Tu cita se cerró", "Your booking closed") : E2("Tu cita quedó sin marcar", "Your booking was left unmarked"), `${c.hablada ? E2("Se cerró después de lo que se habló. ", "It closed after what was discussed. ") : E2("Nadie dijo cómo terminó. ", "Nobody said how it ended. ")}${devPlan ? "" : E2("No se cobró nada nuevo. ", "Nothing new was charged. ")}${vuelveSolo ? E2(`Tu depósito de ${dinero(queda)} vuelve a tu tarjeta: se manda solo.`, `Your ${dinero(queda)} deposit goes back to your card: it is sent automatically.`) : cobrado && !c.vuelve ? E2("Si algo no salió bien, pide ayuda aquí abajo.", "If something went wrong, ask for help below.") : dev}`, c.hablada ? E2("CERRADA", "CLOSED") : E2("SIN MARCAR", "UNMARKED"), H.exp[6], H.exp[7]];
  // S-108 · Se canceló o venció con algo pagado en persona según el negocio: la app no lo cobró, así que lo devuelve él.
  const pagado = c.est?.dinero.mostrador ?? 0;
  if (pagado > 0 && ["cx", "exp"].includes(c.st)) H[c.st] = [...H[c.st].slice(0, 4), `${H[c.st][4]} ${E2(`Según ${c.negocio.nombre}, le pagaste ${dinero(pagado)} en persona: si el trabajo no se hizo, te los devuelve en persona.`, `According to ${c.negocio.nombre}, you paid ${dinero(pagado)} in person: if the work was not done, they give it back in person.`)}`, ...H[c.st].slice(5)] as typeof H[typeof c.st];
  // Auto y Hogar (diseño neg-auto-flow / neg-hogar-flow): en camino · en el taller o en tu casa · trabajando · listo · no había nadie.
  const auto = c.rubro === "auto", hogar = c.rubro === "hogar", carro = c.veh ? c.veh.split(" ").slice(2).join(" ") : E2("carro", "car");
  const hl = (m: number) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`; }; // AUT-74 · con sus minutos, si los tiene
  // La cita va a donde está el cliente: Hogar siempre, y Auto y Belleza cuando se pidió a domicilio (BEL-4). Belleza va a su hora exacta: la franja es solo de Hogar y Auto.
  const aDom = hogar || c.dom, autoDom = auto && c.dom, bellDom = c.dom && !c.rubro, franja2h = aDom && !bellDom;
  // La hora como la ve el cliente: a domicilio, la franja de 2 h en que llega.
  const hv = (m: number) => (franja2h ? `${hl(m)}–${hl(m + 120)}${enTz}` : horaL(m));
  const win = franja2h ? `${hl(c.m)}–${hl(c.win ?? c.m + 120)}${enTz}` : "";
  if (c.rubro && c.st === "ok" && c.paso) {
    const soloV = c.est?.estimado?.st === "answered" && ![...c.est.estimado.lineas, ...c.est.extras].some((l) => l.dec === "ok"); // no aprobó nada: se habla de la visita, no de un trabajo
    // HGR-62 · La visita de un plan sin nada más aprobado: la cubre el plan, no se le paga nada al negocio.
    const cubre = cubierta(c), nadaV = soloV && !cubre && !c.dep && !alCerrar.tarjeta && !alCerrar.local && !c.est?.dinero.final; // nadaV: no aprobó nada y la visita era «gratis si lo arreglan» o sin cargo
    const porQue = cubre === "plan" ? E2("Esta visita la cubre tu plan: no le pagas nada al negocio.", "Your plan covers this visit: you pay the business nothing.") : cubre === "garantia" ? E2("Esta visita es por garantía: no le pagas nada al negocio.", "This visit is under warranty: you pay the business nothing.") : cubre ? E2("Esta visita es gratis: no le pagas nada al negocio.", "This visit is free: you pay the business nothing.") : "";
    const R: Record<string, [string, string, string, string, string, string, string, string]> = {
      road: ["truck", "bg-action/10", "var(--tl-action)", E2(`${c.negocio.nombre} va en camino`, `${c.negocio.nombre} is on the way`), E2(`Llega dentro de tu franja de ${win}.`, `Arrives within your ${win} window.`), E2("VA EN CAMINO", "ON THE WAY"), "bg-action/10", "var(--tl-action)"],
      in: [auto ? "wrench" : "home", "bg-action/10", "var(--tl-action)", auto ? E2(`Revisando tu ${carro}`, `Inspecting your ${carro}`) : E2(`${c.negocio.nombre} está revisando`, `${c.negocio.nombre} is checking`),
        auto ? E2("Nada se hace ni se cobra sin tu OK.", "Nothing is done or charged without your OK.") : E2("Precio completo antes de empezar. Si algo cambia, te pregunta primero.", "Full price before starting. If something changes, they ask you first."), autoDom ? E2("DONDE ESTÁ TU CARRO", "WHERE YOUR CAR IS") : auto ? E2("EN EL TALLER", "AT THE SHOP") : E2("EN TU CASA", "AT YOUR HOME"), "bg-action/10", "var(--tl-action)"],
      work: ["wrench", "bg-action/10", "var(--tl-action)", auto ? E2(`Arreglando tu ${carro}`, `Working on your ${carro}`) : E2(`${c.negocio.nombre} está trabajando`, `${c.negocio.nombre} is working`), E2("Te avisamos cuando esté listo.", "We let you know when it is ready."), E2("TRABAJANDO", "IN PROGRESS"), "bg-action/10", "var(--tl-action)"],
      ready: ["check", "bg-signal/[.18]", "var(--tl-open-text)", auto ? (c.w === "dom" ? E2("Tu carro está listo", "Your car is ready") : E2("Listo para recoger", "Ready for pickup")) : cubre ? E2("Revisa el trabajo", "Check the work") : soloV ? E2("La visita terminó", "The visit is done") : E2("Revisa el trabajo antes de pagar", "Check the work before paying"),
        `${autoDom ? E2(`${c.negocio.nombre} terminó el servicio donde estaba tu ${carro}. Revisa el trabajo y confírmalo.`, `${c.negocio.nombre} finished the service where your ${carro} was. Check the work and confirm it.`) + (cubre ? ` ${porQue}` : "") : auto ? E2(`Pasa por tu ${carro} a ${c.negocio.nombre}.`, `Pick up your ${carro} at ${c.negocio.nombre}.`) + (cubre ? ` ${porQue}` : "") : cubre ? `${E2("Si todo quedó bien, confírmalo.", "If everything is fine, confirm it.")} ${porQue}` : nadaV ? E2("No se hizo ningún trabajo y no pagas nada. Confírmalo para cerrarla.", "No work was done and you pay nothing. Confirm to close it.") : soloV ? E2("No se hizo ningún trabajo: pagas solo la visita. Confírmalo para cerrarla.", "No work was done: you pay just the visit. Confirm to close it.") : E2("Si todo quedó bien, confírmalo.", "If everything is fine, confirm it.")}${alCerrar.tarjeta > 0 ? E2(` Al confirmarlo se cobran ${dinero(alCerrar.tarjeta)} a tu tarjeta.`, ` Confirming charges ${dinero(alCerrar.tarjeta)} to your card.`) : ""}${alCerrar.local > 0 ? E2(` Le pagas ${dinero(alCerrar.local)} al negocio ${auto && !autoDom ? "al recogerlo" : "al terminar"}${c.dep && cobrado ? ` (el depósito de ${dinero(c.dep)} ya está pagado)` : ""}.`, ` You pay the business ${dinero(alCerrar.local)} ${auto && !autoDom ? "at pickup" : "when done"}${c.dep && cobrado ? ` (the ${dinero(c.dep)} deposit is already paid)` : ""}.`) : ""}${vuelve > 0 ? E2(` Vuelven ${dinero(vuelve)} a tu tarjeta: es lo que sobró del depósito.`, ` ${dinero(vuelve)} goes back to your card: it is what was left of the deposit.`) : ""}${cierraSola(c.cierre, !!es)}`,
        auto ? E2("LISTO", "READY") : E2("TERMINADO", "DONE"), "bg-signal/20", "var(--tl-open-text)"],
    };
    // 4d: el estimado (o el precio completo) espera tu OK; «algo más» paró el trabajo hasta que decidas.
    R.est = ["dollar", "bg-pro/[.18]", "var(--tl-pro-ink)", E2("Revisa lo que encontraron", "Review what they found"), E2("Nada se hace ni se cobra sin tu OK. Aprueba solo lo que quieras.", "Nothing is done or charged without your OK. Approve only what you want."), auto ? E2("ESTIMADO LISTO · TU OK", "ESTIMATE READY · YOUR OK") : E2("PRECIO COMPLETO · TU OK", "FULL PRICE · YOUR OK"), "bg-pro/20", "var(--tl-pro-ink)"];
    R.xtra = ["warning", "bg-pro/[.18]", "var(--tl-pro-ink)", auto ? E2("Encontraron algo más", "They found something else") : E2("Encontró algo más", "Found something else"), auto ? E2("Pararon hasta que decidas. Sin tu OK no se hace ni se cobra.", "They stopped until you decide. Without your OK it is not done or charged.") : E2("Paró hasta que decidas. Sin tu OK no se hace ni se cobra.", "Stopped until you decide. Without your OK it is not done or charged."), E2("ALGO MÁS · TU OK", "SOMETHING ELSE · YOUR OK"), "bg-pro/20", "var(--tl-pro-ink)"];
    if (c.paso === "in" && c.est?.conEst) R.in = [R.in![0], R.in![1], R.in![2], R.in![3], auto ? E2("El estimado te llega aquí antes de tocar nada.", "The estimate arrives here before anything is touched.") : E2("El precio completo te llega aquí antes de empezar.", "The full price reaches you here before they start."), R.in![5], R.in![6], R.in![7]];
    // 24 dic · El negocio pidió parar: decide el equipo, y no hay nada que contestar.
    if (c.parar) R[c.paso] = ["clock", "bg-pro/[.18]", "var(--tl-pro-ink)", E2("El trabajo está en pausa", "The work is on hold"), E2(`${c.negocio.nombre} pidió pararlo. El equipo de To'Latino habla con los dos y decide.`, `${c.negocio.nombre} asked to stop it. The To'Latino team talks to both of you and decides.`), E2("EN REVISIÓN", "UNDER REVIEW"), "bg-pro/20", "var(--tl-pro-ink)"];
    if (R[c.paso]) H.ok = R[c.paso]!;
  }
  if (bellDom && c.st === "ok") H.ok = [H.ok[0], H.ok[1], H.ok[2], H.ok[3], `${cap(diaL)}${E2(" a las ", " at ")}${horaL(c.m)}${E2(", a domicilio, con ", ", at your place, with ")}${withL}.`, H.ok[5], H.ok[6], H.ok[7]];
  if (aDom && c.st === "done" && c.noshow) H.done = ["warning", "bg-danger/10", "var(--tl-danger)", E2("No había nadie", "Nobody home"), `${autoDom ? E2(`${c.negocio.nombre} llegó a donde está tu carro y no encontró a nadie. `, `${c.negocio.nombre} arrived where your car is and found no one. `) : bellDom ? E2(`${c.negocio.nombre} fue a tu dirección y no encontró a nadie. `, `${c.negocio.nombre} went to your address and found no one. `) : E2(`${c.negocio.nombre} fue a tu casa y no encontró a nadie. `, `${c.negocio.nombre} went to your home and found no one. `)}${c.falto?.detenido ? E2(`${cobrado && queda > 0 ? `Tu depósito de ${dinero(queda)} está detenido. ` : ""}${c.falto.puede ? `Si sí estabas, dilo aquí abajo.${cobrado && queda > 0 ? " Si no contestas, se queda con el negocio." : ""}` : "Se está resolviendo lo que dijiste."}`, `${cobrado && queda > 0 ? `Your ${dinero(queda)} deposit is on hold. ` : ""}${c.falto.puede ? `If you were there, say so below.${cobrado && queda > 0 ? " If you do not reply, it stays with the business." : ""}` : "What you said is being resolved."}`) : c.dep && cobrado && queda > 0 ? E2(`El depósito de ${dinero(queda)} se queda con el negocio.`, `The ${dinero(queda)} deposit stays with the business.`) : E2("No se cobró nada.", "Nothing was charged.")}`, E2("NO HABÍA NADIE", "NOBODY HOME"), "bg-danger/10", "var(--tl-danger)"];
  // 24 dic (S-88) · La visita de un plan ya la paga el mes: nunca «no se cobró nada». Dice si se repone (con su fecha), si cuenta como hecha o si lo revisa el equipo.
  const dePlan = c.plan && !c.dep ? c.plan : null, sinDar = c.st === "done" && c.noshow, repF = c.repuestaDia ? diaCorto(es, c.repuestaDia).split(", ").join(es ? " " : ", ") : "";
  const cxPlan = !dePlan ? null : c.repuesta ? `/cita/${c.repuesta}` : devPlan && !c.planCuenta ? `/plan/${dePlan}` : null;
  if (dePlan && c.st === "done" && c.noshow) H.done = [H.done![0], H.done![1], H.done![2], H.done![3], `${E2(`${c.negocio.nombre} fue a tu casa y no encontró a nadie. `, `${c.negocio.nombre} went to your home and found no one. `)}${c.repuesta ? E2("Tu plan repone esta visita sin costo. Si vuelve a pasar, con esa o con otra del mes, cuenta como hecha.", "Your plan makes up this visit at no cost. If it happens again, with that one or another this month, it counts as done.") : c.planCuenta ? E2("Tu plan ya repuso una visita, así que esta cuenta como hecha.", "Your plan already made up a visit, so this one counts as done.") : c.planQuitada === "no" ? E2("La visita que la reponía se quitó con el cambio de tu plan.", "The visit that made it up was removed when your plan changed.") : c.planQuitada ? E2("La visita que la reponía se quitó porque ese mes no se cobró. Si se cobra, te ponemos otra y te avisamos.", "The visit that made it up was removed because that month was not charged. If it is charged, we set another one and let you know.") : E2("No pudimos poner otra fecha sola: nuestro equipo lo revisa.", "We could not set a new date automatically: our team is reviewing it.")}`, H.done![5], H.done![6], H.done![7]];
  // 24 dic · Avisó que no estaría y no pudieron entrar: por qué, y hasta cuándo puede contestar (la misma espera que «No llegó», c.falto). Lo que conteste lo revisa el equipo.
  const aus = c.st === "done" && c.noshow ? c.ausencia : null;
  if (aus) { const con = c.dep && cobrado && queda > 0, D = dinero(queda), vuelveD = !!c.falto?.vuelve, viva = !!c.falto?.detenido || !!c.falto?.puede, tinta = viva ? "var(--tl-pro-ink)" : "var(--tl-danger)", det = devPlan ? ` ${devPlan}` : !con ? vuelveD && c.dep && c.devuelto ? E2(` Tu depósito de ${dinero(c.devuelto)} volvió a tu tarjeta.`, ` Your ${dinero(c.devuelto)} deposit went back to your card.`) : "" : vuelveD ? E2(` Tu depósito de ${D} vuelve a tu tarjeta.`, ` Your ${D} deposit goes back to your card.`) : E2(` Tu depósito de ${D} está detenido.`, ` Your ${D} deposit is on hold.`);
    H.done = ["warning", viva ? "bg-pro/[.18]" : "bg-danger/10", tinta, E2("No pudieron entrar", "They could not get in"),
      `${E2(`${c.negocio.nombre} dice: ${aus.motivo.es}.`, `${c.negocio.nombre} says: ${aus.motivo.en}.`)}${c.falto?.puede ? `${det}${E2(" Si no fue así, dilo aquí abajo.", " If that is not right, say so below.")}${!vuelveD && c.dep && cobrado && queda > 0 ? E2(" Si no contestas, se queda con el negocio.", " If you do not answer, the business keeps it.") : ""}`
        : vuelveD ? `${det || E2(" No se cobró nada.", " Nothing was charged.")}${c.ayuda && c.ayuda.st !== "resolved" ? E2(" Ya contestaste y lo revisa el equipo de To'Latino.", " You answered and the To'Latino team is reviewing it.") : ""}` : viva ? `${E2(" Ya contestaste y lo revisa el equipo de To'Latino.", " You answered and the To'Latino team is reviewing it.")}${det}` : c.dep && cobrado && queda > 0 ? E2(` El depósito de ${D} se queda con el negocio.`, ` The ${D} deposit stays with the business.`) : devPlan ? det : E2(" No se cobró nada.", " Nothing was charged.")}`,
      E2("NO PUDIERON ENTRAR", "COULD NOT GET IN"), viva ? "bg-pro/20" : "bg-danger/10", tinta]; }
  if (c.rubro && c.st === "ok" && !c.paso) H.ok = ["check", "bg-signal/[.18]", "var(--tl-open-text)", aDom ? E2("Visita confirmada", "Visit confirmed") : E2("Cita confirmada", "Booking confirmed"),
    aDom ? `${E2(`${cap(diaL)}: llega entre ${win}.`, `${cap(diaL)}: arrives between ${win}.`)}${c.con ? E2(` Va ${c.con.nombre}.`, ` ${c.con.nombre} is coming.`) : ""}` : `${cap(diaL)}${E2(" a las ", " at ")}${horaL(c.m)}${c.veh ? ` · ${c.veh}` : ""}.`, E2("CONFIRMADA", "CONFIRMED"), "bg-signal/20", "var(--tl-open-text)"];
  // Doctores (4j): el seguro manda en los textos; nada se cobra en la app.
  const sal = c.salud;
  if (sal) {
    H.pend = ["clock", "bg-pro/[.18]", "var(--tl-pro-ink)", E2("Solicitud enviada", "Request sent"), `${sal.acepta ? `${E2("Revisan tu seguro.", "They check your insurance.")} ` : ""}${cuando} ${E2("No se ha cobrado nada.", "Nothing has been charged.")}`, E2("PENDIENTE DE CONFIRMAR", "WAITING FOR CONFIRMATION"), "bg-pro/20", "var(--tl-pro-ink)"];
    if (sal.seg) H.pend = ["warning", "bg-pro/[.18]", "var(--tl-pro-ink)", E2("No aceptan tu seguro", "They do not take your insurance"), E2(`La hora sigue guardada${sal.segHasta ? ` hasta las ${sal.segHasta}` : ` ${horasTxt(sal.segH, true)}`}. ${sal.sin ? "Puedes seguir con el precio sin seguro o buscar otro lugar." : "Aquí no atienden sin seguro: cambia de seguro o busca otro lugar."}`, `Your time is held${sal.segHasta ? ` until ${sal.segHasta}` : ` ${horasTxt(sal.segH, false)}`}. ${sal.sin ? "You can continue at the uninsured price or find another place." : "They do not see uninsured patients: change insurance or find another place."}`), E2("NO ACEPTAN TU SEGURO", "INSURANCE NOT ACCEPTED"), "bg-pro/20", "var(--tl-pro-ink)"];
    H.ok = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("Cita confirmada", "Visit confirmed"), `${cap(diaL)}${E2(" a las ", " at ")}${horaL(c.m)}. ${sal.acepta ? E2("Aceptaron tu seguro. ", "They took your insurance. ") : ""}${queLlevar({ tele: sal.tele, seguro: sal.acepta, sinid: sal.sinid || sal.para === "mascota" }, es)}`, E2("CONFIRMADA", "CONFIRMED"), "bg-signal/20", "var(--tl-open-text)"];
    H.done = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("Cita terminada", "Visit done"), `${cap(diaL)}${E2(" con ", " with ")}${withL}. ${E2("Pagaste en la consulta.", "You paid at the visit.")}`, E2("TERMINADA", "DONE"), "bg-signal/20", "var(--tl-open-text)"];
    // Sin marcar, o con su «No llegó» ya borrado (6 meses): las dos se leen igual, y las dos son verdad.
    if (c.sinMarcar) H.exp = ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("Tu cita ya pasó", "Your visit is over"), E2("Aquí no queda cómo terminó. No se cobró nada en la app.", "How it ended is not kept here. Nothing was charged in the app."), E2("YA PASÓ", "PAST"), "bg-ink/[.06]", "rgba(11,14,18,.6)"];
    if (c.noshow) H.done = ["warning", "bg-pro/[.18]", "var(--tl-pro-ink)", E2("No llegaste a tu cita", "You missed your visit"), E2(`Así lo marcó ${c.negocio.nombre}. No se cobró nada en la app. Si sí fuiste, llámalos.`, `${c.negocio.nombre} marked it this way. Nothing was charged in the app. If you did go, call them.`), E2("NO LLEGASTE", "MISSED"), "bg-pro/20", "var(--tl-pro-ink)"];
  }
  // Profesionales (4l): la consulta; nada se cobra en la app.
  const prof = c.pro;
  if (prof) {
    H.pend = ["clock", "bg-pro/[.18]", "var(--tl-pro-ink)", E2("Solicitud enviada", "Request sent"), `${cuando} ${E2("No se ha cobrado nada.", "Nothing has been charged.")}`, E2("PENDIENTE DE CONFIRMAR", "WAITING FOR CONFIRMATION"), "bg-pro/20", "var(--tl-pro-ink)"];
    const tot = prof.total, tl = tot ? dinero(tot.total) + nm(conGob(gobDe(tot, prof.gx), dinero)) : "";
    if (prof.una) {
      H.ok = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("Cita confirmada", "Appointment confirmed"), `${cap(diaL)}${E2(" a las ", " at ")}${horaL(c.m)}. ${prof.modo === "oficina" ? E2("Trae tu identificación y lo que haga falta para tu cita.", "Bring your ID and whatever your appointment needs.") : E2("Escríbele a la oficina en Mensajes para acordar el enlace o la llamada.", "Message the office to agree on the link or the call.")}`, E2("CONFIRMADA", "CONFIRMED"), "bg-signal/20", "var(--tl-open-text)"];
      H.done = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("Cita terminada", "Appointment done"), prof.disputa ? E2(`${c.negocio.nombre} marcó que no llegaste y tú dijiste que sí. Quedó escrito lo que dijo cada uno.`, `${c.negocio.nombre} marked a no-show and you said you were there. What each of you said is on record.`) : E2(`${c.negocio.nombre} la marcó como hecha. Si no fue así, pide ayuda aquí abajo.`, `${c.negocio.nombre} marked it as done. If that is not right, ask for help below.`), E2("TERMINADA", "DONE"), "bg-signal/20", "var(--tl-open-text)"];
    } else if (c.paso === "consulted") H.ok = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("Pasó tu consulta", "Your consultation is done"), E2("La oficina te manda el total por escrito. Nada se cobra hasta que lo aceptes.", "The office sends you the written total. Nothing is charged until you accept."), E2("CONSULTA HECHA", "CONSULTATION DONE"), "bg-signal/20", "var(--tl-open-text)"];
    else if (c.paso === "quote" && tot) H.ok = ["dollar", "bg-pro/[.18]", "var(--tl-pro-ink)", E2(`Te mandaron el total: ${tl}`, `Your total: ${tl}`), E2("Revísalo con calma. Nada se cobra hasta que lo aceptes.", "Review it calmly. Nothing is charged until you accept."), E2("TOTAL POR ESCRITO", "TOTAL IN WRITING"), "bg-pro/20", "var(--tl-pro-ink)"];
    else if (c.paso === "hired") H.ok = ["check", "bg-signal/[.18]", "var(--tl-open-text)", (prof.legal ? E2(`Tu trámite está en manos de ${c.con?.nombre ?? c.negocio.nombre}`, `Your case is with ${c.con?.nombre ?? c.negocio.nombre}`) : E2(`Tu trabajo está en manos de ${c.con?.nombre ?? c.negocio.nombre}`, `Your job is with ${c.con?.nombre ?? c.negocio.nombre}`)), E2(`Total por escrito: ${(tot ? dinero(totalConExtras(tot)) + conGob(gobDe(tot, prof.gx), dinero).es : dinero(c.total))}. Si algo cambia, te piden tu OK primero.`, `Written total: ${(tot ? dinero(totalConExtras(tot)) + conGob(gobDe(tot, prof.gx), dinero).en : dinero(c.total))}. If anything changes, they ask for your OK first.`), E2("CONTRATADO", "HIRED"), "bg-signal/20", "var(--tl-open-text)"];
    else H.ok = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("Consulta confirmada", "Consultation confirmed"),     `${cap(diaL)}${E2(" a las ", " at ")}${horaL(c.m)}. ${prof.modo === "oficina" ? (prof.legal ? E2("Trae tu identificación y los papeles de tu trámite.", "Bring your ID and the papers for your case.") : E2("Trae lo que quieras que vean o arreglen.", "Bring whatever you want them to look at or fix.")) : E2("Escríbele a la oficina en Mensajes para acordar el enlace o la llamada.", "Message the office to agree on the link or the call.")}`, E2("CONFIRMADA", "CONFIRMED"), "bg-signal/20", "var(--tl-open-text)"];
    if (c.st === "done" && !prof.una) H.done = c.paso === "nohire" ? ["check", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("No contrataste", "You did not hire"), c.total ? E2(`Solo pagaste la consulta: ${dinero(c.total)}.`, `You only paid the consultation: ${dinero(c.total)}.`) : E2("Solo fue la consulta.", "It was only the consultation."), E2("TERMINADA", "DONE"), "bg-ink/[.06]", "rgba(11,14,18,.6)"]
      : ["check", "bg-signal/[.18]", "var(--tl-open-text)", prof.legal ? E2("Trámite terminado", "Case finished") : E2("Trabajo terminado", "Job finished"), prof.legal ? E2(`${c.negocio.nombre} terminó tu trámite.`, `${c.negocio.nombre} finished your case.`) : E2(`${c.negocio.nombre} terminó tu trabajo.`, `${c.negocio.nombre} finished your job.`), E2("TERMINADO", "FINISHED"), "bg-signal/20", "var(--tl-open-text)"];
    const sale = cabezaSalida(c, es);
    if (sale) H[c.st] = sale;
  }
  // POR-8 (23 dic) · «No llegó» en el local, en la consulta o en la oficina: se dice eso y lo que pasó con el depósito; no hay «terminada», ni saldo por pagar, ni reseña.
  const falto = c.st === "done" && c.noshow;
  if (falto && !aDom && !sal) H.done = ["warning", "bg-danger/10", "var(--tl-danger)", E2("Marcaron que no llegaste", "You were marked as a no-show"),
    `${E2(`${c.negocio.nombre} marcó que no llegaste a tu cita del ${diaL} a las ${horaL(c.m)}. `, `${c.negocio.nombre} marked that you did not come to your booking on ${diaL} at ${horaL(c.m)}. `)}${c.falto?.detenido && cobrado && queda > 0
      ? E2(`Tu depósito de ${dinero(queda)} está detenido${c.falto.puede ? ": si sí fuiste, dilo aquí abajo" : " mientras se resuelve lo que dijiste"}.`, `Your ${dinero(queda)} deposit is on hold${c.falto.puede ? ": if you did come, say so below" : " while what you said is resolved"}.`) : c.falto?.puede ? E2("Si sí fuiste, dilo aquí abajo.", "If you did come, say so below.") : cobrado && queda > 0
      ? E2(`El depósito de ${dinero(queda)} se lo queda el negocio. Si no fue así, pide ayuda aquí abajo.`, `The business keeps the ${dinero(queda)} deposit. If that is not right, ask for help below.`) : E2("No se cobró nada. Si no fue así, pide ayuda aquí abajo.", "Nothing was charged. If that is not right, ask for help below.")}`,
    E2("NO LLEGASTE", "NO-SHOW"), "bg-danger/10", "var(--tl-danger)"];
  // BEL-44 · Ya quedó que sí fue: ni «no llegaste» ni «no se cobró nada» cuando sí se cobró; `dev` dice lo que pasó con su dinero.
  if (falto && c.falto?.aceptado) H.done = ["check", "bg-signal/[.18]", "var(--tl-open-text)", aDom ? E2("Vale lo que dijiste", "Your word stands") : E2("Quedó que sí fuiste", "It stands that you came"),
    `${E2(`Tu cita con ${c.negocio.nombre} del ${diaL} a las ${horaL(c.m)}. `, `Your booking with ${c.negocio.nombre} on ${diaL} at ${horaL(c.m)}. `)}${dev}`, E2("RESUELTA", "RESOLVED"), "bg-signal/[.18]", "var(--tl-open-text)"];
  const cu = cabezaCita(urg, c.numero, es); // una urgencia: lo suyo (quién va, ¿llegó?, se está buscando a otro)
  const [ic, icBg, icFg, t, line, pill, pillBg, pillFg] = cu ? [cu[0], cu[1], cu[2], cu[4], cu[5], cu[3], cu[1], cu[2]] : H[c.st];
  const pend = c.st === "pend", ok = c.st === "ok", alt = c.st === "alt", done = c.st === "done", dead = c.st === "no" || c.st === "exp" || c.st === "cx";
  const steps = [{ label: E2("Solicitud enviada", "Request sent"), time: horaL(c.enviada), state: "done" },
    { label: pend ? `${E2("Esperando a ", "Waiting for ")}${who1}` : ok || done ? (c.auto ? E2("Confirmada al instante", "Confirmed instantly") : `${E2("Confirmada por ", "Confirmed by ")}${who1}`) : alt ? E2("Propuso otra hora", "Proposed another time") : c.st === "no" ? E2("No pudo tomarla", "Could not take it") : c.sinMarcar ? (sal ? E2("Ya pasó", "Past") : E2("Quedó sin marcar", "Left unmarked")) : c.st === "exp" ? E2("Sin respuesta", "No reply") : E2("Cancelada", "Cancelled"),
      time: c.st === "cx" ? (c.cancelada != null ? horaL(c.cancelada) : "") : c.contestada != null ? horaL(c.contestada) : pend && c.plazo?.abierto ? `~${mins.toUpperCase()}` : "", state: pend || alt ? "current" : "done" },
    ...(dead ? [] : [{ label: E2("Tu cita", "Your appointment"), time: `${diaS} ${horaL(c.m)}`.toUpperCase(), state: done ? "done" : ok ? "current" : "next" }, falto ? { label: c.falto?.aceptado ? aDom ? E2("Vale lo que dijiste", "Your word stands") : E2("Quedó que sí fuiste", "It stands that you came") : aDom ? E2("No había nadie", "Nobody home") : E2("Marcaron que no llegaste", "Marked as a no-show"), time: "", state: "done" } : { label: `${E2("Calificas a ", "You rate ")}${who1}`, time: "", state: done ? "current" : "next" }])];
  // AUT-71 · «Cancelada» lleva su hora; si antes la habían confirmado, eso también se ve, con la suya.
  if (c.st === "cx" && c.contestada != null && c.cxRazon !== "alt_no" && c.cxRazon !== "alt_vencida") steps.splice(1, 0, { label: c.auto ? E2("Confirmada al instante", "Confirmed instantly") : `${E2("Confirmada por ", "Confirmed by ")}${who1}`, time: horaL(c.contestada), state: "done" });
  // Auto y Hogar: el camino de la visita (diseño: en camino → en tu casa / en el taller → trabajando → listo).
  if (c.rubro && (ok || done) && !c.noshow) {
    // 21 dic (Auto D-3) · La hora de cada paso que ya pasó (de los eventos de la lista blanca; hoy solo la hora, otro día con su fecha).
    const horaPaso = (p: string) => { const x = c.prog.find((z) => z.p === p); return x ? `${x.dia ? `${E2(x.dia.es, x.dia.en)} ` : ""}${x.hora}`.toUpperCase() : ""; };
    // H-1b (P3) · «Precio aprobado» solo si la persona aprobó uno: ya trabajando o terminada sin estimado aprobado, ese paso no existió y no sale.
    const aprob = c.est?.estimado?.st === "answered" && c.est.estimado.lineas.some((l) => l.dec === "ok");
    const ce = !!c.est?.conEst && (aprob || !(done || ["work", "xtra", "ready"].includes(c.paso ?? ""))), ORD = [...(aDom ? ["road", "in"] : ["in"]), ...(ce ? ["est"] : []), "work", "ready"], k = done ? ORD.length : c.paso ? ORD.indexOf(c.paso === "xtra" ? "work" : c.paso) : -1;
    const LB: Record<string, string> = { road: E2("Va en camino", "On the way"), in: autoDom ? E2("Donde está tu carro", "Where your car is") : auto ? E2("En el taller", "At the shop") : E2("En tu casa", "At your home"), est: aprob ? (auto ? E2("Estimado aprobado", "Estimate approved") : E2("Precio aprobado", "Price approved")) : auto ? E2("Estimado y tu OK", "Estimate and your OK") : E2("Precio y tu OK", "Price and your OK"), work: E2("Trabajando", "In progress"), ready: auto && !autoDom ? E2("Listo para recoger", "Ready for pickup") : c.est?.estimado?.st === "answered" && !aprob ? E2("Visita terminada", "Visit done") : E2("Terminado · revisa el trabajo", "Done · check the work") };
    steps.splice(2, steps.length - 2, ...ORD.map((p, j) => ({ label: LB[p]!, time: j === 0 && !c.paso && !done ? `${diaS} ${aDom ? win : horaL(c.m)}`.toUpperCase() /* AUT-11 · aprobado, la hora es la de tu OK, no la del envío */ : horaPaso(p === "est" && aprob ? "work" : p), state: j < k ? "done" : j === k ? (done ? "done" : "current") : "next" })),
      { label: `${E2("Calificas a ", "You rate ")}${who1}`, time: "", state: done ? "current" : "next" });
  }
  // Profesionales (4l): consulta → total por escrito → contratado → terminado.
  if (prof?.una && c.noshow) steps.splice(2, steps.length - 2, { label: E2("No llegaste", "No-show"), time: "", state: "done" });
  else if (prof && !prof.una && (ok || done) && !falto) {
    const ORD = ["consulted", "quote", "hired", "done"], FIN: Record<string, [number, string]> = { nohire: [2, E2("No contrataste", "You did not hire")], sintotal: [1, E2("No te mandaron el total", "No total was sent")], sinterminar: [3, E2("Cerrado sin terminar", "Closed unfinished")], noshow: [0, E2("No llegaste", "No-show")] };
    const corte = done ? FIN[c.paso ?? ""] : undefined, k = done ? (corte ? corte[0] : 4) : Math.max(0, ORD.indexOf(c.paso ?? ""));
    const LB = [E2("Consulta", "Consultation"), E2("Total por escrito", "Total in writing"), E2("Contratado", "Hired"), E2("Terminado", "Finished")];
    // Una salida corta el camino donde quedó: lo que ya no va a pasar no se enseña como pendiente.
    steps.splice(2, steps.length - 2, ...LB.slice(0, corte ? corte[0] + 1 : 4).map((label, j) => ({ label: corte && j === corte[0] ? corte[1] : label, time: j === 0 && !c.paso ? `${diaS} ${horaL(c.m)}`.toUpperCase() : "", state: j < k ? "done" : j === k && !done ? "current" : corte ? "done" : "next" })));
  }
  const optL = c.opts.map((o) => nm(o.o)).join(" · "), addL = c.adds.map((a) => nm(a.name)).join(" · ");
  const paraL = c.para === "me" ? yo : `${c.nombre ?? (c.para === "kid" ? E2("Tu hijo o hija", "Your child") : E2("Otra persona", "Someone else"))}${c.para === "kid" && c.edad ? ` · ${c.edad}${E2(" años", " yrs")}` : ""}`;
  const cantL = cantidadTexto(c.cant, es);
  // CZ (22 dic) · La visita o el presupuesto que el negocio marcó «Gratis» se dice así, no «$0»; con un estimado o extras, el dinero es el del estimado.
  // S-107 · Hasta que contesta el estimado manda lo de la reserva (precioVivo): su precio, o su rango.
  const conE = !!c.est && (c.est.estimado?.st === "answered" || c.est.extras.length > 0), cot = c.cotizado && c.st !== "done" && !conE ? rangoCot(c.cotizado.lo, c.cotizado.hi) : null;
  const siNo = c.est && !c.est.estimado && !c.est.extras.length && c.st !== "done" ? c.est.siNo : 0, siNoTot = siNo ? c.total + (c.rubro === "auto" ? siNo : 0) : 0; // 24 dic · «gratis si lo arreglan», mientras no hay estimado (el diagnóstico va en $0: su «si no» se suma)
  // HGR-40 (24 dic) · La visita a $0: «Gratis» solo si el negocio la marcó; si no, «Sin cargo de visita», con su depósito si lo lleva.
  const conEst = !!c.est && (!!c.est.estimado || c.est.extras.length > 0), enPlan = !!c.plan && c.total === 0 && !conEst;
  const cero = !enPlan && !conEst && !siNo && !c.desde && q?.visita ? visitaCero(q.visita, es) : c.gratis && c.total === 0 && !c.dep && !conEst && !c.desde ? visitaCero({ gratis: true }, es) : null;
  const rows = [[E2("SERVICIO", "SERVICE"), `${nm(c.svc)}${cantL ? ` · ${cantL}` : ""}${optL ? ` · ${optL}` : ""}`], ...(addL ? [["EXTRAS", addL]] : []), [E2("CUÁNDO", "WHEN"), `${cap(diaL)} · ${horaSola(c.m)} – ${horaL(urg && c.win != null ? c.win : c.m + c.dur) /* AUT-74 · una urgencia, su ventana de llegada: la misma del panel */}${enTz}`],
    [E2("CON", "WITH"), withL], ...(c.veh ? [[E2("VEHÍCULO", "VEHICLE"), c.veh]] : []),
    // B3 · placa y VIN de tu vehículo, «va por seguro» y tus respuestas a las preguntas del servicio.
    ...(c.placa ? [[E2("PLACA", "PLATE"), c.placa]] : []), ...(c.vin ? [["VIN", c.vin]] : []), ...(c.seguro != null ? [[E2("VA POR SEGURO", "INSURANCE CLAIM"), c.seguro ? E2("Sí", "Yes") : E2("No", "No")]] : []),
    ...c.respuestas.map((x) => [nm(x.q), x.a]), [E2("DÓNDE", "WHERE"), c.casa ?? (c.lugar ? `${bellDom ? E2("A domicilio · ", "At your place · ") : ""}` +  `${c.lugar.texto}${c.lugar.ref ? ` · ${c.lugar.ref}` : ""}` : null) ?? (aDom ? (hogar ? E2("En tu casa", "At your home") : bellDom ? E2("A domicilio", "At your place") : E2("Donde está tu carro", "Where your car is")) : null) ?? c.negocio.direccion ?? (c.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : c.negocio.nombre)], ...(c.lugar?.dest ? [[E2("ENTREGAR EN", "DELIVER TO"), c.lugar.dest.texto]] : []) /* AUT-77 · a dónde lo llevan */, ...(c.rubro ? [] : [[E2("PARA", "FOR"), paraL]]), ...(c.nota ? [[E2("NOTA", "NOTE"), c.nota]] : []), ...(c.pre?.visita != null ? [[E2("TU PRESUPUESTO", "YOUR ESTIMATE"), rangoCot(c.pre.lo, c.pre.hi)]] : c.pre && c.desde && !c.cotizado ? [[E2("TE COTIZARON", "YOU WERE QUOTED"), rangoCot(c.pre.lo, c.pre.hi)]] : []), [(c.pre?.visita != null || (cero && !cero.gratis)) && !conEst && c.st !== "done" ? E2("LA VISITA", "THE VISIT") : "TOTAL", enPlan ? E2("Incluida en tu plan", "Included in your plan") : cero ? cero.largo : !conE && c.est?.estimado?.st === "sent" ? `${c.desde && c.total > 0 ? `${precioCitaL(c.total, c, es)} · ` : ""}${E2("Por aprobar", "To approve")}` : siNo ? E2(`Gratis con el arreglo · si no, ${dinero(siNoTot)}`, `Free with the repair · otherwise ${dinero(siNoTot)}`) : precioCitaL(c.total, c, es)]];
  // AUT-34 · No se hizo el trabajo: no hay un total que parezca por pagar.
  if (c.st === "done" && c.noshow && c.rubro) rows.pop();
  if (prof) {
    const MO: Record<string, string> = { oficina: E2("En la oficina", "At the office"), video: E2("Por video", "By video"), telefono: E2("Por teléfono", "By phone") };
    rows.splice(0, rows.length, [E2("SERVICIO", "SERVICE"), `${nm(c.svc)}${optL ? ` · ${optL}` : ""}`], [E2("CUÁNDO", "WHEN"), `${cap(diaL)} · ${horaSola(c.m)} – ${horaL(c.m + c.dur)}`], [E2("CÓMO", "HOW"), MO[prof.modo] ?? ""],
      [E2("CON", "WITH"), c.con?.nombre ?? E2("El primero libre", "First available")], [E2("DÓNDE", "WHERE"), prof.modo === "oficina" ? c.negocio.direccion ?? (c.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : c.negocio.nombre) : E2("A distancia", "Remote")], [E2("PRECIO", "PRICE"), nm(prof.precio)]);
  }
  if (sal) {
    const PA: Record<string, string> = { yo: E2("Para mí", "For me"), hijo: E2("Para mi hijo o hija", "For my child"), otro: E2("Para otra persona", "For someone else"), mascota: E2("Tu mascota", "Your pet") };
    const mas = sal.para === "mascota"; // DO-2 · en el veterinario no hay seguro
    rows.splice(0, rows.length, [E2("SERVICIO", "SERVICE"), nm(c.svc)], ...(sal.ses ? [[E2("SESIÓN", "SESSION"), E2(`${sal.ses.n} de ${sal.ses.de} de tu paquete`, `${sal.ses.n} of ${sal.ses.de} in your package`)] as [string, string]] : []), [E2("CUÁNDO", "WHEN"), `${cap(diaL)} · ${horaSola(c.m)} – ${horaL(c.m + c.dur)}`], [E2("CON", "WITH"), c.con?.nombre ?? E2("El primero libre", "First available")],
      ...(!mas && nm(sal.seguro) ? [[E2("SEGURO", "INSURANCE"), nm(sal.seguro)] as [string, string]] : []), ...(sal.para ? [[mas ? E2("PARA", "FOR") : E2("PACIENTE", "PATIENT"), PA[sal.para] ?? ""]] : []), [E2("DÓNDE", "WHERE"), sal.tele ? E2("Por video", "By video") : c.negocio.direccion ?? (c.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : c.negocio.nombre)], [E2("EN LA CONSULTA", "AT THE VISIT"), nm(sal.precio)]);
  }
  // HGR-14 · Lo que se paga en persona sale de la cuenta del servidor (lib/cita-cuenta.ts), la misma del panel del negocio.
  // 24 dic · Un depósito que no se cobró (ni se va a cobrar) no se descuenta: se paga el total.
  const dep = c.pago === "failed" || (c.pago === "released" && (ok || done)) ? 0 : q?.deposito ?? c.dep;
  const rest = q ? q.persona : c.total, porQue = cuentaTxt(es, q), volvioT = q?.devuelto ?? 0, tarjeta = c.tarjeta ?? E2("tu tarjeta", "your card");
  const restW = silla && c.con && !bellDom ? E2(`en la silla de ${c.con.corto}`, `at ${c.con.corto}'s chair`) : aDom ? E2("al terminar la visita", "when the visit is done") : E2("en el local", "at the shop");
  // 25 dic (Autos y Hogar) · Negocio que cobra con tarjeta, antes del estimado: el resto no se paga en persona, se retiene al responderlo.
  const conTj = !done && !porQue && pagaAlResponder(c.rubro, c.est, c.paso), tjK = c.rubro === "hogar" ? E2("Al responder el precio completo", "When you answer the full price") : E2("Al responder el estimado", "When you answer the estimate");
  const tjT = E2(`Lo que falte se retiene en tu tarjeta y se cobra al terminar.${partePersona(es, c.est)} Si no llegas a responder uno, lo pagas ${restW}.`, `What is left is held on your card and charged when they finish.${partePersona(es, c.est)} If you do not get to answer one, you pay ${restW}.`);
  const plata: [string, string, string, string, string][] = [], descDep = !!c.dep && !(q?.banco && !q.deposito); // S-133 · el que devolvió el banco ya no se resta
  if (c.dep) {
    // 25 nov (restos de la clase) · Un cobro que no se hizo (failed) dice eso en cualquier estado, nunca «cobrado» ni «pagado»; mientras espera respuesta,
    // lo retenido se dice retenido (se cobra al confirmar) y nada promete «se devuelve» antes de que pase.
    if (c.pago === "failed") plata.push(["warning", E2("El depósito no se cobró", "The deposit was not charged"), dinero(c.cobro), "var(--tl-danger)", `${tarjeta}${ok ? E2(" · no se te cobró nada: pagas el total con el negocio", " · you were not charged: you pay the full amount to the business") : E2(" · el cobro no se hizo", " · the charge did not go through")}`]);
    else if (pend || alt) {
      if (c.pago === "held") plata.push(["card", E2("Depósito retenido", "Deposit held"), dinero(c.cobro), "var(--tl-pro-ink)", `${tarjeta}${alt ? E2(" · se cobra solo si aceptas la otra hora", " · charged only if you accept the new time") : E2(" · se cobra solo si confirman", " · charged only if they confirm")}`]);
      else if (cobrado) plata.push(["card", E2("Depósito cobrado", "Deposit charged"), dinero(c.cobro), "var(--tl-pro-ink)", tarjeta]);
    } else if (falto && cobrado) {
      if (queda > 0) plata.push(c.falto?.vuelve ? ["clock", E2("Vuelve a tu tarjeta", "Goes back to your card"), dinero(queda), "var(--tl-pro-ink)", `${tarjeta}${E2(" · se manda sola", " · sent automatically")}`] : c.falto?.detenido ? ["clock", E2("Depósito detenido", "Deposit on hold"), dinero(queda), "var(--tl-pro-ink)", E2("No es de nadie hasta que se resuelva", "It belongs to no one until this is resolved")] : ["warning", `${E2("Se queda con ", "Kept by ")}${who1}`, dinero(queda), "var(--tl-danger)", aDom ? E2("No había nadie", "Nobody home") : E2("No llegaste", "No-show")]);
      if (c.devuelto) plata.push(["check", E2("Depósito devuelto", "Deposit refunded"), dinero(c.devuelto), "var(--tl-open-text)", tarjeta]);
    } else if (ok || done) {
      // Confirmada con la captura que no salió (el cobro sigue retenido): retenido, nunca «pagado».
      // HGR-49 · Lo que el banco devolvió por la disputa no sigue pagado: va en su fila, y aquí solo queda el resto.
      const delBanco = Math.min(c.cobro, c.banco.devolvio);
      const yaDesc = `${c.dep && cobrado ? E2(" · se descontó del total", " · was taken off the total") : ""}`; // cita cerrada: en pasado, y solo si el depósito se cobró
      if (delBanco && cobrado) plata.push(["check", E2("Te lo devolvió tu banco", "Returned by your bank"), dinero(delBanco), "var(--tl-open-text)", E2("Por la disputa", "Through the dispute")]);
      if (!cobrado || delBanco < c.cobro)
      if (cobrado) plata.push(["check", E2("Depósito pagado", "Deposit paid"), dinero(c.cobro - delBanco), "var(--tl-open-text)", delBanco ? `${tarjeta}${E2(" · lo que queda después de la disputa", " · what is left after the dispute")}` : `${tarjeta}${q?.banco && !q.deposito ? E2(" · ya no se descuenta del total", " · no longer comes off the total") : q && q.deposito < c.cobro ? limpio && done ? E2(` · se descontaron ${dinero(q.deposito)} del total`, ` · ${dinero(q.deposito)} was taken off the total`) : E2(` · se descuentan ${dinero(q.deposito)} del total`, ` · ${dinero(q.deposito)} taken off the total`) : limpio && done ? yaDesc : E2(" · se descuenta del total", " · taken off the total")}`]);
      else if (c.pago === "held") plata.push(["clock", E2("Depósito retenido", "Deposit held"), dinero(c.cobro), "var(--tl-pro-ink)", `${tarjeta}${E2(" · todavía no se cobró", " · not charged yet")}`]);
      else if (c.pago === "refunded") plata.push(["check", E2("Depósito devuelto", "Deposit refunded"), dinero(c.devuelto), "var(--tl-open-text)", tarjeta]);
      if (volvioT > 0 && cobrado) plata.push(["check", E2("Volvió a tu tarjeta", "Back on your card"), dinero(volvioT), "var(--tl-open-text)", `${tarjeta}${E2(" · 3 a 5 días hábiles", " · 3 to 5 business days")}`]);
      if (done && vuelve > volvio && cobrado) plata.push(fallida ? ["warning", E2("La devolución no salió", "The refund did not go through"), dinero(fallida), "var(--tl-danger)", E2("Escríbenos en Soporte", "Write to us in Support")]
          : ["clock", E2("Vuelve a tu tarjeta", "Goes back to your card"), dinero(vuelve - volvio), "var(--tl-pro-ink)", `${tarjeta}${E2(" · se manda sola", " · sent automatically")}`]);
    }
    // 9v (sexta tanda) · Cada fila con lo que está en la base: nunca «Depósito devuelto» por una retención, ni «Se queda» por una devolución que no salió.
    else if (c.perdio) plata.push(["warning", `${E2("Se queda con ", "Kept by ")}${who1}`, dinero(queda), "var(--tl-danger)", E2("Cancelación tardía", "Late cancellation")]);
    else if (c.pago === "held") plata.push(["clock", E2("Depósito retenido", "Deposit held"), dinero(c.cobro), "var(--tl-pro-ink)", `${tarjeta}${E2(" · todavía no se soltó: la seguimos soltando sola", " · not released yet: we keep releasing it automatically")}`]);
    else if (c.pago === "released") plata.push(["check", E2("Retención soltada", "Hold released"), dinero(c.cobro), "var(--tl-open-text)", `${tarjeta}${E2(" · no se cobró nada", " · nothing was charged")}`]);
    else if (c.pago) {
      if (c.devuelto) plata.push(["check", E2("Depósito devuelto", "Deposit refunded"), dinero(c.devuelto), "var(--tl-open-text)", `${tarjeta}${E2(" · 3 a 5 días hábiles", " · 3 to 5 business days")}`]);
      if (camino) plata.push(["clock", E2("Devolución en camino", "Refund on its way"), dinero(camino), "var(--tl-pro-ink)", `${tarjeta}${E2(" · se manda sola", " · sent automatically")}`]);
      if (fallida) plata.push(["warning", E2("La devolución no salió", "The refund did not go through"), dinero(fallida), "var(--tl-danger)", E2("Escríbenos en Soporte", "Write to us in Support")]);
      if (c.banco.abierta) plata.push(["clock", E2("En disputa con tu banco", "In dispute with your bank"), dinero(queda), "var(--tl-pro-ink)", E2("Tu banco lo está resolviendo", "Your bank is resolving it")]);
      else if (c.banco.devolvio) plata.push(["check", E2("Te lo devolvió tu banco", "Returned by your bank"), dinero(c.banco.devolvio), "var(--tl-open-text)", E2("Por la disputa", "Through the dispute")]);
      if (!soloBanco) {
        if (vuelveSolo) plata.push(["clock", E2("Vuelve a tu tarjeta", "Goes back to your card"), dinero(queda), "var(--tl-pro-ink)", `${tarjeta}${E2(" · se manda sola", " · sent automatically")}`]);
        else if (!c.devuelto && !camino && !fallida) plata.push(["warning", E2("Depósito cobrado", "Deposit charged"), dinero(c.cobro), "var(--tl-danger)", E2("Escríbenos en Soporte", "Write to us in Support")]);
      }
    }
  }
  const ayudaPro = prof?.una ? E2("Ayuda con la cita", "Appointment help") : prof && !prof.legal ? E2("Ayuda con el trabajo", "Job help") : E2("Ayuda con el trámite", "Case help");
  // D6 · El dinero suma lo mismo que el total aceptado: lo de la oficina y, aparte, lo del gobierno. Antes de contratar, el precio de lo que pidió.
  if (falto && !sal) { if (!plata.length && plataPlan) plata.push([...plataPlan, devPlan!]); else if (!plata.length) plata.push(["check", E2("No se cobró nada", "Nothing was charged"), "$0", "var(--tl-ink)", c.falto?.aceptado ? E2("No habías pagado nada en la app", "You had not paid anything in the app") : E2("La cita no se dio", "The booking did not happen")]); }
  else if (!dead && prof) {
    const tv = prof.total?.status === "accepted" ? prof.total : null, donde = prof.modo === "oficina" ? E2("En la oficina", "At the office") : prof.modo === "video" ? E2("La consulta por video", "The video consultation") : E2("La consulta por teléfono", "The phone consultation");
    if (tv) { plata.push(["store", E2("Para la oficina", "For the office"), dinero(totalConExtras(tv) - tv.gov), "var(--tl-ink)", E2("Honorario − crédito + extras que aceptaste. Nada se cobra en la app.", "Fee − credit + extras you accepted. Nothing is charged in the app.")]);
      const gb = gobDe(tv, prof.gx);
      if (gb.k === "incluida") plata.push(["law", E2("Para el gobierno", "For the government"), gb.cents ? dinero(gb.cents) : E2("Incluida", "Included"), "var(--tl-ink)", E2("Ya va dentro de lo que pagas a la oficina.", "Already inside what you pay the office.")]);
      else if (gb.k === "monto") plata.push(["law", E2("Para el gobierno", "For the government"), dinero(tv.gov), "var(--tl-ink)", E2("Aparte, a la agencia. Lo pagas tú.", "Separately, to the agency. You pay it.")]); else if (gb.k === "aparte") plata.push(["law", E2("Para el gobierno", "For the government"), E2("Aparte", "Separate"), "var(--tl-ink)", E2("La oficina no dijo cuánto. Se paga a la agencia: pregúntale.", "The office did not say how much. It is paid to the agency: ask them.")]); }
    else if (prof.una && !c.noshow) { plata.push(["store", E2("Para la oficina", "For the office"), c.total ? dinero(c.total) : visitaCero({ gratis: true }, es).corto, "var(--tl-ink)", E2("El precio que viste al reservar. Se paga allá; nada se cobra en la app.", "The price you saw when booking. You pay there; nothing is charged in the app.")]);
      if (prof.gov) plata.push(["law", E2("Para el gobierno", "For the government"), dinero(prof.gov), "var(--tl-ink)", E2("Aparte, a la agencia. Lo pagas tú.", "Separately, to the agency. You pay it.")]); else if (prof.gx) plata.push(["law", E2("Para el gobierno", "For the government"), E2("Aparte", "Separate"), "var(--tl-ink)", E2("La oficina no dijo cuánto. Se paga a la agencia: pregúntale.", "The office did not say how much. It is paid to the agency: ask them.")]); }
    else if (!c.noshow) { plata.push(["store", donde, c.total ? dinero(c.total) : prof.gov ? dinero(prof.honorario) : nm(prof.precio).split(" · ")[0] || "$0", "var(--tl-ink)", E2("Antes de contratar te dan el total por escrito. Nada se cobró en la app.", "Before hiring you get the total in writing. Nothing was charged in the app.")]);
      // Con un total mandado, vale lo que dijo la oficina en él (1188), no lo que decía el trámite al reservar.
      const gm = prof.total ? gobDe(prof.total, prof.gx) : null;
      if (gm?.k === "incluida") plata.push(["law", E2("Para el gobierno", "For the government"), gm.cents ? dinero(gm.cents) : E2("Incluida", "Included"), "var(--tl-ink)", E2("Ya va dentro del total que te mandaron.", "Already inside the total they sent you.")]);
      else if (gm?.k === "monto") plata.push(["law", E2("Para el gobierno", "For the government"), dinero(gm.cents), "var(--tl-ink)", E2("Aparte, a la agencia. Lo dice el total por escrito.", "Separately, to the agency. The written total says it.")]);
      else if (gm ? gm.k === "aparte" : prof.gx) plata.push(["law", E2("Para el gobierno", "For the government"), !gm && prof.gov ? dinero(prof.gov) : E2("Aparte", "Separate"), "var(--tl-ink)", E2("Aparte, a la agencia. Lo dice el total por escrito.", "Separately, to the agency. The written total says it.")]); }
  }
  else if (sal && c.noshow) plata.push(["check", E2("En la app", "In the app"), E2("Nada", "Nothing"), "var(--tl-ink)", E2("No llegaste: no se cobró nada.", "You did not go: nothing was charged.")]);
  else if (!dead && sal) plata.push(["store", E2("En la consulta", "At the visit"), nm(sal.precio).split(" · ")[0] ?? "", "var(--tl-ink)", sal.para === "mascota" ? E2("Nada se cobró en la app.", "Nothing was charged in the app.") : E2("Copago o precio sin seguro. Nada se cobró en la app.", "Copay or uninsured price. Nothing was charged in the app.")]);
  else if (!dead && dePlan) plata.push(["check", E2("La paga tu plan", "Your plan pays for it"), E2("Incluida", "Included"), "var(--tl-open-text)", c.repone ? E2(`Repone la visita ${c.repone}, sin costo.`, `Makes up visit ${c.repone}, at no cost.`) : E2("Esta visita va incluida en tu plan. Si no hay nadie, se repone una vez al mes sin costo; la siguiente cuenta como hecha.", "This visit is included in your plan. If nobody is home, it is made up once a month at no cost; the next one counts as done.")]);
  else if (!dead && cero?.gratis) plata.push(["check", E2("La visita es gratis", "The visit is free"), cero.corto, "var(--tl-open-text)", E2("No pagas nada por la visita.", "You pay nothing for the visit.")]);
  else if (!dead && cero && limpio && c.garantiaSinCargo) plata.push(["check", cero.corto, dinero(0), "var(--tl-open-text)", E2("Esta visita es por garantía: no le pagas nada al negocio.", "This visit is under warranty: you pay the business nothing.")]);
  else if (!dead && cero) plata.push(["check", cero.corto, dinero(0), "var(--tl-open-text)", q?.visita?.dep && !q.banco ? (done ? E2("No se aprobó ningún trabajo: tu depósito vuelve entero.", "No work was approved: your full deposit is refunded.") : E2("Solo pagas el trabajo que apruebes. Si no apruebas nada, tu depósito vuelve entero.", "You only pay for work you approve. If you approve nothing, your full deposit is refunded.")) : E2("Solo pagas el trabajo que apruebes.", "You only pay for work you approve.")]);
  // 22 dic (D5) · Cerrada: lo que se le paga al negocio, con lo que el negocio dijo; nunca «pagado» sin que alguien lo diga.
  else if (done && !c.noshow && c.enPersona) { if (c.enPersona.falta > 0) { const z = reciboLocal(es, c.enPersona.como, c.negocio.nombre); plata.push([z.pagado ? "check" : "store", z.k, dinero(c.enPersona.falta), z.pagado ? "var(--tl-open-text)" : "var(--tl-ink)", c.precioPuesto ? `${z.s} ${E2(`${c.negocio.nombre} puso el precio final: ${dinero(c.total)}.`, `${c.negocio.nombre} set the final price: ${dinero(c.total)}.`)}` : porQue ? `${z.s} ${porQue}` : z.s]); } }
  else if (!dead && c.rubro && c.desde) plata.push([conTj ? "card" : "store", conTj ? tjK : `${cap(diaL)}, ${restW}`, precioCitaL(c.total, c, es), "var(--tl-ink)", conTj ? `${cot ? E2("Lo que te cotizaron.", "What you were quoted.") : E2("El precio final te lo mandan para que lo apruebes.", "They send you the final price to approve.")}${descDep ? E2(" Se le resta tu depósito.", " Your deposit is taken off it.") : ""} ${tjT}` : cot ? descDep ? E2("Lo que te cotizaron, menos tu depósito. El negocio te confirma el precio final.", "What you were quoted, minus your deposit. The business confirms the final price.") : E2("Lo que te cotizaron. El negocio te confirma el precio final.", "What you were quoted. The business confirms the final price.")
    : descDep ? E2("El precio final te lo mandan para que lo apruebes; se le resta tu depósito.", "They send you the final price to approve; your deposit is taken off it.") : E2("El precio final te lo mandan para que lo apruebes.", "They send you the final price to approve.")]);
  else if (!dead && siNo) plata.push([conTj ? "card" : "store", conTj ? tjK : `${cap(diaL)}, ${restW}`, dinero(faltaCon(q, siNoTot)), "var(--tl-ink)", `${gratisSiL(c.rubro === "auto", siNo, E2)} ${conTj ? tjT : E2("Efectivo o tarjeta.", "Cash or card.")}`]);
  else if (limpio && done && !rest) { /* 31 dic · nada consta por pagar ni pagado en persona: no se dice «$0» */ }
  else if (!dead) plata.push([conTj ? "card" : "store", conTj ? tjK : `${cap(diaL)}, ${restW}`, `${c.desde ? E2("Desde ", "From ") : ""}${dinero(rest)}`, "var(--tl-ink)", porQue ? porQue : conTj ? tjT : silla && c.con ? E2(`Efectivo o tarjeta, a ${c.con.corto}. No al local.`, `Cash or card, to ${c.con.corto}. Not to the shop.`) : c.desde ? E2("Efectivo o tarjeta. El negocio te confirma el precio final.", "Cash or card. The business confirms the final price.") : E2("Efectivo o tarjeta.", "Cash or card.")]);
  const foto = silla && c.con?.foto ? c.con.foto : c.negocio.foto;
  const llamar = () => { if (c.negocio.telefono) location.href = `tel:${c.negocio.telefono}`; };
  const DLs = (i: number, ymd: string) => { const z = new Date(`${ymd}T12:00:00Z`); return i === 0 ? E2("hoy", "today") : i === 1 ? E2("mañana", "tomorrow") : es ? `${(DS(es)[z.getUTCDay()] ?? "").toLowerCase()} ${z.getUTCDate()} ${MO(es)[z.getUTCMonth()]}` : `${cap((DS(es)[z.getUTCDay()] ?? "").toLowerCase())}, ${MO(es)[z.getUTCMonth()]} ${z.getUTCDate()}`; }; // CAT-5 · con su mes
  const otra = prof ? `/n/${c.negocio.id}/tramite?s=${c.svcId ?? ""}` : sal ? `/n/${c.negocio.id}/consulta?s=${c.svcId ?? ""}` : c.rubro ? `/n/${c.negocio.id}/visita?${new URLSearchParams({ s: c.svcId ?? "", ...(c.optIdx ? { o: c.optIdx } : {}), ...(c.w === "espera" || c.w === "deja" ? { w: c.w } : {}), ...(c.cant.u && !c.cant.nose ? { n: String(c.cant.n), u: c.cant.u } : {}) })}` : `/n/${c.negocio.id}/cita?${new URLSearchParams({ s: c.svcId ?? "", ...(c.optIdx ? { o: c.optIdx } : {}), ...(c.addIds.length ? { a: c.addIds.join(",") } : {}), con: c.mid ?? "any" })}`;
  const lateOk = ok && !c.late && c.mins <= 120 && c.mins > -15;
  // «Al calendario»: un .ics con la hora de la cita (hora local del negocio). Un calendario se comparte: de un consultorio va solo «Cita», la hora y el enlace; de un profesional, su nombre sin el trámite.
  const reservada = !!sal || !!prof;
  const ics = () => {
    const p = (n: number) => String(n).padStart(2, "0"), ymd = c.ymd.replace(/-/g, ""), f = (m: number) => `${ymd}T${p(Math.floor(m / 60))}${p(m % 60)}00`;
    const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//To'Latino//Citas//ES", "BEGIN:VEVENT", `UID:${c.numero}@tolatino`, `DTSTART:${f(c.m)}`, `DTEND:${f(c.m + c.dur)}`,
      ...(reservada ? [`SUMMARY:${prof ? c.negocio.nombre : E2("Cita", "Booking")}`, `URL:${location.origin}/cita/${c.numero}`, `DESCRIPTION:${location.origin}/cita/${c.numero}`]
        : [`SUMMARY:${sal ? E2("Cita", "Appointment") : `${nm(c.svc)} · ${c.negocio.nombre}`}`, `LOCATION:${((aDom ? c.casa ?? c.lugar?.texto : c.negocio.direccion) ?? "").replace(/[,;]/g, " ")}`, `DESCRIPTION:${E2("Cita", "Booking")} ${c.numero}${sal ? "" : ` · ${withL}`}`]), "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/calendar" })); a.download = `${c.numero}.ics`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const llegar = () => abrirComoLlegar({ dir: c.negocio.direccion ?? c.negocio.nombre });
  // Hogar: el profesional va a la casa; el cliente no se mueve (sin «Cómo llegar» ni «Voy tarde»).
  const enCurso = !!c.rubro && ok && !!c.paso;
  const acts: [string, string, () => void][] = enCurso && autoDom ? [] : enCurso ? [["pin", E2("Cómo llegar", "Directions"), llegar]] as [string, string, () => void][]
    : ok ? [["calendar", E2("Al calendario", "Add to calendar"), ics], ...(autoDom || bellDom || c.negocio.alConfirmar ? [] : [["pin", E2("Cómo llegar", "Directions"), llegar] as [string, string, () => void]]),
      ...(bellDom ? [] : [["clock", E2("Voy tarde", "Running late"), () => (lateOk ? setHoja("late") : aviso(c.late ? E2(`Ya avisaste: llegas ${c.late} min tarde`, `Already sent: ${c.late} min late`) : E2("Disponible 2 h antes de tu cita", "Available 2 h before your booking")))] as [string, string, () => void]]),
      ["edit", E2("Cambiar hora", "Change time"), () => (c.alt ? aviso(E2("Contesta primero la hora que te propusieron", "Answer the proposed time first")) : c.chg ? aviso(E2("Ya pediste un cambio: espera la respuesta", "You already asked for a change: wait for the reply")) : c.mins <= 0 ? aviso(E2(`La hora de tu cita ya empezó: escríbele a ${who1}`, `Your booking time already started: message ${who1}`)) : limpio ? setHoja("hora") : router.push(paginaCambiar(c.negocio.id, c.numero, sal ? "salud" : c.rubro)))]]
    : done && prof && c.noshow ? [["calendar", prof.una ? E2("Pedir otra cita", "Request another appointment") : E2("Pedir otra consulta", "Request another consultation"), () => router.push(otra)]]
    : done && prof && c.paso === "sinterminar" ? [["help", ayudaPro, () => router.push(`/cita/${c.numero}/ayuda`)]]
    : done && dePlan ? [["calendar", E2("Ver tu plan", "See your plan"), () => router.push(`/plan/${dePlan}`)], ...(c.noshow && !c.ayuda ? [["help", E2("Sí estaba", "I was home"), () => router.push(`/cita/${c.numero}/ayuda?estaba=1`)] as [string, string, () => void]] : [["help", E2("Ayuda con la visita", "Visit help"), () => router.push(`/cita/${c.numero}/ayuda`)] as [string, string, () => void]])]
    : done ? [["calendar", E2("Volver a reservar", "Book again"), () => router.push(otra)], ["help", c.rubro === "hogar" ? E2("Ayuda con la visita", "Visit help") : prof ? ayudaPro : E2("Ayuda con la cita", "Appointment help"), () => router.push(`/cita/${c.numero}/ayuda`)]]
      // KG · Desde la visita cancelada de un plan siempre se puede ir al plan y pedir ayuda (la que ya se pidió sale en su fila). Si no la canceló el negocio la ve el equipo: la ayuda con el negocio (DE_PLAN_SQL) no se abre.
      : dead && dePlan ? [...(cxPlan && !c.repuesta ? [] : [["calendar", E2("Ver tu plan", "See your plan"), () => router.push(`/plan/${dePlan}`)] as [string, string, () => void]]), ...(c.ayuda ? [] : [["help", E2("Ayuda con la visita", "Visit help"), () => router.push(c.st === "cx" && !["negocio", "no_llego", "lic_vencida"].includes(c.cxRazon ?? "") ? `/soporte?nuevo=1&tema=cita&op=${encodeURIComponent(c.numero)}` : `/cita/${c.numero}/ayuda`)] as [string, string, () => void]])]
      : pend ? [["edit", E2("Cambiar", "Change"), () => limpio ? setHoja("hora") : router.push(paginaCambiar(c.negocio.id, c.numero, sal ? "salud" : c.rubro))], ["close", E2("Cancelar solicitud", "Cancel request"), () => setHoja("cx")]] : [];
  // 22 dic · Una visita de un plan, un traslado, una flota o una urgencia no cambian de hora desde aquí: sin botón y con el porqué (lib/cambio-cita.ts).
  const fijaTxt = c.noCambia && !(vp?.fijos && vp.puede) && (pend || (ok && !enCurso)) ? noCambiaTxt(c.noCambia, c.negocio.nombre) : null, sigueHora = (i: string) => i !== "edit" || !c.noCambia;
  // Meses fijos: su visita no se salta ni se cancela; se cambia de día en su hoja, con su tope.
  const vpFija = !!vp?.fijos && vp.puede && !c.alt && !c.chg;
  if (vpFija) acts.push(["calendar", E2("Cambiar el día", "Change the day"), () => { setCxCambio(null); setHoja("cx"); }]);
  if (fijaTxt && c.noCambia === "plan" && c.plan) acts.push(["calendar", E2("Ver tu plan", "See your plan"), () => router.push(`/plan/${c.plan}`)]);
  // Doctores: cambia la hora sin cancelar (DO-3, S8), menos mientras elige qué hacer con su seguro; por video, sin «Cómo llegar».
  // Profesionales, pasada la hora: ya no se avisa que va tarde (la oficina marca qué pasó).
  const actsV = prof ? (c.paso && c.st === "ok" ? (["consulted", "quote", "hired"].includes(c.paso) && !c.ayuda ? [["help", ayudaPro, () => router.push(`/cita/${c.numero}/ayuda`)]] as [string, string, () => void][] : []) : acts.filter(([i]) => i !== "edit" && !(i === "clock" && ok && c.mins <= -15) && !(prof.modo !== "oficina" && i === "pin"))) : sal ? acts.filter(([i]) => !(sal.seg && i === "edit") && !(sal.tele && i === "pin")) : hogar && ok ? acts.filter(([i]) => i !== "pin" && i !== "clock" && sigueHora(i)) : autoDom && ok ? acts.filter(([i]) => i !== "clock" && sigueHora(i)) : acts.filter(([i]) => sigueHora(i));
  // Doctores · «No aceptan tu seguro»: la hora sigue guardada (Configuración · sp_seguro_guardar_h); el paciente elige.
  const segOpc = sal?.seg && pend ? (
    <div data-screen-label="Cita · no aceptan tu seguro" className="flex flex-col gap-2.5 rounded-[20px] border-[1.5px] border-ink bg-white p-4">
      <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("¿QUÉ QUIERES HACER?", "WHAT DO YOU WANT TO DO?")}</div>
      {sal.sin && <div className="flex"><Button block disabled={ocupado} onClick={() => void hacer("sinseguro", E2("Listo: tu cita quedó confirmada con el precio sin seguro.", "Done: your visit is confirmed at the uninsured price."))}>{`${E2("Seguir sin seguro", "Continue uninsured")}${sal.sinSeg ? ` · ${sal.esc ? E2("desde ", "from ") : ""}${dinero(sal.sinSeg)}` : ""}`}</Button></div>}
      <div className="flex"><Button block variant="secondary" disabled={ocupado} onClick={() => void hacer("cancelar", "", undefined, () => router.push(`/n/${c.negocio.id}/consulta?s=${c.svcId ?? ""}`))}>{E2("Cambiar de seguro", "Change insurance")}</Button></div>
      <div className="flex"><Button block variant="secondary" disabled={ocupado} onClick={() => void hacer("cancelar", "", undefined, () => router.push("/c/doctores"))}>{E2("Buscar otro lugar", "Find another place")}</Button></div>
      <div className="text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60">{E2("Cambiar de seguro o buscar otro lugar cancela esta solicitud (es gratis). Si no eliges, la hora se libera sola.", "Changing insurance or finding another place cancels this request (free). If you do not choose, the time frees up on its own.")}</div>
    </div>
  ) : null;
  // KG + JP · Lo que se puede hacer con la visita de un plan, dicho antes de confirmar y con los montos de su mes.
  const vpTarde = vpTardeDe(vp), vpDos = vpDosDe(vp, pagada);
  const tocarPlan = async (que: "mes" | "tarde" | "cambiar" | "devolver") => {
    if (ocupado) return; setOcupado(true); setCxCambio(null);
    const r = await visitaPlanAccion(c.numero, que, que === "tarde" ? (vp?.repone ?? undefined) : undefined).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (!r.ok) { setCxCambio(es ? r.msg.es : r.msg.en); return; }
    if (que === "cambiar") { router.push(paginaCambiar(c.negocio.id, c.numero, c.rubro)); return; }
    setHoja(null); aviso(r.dicho ? (es ? r.dicho.es : r.dicho.en) : E2("Listo", "Done")); refrescar(router);
  };
  const cxT = vpFija ? E2("Cambiar el día", "Change the day") : vpTarde ? E2("Ya es tarde para cancelarla", "It is late to cancel it") : vpDos ? E2("Ya pagaste este mes", "You already paid for this month") : pagada ? E2("Ya la pagaste", "You already paid for it") : pend ? E2("¿Cancelar la solicitud?", "Cancel the request?") : E2("¿Cancelar tu cita?", "Cancel your booking?");
  // 23 dic (salidas) · Lo que pasa si cancela AHORA lo dice el servidor (cancelar.razon y lo que se queda); aquí solo se cuenta, antes de confirmar.
  const C = c.cancelar, aTiempo = C.razon === "a_tiempo";
  const nlT = `${E2("La visita se cancela sin costo para ti. ", "The visit is cancelled at no cost to you. ")}${pideCx || (vp?.pagada ? E2("Tu plan ya la pagó.", "Your plan already paid for it.") : E2("No se ha cobrado nada en la app.", "Nothing was charged in the app."))}${c.plan ? E2(" Tu plan te repone esta visita.", " Your plan makes up this visit.") : ""}`;
  // Tarde o con el negocio en camino: se queda lo que queda del depósito COBRADO (menos lo ya devuelto); si solo estaba retenido, se pide soltarlo.
  const cxS = pend ? `${E2("Es gratis. ", "It is free. ")}${pideCx}`
    : aTiempo ? `${E2(`Faltan más de ${c.cxh} h: es gratis. `, `More than ${c.cxh} h to go: it is free. `)}${pideCx}`
      : C.razon === "pasada" ? `${E2(`${c.negocio.nombre} la pasó a otra persona del equipo: es gratis. `, `${c.negocio.nombre} moved it to someone else on the team: it is free. `)}${pideCx}`
      : C.razon === "confirmo_tarde" ? `${E2(`${c.negocio.nombre} confirmó cuando ya faltaban menos de ${c.cxh} h: es gratis. `, `${c.negocio.nombre} confirmed with less than ${c.cxh} h to go: it is free. `)}${pideCx}`
      : C.razon === "no_llego" ? nlT
      : C.razon === "lic_vencida" ? `${E2(`Venció la licencia de ${c.negocio.nombre} para este servicio: cancelar es gratis. `, `${c.negocio.nombre}’s license for this service expired: cancelling is free. `)}${pideCx}${c.plan ? E2(" Tu plan te repone esta visita.", " Your plan makes up this visit.") : ""}`
        : `${C.razon === "camino" ? E2(`${c.negocio.nombre} ya va en camino. `, `${c.negocio.nombre} is already on the way. `) : E2(`Faltan menos de ${c.cxh} h. `, `Less than ${c.cxh} h to go. `)}${c.dep && cobrado && queda > 0 ? (queda === c.cobro ? E2(`El depósito de ${dinero(queda)} se queda con ${who1}.`, `The ${dinero(queda)} deposit stays with ${who1}.`) : E2(`Lo que queda del depósito (${dinero(queda)}) se queda con ${who1}.`, `What is left of the deposit (${dinero(queda)}) stays with ${who1}.`))
          : pideCx || E2(`No hay cargo, pero avísale a ${who1}.`, `No charge, but let ${who1} know.`)}`;
  // «No llegó» (a domicilio): el botón sale pasada la franja; antes, el mismo día, se dice desde cuándo. Con él a la vista, «Cancelar cita» sobra (es lo mismo).
  const nl = ok && c.noLlego ? c.noLlego : null;
  // KC (24 dic) · «¿Se hizo tu cita?»: ya pasó y nadie la marcó. «Sí» se guarda aquí; «no» sigue su camino de siempre (No llegó a domicilio, la Ayuda en el local).
  const Q = ok ? c.pregunta : null, qT = Q && siNadieContesta({ ...Q, pago: c.pago, queda }, "cliente"), qNo = !!Q?.abierta && !nl && c.pedirAyuda.puede && c.pedirAyuda.momento === "noatendio" && !c.ayuda;
  const puedeCx = cancelaCitaOk(c);
  const ayudaT = prof ? ayudaPro : c.rubro === "hogar" ? E2("Ayuda con la visita", "Visit help") : E2("Ayuda con la cita", "Appointment help");
  const sheetT = hoja === "cx" ? cxT : hoja === "nl" ? E2("¿Nadie llegó?", "Nobody came?") : E2("¿Cuánto tarde llegas?", "How late are you?");

  /* Los textos que pintan las dos vistas (la de hoy y la nueva): una sola fuente. */
  const siFuiT = aus ? E2("¿No fue así?", "Is that not right?") : aDom ? E2("¿Sí estuviste?", "Were you there?") : E2("¿Sí fuiste?", "Did you come?");
  const siFuiD = c.falto ? (aus ? E2(`Puedes decirlo ${antesDe(c.falto.hasta, true)}. ${c.falto.vuelve ? "Lo revisa el equipo de To'Latino." : "Lo revisa y lo decide el equipo de To'Latino."}`, `You can say so ${antesDe(c.falto.hasta, false)}. ${c.falto.vuelve ? "The To'Latino team reviews it." : "The To'Latino team reviews it and decides."}`) : E2(`Puedes decirlo ${antesDe(c.falto.hasta, true)}. El negocio contesta y, si no están de acuerdo, decide To'Latino.`, `You can say so ${antesDe(c.falto.hasta, false)}. The business replies and, if you disagree, To'Latino decides.`)) : "";
  const siFuiB = aus ? E2("No fue así", "That is not right") : aDom ? E2("Sí estuve", "I was there") : E2("Sí fui", "I was there");
  const repuestaT = E2(`La repone la visita del ${repF || c.repuesta}. Toca para verla o cambiar la hora.`, `Made up by the visit on ${repF || c.repuesta}. Tap to see it or change the time.`);
  const shT = Q && qT ? (Q.equipo ? Q.no ? E2(`${c.negocio.nombre} dice que no se hizo`, `${c.negocio.nombre} says it did not happen`) : E2("Tu cita la revisa el equipo de To'Latino", "The To'Latino team is reviewing your booking") : Q.si ? E2("Dijiste que sí se hizo", "You said it happened") : E2("Tu cita ya pasó. ¿Se hizo?", "Your booking has passed. Did it happen?")) : "";
  const shD = Q && qT ? (Q.equipo ? Q.si ? E2("Tú dijiste que sí se hizo. La revisa el equipo de To'Latino: mientras tanto, el dinero no se mueve.", "You said it happened. The To'Latino team is reviewing it: meanwhile, the money does not move.") : Q.no ? E2("La revisa el equipo de To'Latino: mientras tanto, el dinero no se mueve. Si sí se hizo, dilo aquí.", "The To'Latino team is reviewing it: meanwhile, the money does not move. If it did happen, say so here.") : c.parar ? E2("Mientras lo revisa no se retiene nada nuevo en tu tarjeta. Si el negocio lo termina, te avisamos y tu cita sigue como siempre.", "While they review it, nothing new is held on your card. If the business finishes it, we let you know and your booking goes on as usual.") : E2("Nadie ha dicho cómo terminó. Mientras tanto, el dinero no se mueve.", "Nobody has said how it ended. Meanwhile, the money does not move.") : es ? qT.es : qT.en) : "";
  const nlPreg = bellDom ? E2("Ya pasó la hora de tu cita. ¿Nadie llegó?", "Your booking time has passed. Did nobody come?") : E2("Ya pasó tu franja. ¿Nadie llegó?", "Your window has passed. Did nobody come?");
  const nlDesde = nl ? (E2(`Si nadie llega, podrás marcarlo desde las ${nl.desde}.`, `If nobody comes, you can mark it from ${nl.desde}.`)) : "";
  const tardeT = E2(`Le avisaste a ${who1} que llegas ${c.late} min tarde. Tolerancia: ${c.tol} min.`, `You told ${who1} you are ${c.late} min late. Grace period: ${c.tol} min.`);
  const chgT = c.chg ? (E2(`Pediste cambiarla a ${DLs(c.chg.i, c.chg.ymd)} · ${hv(c.chg.m)}${c.chg.con ? ` con ${c.chg.con}` : ""}${c.chg.nota ? ", con tu nota nueva" : ""}. Esta hora sigue tuya hasta que ${who1} confirme la nueva.`, `You asked to move it to ${DLs(c.chg.i, c.chg.ymd)} · ${hv(c.chg.m)}${c.chg.con ? ` with ${c.chg.con}` : ""}${c.chg.nota ? ", with your new note" : ""}. This time stays yours until ${who1} confirms the new one.`)) : "";
  const altSigue = E2(`${c.negocio.nombre} te propone otra hora. Tu cita sigue a las ${hv(c.m)} mientras contestas.`, `${c.negocio.nombre} proposes another time. Your booking stays at ${hv(c.m)} while you answer.`);
  const altCuando = c.alt ? (`${cap(DLs(c.alt.i, c.alt.ymd))} · ${hv(c.alt.m)}`) : "";
  const altEnVez = c.alt ? (E2(`En lugar de ${diaS.toLowerCase()} a las ${horaL(c.m)}.${c.alt.hasta ? ` Responde ${antesDe(c.alt.hasta, true)}${ok ? "" : "; si no, no hay cita"}.` : ""}`, `Instead of ${diaS} at ${horaL(c.m)}.${c.alt.hasta ? ` Reply ${antesDe(c.alt.hasta, false)}${ok ? "" : "; otherwise there is no booking"}.` : ""}`)) : "";
  const calPreg = prof ? E2("¿Cómo te atendieron?", "How were you treated?") : E2("¿Cómo te quedó?", "How did it turn out?");
  const calD = E2(`Toca las estrellas. Sale como reseña verificada en la página de ${c.negocio.nombre}.`, `Tap the stars. It posts as a verified review on ${c.negocio.nombre}'s page.`);
  const tardeHoja = E2(`Le avisamos a ${who1}. Tolerancia: ${c.tol} min.`, `We let ${who1} know. Grace period: ${c.tol} min.`);
  const vpT = vp && (vpTarde || vpDos) ? (vpTarde
                  ? `${vp!.tarde === "camino" ? E2(`${c.negocio.nombre} ya va en camino. `, `${c.negocio.nombre} is already on the way. `) : E2(`Faltan menos de ${vp!.cxh} h. `, `Less than ${vp!.cxh} h to go. `)}${vp!.repone === "revisa" ? E2("Si la cancelas ahora, no hay otra fecha para reponerla: el equipo de To'Latino revisa si cuenta como hecha. Mientras, no se cobra ni se devuelve nada. ", "If you cancel now, there is no other date to make it up: the To'Latino team reviews whether it counts as done. Meanwhile, nothing is charged or refunded. ") : vp!.repone === "repone" ? E2("Si la cancelas ahora, tu plan la repone: pasa una sola vez al mes. La siguiente cuenta como hecha. ", "If you cancel now, your plan makes it up: that happens only once a month. The next one counts as done. ") : E2("Si la cancelas ahora, cuenta como hecha y no se repone. ", "If you cancel now, it counts as done and is not made up. ")}${vp!.pagada ? E2(`Ya pagaste ${dinero(vp!.monto)} de este mes.`, `You already paid ${dinero(vp!.monto)} for this month.`) : vp!.repone === "revisa" ? "" : vp!.repone === "repone" ? E2(`Los ${dinero(vp!.monto)} de este mes se cobran el día de la nueva.`, `This month's ${dinero(vp!.monto)} is charged on the day of the new one.`) : E2(`Los ${dinero(vp!.monto)} de este mes se cobran una vez, el día de la visita.`, `This month's ${dinero(vp!.monto)} is charged once, on the day of the visit.`)}`
                  : vp!.cancelado ? `${dicePago(quedoCobro({ cob: vp!.monto }), E2)} ${E2("Es por esta visita, y tu plan ya está cancelado. Puedes cambiarla de día o pedir que te lo devolvamos.", "It is for this visit, and your plan is already cancelled. You can change its day or have it refunded.")}`
                      : E2(`Son ${dinero(vp!.monto)} y no se pierden. Cámbiala de día, o úsala el mes que viene: ese mes no se cobra.`, `It is ${dinero(vp!.monto)} and it is not lost. Change its day, or use it next month: that month is not charged.`)) : "";
  const yaPagadaT = E2(`Esta visita ya está pagada con tu plan. Si ese día no puedes, escríbele a ${c.negocio.nombre} o pide ayuda para cambiarla: así no la pierdes.`, `Your plan already paid for this visit. If you cannot make it that day, message ${c.negocio.nombre} or ask for help to change it, so you do not lose it.`);
  if (limpio) {
    const cerrarL = E2("Cerrar", "Close"), cierra = () => setHoja(null), mantener = { t: E2("No, volver", "No, go back"), on: cierra };
    // Lo que cuesta cancelar ahora: lo mismo que dice la hoja (cxS), en corto. Se queda algo solo si el depósito ya se cobró y pasó el plazo.
    const pasoPlazo = !pend && !alt && ["tarde", "camino"].includes(C.razon), pierde = pasoPlazo && !!c.dep && cobrado && queda > 0 ? queda : 0;
    const cancela = vpTarde || vpDos || pagada ? "" : pend || alt ? E2("Es gratis", "It is free") : pasoPlazo && c.dep && cobrado && queda > 0 ? E2(`El depósito de ${dinero(queda)} se queda con el negocio`, `The business keeps the ${dinero(queda)} deposit`) : aTiempo && c.cxh ? E2(`Gratis hasta ${c.cxh} h antes`, `Free up to ${c.cxh} h before`) : ["tarde", "camino"].includes(C.razon) ? E2("No hay cargo", "No charge") : E2("Es gratis", "It is free");
    const lineasOk = [...(c.est?.estimado?.lineas ?? []), ...(c.est?.extras ?? [])].filter((l) => l.dec === "ok"), H0 = H.done[4], pre = `${cap(diaL)}${E2(" con ", " with ")}${withL}.`;
    const dice = { pend: `${cuando}${sal || prof ? E2(" No se ha cobrado nada.", " Nothing has been charged.") : ""}`, ok: sal ? `${sal.acepta ? E2("Aceptaron tu seguro. ", "They took your insurance. ") : ""}${queLlevar({ tele: sal.tele, seguro: sal.acepta, sinid: sal.sinid || sal.para === "mascota" }, es)}` : "", done: H0.startsWith(pre) ? H0.slice(pre.length).trim() : "",
      alt: c.alt ? `${c.alt.hasta ? E2(`Contesta ${antesDe(c.alt.hasta, true)}${ok ? "" : "; si no, no hay cita"}.`, `Answer ${antesDe(c.alt.hasta, false)}${ok ? "" : "; otherwise there is no booking"}.`) : ""}${alt && pideAlt ? ` ${pideAlt}` : ""}`.trim() : "", cancela };
    const comun = { t: hoja === "cx" && !vpFija && !vpTarde && !vpDos && !pagada ? (c.rubro && aDom ? E2("¿Cancelar la visita?", "Cancel the visit?") : E2("¿Cancelar la cita?", "Cancel the booking?")) : sheetT, cerrarL, onCerrar: cierra, label: hoja === "cx" ? "Cita · cancelar" : hoja === "nl" ? "Cita · no llegó" : "Cita · voy tarde" };
    const cualCuando = `${dia12(c.ymd, c.i, es)}, ${hv(c.m)}`;
    const hojaR = { es, cerrarL, onCerrar: cierra, foto: foto ?? cara, negocio: c.negocio.nombre, cuando: cualCuando, num: `#${c.numero}${c.con ? E2(`, con ${c.con.nombre}`, `, with ${c.con.nombre}`) : ""}`, total: enPlan ? E2("Incluida en tu plan", "Included in your plan") : dinero(c.total), ayuda: () => router.push(`/cita/${c.numero}/ayuda`),
      lineas: (lineasOk.length ? lineasOk.map((l) => [nm(l.t), dinero(l.final ?? l.tot)]) : [[nm(c.svc), dinero(c.total - c.adds.reduce((n, a) => n + a.cents, 0))], ...c.adds.map((a) => [nm(a.name), dinero(a.cents)])]) as [string, string][] };
    const hojaDe = (V: DatosCita) => !hoja ? null
      : hoja === "hora" ? <CambiarHoraHoja c={c} es={es} cerrar={cierra} enTz={enTz} />
      : hoja === "recibo" ? <HojaRecibo {...hojaR} pago={<DineroCita p={{ ...V, plata }} />} />
      : hoja === "cx" && vpFija ? <HojaCita {...comun}><DiaFija limpio cita={c.numero} es={es} cerrar={cierra} listo={(x) => { setHoja(null); aviso(x); refrescar(router); }} /></HojaCita>
      : hoja === "cx" && (vpTarde || vpDos) ? <HojaCita {...comun} pieza={vpTarde ? "plan-tarde" : "plan-dos-caminos"} aviso={cxCambio} texto={vpT}
        pie={vpTarde ? [mantener, { t: E2("Sí, cancelar", "Yes, cancel"), off: ocupado, on: () => void tocarPlan("tarde") }] : undefined} lista={vpTarde ? undefined : [
          { t: E2("Cambiar de día", "Change the day"), off: ocupado, on: () => void tocarPlan("cambiar") },
          vp!.cancelado ? { t: E2(`Cancelarla y que vuelvan ${dinero(vp!.monto)}`, `Cancel it and get ${dinero(vp!.monto)} back`), off: ocupado, on: () => void tocarPlan("devolver") } : { t: E2("Usarla el mes que viene", "Use it next month"), off: ocupado, on: () => void tocarPlan("mes") },
          mantener]} />
      : hoja === "cx" && pagada ? <HojaCita {...comun} pieza="ya-pagada" texto={yaPagadaT} lista={[
        { t: E2("Escribirle al negocio", "Message the business"), on: () => router.push(`/cuenta/mensajes/${c.negocio.id}`) },
        { t: E2("Pedir ayuda", "Ask for help"), on: () => router.push(`/soporte?nuevo=1&tema=cita&op=${encodeURIComponent(c.numero)}`) },
        { t: cerrarL, on: cierra }]} />
      : hoja === "cx" ? <HojaCita {...comun} aviso={cxCambio} x={E2(`${nm(c.svc)} en ${c.negocio.nombre}, ${diaFrase(c.ymd, c.i, es)}, ${hv(c.m)}.`, `${nm(c.svc)} at ${c.negocio.nombre}, ${cualCuando}.`)} cuenta={pierde ? [E2("Se queda del depósito", "Kept from the deposit"), dinero(pierde)] : [E2("Se te cobra", "You are charged"), "$0"]} texto={alt ? `${E2("Es gratis. ", "It is free. ")}${pideCx}`.trim() : cxS.trim()}
        pie={[mantener, { t: E2("Sí, cancelar", "Yes, cancel"), off: ocupado, on: () => void hacer(alt ? "nogracias" : "cancelar", E2("Cita cancelada", "Booking cancelled")) }]} />
      : hoja === "nl" ? <HojaCita {...comun} texto={nlT} pie={[{ t: E2("No, seguir esperando", "No, keep waiting"), on: cierra }, { t: E2("Sí, no llegó", "Yes, nobody came"), off: ocupado, on: () => void hacer("nollego", E2("Listo: cancelada porque no llegaron", "Done: cancelled because they did not come")) }]} />
      : <HojaCita {...comun} texto={tardeHoja} tres={[5, 10, 15].map((n) => ({ t: `${n} min`, off: ocupado, on: () => void hacer("tarde", E2(`Le avisamos a ${who1}: llegas ${n} min tarde`, `${who1} knows you are ${n} min late`), n) }))} />;
    const datos: DatosCita = { es, enTz, c, cuenta: q, pago, urg, yo: yoM ?? { nombre: yo, ini: yo.slice(0, 1), badge: "", tz: "" }, dice, calendario: ics, llegar, franja, seguridad, flash, error, cambio: !!cambio, ocupado, t, line, foto: foto ?? cara, who1,
      rows: rows as string[][], plata: (plata.length > 0 || !dead || c.est?.dinero.recibo) && !(c.est && (c.est.estimado || c.est.extras.length) && (ok || done)) ? plata : [], verDinero: !prof && !!c.est?.dinero.recibo && !(c.est && (c.est.estimado || c.est.extras.length) && (ok || done)),
      ok, pend, alt, done, dead, aDom, bellDom: !!bellDom, prof, sal, aus, nl, Q, qT: !!qT, qNo, presu, dePlan, cxPlan, fijaTxt: fijaTxt ? nm(fijaTxt) : null,
      acts: actsV, vpFija, puedeCx, otra, verCalificar: !(prof && prof.disputa && !prof.total) && done && !c.noshow, verSegOpc: !!segOpc,
      textos: { siFuiT, siFuiD, siFuiB, repuestaT, shT, shD, nlPreg, nlDesde, tardeT, chgT, altSigue, altCuando, altEnVez, calPreg, calD, alCal: E2("Al calendario", "Add to calendar"), elDia: E2("Cambiar el día", "Change the day") },
      hacer: (...a) => void hacer(...a), aviso, setError, llamar, ir: (r) => router.push(r), abrir: (h) => { if (h === "cx") setCxCambio(null); setHoja(h); }, hoja: null };
    return <CitaNueva {...datos} hoja={hojaDe(datos)} />;
  }
  return (
    <div data-screen-label="APP-NEG-CITA · móvil" className="min-h-[100dvh] bg-paper pb-10">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b lg:top-0 border-ink/[.07] bg-white px-4 py-3">
        <button type="button" aria-label={E2("Cerrar", "Close")} onClick={() => router.push(`/n/${c.negocio.id}?tab=svc`)} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{t}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${E2("CITA ", "BOOKING ")}#${c.numero} · ${c.negocio.nombre}`.toUpperCase()}</div></div>
      </div>
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-4">
        {franja}
        {flash && <div role="status" className="flex items-center gap-[9px] rounded-[14px] bg-signal/[.16] px-3.5 py-[11px]"><Icon name="check" size={15} color="var(--tl-open-text)" strokeWidth={2.4} /><span className="text-[12.5px] font-bold text-open-text">{flash}</span></div>}
        {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
        {cambio && c.chg && !flash && <div className="flex items-center gap-[9px] rounded-[14px] bg-signal/[.16] px-3.5 py-[11px]"><Icon name="check" size={15} color="var(--tl-open-text)" strokeWidth={2.4} /><span className="text-[12.5px] font-bold text-open-text">{E2(`Listo: le pediste el cambio a ${who1}`, `Done: you asked ${who1} for the change`)}</span></div>}
        <div data-screen-label="Cita · estado" className="rounded-[20px] border border-ink/[.07] bg-white px-[18px] pb-5 pt-6 text-center">
          <div className={`mx-auto grid h-[60px] w-[60px] place-items-center rounded-[20px] ${icBg}`}><Icon name={ic} size={26} color={icFg} strokeWidth={2.2} /></div>
          <h1 className="m-0 mt-4 font-display text-[24px] font-extrabold leading-[1.12] tracking-[-0.04em]">{t}</h1>
          <p className="m-0 mt-[9px] text-pretty text-[13px] leading-[1.55] text-ink/[.62]">{line}</p>
          <div className={`mt-[13px] inline-flex items-center gap-2 rounded-[10px] px-3 py-[7px] font-mono text-[9.5px] font-bold tracking-[0.12em] ${pillBg}`} style={{ color: pillFg }}><span className="h-[7px] w-[7px] rounded-full" style={{ background: pillFg }} />{pill}</div>
        </div>
        {c.falto?.puede && <div data-pieza="si-fui" className="flex flex-col gap-2.5 rounded-[18px] border-[1.5px] border-ink bg-white p-4">
          <div className="text-pretty text-[13px] font-bold leading-[1.45]">{siFuiT}</div>
          <div className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{siFuiD}</div>
          <div className="grid"><Button disabled={ocupado} onClick={() => router.push(`/cita/${c.numero}/ayuda`)}>{siFuiB}</Button></div>
        </div>}
        {urg && <UrgenciaEnCita u={urg} numero={c.numero} es={es} />}
        {segOpc}
        {c.repuesta && <button type="button" data-pieza="repuesta" onClick={() => router.push(`/cita/${c.repuesta}`)} className="flex w-full items-start gap-2.5 rounded-2xl bg-action/[.07] px-3.5 py-3 text-left"><span className="grid flex-none pt-px"><Icon name="calendar" size={16} color="var(--tl-action)" /></span><span className="text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/75">{repuestaT}</span></button>}
        {Q && qT && <div data-pieza="se-hizo" className="flex flex-col gap-2.5 rounded-[18px] border-[1.5px] border-ink bg-white p-4">
          <div className="text-pretty text-[13px] font-bold leading-[1.45]">{shT}</div>
          <div className="text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/70">{shD}</div>
          {Q.abierta && !Q.si && <div className="grid"><Button disabled={ocupado} onClick={() => void hacer("sehizo", E2(`Listo: le dijimos a ${who1}.`, `Done: we told ${who1}.`))}>{E2("Sí, se hizo", "Yes, it happened")}</Button></div>}
          {!urg && Q.abierta && nl?.puede && <div data-pieza="no-llego" className="grid"><Button variant="secondary" disabled={ocupado} onClick={() => setHoja("nl")}>{E2("No llegó", "Nobody came")}</Button></div>}
          {qNo && <div className="grid"><Button variant="secondary" disabled={ocupado} onClick={() => router.push(`/cita/${c.numero}/ayuda`)}>{E2("No me atendieron", "I was not seen")}</Button></div>}
        </div>}
        {!urg && nl && !(Q?.abierta && nl.puede) && (nl.puede ? <div data-pieza="no-llego" className="flex flex-col gap-2.5 rounded-[18px] border-[1.5px] border-ink bg-white p-4">
          <div className="text-pretty text-[13px] font-bold leading-[1.45]">{nlPreg}</div>
          <div className="grid"><Button variant="secondary" disabled={ocupado} onClick={() => setHoja("nl")}>{E2("No llegó", "Nobody came")}</Button></div>
        </div> : c.i === 0 ? <div data-pieza="no-llego-desde" className="flex items-start gap-2.5 rounded-2xl bg-ink/[.05] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="info" size={16} color="rgba(11,14,18,.6)" /></span><span className="text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/75">{nlDesde}</span></div> : null)}
        {prof && <CasoPro c={c} es={es} aviso={aviso} error={setError} llamar={llamar} />}
        {aus && (
          <div data-screen-label="Cita · no pudieron entrar" className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
            {aus.foto && <button type="button" aria-label={E2("Ver la foto del lugar", "See the photo of the place")} onClick={() => window.open(aus.foto!, "_blank", "noopener")} className="block h-[190px] w-full bg-photo-bg" style={fondo(aus.foto, 540)} />}
            <div className="p-4"><div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("LO QUE DICE EL NEGOCIO", "WHAT THE BUSINESS SAYS")}</div>
              <div className="mt-1.5 text-pretty text-[13.5px] font-bold leading-[1.4]">{cap(nm(aus.motivo))}</div>{aus.nota && <div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/65">{`«${aus.nota}»`}</div>}
              {!c.ayuda && !c.falto?.puede && <div className="mt-3.5 grid"><Button size="md" icon="help" block onClick={() => router.push(`/cita/${c.numero}/ayuda`)}>{E2("Pedir ayuda", "Ask for help")}</Button></div>}</div>
          </div>)}
        {c.est && (ok || done) && !c.noshow && <EstimadoCliente c={c} cuenta={q} es={es} pago={pago} aviso={aviso} />}
        {ok && c.late && <div className="flex items-start gap-2.5 rounded-2xl bg-pro/[.12] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="clock" size={16} color="var(--tl-pro-ink)" /></span><span className="text-[12.5px] font-semibold leading-[1.5] text-pro-ink">{tardeT}</span></div>}
        {c.chg && (ok || pend) && <div className="flex items-start gap-2.5 rounded-2xl bg-action/[.07] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="calendar" size={16} color="var(--tl-action)" /></span><span className="text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/75">{chgT}{c.chg.hasta ? ` ${E2(`Te contesta ${antesDe(c.chg.hasta, true)}.`, `They reply ${antesDe(c.chg.hasta, false)}.`)}` : ""}</span></div>}
        {(alt || ok) && c.alt && (
          <div data-screen-label="Cita · otra hora propuesta" className="rounded-[20px] border-[1.5px] border-ink bg-white p-4">
            <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("TE PROPONE", "PROPOSED TIME")}</div>
            {ok && <div className="mt-2 text-pretty text-[12.5px] font-bold leading-[1.5]">{altSigue}</div>}
            <div className="mt-2 font-display text-[20px] font-extrabold leading-[1.15] tracking-[-0.03em]">{altCuando}</div>
            <div className="mt-1.5 text-[12.5px] font-medium leading-[1.5] text-ink/60">{altEnVez}</div>
            <div className="mt-3.5 flex flex-col gap-2">
              <div className="grid"><Button variant="primary" icon="check" disabled={ocupado} onClick={() => hacer("aceptar", ok ? E2("Listo: tu cita cambió de hora", "Done: your booking has a new time") : E2("Listo: tu cita quedó confirmada", "Done: your booking is confirmed"))}>{E2("Aceptar esta hora", "Accept this time")}</Button></div>
              {alt && <div className="grid"><Button variant="secondary" disabled={ocupado} onClick={() => hacer("nogracias", "", undefined, () => router.push(otra))}>{E2("Buscar otra", "Find another")}</Button></div>}
              <div className="grid"><Button variant="ghost" disabled={ocupado} onClick={() => hacer("nogracias", ok ? E2("Listo: tu cita sigue como estaba", "Done: your booking stays as it was") : E2("Listo: no hay cita", "Done: no booking"))}>{E2("No, gracias", "No, thanks")}</Button></div>
            </div>
          </div>
        )}
        {!(prof && prof.disputa && !prof.total) && (<>{done && !c.noshow && (
          <div data-screen-label="Cita · calificar" className="rounded-[20px] border border-ink/[.07] bg-white p-4 text-center">
            {c.resena ? (
              <button type="button" onClick={() => router.push(`/n/${c.negocio.id}/resena/tuya`)} className="flex w-full items-center justify-center gap-2 text-[13px] font-bold"><Icon name="check" size={15} color="var(--tl-open)" />{E2("Tu reseña está publicada", "Your review is posted")}<span className="text-action">{E2("Ver", "See")}</span></button>
            ) : (
              <>
                <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("TU CITA", "YOUR APPOINTMENT")}</div>
                <div className="mt-1.5 font-display text-[18px] font-extrabold tracking-[-0.03em]">{calPreg}</div>
                <div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{calD}</div>
                <div className="mt-3 flex justify-center gap-1.5">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={E2(`${n} estrellas`, `${n} stars`)} onClick={() => router.push(`/n/${c.negocio.id}/resena?pedido=${c.numero}&e=${n}`)} className="grid h-10 w-10 place-items-center rounded-xl bg-paper"><Icon name="star" size={20} color="var(--tl-pro)" /></button>)}</div>
              </>
            )}
          </div>
        )}</>)}
        {sal?.volver && done && !c.noshow && <ProximaCita numero={c.numero} volver={sal.volver} es={es} href={`/n/${c.negocio.id}/consulta?${new URLSearchParams({ s: c.svcId ?? "", ...(c.mid ? { c: c.mid } : {}), por: "seguimiento" })}`} />}
        {c.ayuda && <button type="button" onClick={() => router.push(`/cita/${c.numero}/ayuda`)} className="flex w-full items-center gap-3 rounded-[18px] border border-ink/[.07] bg-white px-[15px] py-3.5 text-left">
          <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-action/10"><Icon name="help" size={16} color="var(--tl-action)" /></span>
          <span className="min-w-0 flex-1"><span className="block font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{`${E2("SOLICITUD ", "REQUEST ")}#${c.ayuda.n}`}</span><span className="mt-1 block text-[13px] font-bold">{{ open: E2("Ayuda con la cita · esperando respuesta", "Appointment help · waiting for a reply"), answered: E2("Ayuda con la cita · ya respondieron", "Appointment help · they replied"), escalated: E2("Ayuda con la cita · To’Latino revisa", "Appointment help · To’Latino is reviewing"), resolved: E2("Ayuda con la cita · terminada", "Appointment help · finished") }[c.ayuda.st]}</span></span>
          <Icon name="chevronRight" size={15} color="rgba(11,14,18,.35)" /></button>}
        {dead && c.dep > 0 && !c.ayuda && !soloBanco && (c.pago === "captured" || c.pago === "partially_refunded") && <div className="py-1 text-center"><button type="button" onClick={() => router.push(`/cita/${c.numero}/ayuda`)} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{E2("Ayuda con el depósito", "Help with the deposit")}</button></div>}
        {/* HGR-20 · El negocio no pudo y la cita salía de un presupuesto: elegir a otro de los que contestaron o, sin ninguno que valga, mandarlo otra vez. */}
        {dead && presu && <div data-pieza="otro-presupuesto" className="flex"><Button variant="primary" icon="quote" block onClick={() => router.push(`/pre/${presu.numero}`)}>{presu.hay ? E2("Elegir otro presupuesto", "Choose another estimate") : E2("Ver tu presupuesto", "See your estimate request")}</Button></div>}
        {sal?.parada && <OtrosConsultorios p={sal.parada} volver={otra} es={es} />}
        {/* 25 dic · La visita de un plan no se vuelve a pagar aparte: el botón lleva a la que la repone o a su plan (mes movido, devuelto o en revisión); sin nada que reponer, no sale. */}
        {dead && cxPlan && <div className="flex" data-pieza="cx-plan"><Button variant="primary" icon="calendar" block onClick={() => router.push(cxPlan)}>{c.repuesta ? E2("Ver la visita que la repone", "See the make-up visit") : E2("Ver tu plan", "See your plan")}</Button></div>}
        {dead && !dePlan && c.cxRazon !== "chg" && !urg && !sal?.parada && <div className="flex"><Button variant={presu ? "secondary" : "primary"} icon="calendar" block onClick={() => router.push(otra)}>{E2("Buscar otra hora", "Find another time")}</Button></div>}
        {c.eta && <div className="flex items-center gap-2.5 rounded-2xl bg-action/[.07] px-3.5 py-3" data-eta="1"><span className="grid flex-none"><Icon name="clock" size={16} color="var(--tl-action)" /></span><span className="text-pretty text-[13px] font-bold leading-[1.45]">{E2(`Listo aprox. ${c.eta.dia ? `${c.eta.dia.es} ` : ""}${c.eta.hora}`, `Ready about ${c.eta.dia ? `${c.eta.dia.en} ` : ""}${c.eta.hora}`)}</span></div>}
        {sal && (ok || pend || alt) && <QueTraer trae={sal.trae} tele={sal.tele} quien={c.negocio.nombre} mascota={sal.para === "mascota"} es={es} />}
        <div className="grid"><OrderTracker steps={steps} /></div>
        <div className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
          <div className="flex items-center gap-3 border-b border-ink/[.07] px-[15px] py-3.5">
            <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-photo-bg font-display text-[15px] font-extrabold text-ink/60" style={fondo(foto, 48)}>{foto ? null : who1.charAt(0)}</span>
            <div className="min-w-0 flex-1"><div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("TU CITA", "YOUR BOOKING")}</div><div className="mt-[5px] font-display text-[15px] font-extrabold leading-[1.2] tracking-[-0.02em]">{withL}</div>
              {!aDom && <div className="mt-[3px] font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60" data-dir-negocio="1">{(c.negocio.direccion ?? (c.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : c.negocio.nombre)).toUpperCase()}</div>}{bellDom && <div className="mt-[3px] font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60" data-pieza="a-domicilio">{E2("A DOMICILIO", "AT YOUR PLACE")}</div>}</div>
          </div>
          <div className="px-[15px] py-0.5">
            {rows.map(([k, v], n) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-right text-[12.5px] font-bold leading-[1.45]">{v}</span></div>)}
            {c.fotos.length > 0 && <div className="flex gap-2 border-t border-ink/[.06] py-[11px]">{c.fotos.map((u) => <span key={u} className="h-14 w-14 rounded-xl bg-photo-bg" style={fondo(u, 56)} />)}</div>}
          </div>
        </div>
        {(plata.length > 0 || (!prof && c.est?.dinero.recibo)) && (plata.length > 0 || !dead || c.est?.dinero.recibo) && !(c.est && (c.est.estimado || c.est.extras.length) && (ok || done)) && <div className="rounded-[18px] border border-ink/[.07] bg-white p-[15px]">
          <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("DINERO", "MONEY")}</div>
          {dep > 0 && !dead && !falto && <div className="mt-3 flex h-1.5 gap-[3px]"><span className="rounded-full bg-ink" style={{ flex: dep }} /><span className="rounded-full bg-ink/[.12]" style={{ flex: Math.max(rest, 1) }} /></div>}
          <div className="mt-3 flex flex-col gap-[11px]">
            {plata.map(([icon, k, v, fg, sub]) => (
              <div key={k} className="flex items-center gap-[11px]">
                <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[11px] bg-ink/5"><Icon name={icon} size={16} color={fg} /></span>
                <div className="min-w-0 flex-1"><div className="text-[13px] font-bold" style={{ color: fg }}>{k}</div><div className="mt-[3px] font-mono text-[9.5px] font-semibold tracking-[0.04em] text-ink/60">{sub}</div></div>
                <span className="font-display text-[15px] font-extrabold leading-none tracking-[-0.02em]">{v}</span>
              </div>
            ))}
          </div>
          {c.est?.dinero.recibo && (c.est.dinero.recibo.pagado > 0 || c.est.dinero.recibo.porPagar > 0) && <ReciboCita es={es} r={c.est.dinero.recibo} como={c.enPersona?.como ?? null} negocio={c.negocio.nombre} nota={false} rebaja={c.est.dinero.rebaja} />}
        </div>}
        {fijaTxt && <div data-pieza="no-cambia" className="flex items-start gap-2.5 rounded-2xl bg-ink/[.05] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="info" size={16} color="rgba(11,14,18,.6)" /></span><span className="text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/75">{nm(fijaTxt)}</span></div>}
        {actsV.length > 0 && <div className="grid grid-cols-2 gap-2">{actsV.map(([icon, l, on]) => <div key={l} className="grid"><Button variant="secondary" size="md" icon={icon} onClick={on}>{l}</Button></div>)}</div>}
        <div className="flex gap-2">
          {c.negocio.telefono && <div className="grid min-w-0 flex-1"><Button variant="secondary" size="md" icon="phone" onClick={llamar}>{E2("Llamar", "Call")}</Button></div>}
          <div className="grid min-w-0 flex-1"><Button variant="secondary" size="md" icon="bubble" onClick={() => router.push(`/cuenta/mensajes/${c.negocio.id}?op=${encodeURIComponent(c.numero)}`)}>{E2("Mensaje", "Message")}</Button></div>
        </div>
        {seguridad}
        {ok && !c.ayuda && c.pedirAyuda.puede && !qNo && !(prof && c.paso) && <div className="grid"><Button variant="secondary" size="md" icon="help" onClick={() => router.push(`/cita/${c.numero}/ayuda`)}>{ayudaT}</Button></div>}
        {ok && !c.ayuda && !c.pedirAyuda.puede && c.pedirAyuda.desde && <div className="text-pretty px-1 text-center text-[11.5px] font-medium leading-[1.5] text-ink/60">{E2(`Si no te atienden, podrás decirlo desde las ${c.pedirAyuda.desde}.`, `If you are not seen, you can say so from ${c.pedirAyuda.desde}.`)}</div>}
        {(done || dead) && c.purga != null && <BorrarNino numero={c.numero} dias={c.purga} es={es} />}
        {puedeCx && !vpFija && <div className="py-1 text-center"><button type="button" onClick={() => { setCxCambio(null); setHoja("cx"); }} className="text-[12.5px] font-bold text-danger">{E2("Cancelar cita", "Cancel booking")}</button></div>}
      </div>
      {hoja && (
        <div className="fixed inset-0 z-[60]">
          <div onClick={() => setHoja(null)} className="absolute inset-0 bg-ink/50" />
          <div role="dialog" aria-modal="true" aria-label={sheetT} data-screen-label={hoja === "cx" ? "Cita · cancelar" : hoja === "nl" ? "Cita · no llegó" : "Cita · voy tarde"}
            className="absolute inset-x-0 bottom-0 rounded-t-[26px] bg-white px-5 pb-7 pt-6 lg:inset-auto lg:left-1/2 lg:top-1/2 lg:w-[440px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
            {hoja === "cx" && vpFija ? (
              <DiaFija cita={c.numero} es={es} cerrar={() => setHoja(null)} listo={(t) => { setHoja(null); aviso(t); refrescar(router); }} />
            ) : hoja === "cx" && (vpTarde || vpDos) ? (
              <div data-pieza={vpTarde ? "plan-tarde" : "plan-dos-caminos"}>
                <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{cxT}</div>
                {cxCambio && <div role="alert" className="mt-3 text-pretty rounded-2xl bg-danger/10 px-3.5 py-3 text-[12.5px] font-bold leading-[1.5] text-danger">{cxCambio}</div>}
                <p className="m-0 mt-2 text-pretty text-[13px] leading-[1.55] text-ink/65">{vpT}</p>
                <div className="mt-5 flex flex-col gap-2">
                  {!vpTarde && <div className="grid"><Button icon="calendar" disabled={ocupado} onClick={() => void tocarPlan("cambiar")}>{E2("Cambiar de día", "Change the day")}</Button></div>}
                  {!vpTarde && !vp!.cancelado && <div className="grid"><Button variant="secondary" icon="clock" disabled={ocupado} onClick={() => void tocarPlan("mes")}>{E2("Usarla el mes que viene", "Use it next month")}</Button></div>}
                  {!vpTarde && vp!.cancelado && <div className="grid"><Button variant="secondary" icon="card" disabled={ocupado} onClick={() => void tocarPlan("devolver")}>{E2(`Cancelarla y que vuelvan ${dinero(vp!.monto)}`, `Cancel it and get ${dinero(vp!.monto)} back`)}</Button></div>}
                  {vpTarde && <div className="grid"><Button variant="danger" disabled={ocupado} onClick={() => void tocarPlan("tarde")}>{E2("Sí, cancelar", "Yes, cancel")}</Button></div>}
                  <div className="grid"><Button variant="secondary" onClick={() => setHoja(null)}>{E2("No, mantenerla", "No, keep it")}</Button></div>
                </div>
              </div>
            ) : hoja === "cx" && pagada ? (
              <div data-pieza="ya-pagada">
                <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{cxT}</div>
                <p className="m-0 mt-2 text-pretty text-[13px] leading-[1.55] text-ink/65">{yaPagadaT}</p>
                <div className="mt-5 flex flex-col gap-2">
                  <div className="grid"><Button icon="bubble" onClick={() => router.push(`/cuenta/mensajes/${c.negocio.id}`)}>{E2("Escribirle al negocio", "Message the business")}</Button></div>
                  <div className="grid"><Button variant="secondary" icon="help" onClick={() => router.push(`/soporte?nuevo=1&tema=cita&op=${encodeURIComponent(c.numero)}`)}>{E2("Pedir ayuda", "Ask for help")}</Button></div>
                  <div className="grid"><Button variant="secondary" onClick={() => setHoja(null)}>{E2("Cerrar", "Close")}</Button></div>
                </div>
              </div>
            ) : hoja === "cx" ? (
              <>
                <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{cxT}</div>
                {cxCambio && <div role="alert" ref={verAviso} className="mt-3 text-pretty rounded-2xl bg-danger/10 px-3.5 py-3 text-[12.5px] font-bold leading-[1.5] text-danger">{cxCambio}</div>}
                <p className="m-0 mt-2 text-pretty text-[13px] leading-[1.55] text-ink/65">{cxS}</p>
                <div className="mt-5 flex flex-col gap-2">
                  <div className="grid"><Button variant="danger" disabled={ocupado} onClick={() => hacer("cancelar", E2("Listo: cancelada", "Done: cancelled"))}>{E2("Sí, cancelar", "Yes, cancel")}</Button></div>
                  <div className="grid"><Button variant="secondary" onClick={() => setHoja(null)}>{E2("No, mantenerla", "No, keep it")}</Button></div>
                </div>
              </>
            ) : hoja === "nl" ? (
              <>
                <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{sheetT}</div>
                <p className="m-0 mt-2 text-pretty text-[13px] leading-[1.55] text-ink/65">{nlT}</p>
                <div className="mt-5 flex flex-col gap-2">
                  <div className="grid"><Button variant="danger" disabled={ocupado} onClick={() => hacer("nollego", E2("Listo: cancelada porque no llegaron", "Done: cancelled because they did not come"))}>{E2("Sí, no llegó", "Yes, nobody came")}</Button></div>
                  <div className="grid"><Button variant="secondary" onClick={() => setHoja(null)}>{E2("No, seguir esperando", "No, keep waiting")}</Button></div>
                </div>
              </>
            ) : (
              <>
                <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{E2("¿Cuánto tarde llegas?", "How late are you?")}</div>
                <p className="m-0 mt-2 text-[13px] leading-[1.55] text-ink/65">{tardeHoja}</p>
                <div className="mt-5 grid grid-cols-3 gap-2">{[5, 10, 15].map((n) => <div key={n} className="grid"><Button variant="secondary" disabled={ocupado} onClick={() => hacer("tarde", E2(`Le avisamos a ${who1}: llegas ${n} min tarde`, `${who1} knows you are ${n} min late`), n)}>{`${n} min`}</Button></div>)}</div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
