"use client";
/* APP-NEG-AUTO-PREEST-ESTADO / APP-NEG-HOGAR-PREEST-ESTADO (diseño neg-auto-pre.js / neg-hogar-pre.js › stVals): el estado
   (enviado · tu pre-estimado · hay que verlo · no lo hacen · sin respuesta · reservaste · cancelado), el camino, la respuesta
   del negocio (rango, qué incluye, qué puede cambiarlo, válido 7 días) con «Reservar con este pre-estimado», lo que mandaste
   y, si no lo hacen, otros negocios de la ciudad. Se actualiza solo mientras espera. */
import { refrescar } from "@/lib/nativo/senal";
import { primerNombre } from "@/lib/nombre";
import { minTxt } from "@/lib/plazo-txt";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { rangoCot, visitaCero } from "@/lib/oficios-texto";
import { useEffect, useState, type ComponentType } from "react";
import type { SolicitudVista } from "@/lib/solicitudes";
import { visitaDe } from "@/lib/solicitudes-comun";
import { MOTIVOS_CIERRE } from "@/lib/admin-cotizaciones-comun";
import { solicitudAccion } from "./acciones";
import { FilaLlamar, filasLlamar } from "../../emergencia/LlamaDirecto";
import { PrecioCambio } from "../../emergencia/PrecioCambio";
import type { PrecioCambio as Precio } from "@/lib/urgencia-ronda";
import { cabezaSolicitud, lineaEnCamino, quienCancelo, UrgenciaBotones, UrgenciaDireccion } from "../../emergencia/UrgenciaEstado";
import type { UrgenciaVista } from "@/lib/urgencia-otra";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { usd as dinero } from "@/lib/dinero-comun";
import { fotoFondo } from "@tolatino/ui";
import { verAviso } from "@/lib/ver-aviso";

import type { Dibujos, DibujoEstado, RespuestaL } from "./limpio/Vista";
import { enFrase } from "@tolatino/ui/limpio-frase";
import { deLlamar } from "../../emergencia/limpio/llamar";

// La vista del dibujo aprobado (cliente.limpio): se pide solo con el interruptor encendido.
const EstadoLimpio = dynamic(() => import("./limpio/Vista").then((m) => m.EstadoLimpio), { loading: () => null });
type N = "Icon" | "Button" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
const fondo = (u: string | null, w: number) => (u ? { backgroundImage: fotoFondo(u, w), backgroundSize: "cover", backgroundPosition: "center" } : {});
const LIGHTS = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { ce: E2("Check engine", "Check engine"), bat: E2("Batería", "Battery"), temp: E2("Temperatura", "Temperature"), abs: E2("Frenos o ABS", "Brakes or ABS"), oil: E2("Aceite", "Oil"), tpms: E2("Presión de gomas", "Tire pressure") }; };
const AREAS = (es: unknown): Record<string, string> => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return { techo: E2("Techo", "Roof"), cocina: E2("Cocina", "Kitchen"), bano: E2("Baño", "Bathroom"), sotano: E2("Sótano", "Basement"), cuarto: E2("Cuarto", "Bedroom"), sala: E2("Sala", "Living room"), afuera: E2("Afuera", "Outside"), toda: E2("Toda la casa", "Whole house") }; };

export function Solicitud({ s, es, urg = null, dibs = null }: { s: SolicitudVista; es: boolean; urg?: UrgenciaVista | null; dibs?: Dibujos | null }) {
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null);
  const d = s.destinos[0]!, auto = s.rubro === "auto", who = d.negocio.quien ? primerNombre(d.negocio.quien) : d.negocio.nombre;
  const st = s.st === "cancelled" ? "cx" : s.st === "used" ? "used" : d.fue ? "fue" : s.st === "expired" ? "exp" : d.st === "sent" ? "sent" : d.st === "used" ? "used" : s.vencida ? "ven" : d.st;
  // Mientras espera, se mira solo (cada 15 s; la emergencia cada 5 s: el primero que acepta, va).
  useEffect(() => { const tomada = s.mode === "em" && s.st === "taken"; if (s.st !== "sent" && !tomada && !(s.mode === "pq" && s.st === "answered")) return; const t = setInterval(() => refrescar(router), tomada ? 30000 : s.mode === "em" ? 5000 : 15000); return () => clearInterval(t); }, [s.st, s.mode, router]);
  const [seguro, setSeguro] = useState(false); // AUT-26 y AUT-81 · cancelar cierra las respuestas y no se deshace: se pregunta antes
  // Mandar otra vez una urgencia que hoy sale más cara de lo que vio: primero se le enseña y dice que sí.
  const [cambio, setCambio] = useState<Precio | null>(null);
  const hacer = async (que: "cancelar" | "reenviar", si?: Precio) => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await solicitudAccion(s.numero, que, si && { lo: si.lo, hi: si.hi }).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false); setCambio(null); if (r.ok) refrescar(router); else if ("precio" in r && r.precio) setCambio(r.precio); else setError(es ? r.msg.es : r.msg.en);
  };
  const r = d.reply ?? {}, rng = r.lo ? rangoCot(r.lo, r.hi ?? r.lo) : "", uno = (r.hi ?? r.lo) === r.lo, que = auto ? E2(`tu ${s.form.veh?.t.split(" ").slice(2).join(" ") || "carro"}`, `your ${s.form.veh?.t.split(" ").slice(2).join(" ") || "car"}`) : E2("tu casa", "your home");
  const H: Record<string, [string, string, string, string, string, string]> = {
    sent: ["clock", "bg-action/10", "var(--tl-action)", E2("ENVIADO", "SENT"), E2(`Esperando a ${who}`, `Waiting for ${who}`), E2(`Responde a más tardar el ${s.vence?.es ?? ""}. Te avisamos en Avisos.`, `Replies by ${s.vence?.en ?? ""}. We notify you in Alerts.`)],
    rng: ["dollar", "bg-signal/[.18]", "var(--tl-open-text)", E2("TU PRE-ESTIMADO", "YOUR PRE-ESTIMATE"), rng, uno ? E2(`Para ${que}: es el precio de tu cita, más los extras que elijas. Si hace falta algo más, te lo piden antes.`, `For ${que}: it is the price of your booking, plus any extras you choose. If anything else is needed, they ask you first.`) : auto ? E2(`Para ${que}. Es un rango con fotos: el precio real sale en el estimado, después de verlo.`, `For ${que}. A range from photos: the real price comes in the estimate after they see it.`) : E2("Es un rango con fotos: el precio completo te llega antes de empezar.", "A range from photos: the full price reaches you before they start.")],
    see: ["warning", "bg-pro/20", "var(--tl-pro-ink)", E2("HAY QUE VERLO", "NEEDS AN INSPECTION"), rng, uno ? (auto ? E2("Con las fotos no se ve bien. Es lo que calculan; se confirma con el diagnóstico en el taller.", "The photos do not show enough. This is what they expect; the diagnosis at the shop confirms it.") : E2("Con las fotos no se ve bien. Es lo que calculan; se confirma con la visita.", "The photos do not show enough. This is what they expect; the visit confirms it.")) : auto ? E2("Con las fotos no se ve bien. El rango es amplio; se cierra con el diagnóstico en el taller.", "The photos do not show enough. The range is wide; the diagnosis at the shop narrows it.") : E2("Con las fotos no se ve bien. El rango es amplio; se cierra con la visita.", "The photos do not show enough. The range is wide; the visit narrows it.")],
    no: ["close", "bg-danger/10", "var(--tl-danger)", E2("NO LO HACEN", "NOT A SERVICE THEY DO"), E2(`${d.negocio.nombre} no hace este trabajo`, `${d.negocio.nombre} does not do this job`), s.otros.length ? E2("Te dejamos negocios de la ciudad que sí lo hacen.", "Here are businesses in the city that do.") : E2("No encontramos otro negocio de la ciudad que lo haga. No se cobró nada.", "We did not find another business in the city that does it. Nothing was charged.")],
    exp: ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("SIN RESPUESTA", "NO REPLY"), E2(`${who} no respondió a tiempo`, `${who} did not reply in time`), E2("Puedes mandarlo otra vez o pedirlo a otro negocio.", "Send it again or ask another business.")],
    used: ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("RESERVASTE", "YOU BOOKED"), rng, auto ? E2("Tu cita lleva este pre-estimado. Si el estimado se pasa, te explican por qué antes de aprobar.", "Your booking carries this pre-estimate. If the estimate goes over, they explain why before you approve.") : E2("Tu visita lleva este pre-estimado. Si el precio se pasa, te explican por qué antes de aprobar.", "Your visit carries this pre-estimate. If the price goes over, they explain why before you approve.")],
    // H-1b (P3) · Contestó y pasaron los 7 días: ya no se reserva con ese rango; se pide otra vez.
    ven: ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("VENCIÓ", "EXPIRED"), E2("Este pre-estimado ya no vale", "This pre-estimate is no longer valid"), E2(`Valía 7 días, hasta el ${s.valida?.es ?? ""}. Pídelo otra vez y ${who} te contesta con el precio de hoy. No se cobró nada.`, `It was good for 7 days, until ${s.valida?.en ?? ""}. Ask again and ${who} replies with today’s price. Nothing was charged.`)],
    // H-1b (P2) · El negocio dejó de dar servicio: no se dice por qué, y se ofrece mandarlo a otro.
    fue: ["info", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("YA NO ESTÁ DISPONIBLE", "NO LONGER AVAILABLE"), E2(`${d.negocio.nombre} ya no está disponible`, `${d.negocio.nombre} is no longer available`), E2("No se cobró nada. Puedes mandárselo a otro negocio.", "Nothing was charged. You can send it to another business.")],
    cx: ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADO", "CANCELLED"), E2("Ya no lo necesitas", "No longer needed"), E2("No se cobró nada.", "Nothing was charged.")],
  };
  // Presupuesto a hasta 3 (diseño pqStatus): respondieron N de M · el más bajo · toca uno para reservar su visita.
  const pq = s.mode === "pq", got = s.destinos.filter((x) => !x.fue && (x.st === "rng" || x.st === "see")), n = s.destinos.length;
  const algunNo = s.destinos.some((x) => x.st === "no"); // alguien contestó, aunque fue «no lo hacemos»
  const best = got.slice().sort((a, b) => (a.reply?.lo ?? 0) - (b.reply?.lo ?? 0))[0], chosen = s.destinos.find((x) => x.st === "used");
  const stQ = s.st === "cancelled" ? "cx" : s.st === "used" ? "used" : !got.length && s.destinos.some((x) => x.fue) && s.destinos.every((x) => x.fue || x.st === "no") ? "fue" : s.st === "expired" ? "exp" : s.vencida ? "ven" : s.destinos.every((x) => x.st !== "sent" || x.fue) ? "all" : got.length ? "part" : "sent";
  // HGR-20 · El elegido dijo que no podía: se dice quién, y se elige a otro si su precio vale o se manda otra vez.
  const solto = s.destinos.filter((x) => x.solto).map((x) => x.negocio.nombre), nadie = solto.length ? (solto.length === 1 ? E2(`${solto[0]} no puede`, `${solto[0]} can’t do it`) : E2(`${solto.join(" y ")} no pueden`, `${solto.join(" and ")} can’t do it`)) : null;
  const hayAQuien = s.destinos.some((x) => x.st === "expired" && !x.fue);
  if (pq) {
    H.ven = ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("VENCIÓ", "EXPIRED"), E2("Estos precios ya no valen", "These prices are no longer valid"), E2(`Valían 7 días, hasta el ${s.valida?.es ?? ""}. Pídelos otra vez y te contestan con el precio de hoy. No se cobró nada.`, `They were good for 7 days, until ${s.valida?.en ?? ""}. Ask again and they reply with today’s prices. Nothing was charged.`)];
    H.sent = ["clock", "bg-action/10", "var(--tl-action)", E2("ENVIADA", "SENT"), E2(`A ${n} ${n === 1 ? "negocio" : "negocios"}`, `To ${n} ${n === 1 ? "business" : "businesses"}`), E2(`Tienen hasta el ${s.vence?.es ?? ""} para responder. Te avisamos con cada respuesta.`, `They have until ${s.vence?.en ?? ""} to reply. We notify you with each reply.`)];
    H.part = ["dollar", "bg-pro/20", "var(--tl-pro-ink)", E2(`RESPONDIERON ${got.length} DE ${n}`, `REPLIED ${got.length} OF ${n}`), best?.reply?.lo ? rangoCot(best.reply.lo, best.reply.hi ?? best.reply.lo) : "", E2("Puedes reservar ya o esperar a los demás.", "Book now or wait for the others.")];
    H.all = ["dollar", "bg-signal/[.18]", "var(--tl-open-text)", E2("YA RESPONDIERON TODOS", "EVERYONE REPLIED"), got.length && best?.reply?.lo ? `${E2("Desde ", "From ")}${dinero(best.reply.lo)}` : E2("Nadie lo hace", "Nobody does it"), got.length ? E2("Compara y reserva la visita de uno. Los otros se cierran solos.", "Compare and book one visit. The others close on their own.") : E2("Puedes pedírselo a otros negocios.", "You can ask other businesses.")];
    H.exp = ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", algunNo ? E2("SIN PRECIO", "NO PRICE") : E2("SIN RESPUESTA", "NO REPLY"), algunNo ? E2(`Nadie te dio un precio en ${s.plazo} h`, `Nobody gave you a price in ${s.plazo} h`) : E2(`Nadie respondió en ${s.plazo} h`, `Nobody replied in ${s.plazo} h`), E2("Mándalo otra vez o a otros negocios.", "Send it again or to other businesses.")];
    H.fue = ["info", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("YA NO ESTÁ DISPONIBLE", "NO LONGER AVAILABLE"), E2("Nadie más te va a contestar", "Nobody else will reply"), E2("No se cobró nada. Puedes mandárselo a otros negocios.", "Nothing was charged. You can send it to other businesses.")];
    H.used = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("RESERVASTE", "YOU BOOKED"), chosen?.negocio.nombre ?? "", E2("Los otros presupuestos se cerraron. No se cobró nada.", "The other estimates were closed. Nothing was charged.")];
    H.cx = ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADA", "CANCELLED"), E2("Ya no los necesitas", "No longer needed"), E2("No se cobró nada.", "Nothing was charged.")];
  }
  if (pq && nadie) {
    H.all![3] = E2("ELIGE OTRO", "PICK ANOTHER"); H.all![5] = E2(`${nadie}. Reserva con otro mientras su precio vale.`, `${nadie}. Book with another while their price is good.`);
    H.exp = ["info", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("SIN OTRO PRECIO", "NO OTHER PRICE"), nadie, hayAQuien ? E2("Nadie más te dio un precio. Mándalo otra vez a los demás.", "Nobody else gave you a price. Send it again to the others.") : E2("Nadie más te dio un precio. Pídelo a otro negocio.", "Nobody else gave you a price. Ask another business.")];
    H.ven![5] = E2(`${nadie} y los demás precios valían hasta el ${s.valida?.es ?? ""}. Pídelos otra vez y te contestan con el precio de hoy.`, `${nadie} and the other prices were good until ${s.valida?.en ?? ""}. Ask again and they reply with today’s prices.`);
  }
  // Emergencia 24/7 (diseño emStatus): buscando quien vaya · aceptó (ya es una visita en camino) · nadie disponible.
  const em = s.mode === "em", acc = s.destinos.find((x) => x.st === "taken");
  const stE = s.st === "cancelled" ? "cx" : s.st === "nobody" ? "exp" : s.st === "taken" ? "used" : "sent";
  if (em) {
    H.sent = ["warning", "bg-danger/10", "var(--tl-danger)", E2("BUSCANDO QUIEN VAYA", "FINDING SOMEONE"), E2(`Se lo mandamos a ${n} ${n === 1 ? "negocio" : "negocios"} Pro 24/7`, `Sent to ${n} Pro 24/7 ${n === 1 ? "business" : "businesses"}`), auto ? E2("El primero que acepta, va a donde está tu carro. Hoy no se cobra nada.", "The first to accept comes to where your car is. Nothing is charged now.") : E2("El primero que acepta, va. Hoy no se cobra nada.", "The first to accept comes. Nothing is charged now.")];
    H.used = ["truck", "bg-action/10", "var(--tl-action)", E2("ACEPTÓ · VA EN CAMINO", "ACCEPTED · ON THE WAY"), acc?.negocio.nombre ?? "", acc ? E2(`Llega en unos ${acc.eta ?? 60} min. Salida ${dinero(acc.precio ?? 0)}${acc.recargo ? `, con el recargo de ${dinero(acc.recargo)} incluido` : ""}.`, `Arrives in about ${acc.eta ?? 60} min. Call-out ${dinero(acc.precio ?? 0)}${acc.recargo ? `, ${dinero(acc.recargo)} surcharge included` : ""}.`) : ""];
    H.exp = ["warning", "bg-danger/10", "var(--tl-danger)", E2("NADIE DISPONIBLE", "NOBODY AVAILABLE"), E2(`Nadie aceptó en ${minTxt(s.plazo, true)}`, `Nobody accepted in ${minTxt(s.plazo, false)}`), E2("No se cobró nada. Mándala otra vez o llama a uno de esta lista.", "Nothing was charged. Send it again or call one on this list.")];
    H.cx = ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADA", "CANCELLED"), quienCancelo(urg, es), E2("Ya no va nadie y no se cobró nada. Si todavía necesitas ayuda, pide otra.", "Nobody is coming and nothing was charged. If you still need help, ask for another.")];
  }
  // La cerró el equipo de To'Latino (no la persona): lo dice, con el motivo de la lista cerrada.
  const mc = s.cierre?.motivo && Object.hasOwn(MOTIVOS_CIERRE, s.cierre.motivo) ? MOTIVOS_CIERRE[s.cierre.motivo]! : null;
  if (s.cierre) H.cx = ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CERRADA", "CLOSED"), E2("La cerró el equipo de To'Latino", "Closed by the To'Latino team"), mc ? E2(`Motivo: ${mc.es}. No se cobró nada.`, `Reason: ${mc.en}. Nothing was charged.`) : E2("No se cobró nada.", "Nothing was charged.")];
  // 24 dic · Urgencias: a quién se le puede llamar (sin quien ya la dejó) y lo que dice el servidor si se cayó o no llegó. «Va en camino» solo con la visita en camino.
  const enPie = em ? s.destinos.filter((x) => !x.fue && x.st !== "closed" && (stE !== "sent" || x.st === "sent")) : [];
  const hayLista = enPie.length > 0 || s.llamar.length > 0, cu = em ? cabezaSolicitud(urg, es, hayLista) : null;
  const enCamino = em && stE === "used" && !cu && urg?.cita?.st === "confirmed";
  // Tomada y sin una visita en camino que enseñar: nunca «Va en camino».
  if (em && stE === "used" && !enCamino) H.used = ["info", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CERRADA", "CLOSED"), acc?.negocio.nombre ?? nm(s.svc), E2("Esta urgencia ya no tiene una visita en camino. Si todavía necesitas ayuda, pide otra.", "This emergency no longer has a visit on the way. If you still need help, ask for another.")];
  if (enCamino && acc) H.used![5] = `${lineaEnCamino(urg!, es)} ${E2("Salida ", "Call-out ")}${dinero(acc.precio ?? 0)}${acc.recargo ? E2(`, con el recargo de ${dinero(acc.recargo)} incluido.`, `, including the ${dinero(acc.recargo)} surcharge.`) : "."}`;
  const h = cu ? [cu[0], cu[1], cu[2], cu[3], cu[4], cu[5]] as const : (em ? H[stE] : pq ? H[stQ] : H[st]) ?? H.sent!;
  // La cayó alguien: el camino se cuenta desde esta salida. Con la visita que ya no va en camino, «En camino» no queda como lo que pasa ahora.
  const otraVez = em && !!urg?.cayo && (stE === "sent" || stE === "exp");
  const noVa = em && (stE === "cx" || (stE === "used" && !!urg?.cita && urg.cita.st === "cancelled")); // cancelada: ni «en camino» ni lo que faltaba
  const steps = otraVez ? [{ label: E2(`Ya la había tomado ${urg!.cayo!.negocio}`, `${urg!.cayo!.negocio} had taken it`), time: "", state: "done" }, { label: stE === "sent" ? E2(`Buscando a otro · ${urg!.salioA}`, `Finding someone else · ${urg!.salioA}`) : urg!.busco ? E2("Nadie más puede ir", "Nobody else can go") : E2("Todavía no se buscó a otro", "Nobody else asked yet"), time: "", state: "current" }, { label: E2("En camino", "On the way"), time: "", state: "next" }]
  : em && noVa ? [{ label: E2(`Enviada a ${n}`, `Sent to ${n}`), time: s.enviada, state: "done" }, ...(urg?.cita ? [{ label: `${E2("Aceptó ", "Accepted by ")}${urg.cita.negocio}`, time: "", state: "done" }] : []), { label: s.cierre ? E2("Cerrada", "Closed") : E2("Cancelada", "Cancelled"), time: "", state: "current" }]
  : em ? [{ label: E2(`Enviada a ${n}`, `Sent to ${n}`), time: s.enviada, state: "done" }, { label: `${E2("Aceptó ", "Accepted by ")}${acc ? acc.negocio.nombre : "…"}`, time: acc?.at ?? "", state: stE === "used" ? "done" : stE === "sent" ? "current" : "next" },
    { label: cu && stE === "used" ? E2("Tu visita", "Your visit") : E2("En camino", "On the way"), time: "", state: stE === "used" ? "current" : "next" }] : pq ? [{ label: E2(`Enviada a ${n}`, `Sent to ${n}`), time: s.enviada, state: "done" }, { label: `${E2("Respuestas", "Replies")} · ${s.destinos.filter((x) => x.at && x.st !== "sent").length}/${n}`, time: got.at(-1)?.at ?? "", state: stQ === "fue" || (stQ === "cx" && !s.destinos.some((x) => x.at)) ? "next" : ["all", "used", "ven"].includes(stQ) ? "done" : "current" },
    { label: E2("Reservas una visita", "You book a visit"), time: "", state: stQ === "used" ? "done" : ["all", "part"].includes(stQ) ? "current" : "next" }] : [{ label: E2("Enviado", "Sent"), time: s.enviada, state: "done" }, { label: `${E2("Respuesta de ", "Reply from ")}${who}`, time: d.at ?? "", state: st === "sent" ? "current" : ["fue", "cx"].includes(st) && !d.at ? "next" : "done" },
    { label: E2("Reservas", "You book"), time: "", state: st === "used" ? "done" : ["rng", "see"].includes(st) ? "current" : "next" }];
  const reservar = (svc: string, b = d.negocio.id) => router.push(`/n/${b}?tab=svc&of=${svc}&pre=${s.numero}`);
  // S-107 · «Hay que verlo» en Hogar: se reserva lo que se contestó, y el botón dice lo que cuesta (visitaDe, la misma cuenta que la fila de «hasta 3»). En Auto, el diagnóstico.
  const ver = auto ? (d.diag ? { svc: d.diag.id, cents: d.diag.cents } : null) : visitaDe(d, s.mode === "pq");
  // HGR-40 · La visita o el diagnóstico a $0, con el depósito que lleva (lo cuenta el servidor con depositoDe). Si lo que se reserva es la visita cotizada, va sin depósito (conVisitaCot).
  const dg = !ver || ver.cents ? null : d.diag && ver.svc === d.diag.id ? visitaCero({ gratis: d.diag.gratis, dep: d.diag.dep, siNo: d.diag.alt }, es) : visitaCero({}, es);
  const cta = st === "rng" ? { l: E2("Reservar con este pre-estimado", "Book with this pre-estimate"), on: () => reservar(d.item ?? "") }
    : st === "see" ? ver ? { l: `${auto ? E2("Reservar el diagnóstico · ", "Book the diagnosis · ") : E2("Reservar la visita · ", "Book the visit · ")}${ver.cents ? dinero(ver.cents) : dg!.corto.toLowerCase()}`, on: () => reservar(ver.svc) } : { l: E2("Reservar para que lo vean", "Book an inspection"), on: () => reservar(d.item ?? "") } : null;
  const filas: [string, string][] = [
    ...(s.form.veh ? [[E2("VEHÍCULO", "VEHICLE"), `${s.form.veh.t}${s.form.veh.mi ? ` · ${s.form.veh.mi.toLocaleString("en-US")} mi` : ""}`] as [string, string]] : []),
    ...(s.form.casa?.dir ? [[E2("CASA", "HOME"), s.form.casa.dir] as [string, string]] : []),
    ...(auto && s.lugar ? [[E2("DÓNDE ESTÁ TU CARRO", "WHERE YOUR CAR IS"), s.lugar.ref ? `${s.lugar.texto} · ${s.lugar.ref}` : s.lugar.texto] as [string, string]] : []),
    ...(auto && em && s.form.dest ? [[E2("DESTINO", "DESTINATION"), s.form.dest] as [string, string]] : []),
    [em ? E2("QUÉ PASA", "WHAT HAPPENED") : E2("SERVICIO", "SERVICE"), nm(s.svc)],
    ...(s.form.area ? [[E2("DÓNDE", "WHERE"), (AREAS(es)[s.form.area] ?? s.form.area)] as [string, string]] : []),
    ...(s.form.areas?.length ? [[E2("DÓNDE", "WHERE"), s.form.areas.map((k) => (AREAS(es)[k] ?? k)).join(" · ")] as [string, string]] : []),
    ...(s.form.medidas ? [[E2("MEDIDAS", "MEASUREMENTS"), s.form.medidas] as [string, string]] : []),
    ...(s.form.resp ?? []).filter((r) => r.a).map((r): [string, string] => [nm(r.q), r.a]),
    ...(s.form.seguro != null ? [[E2("VA POR SEGURO", "INSURANCE CLAIM"), s.form.seguro ? E2("Sí", "Yes") : E2("No", "No")] as [string, string]] : []),
    ...(s.form.luces.length ? [[E2("LUCES", "LIGHTS"), s.form.luces.map((k) => (LIGHTS(es)[k] ?? k)).join(" · ")] as [string, string]] : []),
    ...(s.form.code ? [[E2("CÓDIGO", "CODE"), s.form.code] as [string, string]] : []),
    ...(s.form.marca || s.form.edad ? [[E2("EQUIPO", "EQUIPMENT"), [s.form.marca, s.form.edad].filter(Boolean).join(" · ")] as [string, string]] : []),
    ...(s.form.nota ? [[pq ? E2("LES CONTASTE", "YOU SAID") : E2("LE CONTASTE", "YOU SAID"), `«${s.form.nota}»`] as [string, string]] : []),
    ...(s.form.acceso ? [[E2("CÓMO ENTRAR", "ACCESS"), s.form.acceso] as [string, string]] : []),
    ...(pq || em ? [] : [[E2("PARA", "NEEDED"), s.form.cuando === "hoy" ? E2("Lo necesito hoy", "I need it today") : s.form.cuando === "nada" ? E2("Sin prisa", "No rush") : E2("Esta semana", "This week")] as [string, string]]),
  ];
  const otro: [string, string, () => void] = ["search", E2("Buscar otro negocio", "Find another business"), () => router.push(`/c/${s.categoria}`)];
  const sinNegocio: [string, string, () => void][] = s.st === "expired" ? [otro] : [otro, ["close", E2("Ya no lo necesito", "No longer needed"), () => setSeguro(true)]];
  const pedirOtra: [string, string, () => void][] = [["quote", E2("Pedirlo otra vez", "Ask again"), () => void hacer("reenviar")], ["close", E2("Ya no lo necesito", "No longer needed"), () => setSeguro(true)]];
  const acts: [string, string, () => void][] = em ? (stE === "sent" ? [["close", E2("Ya no la necesito", "No longer needed"), () => setSeguro(true)]] : stE === "exp" ? [["warning", E2("Mandarla otra vez", "Send again"), () => void hacer("reenviar")]] : noVa ? [["warning", E2("Pedir otra urgencia", "Ask for another emergency"), () => router.push(`/emergencia?r=${s.rubro}&ek=${encodeURIComponent(s.form.ek ?? "")}`)]] : [])
    : (pq ? stQ : st) === "fue" ? sinNegocio
    : pq && stQ === "all" && !got.length ? [otro]
    : pq ? (["sent", "part", "all"].includes(stQ) ? [["close", E2("Ya no los necesito", "No longer needed"), () => setSeguro(true)]] : stQ === "exp" && nadie && !hayAQuien ? [otro] : stQ === "exp" ? [["image", E2("Mandarlo otra vez", "Send again"), () => void hacer("reenviar")]] : stQ === "ven" ? pedirOtra : stQ === "used" && s.cita ? [["calendar", E2("Ver tu visita", "See your visit"), () => router.push(`/cita/${s.cita}`)]] : [])
    : st === "no" ? (s.otros.length ? [] : [otro])
    : st === "sent" ? [["close", E2("Ya no lo necesito", "No longer needed"), () => setSeguro(true)]]
    : ["rng", "see"].includes(st) ? [["bubble", E2("Preguntar algo", "Ask a question"), () => router.push(`/cuenta/mensajes/${d.negocio.id}`)], ["close", E2("Ya no lo necesito", "No longer needed"), () => setSeguro(true)]]
      : st === "ven" ? pedirOtra : st === "exp" ? [["image", E2("Mandarlo otra vez", "Send again"), () => void hacer("reenviar")]] : st === "used" && s.cita ? [["calendar", E2("Ver tu cita", "See your booking"), () => router.push(`/cita/${s.cita}`)]] : [];
  const notaFin = em && auto ? E2("Hoy no se cobra nada. Le pagas al negocio al terminar, al precio de salida que ves aquí.", "Nothing is charged now. You pay the business when the job is done, at the call-out price shown here.") : em ? E2("Hoy no se cobra nada. Lo que haga falta después de la salida te lo cotizan en la app antes de hacerlo.", "Nothing is charged now. Anything beyond the call-out is quoted in the app before it is done.") : pq ? E2("Son rangos con fotos. El presupuesto por línea sale en la visita y apruebas cada parte.", "Ranges from photos. The line-by-line estimate comes at the visit and you approve each part.") : uno && st === "rng" ? E2("Este es el precio de tu cita. Nada más se hace ni se cobra sin tu OK.", "This is the price of your booking. Nothing else is done or charged without your OK.") : E2("Un rango con fotos no es un precio final. Nada se hace ni se cobra sin tu OK.", "A range from photos is not a final price. Nothing is done or charged without your OK.");
  const volver = () => router.push(`/n/${d.negocio.id}?tab=svc`), cancelarYa = () => { setSeguro(false); void hacer("cancelar"); };
  if (dibs) {
    const k = em ? stE : pq ? stQ : st, dib: DibujoEstado = em ? "oficio" : k === "rng" || k === "part" || (k === "all" && got.length) ? "recibo" : k === "see" || k === "no" || k === "all" ? "oficio" : k === "used" || k === "ven" ? "citas" : k === "fue" ? "tienda" : "msj";
    const pasosL = steps.map((x) => ({ ...x, corto: x.label.endsWith("…") ? E2("Alguien acepta", "Someone accepts") : !pq && !em && x.label.endsWith(who) ? E2("Respuesta", "Reply") : undefined }));
    const llama = (x: (typeof enPie)[number]) => ({ ...x.negocio, dato: `${stE === "sent" ? E2("Esperando. ", "Waiting. ") : ""}${E2("Salida ", "Call-out ")}${dinero(x.precio ?? 0)}${x.eta ? E2(`, llega en unos ${x.eta} min`, `, about ${x.eta} min`) : ""}` });
    const respuestas: RespuestaL[] = pq ? s.destinos.map((x) => {
      const r = x.reply ?? {}, puede = !x.fue && !s.vencida && (x.st === "rng" || x.st === "see") && stQ !== "used" && stQ !== "cx", z = visitaDe(x, true), vis = z?.cents ?? 0, si = !x.fue && ["rng", "see", "used"].includes(x.st), base = { id: x.negocio.id, nombre: x.negocio.nombre, foto: x.negocio.foto };
      if (!si) return { ...base, estado: x.st === "sent" && !x.fue ? "espera" as const : "no" as const, dice: enFrase(x.fue ? E2("YA NO ESTÁ DISPONIBLE", "NO LONGER AVAILABLE") : x.st === "sent" ? E2("ESPERANDO RESPUESTA", "WAITING FOR REPLY") : x.st === "no" ? E2("NO HACE ESTE TRABAJO", "DOES NOT DO THIS JOB") : x.st === "expired" ? (x.reply ? E2("VENCIÓ", "EXPIRED") : E2("NO RESPONDIÓ", "DID NOT REPLY")) : x.solto ? E2("NO PUEDE TOMARLO", "CAN’T TAKE IT") : x.st === "closed" ? E2("CERRADO", "CLOSED") : x.st === "cancelled" && !x.at ? E2("CANCELADO SIN RESPUESTA", "CANCELLED, NO REPLY") : ""), nota: r.nota };
      return { ...base, estado: "si" as const, elegido: x.st === "used", bajo: !!best && x === best && got.length > 1 && !s.vencida, precio: r.lo ? rangoCot(r.lo, r.hi ?? r.lo) : E2("Hay que verlo", "Needs a visit"), aclara: x.st === "see" && r.lo ? E2("Hay que verlo.", "Needs a visit.") : undefined, nota: r.nota,
        datos: [[E2("Visita", "Visit"), vis ? dinero(vis) : visitaCero({}, es).corto], ...(r.dias ? [[E2("Tarda", "Takes"), r.dias] as [string, string]] : []), ...(puede && x.vale ? [[E2("Vale hasta", "Good until"), es ? x.vale.es : x.vale.en] as [string, string]] : [])], inc: r.inc, chg: r.chg,
        boton: puede ? { t: E2("Escoger", "Choose"), al: () => reservar(z?.svc ?? x.item ?? "", x.negocio.id) } : undefined, preguntar: puede ? () => router.push(`/cuenta/mensajes/${x.negocio.id}`) : undefined };
    }) : [];
    const lista = em && ((stE === "sent" && enPie.length > 0) || (stE === "exp" && hayLista)) ? [...enPie.map(llama), ...(stE === "exp" ? deLlamar(s.llamar, es) : [])] : [];
    return <EstadoLimpio es={es} pantalla={auto ? "APP-NEG-AUTO-PREEST-ESTADO" : "APP-NEG-HOGAR-PREEST-ESTADO"} etqEstado="Pre-estimado · estado" etqLista="Presupuestos · comparar" t={`${em ? E2("Urgencia", "Emergency") : pq ? E2("Presupuesto", "Estimate") : E2("Precio con fotos", "Price from photos")} ${s.numero}`} volver={volver}
      dibujo={dibs[dib]} sup={nm(s.svc)} estado={h[3]} color={h[2]} h1={h[4]} d={h[5]} error={error} pasos={pasosL} nota={notaFin} filas={filas} fotos={s.fotos} acts={acts} cta={!pq && !em ? cta : null}
      em={em ? { t911: es ? s.linea911.es : s.linea911.en, urg, cita: stE === "used" && s.cita ? { t: enCamino ? E2("Ver en camino", "See it on the way") : E2("Ver tu visita", "See your visit"), al: () => router.push(`/cita/${s.cita}`) } : null, lista, listaT: stE === "exp" ? E2("Llama directo", "Call directly") : E2("Se lo mandamos a", "Sent to") } : null}
      respuesta={!pq && !em && (st === "rng" || st === "see") ? { de: who, at: d.at ?? "", nota: r.nota, datos: [...(st === "rng" && r.inc?.length ? [[E2("Incluye", "Includes"), r.inc.join(", ")] as [string, string]] : []), ...(r.chg?.length ? [[E2("Puede cambiarlo", "Can change it"), r.chg.join(", ")] as [string, string]] : []), ...(r.dias ? [[E2("Tardan", "Takes"), r.dias] as [string, string]] : []), ...(s.valida ? [[E2("Vale hasta", "Good until"), es ? s.valida.es : s.valida.en] as [string, string]] : [])] } : null}
      tituloLista={stQ === "used" || stQ === "ven" || stQ === "cx" ? E2("Presupuestos", "Estimates") : got.length ? E2("Compara y escoge uno", "Compare and choose one") : E2("A quién se lo mandaste", "Who you sent it to")} respuestas={respuestas} otros={!pq && !em ? s.otros : []} buscar={!pq && !em && ["sent", "rng", "see"].includes(st) ? otro[2] : null}
      cambio={cambio} onSi={() => void hacer("reenviar", cambio ?? undefined)} onNo={() => setCambio(null)} seguro={seguro && acts.length > 0} onSeguro={setSeguro} cancelar={cancelarYa} ocupado={ocupado} />;
  }
  return (
    <div data-screen-label={auto ? "APP-NEG-AUTO-PREEST-ESTADO" : "APP-NEG-HOGAR-PREEST-ESTADO"} className="min-h-[100dvh] bg-paper pb-10">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver al negocio", "Back to the business")} onClick={volver} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="truncate font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{nm(s.svc)}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${em ? E2("EMERGENCIA #", "EMERGENCY #") : pq ? E2("PRESUPUESTOS #", "ESTIMATES #") : E2("PRE-ESTIMADO #", "PRE-ESTIMATE #")}${s.numero} · ${pq || em ? (auto && em ? s.lugar?.texto : s.form.casa?.dir) ?? "" : d.negocio.nombre}`.toUpperCase()}</div></div>
      </div>
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-4">
        {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
        <div data-screen-label="Pre-estimado · estado" className="rounded-[20px] border border-ink/[.07] bg-white px-[18px] pb-5 pt-6 text-center">
          <div className={`mx-auto grid h-[60px] w-[60px] place-items-center rounded-[20px] ${h[1]}`}><Icon name={h[0]} size={26} color={h[2]} strokeWidth={2.2} /></div>
          <div className="mt-[13px] font-mono text-[9.5px] font-bold tracking-[0.14em]" style={{ color: h[2] }}>{h[3]}</div>
          <h1 className={`m-0 mt-2 font-display font-extrabold leading-[1.12] tracking-[-0.04em] ${(em ? stE === "used" : pq ? ["part", "all"].includes(stQ) && got.length > 0 : ["rng", "see", "used"].includes(st)) ? "text-[32px]" : "text-[22px]"}`}>{h[4]}</h1>
          <p className="m-0 mt-[9px] text-pretty text-[13px] leading-[1.55] text-ink/[.62]">{h[5]}</p>
        </div>
        {em && <div role="note" data-screen-label="Emergencia · 911" className="flex items-start gap-2.5 rounded-[14px] bg-danger/[.09] px-3.5 py-3"><span className="grid flex-none pt-px"><Icon name="warning" size={16} color="var(--tl-danger)" /></span><span className="text-pretty text-[13px] font-extrabold leading-[1.4] text-danger">{es ? s.linea911.es : s.linea911.en}</span></div>}
        {urg && <UrgenciaDireccion u={urg} es={es} />}
        {urg && <UrgenciaBotones u={urg} es={es} />}
        {em && stE === "used" && s.cita && <div className="grid"><Button block variant={enCamino ? "primary" : "secondary"} icon={enCamino ? "truck" : "calendar"} onClick={() => router.push(`/cita/${s.cita}`)}>{enCamino ? E2("Ver en camino", "See it on the way") : E2("Ver tu visita", "See your visit")}</Button></div>}
        {em && ((stE === "sent" && enPie.length > 0) || (stE === "exp" && hayLista)) && (
          <div data-screen-label="Emergencia · a quién" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{stE === "exp" ? E2("LLAMA DIRECTO", "CALL DIRECTLY") : E2("SE LO MANDAMOS A", "SENT TO")}</div>
            <div className="mt-2.5 flex flex-col gap-2">{enPie.map((x) => <FilaLlamar key={x.negocio.id} n={x.negocio} dato={`${stE === "sent" ? E2("ESPERANDO · ", "WAITING · ") : ""}${E2("SALIDA ", "CALL-OUT ")}${dinero(x.precio ?? 0)}${x.eta ? E2(` · LLEGA EN ~${x.eta} MIN`, ` · ~${x.eta} MIN`) : ""}`} />)}
              {/* H-1b · Nadie aceptó: además, los que atienden 24/7 y llegan ahí sin ser Pro o sin urgencias en la app (a ellos no se les mandó nada). */}
              {stE === "exp" && filasLlamar(s.llamar, es)}</div>
          </div>
        )}
        {pq && (
          <div data-screen-label="Presupuestos · comparar" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{stQ === "used" || stQ === "ven" || stQ === "cx" ? E2("PRESUPUESTOS", "ESTIMATES") : E2("COMPARA · TOCA UNO PARA RESERVAR SU VISITA", "COMPARE · TAP ONE TO BOOK ITS VISIT")}</div>
            <div className="mt-2.5 flex flex-col gap-2">{s.destinos.map((x) => { const r = x.reply ?? {}, puede = !x.fue && !s.vencida && (x.st === "rng" || x.st === "see") && stQ !== "used" && stQ !== "cx", z = visitaDe(x, true), vis = z?.cents ?? 0;
              const meta = x.fue ? E2("YA NO ESTÁ DISPONIBLE", "NO LONGER AVAILABLE") : x.st === "sent" ? E2("ESPERANDO RESPUESTA", "WAITING FOR REPLY") : x.st === "no" ? E2("NO HACE ESTE TRABAJO", "DOES NOT DO THIS JOB") : x.st === "expired" ? (x.reply ? E2("VENCIÓ", "EXPIRED") : E2("NO RESPONDIÓ", "DID NOT REPLY")) : x.solto ? E2("NO PUEDE TOMARLO", "CAN’T TAKE IT") : x.st === "closed" ? E2("CERRADO", "CLOSED") : x.st === "cancelled" && !x.at ? E2("CANCELADO SIN RESPUESTA", "CANCELLED, NO REPLY")
                : `${r.lo ? rangoCot(r.lo, r.hi ?? r.lo) : ""}${x.st === "see" ? E2(" · HAY QUE VERLO", " · NEEDS A VISIT") : ""}${vis ? `${E2(" · VISITA ", " · VISIT ")}${dinero(vis)}` : ` · ${visitaCero({}, es).corto}`}${r.dias ? ` · ${r.dias}` : ""}${x.st === "used" ? E2(" · ELEGIDO", " · CHOSEN") : ""}${best && x === best && got.length > 1 && !s.vencida ? E2(" · EL MÁS BAJO", " · LOWEST") : ""}`;
              return <button key={x.negocio.id} type="button" disabled={!puede} onClick={() => reservar(z?.svc ?? x.item ?? "", x.negocio.id)} className={`flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left ${x.st === "used" ? "border-[1.5px] border-ink" : "border border-ink/[.08]"} ${x.fue || s.vencida || ["no", "expired", "closed", "cancelled"].includes(x.st) ? "opacity-55" : ""}`}>
                <span className="h-10 w-10 flex-none rounded-xl bg-photo-bg" style={fondo(x.negocio.foto, 40)} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-bold">{x.negocio.nombre}</span>
                  <span className="mt-0.5 block font-mono text-[9.5px] font-semibold leading-[1.5] text-ink/60">{meta.toUpperCase()}</span>
                  {r.nota && <span className="mt-1 block text-pretty text-[12px] font-medium leading-[1.45] text-ink/70">{r.nota}</span>}
                  {["rng", "see", "used"].includes(x.st) && ([["inc", E2("INCLUYE", "INCLUDES"), "check", "var(--tl-open)", r.inc], ["chg", E2("PUEDE CAMBIAR EL PRECIO", "CAN CHANGE THE PRICE"), "info", "rgba(11,14,18,.6)", r.chg]] as const).map(([k, titulo, icono, color, L]) => (L ?? []).length > 0 && (
                    <span key={k} data-pieza={`cot-${k}`} className="mt-2 block"><span className="block font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{titulo}</span>
                      {L!.map((t) => <span key={t} className="mt-1 flex items-start gap-1.5 text-[12px] font-medium leading-[1.45] text-ink/75"><span className="grid flex-none pt-0.5"><Icon name={icono} size={12} color={color} /></span><span className="min-w-0 [overflow-wrap:anywhere]">{t}</span></span>)}</span>))}
                  {puede && x.vale && <span className="mt-1 block text-[11.5px] font-semibold text-ink/60">{E2(`Vale hasta el ${x.vale.es}.`, `Good until ${x.vale.en}.`)}</span>}</span>
                {puede && <Icon name="chevronRight" size={15} color="rgba(11,14,18,.35)" />}</button>; })}</div>
          </div>
        )}
        {!pq && !em && (st === "rng" || st === "see") && (
          <div data-screen-label="Pre-estimado · respuesta" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="flex items-center gap-2.5"><span className="h-9 w-9 flex-none rounded-full bg-photo-bg" style={fondo(d.negocio.foto, 36)} />
              <div className="min-w-0 flex-1"><div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{`${E2("RESPUESTA DE ", "REPLY FROM ")}${who}`.toUpperCase()}</div><div className="mt-0.5 font-mono text-[9.5px] font-semibold text-ink/60">{d.at}</div></div></div>
            {r.nota && <p className="m-0 mt-3 text-pretty text-[13.5px] font-medium leading-[1.55]">{r.nota}</p>}
            {st === "rng" && (r.inc ?? []).length > 0 && <div className="mt-3.5"><div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("LO QUE INCLUYE EL RANGO", "WHAT THE RANGE COVERS")}</div>
              <div className="mt-2 flex flex-col gap-1.5">{r.inc!.map((t) => <div key={t} className="flex items-start gap-2 text-[12.5px] font-medium leading-[1.45] text-ink/75"><span className="grid flex-none pt-0.5"><Icon name="check" size={13} color="var(--tl-open)" strokeWidth={2.2} /></span>{t}</div>)}</div></div>}
            {(r.chg ?? []).length > 0 && <div className="mt-3.5"><div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{E2("LO QUE PUEDE CAMBIARLO", "WHAT CAN CHANGE IT")}</div>
              <div className="mt-2 flex flex-col gap-1.5">{r.chg!.map((t) => <div key={t} className="flex items-start gap-2 text-[12.5px] font-medium leading-[1.45] text-ink/65"><span className="grid flex-none pt-0.5"><Icon name="info" size={13} color="rgba(11,14,18,.6)" /></span>{t}</div>)}</div></div>}
            {s.valida && <div className="mt-3.5 text-[12px] font-semibold text-ink/60">{E2(`Válido 7 días: hasta el ${s.valida.es}.`, `Valid 7 days: until ${s.valida.en}.`)}{r.dias ? ` ${E2("Suele tardar ", "Usually takes ")}${r.dias}.` : ""}</div>}
            {cta && <div className="mt-3.5 grid"><Button block onClick={cta.on}>{cta.l}</Button></div>}
          </div>
        )}
        <div className="grid"><OrderTracker steps={steps} /></div>
        <div className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
          <div className="border-b border-ink/[.07] px-[15px] py-3 font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("LO QUE MANDASTE", "WHAT YOU SENT")}</div>
          <div className="px-[15px] py-0.5">
            {filas.map(([k, v], n) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k.toUpperCase()}</span><span className="text-pretty text-right text-[13px] font-semibold leading-[1.45]">{v}</span></div>)}
            {s.fotos.length > 0 && <div className="flex flex-wrap gap-2 border-t border-ink/[.06] py-[11px]">{s.fotos.map((u) => <span key={u} className="h-14 w-14 rounded-xl bg-photo-bg" style={fondo(u, 56)} />)}</div>}
          </div>
        </div>
        {!pq && !em && s.otros.length > 0 && (
          <div className="rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("LO HACEN EN TU CIUDAD", "BUSINESSES IN YOUR CITY THAT DO IT")}</div>
            <div className="mt-2.5 flex flex-col gap-2">{s.otros.map((o) => <button key={o.id} type="button" onClick={() => router.push(`/n/${o.id}?tab=svc`)} className="flex items-center gap-3 rounded-[14px] border border-ink/[.08] px-3 py-2.5 text-left">
              <span className="h-10 w-10 flex-none rounded-xl bg-photo-bg" style={fondo(o.foto, 40)} /><span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-bold">{o.nombre}</span><span className="mt-0.5 block truncate font-mono text-[9.5px] font-semibold text-ink/60">{o.meta.toUpperCase()}</span></span>
              <Icon name="chevronRight" size={15} color="rgba(11,14,18,.35)" /></button>)}</div>
          </div>
        )}
        {cambio && <PrecioCambio p={cambio} es={es} ocupado={ocupado} onSi={() => void hacer("reenviar", cambio)} onNo={() => setCambio(null)} />}
        {!cambio && seguro && acts.length > 0 ? <div data-pieza="cancelar-solicitud" role="group" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
          <div className="font-display text-[16px] font-extrabold tracking-[-0.02em]">{E2("¿Cancelar esta solicitud?", "Cancel this request?")}</div>
          <div className="mt-1 text-pretty text-[12.5px] font-medium leading-[1.5] text-ink/60">{E2("Los negocios dejan de verla y lo que contestaron ya no se puede usar.", "Businesses stop seeing it and their replies can no longer be used.")}</div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"><Button variant="primary" size="md" disabled={ocupado} onClick={() => setSeguro(false)}>{E2("No, dejarla abierta", "No, keep it open")}</Button><Button variant="secondary" size="md" icon="close" disabled={ocupado} onClick={cancelarYa}>{E2("Sí, cancelarla", "Yes, cancel it")}</Button></div>
        </div> : !cambio && acts.length > 0 && <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{acts.map(([icon, l, on]) => <div key={l} className="grid"><Button variant="secondary" size="md" icon={icon} disabled={ocupado} onClick={on}>{l}</Button></div>)}</div>}
        <div className="flex items-center gap-2.5 rounded-[14px] bg-signal/[.12] px-3.5 py-3"><Icon name="shield" size={16} color="var(--tl-open-text)" /><span className="text-pretty text-[12.5px] font-extrabold leading-[1.4] text-open-text">{notaFin}</span></div>
      </div>
    </div>
  );
}
