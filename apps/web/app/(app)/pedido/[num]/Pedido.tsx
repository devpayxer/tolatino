"use client";
/* APP-NEG-PEDIDO · móvil y desktop (prototipo ordVals): el estado del pedido (OrderTracker 2k), cuándo está listo, cómo
   se paga, dónde se recoge y lo que pediste. Mientras espera respuesta, la pantalla se actualiza sola. */
import { volverA } from "@/lib/volver-atras";
import { conRed, esFallo } from "@/lib/con-red";
import { cancelaPedido } from "@/lib/puede-cancelar";
import { refrescar } from "@/lib/nativo/senal";
import { plazoPedidoFrase } from "@/lib/plazo-txt";
import * as UI from "@tolatino/ui";
import { fotoFondo } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { dichoDelPago } from "@/lib/como-se-pago";
import type { DatosPedido } from "./limpio/tipos";
import type { PedidoVista } from "@/lib/pedir";
import type { DriveVista } from "@/lib/drive-cliente";
import type { RecibeVista } from "@/lib/recibe-otra";
import type { Ayuda } from "@/lib/ayuda";
import { AyudaEstado } from "./AyudaEstado";
import { SiAlgoSaleMal } from "./SiAlgoSaleMal";
import { AvisoAyuda } from "../AvisoAyuda";
import type { CierreCliente } from "@/lib/cierre-cliente";
import type { TardeCliente } from "@/lib/pedido-tarde-comun";
import { DecideTarde, textoCierreTarde, textoTarde } from "./Tarde";
import { guardarCarrito } from "../../n/[id]/MenuCliente";
import type { Peticion } from "@/lib/alergia-pedido";
import { AlergiaEnviada, AlergiaNoLlego } from "../../n/[id]/pagar/AlergiaPedido";
import { aprobarCambio, encargoOtraVez, lineasDelPedido } from "./acciones";
import { pedirAbrir } from "../../n/[id]/encargo";
import { useRepetir } from "../../cuenta/pedidos/repetir";
import { MapaVivo } from "@/app/_ruta/MapaVivo";
import { LlamarRepartidor } from "@/app/_llamada/LlamarRepartidor";
import { ContactoRepartidor } from "@/app/_llamada/ContactoRepartidor";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { diaLargo } from "@/lib/encargos-comun";
import { dia12 } from "../../cita/[num]/limpio/comun";
import type { AlcoholDelPedido } from "@/lib/alcohol-pedido";
import { alcoholSinEntregar, AvisoEstadoAlcohol, pasosAlcohol, PasosAlcoholNoEntregado, resumenAlcohol } from "../../pago/EstadoAlcohol";
import { usd } from "@/lib/dinero-comun";
import { e2De } from "@/lib/encargos-comun";

type N = "Icon" | "Button" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
const K = "font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60";
const caja = "rounded-[18px] border border-line bg-white";
const ETAPAS = ["sent", "accepted", "preparing", "ready", "picked_up"];
// Delivery (prototipo ordVals · dl): enviado → preparando → en camino → entregado.
const ETAPAS_D = ["sent", "preparing", "on_the_way", "delivered"];

/* 30 dic (LV, MG) · Con cliente.limpio, la misma lógica de aquí pintada con el dibujo nuevo (limpio/Vista.tsx). dib: su ilustración, ya hecha en el servidor. */
const PedidoNuevo = dynamic(() => import("./limpio/Vista").then((m) => m.PedidoNuevo), { loading: () => null });
export function Pedido({ limpio = null, alergia = null, sinAlergia = false, p, es, ayuda, ruta = false, llamarRep = false, chatRep = null, drive = null, alc = null, cierre = null, franja = null, tarde = null, guarda = null, luego = false }: { limpio?: { dib: ReactNode; codigo: string | null; fecha: { ymd: string; h: string } | null; esp: string | null /* venta con fecha o pastel a la medida: qué es */; venta: boolean; recibe: RecibeVista | null; propina: DatosPedido["camino"]["propina"]; persona: string; tz: string | null /* la de la ciudad del negocio */ } | null; luego?: boolean /* F-3 · de una venta con fecha: dónde pedir ayuda, antes de que se pueda */; guarda?: { es: string; en: string } | null; tarde?: TardeCliente | null; alergia?: Peticion | null; sinAlergia?: boolean; franja?: ReactNode; cierre?: CierreCliente | null; alc?: AlcoholDelPedido | null; p: PedidoVista; es: boolean; ayuda: { a: Ayuda | null; puede: boolean; soloNoLlego: boolean; soloNoListo: boolean } | null; ruta?: boolean; llamarRep?: boolean; chatRep?: string | null; drive?: DriveVista | null }) {
  const AP = p.encargo?.clase === "apertura"; // F-1 · un pedido para otro día: lo mismo que un encargo por dentro, pero se le dice pedido
  const { E2 } = e2De((a: string, b: string) => dosIdiomas(es, a, b), p.encargo?.clase);
  const FR = (p.encargo?.clase === "fogon" || p.encargo?.clase === "semana" || p.encargo?.clase === "parada") && !p.delivery; // F-3 · en una venta con fecha nadie marca «Listo»: se recoge a su hora con el código
  const router = useRouter();
  const pendiente = (p.status === "pending" && !p.sinRespuesta) || p.status === "confirmed"; // en curso: se actualiza sola
  // C-6 · El cambio que propuso el negocio por la petición de alergia: aprobarlo acepta (y cobra) el pedido; no aprobarlo es cancelar.
  const cambio = alergia?.respuesta === "ajuste" && p.status === "pending" && !p.sinRespuesta, [apr, setApr] = useState(false), [errA, setErrA] = useState<string | null>(null);
  const aprobar = async () => { setApr(true); setErrA(null); const r = await aprobarCambio(p.numero).catch(() => null); if (!r?.ok) setErrA(r ? (es ? r.msg.es : r.msg.en) : E2("No se pudo. Revisa tu conexión y prueba de nuevo.", "Could not do it. Check your connection and try again.")); refrescar(router); setApr(false); };
  const [verCargos, setVerCargos] = useState(false); // BO · la explicación del cargo de servicio (ⓘ)
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => {
    if (!pendiente) return;
    const t = setInterval(() => refrescar(router), 20000);
    return () => clearInterval(t);
  }, [pendiente, router]);

  // 9dd-7 · Si lo lleva DoorDash: la misma tarjeta de «app externa» (enlace + línea de tiempo), solo con el texto «DoorDash» (sin su logo ni colores; decisión BS).
  const dl = p.delivery, DD = dl ? drive : null, falloDD = DD?.fase === "fallo";
  const ENT = DD && p.entrega ? { ...p.entrega, ext: "DoorDash", seguimiento: DD.seguimiento, llega: DD.llega ?? p.entrega.llega } : p.entrega;
  const E_LLEVA = !!p.encargo?.entrega; // P-2b · encargo con entrega: las etapas de un envío, con su franja
  const nombres = E_LLEVA ? (es ? [E2("Encargo enviado", "Order sent"), "Preparando", "En camino", "Entregado"] : ["Order sent", "Preparing", "On the way", "Delivered"]) : p.encargo ? (es ? [E2("Encargo enviado", "Order sent"), "Aceptado", "Preparando", "Listo para recoger", "Recogido"] : ["Order sent", "Accepted", "Preparing", "Ready for pickup", "Picked up"]) : dl ? (es ? ["Pedido enviado", "Preparando", "En camino", "Entregado"] : ["Order sent", "Preparing", "On the way", "Delivered"])
    : es ? ["Pedido enviado", "Aceptado", "En la cocina", "Listo para recoger", "Recogido"] : ["Order sent", "Accepted", "In the kitchen", "Ready for pickup", "Picked up"];
  const stage = dl && (p.stage === "accepted" || p.stage === "ready") ? "preparing" : p.stage ?? "sent";
  const st = Math.max(0, (dl ? ETAPAS_D : ETAPAS).indexOf(stage)), last = nombres.length - 1;
  const fin = p.status === "done" || st >= last;
  const cerrado = p.sinRespuesta || ["declined", "expired", "cancelled"].includes(p.status);
  // La hora real de cada etapa (línea de tiempo); la última muestra a qué hora está listo mientras no llega.
  const T = p.tiempos, horaDe = dl ? [T.sent ?? p.enviado ?? "", T.accepted ?? "", T.on_the_way ?? "", T.delivered ?? ""] : [T.sent ?? p.enviado ?? "", T.accepted ?? "", T.accepted ?? "", T.ready ?? "", T.picked_up ?? ""];
  // P-2 · En un encargo las etapas pasan en días distintos: no se ponen horas sueltas; «Listo» dice para cuándo es.
  const steps = nombres.map((label, i) => ({ label, time: p.encargo ? (i === 3 && !(tarde?.acepto && tarde.hora) ? (E_LLEVA ? p.encargo.franja ?? "" : p.encargo.para) : "") : i <= st || fin ? horaDe[i]! : i === last ? (dl ? ENT?.llega ?? "" : p.stage === "ready" ? "" : p.programado ?? p.listo ?? "") : "", state: i < st || fin ? "done" : i === st ? "current" : "next" }));
  const HD = [
    [E2("Pedido enviado", "Order sent"), (p.plazo ? plazoPedidoFrase(p.plazo, p.negocio.nombre, es) : E2(`${p.negocio.nombre} lo confirma en unos minutos.`, `${p.negocio.nombre} will confirm it in a few minutes.`))],
    [E2("Preparando tu pedido", "Preparing your order"), (p.listo ? E2(`${p.negocio.nombre} lo aceptó. Sale hacia tu casa a las ${p.listo}.`, `${p.negocio.nombre} accepted it. Leaves for your place at ${p.listo}.`) : E2(`${p.negocio.nombre} lo aceptó y lo está preparando.`, `${p.negocio.nombre} accepted it and is preparing it.`))],
    [E2("En camino", "On the way"), DD ? E2(`Lo lleva DoorDash${DD.dasher ? `: ${DD.dasher.replace(/\.$/, "")}` : ""}.${ENT?.seguimiento ? " Síguelo en el mapa." : ""}`, `DoorDash has it${DD.dasher ? `: ${DD.dasher.replace(/\.$/, "")}` : ""}.${ENT?.seguimiento ? " Follow it on the map." : ""}`)
      : ENT?.ext ? E2(`Lo lleva un repartidor de ${ENT.ext}.${ENT.seguimiento ? " Síguelo con el enlace." : ""}`, `A ${ENT.ext} driver has it.${ENT.seguimiento ? " Follow it with the link." : ""}`)
      : p.repartidor?.llego ? E2(`${p.repartidor.nombre} llegó con tu pedido.`, `${p.repartidor.nombre} is here with your order.`)
      : `${p.repartidor ? E2(`Te lo lleva ${p.repartidor.nombre}. `, `${p.repartidor.nombre} is bringing it. `) : ""}${ENT?.drop?.drop === "puerta" ? E2("Te lo dejan en tu puerta.", "It will be left at your door.") : E2("Te lo entregan en la mano.", "It will be handed to you.")}`],
    [E2("Entregado", "Delivered"), E2("Buen provecho.", "Enjoy your meal.")],
  ] as const;
  const H = dl ? HD : [
    [E2("Pedido enviado", "Order sent"), (p.plazo ? plazoPedidoFrase(p.plazo, p.negocio.nombre, es) : E2(`${p.negocio.nombre} lo confirma en unos minutos.`, `${p.negocio.nombre} will confirm it in a few minutes.`))],
    [E2("Pedido aceptado", "Order accepted"), E2("La cocina ya lo tiene.", "The kitchen has it.")],
    [E2("En la cocina", "In the kitchen"), (p.listo ? E2(`Estará listo a las ${p.listo}.`, `It will be ready at ${p.listo}.`) : E2("Te avisamos cuando esté listo.", "We will let you know when it is ready."))],
    [E2("Listo para recoger", "Ready for pickup"), `${!p.negocio.direccion && p.negocio.alConfirmar ? E2("La dirección se ve al confirmar", "The address shows once confirmed") : `${E2("Pasa por ", "Go to ")}${p.negocio.direccion ?? p.negocio.nombre}`}. ${p.pickupNote || E2("Di tu número de pedido.", "Give your order number.")}`],
    [E2("Recogido", "Picked up"), E2("Buen provecho.", "Enjoy your meal.")],
  ] as const;
  // 9v (sexta tanda) · Lo que de verdad pasó con la tarjeta (el cobro, de la base): la retención que la pasarela no soltó todavía se dice así, nunca
  // «No se cobró nada» a secas; lo cobrado y devuelto, también.
  const sinCobro = p.pago?.estado === "held" ? E2(`No se cobró nada, pero la retención de ${p.pago.monto} todavía no se soltó de tu tarjeta: la seguimos soltando sola.`, `Nothing was charged, but the ${p.pago.monto} hold has not come off your card yet: we keep releasing it automatically.`)
    : p.pago && ["captured", "partially_refunded", "refunded"].includes(p.pago.estado) ? (p.pago.devuelto ? E2(`Se cobraron ${p.pago.monto}; te devolvimos ${p.pago.devuelto}.`, `${p.pago.monto} was charged; we refunded ${p.pago.devuelto}.`) : E2(`Se cobraron ${p.pago.monto}.`, `${p.pago.monto} was charged.`))
      : E2("No se cobró nada.", "Nothing was charged.");
  /* P-2 · Un encargo se dice siempre con su fecha; antes de que empiece su preparación nunca dice «En cocina» ni «ahora». */
  const E = p.encargo;
  const HE = E ? [
    [AP ? E2(`Para el ${E.largo}`, `For ${E.largo}`) : E2("Esperando respuesta", "Waiting for a reply"), AP ? E2(`Te avisamos cuando ${p.negocio.nombre} lo acepte.`, `We’ll let you know when ${p.negocio.nombre} accepts it.`) : E.responde ? E2(`${p.negocio.nombre} contesta antes del ${E.responde}. Para el ${E.para}.`, `${p.negocio.nombre} answers before ${E.responde}. For ${E.para}.`) : E2(`Para el ${E.para}.`, `For ${E.para}.`)],
    [E2("Encargo aceptado", "Special order accepted"), FR ? E2(`Era para el ${E.para}. Recógelo con tu código.`, `It was for ${E.para}. Pick it up with your code.`) : E2(`Para el ${E.para}. Te avisamos cuando esté listo.`, `For ${E.para}. We’ll let you know when it’s ready.`)],
    [E2("Preparando tu encargo", "Preparing your special order"), E2(`Para el ${E.para}. Te avisamos cuando esté listo.`, `For ${E.para}. We’ll let you know when it’s ready.`)],
    [E2("Listo para recoger", "Ready for pickup"), `${E2(`Para el ${E.para}. Pasa por `, `For ${E.para}. Go to `)}${p.negocio.direccion ?? p.negocio.nombre}. ${p.pickupNote || E2("Di tu número de pedido.", "Give your order number.")}`],
    [E2("Recogido", "Picked up"), E2(`Era para el ${E.para}. Buen provecho.`, `It was for ${E.para}. Enjoy.`)],
  ] as const : null;
  // P-2b · Con entrega: «Va en camino», «Entregado» y, si la franja pasó sin salir, se dice y se ofrece la salida.
  const HED = E && E.entrega && HE ? [
    HE[0],
    E.futuro ? HE[1] : p.stage === "ready" ? [E2("Tu encargo está listo", "Your special order is ready"), E2(`Sale para que llegue el ${E.para}.`, `It leaves to arrive ${E.para}.`)] as const : HE[2],
    [E2("Va en camino", "On the way"), `${p.repartidor ? E2(`Te lo lleva ${p.repartidor.nombre}. `, `${p.repartidor.nombre} is bringing it. `) : ""}${E2(`Llega ${E.para}. Se entrega en la mano.`, `Arrives ${E.para}. It is handed to you.`)}`],
    [E2("Entregado", "Delivered"), E2(`Era para el ${E.para}. Buen provecho.`, `It was for ${E.para}. Enjoy.`)],
  ] as const : HE;
  const paraEl = E ? E2(`Era para el ${E.para}. `, `It was for ${E.para}. `) : "";
  const V0 = cerrado && E
    ? { eyebrow: E.sinCobro ? E2("TARJETA RECHAZADA", "CARD DECLINED") : p.sinRespuesta || p.status === "expired" ? E2("VENCIDO", "EXPIRED") : p.status === "declined" ? E2("NO PUDO", "COULD NOT") : E2("CANCELADO", "CANCELLED"),
        title: E.sinCobro ? E2("No se pudo cobrar tu tarjeta", "Your card could not be charged") : p.sinRespuesta || p.status === "expired" ? E2("No contestaron a tiempo", "They did not reply in time") : p.status === "declined" ? E2("No pudieron tomar tu encargo", "They could not take your special order") : p.noEntregado ? E2("Tu encargo no se entregó", "Your special order was not delivered") : E2("Encargo cancelado", "Special order cancelled"),
        cxAt: "",
        sub: E.sinCobro ? `${paraEl}${sinCobro} ${E2("El encargo no quedó en pie: hazlo otra vez con otra tarjeta.", "The special order did not go through: place it again with another card.")}`
          : `${paraEl}${p.status === "declined" ? (p.cxNeg ? E2(`${p.negocio.nombre} no pudo aceptarlo: ${p.cxNeg}. `, `${p.negocio.nombre} could not accept it: ${p.cxNeg}. `) : E2(`${p.negocio.nombre} no pudo aceptarlo. `, `${p.negocio.nombre} could not accept it. `)) : p.noEntregado ? `${p.cxNeg}. ` : p.cxNeg ? E2(`${p.negocio.nombre} lo canceló: ${p.cxNeg}. `, `${p.negocio.nombre} cancelled it: ${p.cxNeg}. `) : p.status === "cancelled" && p.canceladoPor === "user" ? E2("Lo cancelaste. ", "You cancelled it. ") : ""}${sinCobro}${p.noEntregado === "enc_nadie" ? E2(" El envío y la propina no se devuelven: el viaje se hizo.", " The delivery fee and the tip are not refunded: the trip was made.") : ""}`,
        hero: "bg-ink/5", ic: "close", fg: "var(--tl-ink)" }
    : cerrado
    ? { eyebrow: p.sinRespuesta || p.status === "expired" ? E2("SIN RESPUESTA", "NO REPLY") : p.status === "declined" ? E2("NO PUDO", "COULD NOT") : E2("CANCELADO", "CANCELLED"),
        title: p.sinRespuesta || p.status === "expired" ? E2("No contestaron a tiempo", "They did not reply in time") : p.status === "declined" ? E2("No pudieron tomar tu pedido", "They could not take your order") : E2("Pedido cancelado", "Order cancelled"),
        cxAt: p.tiempos.cancelled ?? "",
        sub: `${p.sinRespuesta || p.status === "expired" ? E2(`${p.negocio.nombre} no aceptó tu pedido a tiempo. `, `${p.negocio.nombre} did not accept your order in time. `) : p.status === "declined" ? (p.cxNeg ? E2(`${p.negocio.nombre} no pudo aceptarlo: ${p.cxNeg}. `, `${p.negocio.nombre} could not accept it: ${p.cxNeg}. `) : E2(`${p.negocio.nombre} no pudo aceptarlo. `, `${p.negocio.nombre} could not accept it. `)) : p.cxNeg ? E2(`${p.negocio.nombre} canceló tu pedido: ${p.cxNeg}. `, `${p.negocio.nombre} cancelled your order: ${p.cxNeg}. `) : ""}${sinCobro}`,
        hero: "bg-ink/5", ic: "close", fg: "var(--tl-ink)" }
    : { eyebrow: E ? (st === 0 ? AP ? E2("ESPERANDO RESPUESTA", "WAITING FOR A REPLY") : E2("ENCARGO ENVIADO", "SPECIAL ORDER SENT") : fin ? E2("LISTO", "DONE") : AP ? E2("PARA OTRO DÍA", "FOR ANOTHER DAY") : E2("POR ENCARGO", "MADE TO ORDER")) : st === 0 ? E2("GRACIAS POR TU PEDIDO", "THANKS FOR YOUR ORDER") : fin ? E2("LISTO", "DONE") : E2("EN CURSO", "IN PROGRESS"), title: (HED ?? H)[st]![0], sub: (HED ?? H)[st]![1],
        hero: st === 0 ? AP ? "bg-action/10" : "bg-signal/[.16]" : "bg-ink/5", ic: AP && st === 0 ? "clock" : fin || st === 0 ? "check" : st === 3 ? "bag" : "clock", fg: AP && st === 0 ? "var(--tl-action)" : st === 0 || fin ? "var(--tl-open-text)" : "var(--tl-ink)", cxAt: "" };
  // 9dd-7 · «DoorDash no pudo entregarlo»: lo que pasa, sin culpar a nadie antes de revisarlo (plan §4.8). El pedido sigue abierto hasta que el equipo lo cierre.
  const noEntregado = alcoholSinEntregar(alc); // 9al-8 · el alcohol no se entregó (vuelve o volvió a la tienda): nunca «Entregado»
  // A-1 · Cerrado sin que la persona lo cancelara: qué pasó y qué fue de su dinero, con los textos del servidor. Nunca «cancelaste».
  const V0c = cambio ? { ...V0, eyebrow: E2("TE TOCA DECIDIR", "YOUR TURN"), title: E2("El negocio propone un cambio", "The business suggests a change"), sub: E2("Míralo abajo y decide. Todavía no se te cobra.", "See it below and decide. You are not charged yet."), hero: "bg-signal/[.16]", ic: "clock", fg: "var(--tl-ink)" }
    : alergia?.respuesta === "ajuste" && p.status === "cancelled" && p.canceladoPor === "system" ? { ...V0, sub: `${E2("No aprobaste el cambio a tiempo. ", "You did not approve the change in time. ")}${sinCobro}` } : V0;
  const cx = cierre, C = (b: { es: string; en: string }) => (es ? b.es : b.en);
  const V0x = cx?.tarde ? { ...V0, ...textoCierreTarde(cx.tarde, p.negocio.nombre, es) } : cx ? { ...V0, eyebrow: cx.noEntregado ? E2("NO SE ENTREGÓ", "NOT DELIVERED") : E2("CANCELADO", "CANCELLED"), title: cx.noEntregado ? E2("Tu pedido no se entregó", "Your order was not delivered") : E2("Pedido cancelado", "Order cancelled"),
    sub: `${cx.noEntregado ? "" : cx.por === "equipo" ? E2("El equipo de To’Latino canceló tu pedido: ", "The To’Latino team cancelled your order: ") : E2(`${p.negocio.nombre} canceló tu pedido: `, `${p.negocio.nombre} cancelled your order: `)}${C(cx.motivo)}. ${C(cx.dinero)}` } : V0c;
  const nadie = (cx?.noEntregado ?? p.noEntregado) === "enc_nadie", sinLlegar = (!E || AP) && !cerrado && !!ayuda?.soloNoLlego && !ayuda.a;
  const V1 = tarde && !cerrado ? { ...V0, ...textoTarde(tarde, p.negocio.nombre, es), cxAt: "" } : E?.noSalio && !cerrado ? { ...V0, eyebrow: E2("PASÓ LA FRANJA", "THE WINDOW PASSED"), title: E2("Todavía no ha salido", "It has not left yet"), hero: "bg-signal/[.16]", ic: "clock", fg: "var(--tl-ink)",
    sub: E2(`Era para el ${E.para}. Escribe o llama a ${p.negocio.nombre}. Si no llega, dilo en la ayuda con «No me llegó».`, `It was due ${E.para}. Message or call ${p.negocio.nombre}. If it does not arrive, say so in help with “It never arrived”.`) } : V0x;
  const V = falloDD ? { ...V1, eyebrow: E2("NO SE ENTREGÓ", "NOT DELIVERED"), title: E2("DoorDash no pudo entregarlo", "DoorDash could not deliver it"), cxAt: "",
    sub: E2("Tu pedido no llegó a ti. To’Latino lo está revisando: si el problema no fue tuyo, te devolvemos lo que corresponda. Si necesitas algo ya, escribe al negocio.",
      "Your order did not reach you. To’Latino is reviewing it: if the problem was not yours, we refund what applies. If you need something now, message the business."),
    hero: "bg-signal/[.16]", ic: "close", fg: "var(--tl-ink)" }
    : noEntregado && alc && !cerrado ? { ...V1, eyebrow: alc.fase === "vuelta" ? E2("EN PROCESO", "IN PROGRESS") : E2("DEVUELTO", "RETURNED"), title: resumenAlcohol(alc, es)!.t, sub: resumenAlcohol(alc, es)!.s, cxAt: "", hero: "bg-signal/[.16]", ic: "close", fg: "var(--tl-ink)" } : V1;
  const nuevaHora = tarde?.acepto && tarde.hora && (E || !dl) ? C(tarde.hora).replace(/^(?:las?|el) /, "") : null; // S-89 · quedaron en otra hora (con entrega esa es la de salir: arriba va la de llegada, que se movió con ella)
  const yaListo = !dl && !E && p.stage === "ready" ? T.ready : undefined; // ya está listo: se dice desde cuándo, no la hora que se había calculado
  const etaK = nuevaHora ? E2("AHORA PARA", "NOW FOR") : tarde && !tarde.acepto ? E2("ERA PARA", "WAS FOR") : E ? (p.noEntregado ? E2("ERA PARA", "WAS FOR") : E.entrega ? E2("LLEGA", "ARRIVES") : E2("PARA EL", "FOR")) : falloDD || noEntregado ? "" : cerrado ? (p.status === "cancelled" ? E2("CANCELADO A LAS", "CANCELLED AT") : "") : fin ? (dl ? E2("ENTREGADO", "DELIVERED") : E2("RECOGIDO", "PICKED UP")) : dl ? E2("LLEGA", "ARRIVES") : yaListo ? E2("LISTO DESDE LAS", "READY SINCE") : E2("LISTO A LAS", "READY AT");
  const eta = nuevaHora ?? (AP && E && st === 0 && !cerrado ? "" /* ya va en el título */ : E ? E.para : (falloDD || noEntregado ? "" : cerrado ? V.cxAt : fin ? (dl ? p.tiempos.delivered : p.tiempos.picked_up) ?? p.listo : dl ? ENT?.llega ?? p.listo : yaListo ?? p.programado ?? p.listo) ?? "");
  const g = p.pago, tj = g?.tarjeta ? ` · ${g.tarjeta.toUpperCase()}` : "";
  // P-2 · Aceptado con la tarjeta todavía retenida = cobro pendiente. 25 dic · En todo pedido, no solo en los encargos; y si ya no se deja cobrar, no se te cobró.
  const money = g?.estado === "held" && ["confirmed", "done"].includes(p.status) ? E2(`COBRO PENDIENTE · ${g.monto}${tj}`, `CHARGE PENDING · ${g.monto}${tj}`) : g ? ({
    held: cerrado ? E2(`RETENIDO ${g.monto}${tj} · SIN SOLTAR TODAVÍA`, `HELD ${g.monto}${tj} · NOT RELEASED YET`) : E2(`RETENIDO ${g.monto}${tj} · SE COBRA AL ACEPTAR`, `HELD ${g.monto}${tj} · CHARGED WHEN ACCEPTED`),
    captured: E2(`PAGADO ${g.monto}${tj}`, `PAID ${g.monto}${tj}`),
    failed: E2(`NO SE PUDO COBRAR${tj} · NO SE TE COBRÓ NADA`, `COULD NOT BE CHARGED${tj} · YOU WERE NOT CHARGED`),
    released: E2(`LIBERADO · NO SE TE COBRÓ`, `RELEASED · YOU WERE NOT CHARGED`),
    refunded: E2(`DEVUELTO ${g.devuelto ?? g.monto}${tj}`, `REFUNDED ${g.devuelto ?? g.monto}${tj}`),
    partially_refunded: E2(`PAGADO ${g.monto} · DEVUELTOS ${g.devuelto}`, `PAID ${g.monto} · ${g.devuelto} REFUNDED`),
  } as Record<string, string>)[g.estado] ?? E2(`PAGO CON TARJETA${tj}`, `CARD PAYMENT${tj}`)
    : cerrado ? E2("SIN COBRO", "NOT CHARGED") : fin && !p.noEntregado ? (dl ? E2(`EFECTIVO AL RECIBIR · ${p.total}`, `CASH ON DELIVERY · ${p.total}`) : E2(`EN EL LOCAL · ${p.total}`, `AT THE STORE · ${p.total}`)) /* ya no manda pagar */ : dl ? E2(`PAGAS ${p.total} EN EFECTIVO AL RECIBIR`, `PAY ${p.total} IN CASH ON DELIVERY`) : E2(`PAGAS ${p.total} EN EL LOCAL AL RECOGER`, `PAY ${p.total} AT THE STORE AT PICKUP`);
  const volver = () => volverA(router, `/n/${p.negocio.id}`);
  const llamar = p.negocio.telefono ? () => { location.href = `tel:${p.negocio.telefono}`; } : null;

  const puedeCancelar = cancelaPedido(p);
  const avisos: DatosPedido["avisos"] = [
    ...(cx?.tarde?.m === "no_recogido" && ayuda?.puede ? [{ href: `/pedido/${p.numero}/ayuda?de=compa`, boton: E2("No estaba listo", "It was not ready"), t: E2("¿Fuiste y no estaba listo, o no te lo dieron? Puedes pedir ayuda hasta 7 días después.", "Did you go and it was not ready, or they did not give it to you? You can ask for help for up to 7 days.") }] : []),
    ...(!tarde && !cerrado && ayuda?.soloNoListo && !ayuda.a ? [{ href: `/pedido/${p.numero}/ayuda?de=compa`, boton: E2("No estaba listo", "It was not ready"), t: FR && p.stage !== "ready" ? E2("Si fuiste a tu hora y no estaba listo, dilo en la ayuda.", "If you went at your time and it was not ready, say so in help.") : E2("Dice que está listo. Si fuiste y no lo estaba, dilo en la ayuda.", "It says it is ready. If you went and it was not, say so in help.") }] : []),
    // El aviso ya eligió el motivo: va directo al formulario (?de=compa), que trae los de su caso; la hoja de El Compa no ofrece «No me llegó».
    ...(sinLlegar ? [{ href: `/pedido/${p.numero}/ayuda?de=compa`, boton: E2("No me llegó", "It never arrived"), t: E2("Tu pedido lleva más de lo esperado en camino. Si no te llegó, dilo en la ayuda.", "Your order has been on the way longer than expected. If it did not arrive, say so in help.") }] : []),
    ...(nadie && ayuda?.puede ? [{ href: `/pedido/${p.numero}/ayuda?de=compa`, boton: E2("Pedir ayuda", "Ask for help"), t: E2("¿No estás de acuerdo con que nadie lo recibió? Puedes pedir ayuda hasta 7 días después.", "Do you disagree that nobody received it? You can ask for help for up to 7 days.") }] : []),
  ];
  const cancelaT = AP && E ? E2(`Gratis hasta el ${E.cancela.hasta}.`, `Free until ${E.cancela.hasta}.`) : E ? E2(`Puedes cancelar sin costo hasta el ${E.cancela.hasta}.`, `Cancel for free until ${E.cancela.hasta}.`) : E2("Puedes cancelar sin costo hasta que el negocio lo acepte.", "Cancel for free until the business accepts it.");
  const yaNo = !!E && !puedeCancelar && !cerrado && !fin && !tarde?.puede, masT = p.masMin > 0 && !cerrado && !fin && p.stage !== "ready" && p.stage !== "on_the_way" /* COM-28 · ya listo, no es noticia */ ? E2(`El negocio pidió ${p.masMin} minutos más. Esta es la hora nueva.`, `The business asked for ${p.masMin} more minutes. This is the new time.`) : null;
  const guardaT = guarda && !cerrado && !fin ? (es ? guarda.es : guarda.en) : null, conPasos = !cerrado && !falloDD && !noEntregado, conMapa = ruta && dl && !cerrado && !fin;

  const hero = (
    <div className="rounded-[22px] border border-line bg-white p-5 lg:p-6">
      <div className="flex items-start gap-3.5">
        <span className={`grid size-[46px] flex-none place-items-center rounded-[15px] ${V.hero}`}><Icon name={V.ic} size={22} color={V.fg} strokeWidth={2.2} /></span>
        <div className="min-w-0 flex-1">
          <div className={K}>{V.eyebrow}</div>
          <div className="mt-[7px] font-display text-[24px] font-extrabold leading-[1.1] tracking-[-0.04em] lg:text-[28px]">{V.title}</div>
          <div className="mt-[7px] text-pretty text-[13.5px] font-medium leading-[1.5] text-ink/[.62]">{V.sub}</div>
          {guardaT && <div data-guarda className="mt-[7px] text-pretty text-[13.5px] font-bold leading-[1.5]">{guardaT}</div>}
          {masT && <div data-mas-min className="mt-[7px] text-pretty text-[13.5px] font-bold leading-[1.5]">{masT}</div>}
        </div>
      </div>
      <div className="mt-[18px] flex flex-wrap items-end justify-between gap-3 border-t border-ink/[.07] pt-4">
        {etaK && eta ? <div><div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-ink/60">{etaK}</div><div data-eta className={`mt-1.5 font-display font-extrabold leading-[1.15] tracking-[-0.045em] ${E ? "text-[20px]" : "text-[26px]"}`}>{eta}</div></div> : <div />}
        <span className={`rounded-lg px-[9px] py-1.5 font-mono text-[9.5px] font-extrabold tracking-[0.08em] ${cerrado ? "bg-signal/[.16] text-open-text" : "bg-pro/[.16] text-pro-ink"}`}>{money}</span>
      </div>
    </div>
  );
  const donde = dl ? (
    <div className={`${caja} px-4 py-3.5`}>
      <div className={K}>{cerrado ? E2("ERA PARA ENTREGAR EN", "WAS TO BE DELIVERED TO") : E2("ENTREGA", "DELIVER TO")}</div>
      <div className="mt-2 text-[13.5px] font-bold">{ENT?.to ? `${ENT.to.street}${ENT.to.apt ? `, ${ENT.to.apt}` : ""}` : "—"}</div>
      {ENT?.drop && <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{ENT.drop.drop === "puerta" ? E2("Dejar en la puerta", "Leave at door") : E2("En la mano", "Hand it to me")}{ENT.drop.note ? ` · “${ENT.drop.note}”` : ""}</div>}
      {p.nota && <div className="mt-1 text-pretty text-[12px] font-medium leading-[1.45] text-ink/60">“{p.nota}”</div>}
      {E?.entrega && !cerrado && !fin && <div data-franja className="mt-2 text-pretty text-[12px] font-bold leading-[1.45]">{E2(`Llega ${E.para}. Se entrega en la mano.`, `Arrives ${E.para}. It is handed to you.`)}</div>}
      {/* 9n · El código para recibir (se lo dices al repartidor), lo que te escribió y la foto de la entrega. */}
      {p.rep9n?.codigo && p.repartidor && !cerrado && <div data-codigo-cliente className="mt-3 rounded-[14px] bg-paper px-3.5 py-3">
        <div className={K}>{E2("TU CÓDIGO PARA RECIBIR", "YOUR CODE TO RECEIVE")}</div>
        <div className="mt-1.5 font-mono text-[24px] font-bold tracking-[0.3em]">{p.rep9n.codigo}</div>
        <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("Dáselo al repartidor solo cuando tengas tu pedido en la mano.", "Give it to the driver only once your order is in your hands.")}</div>
      </div>}
      {p.rep9n && p.rep9n.mensajes.length > 0 && <div className="mt-3 flex flex-col gap-1.5">
        <div className={K}>{E2("TU REPARTIDOR TE ESCRIBIÓ", "YOUR DRIVER WROTE")}</div>
        {p.rep9n.mensajes.map((m, i) => <div key={i} className="text-[12.5px] font-semibold leading-[1.45]">{m.de ? `${m.de}: ` : ""}{m.t}</div>)}
      </div>}
      {p.rep9n?.foto && <div className="mt-3 flex"><Button variant="secondary" size="md" icon="image" onClick={() => window.open(`/api/entrega/foto/${p.rep9n!.foto}`, "_blank", "noopener")}>{E2("Ver la foto de la entrega", "See the delivery photo")}</Button></div>}
      {DD && !falloDD && !cerrado && <div data-drive-lleva className="mt-3 rounded-[14px] bg-paper px-3.5 py-3">
        <div className={K}>{E2("LO LLEVA DOORDASH", "DOORDASH HAS IT")}</div>
        <div className="mt-1.5 text-[13.5px] font-bold">{DD.fase === "entregado" ? E2("Entregado", "Delivered") : DD.dasher ? E2(`${DD.dasher} lleva tu pedido`, `${DD.dasher} has your order`) : E2("DoorDash está buscando a alguien", "DoorDash is finding someone")}</div>
        {(DD.vehiculo || (DD.fase !== "entregado" && DD.llega)) && <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{[DD.vehiculo, DD.fase !== "entregado" && DD.llega ? E2(`Llega a las ${DD.llega}`, `Arrives at ${DD.llega}`) : ""].filter(Boolean).join(" · ")}</div>}
        <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("El contacto es por el enlace de DoorDash: no se comparte su teléfono.", "Contact goes through the DoorDash link: their phone number is not shared.")}</div>
        {DD.fase === "entregado" && DD.foto && <div className="mt-3 flex"><Button variant="secondary" size="md" icon="image" onClick={() => window.open(DD.foto!, "_blank", "noopener,noreferrer")}>{E2("Ver la foto de la entrega", "See the delivery photo")}</Button></div>}
      </div>}
      {ENT?.seguimiento && !cerrado && !fin &&
 <div className="mt-3 flex"><Button variant="secondary" size="md" icon="truck" onClick={() => window.open(ENT.seguimiento!, "_blank", "noopener,noreferrer")}>{DD ? E2("Seguir en el mapa", "Follow on the map") : E2(`Seguir en ${ENT.ext ?? "la app"}`, `Track on ${ENT.ext ?? "the app"}`)}</Button></div>}
    </div>
  ) : cerrado ? (
    // Rechazado, vencido o cancelado: no hay nada que recoger, así que no se manda a nadie al local. Queda solo la nota que escribió el cliente.
    p.nota ? <div className={`${caja} px-4 py-3.5`}><div className={K}>{E2("TU NOTA", "YOUR NOTE")}</div><div className="mt-2 text-pretty text-[12px] font-medium leading-[1.45] text-ink/60">“{p.nota}”</div></div> : null
  ) : (
    <div data-recoges className={`${caja} px-4 py-3.5`}>
      <div className={K}>{E2("RECOGES EN", "PICK UP AT")}</div>
      <div className="mt-2 text-[13.5px] font-bold">{p.negocio.direccion ?? (p.negocio.alConfirmar ? AP ? E2(`Zona de ${p.negocio.zona}`, `${p.negocio.zona} area`) : E2("La dirección se ve al confirmar", "The address shows once confirmed") : p.negocio.nombre)}</div>
      {AP && !p.negocio.direccion && p.negocio.alConfirmar && <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{E2("La dirección se ve cuando el negocio acepte.", "The address shows once the business accepts.")}</div>}
      {p.pickupNote && <div className="mt-1 text-[12px] font-medium leading-[1.45] text-ink/60">{p.pickupNote}</div>}
      {p.nota && <div className="mt-1 text-pretty text-[12px] font-medium leading-[1.45] text-ink/60">“{p.nota}”</div>}
    </div>
  );
  const lineas = (
    <div className={`${caja} p-[15px]`}>
      <div className="flex items-baseline justify-between gap-2.5">
        <span className="font-display text-[16px] font-extrabold leading-none tracking-[-0.02em]">{E2("Tu pedido", "Your order")}</span>
        <span className="font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${p.count} ${es ? (p.count === 1 ? "ARTÍCULO" : "ARTÍCULOS") : p.count === 1 ? "ITEM" : "ITEMS"}`}</span>
      </div>
      <div className="mt-2">
        {p.lineas.map((l, i) => (
          <div key={i} className={`flex gap-2.5 py-2.5 ${i ? "border-t border-ink/[.07]" : ""}`}>
            <span className="min-w-5 flex-none font-display text-[12px] font-extrabold leading-[1.4]">{l.q}×</span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-bold leading-[1.35]">{l.name}</div>
              {l.sum && <div className="mt-0.5 text-[11.5px] font-medium leading-[1.4] text-ink/60">{l.sum}</div>}
            </div>
            <span className="flex-none font-mono text-[12.5px] font-bold">{l.price}</span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex flex-col gap-[9px] border-t border-line pt-3 text-[12.5px] font-medium text-ink/60">
        <div className="flex justify-between"><span>Subtotal</span><span className="font-mono text-ink">{p.sub}</span></div>
        {p.envio && <div className="flex justify-between"><span>{E2("Envío", "Delivery")}</span><span className="font-mono text-ink">{p.envio === usd(0) ? E2("Gratis", "Free") : p.envio}</span></div>}
        {p.propina && <div className="flex justify-between"><span>{E2("Propina", "Tip")}</span><span className="font-mono text-ink">{p.propina}</span></div>}
        {p.cupon && <div className="flex justify-between" data-cupon-linea><span>{E2(`Cupón ${p.cupon.code}`, `Coupon ${p.cupon.code}`)}</span><span className="font-mono text-open-text">−{p.cupon.monto}</span></div>}
        <div className="flex justify-between"><span>{p.taxL}</span><span className="font-mono text-ink">{p.tax}</span></div>
        {p.servicio && <div className="flex justify-between" data-cargo-servicio><button type="button" onClick={() => setVerCargos((x) => !x)} aria-expanded={verCargos} className="flex items-center gap-1.5 text-left">
          <span>{E2("Cargo de servicio", "Service fee")}</span><Icon name="info" size={13} color="rgba(11,14,18,.6)" /></button><span className="font-mono text-ink">{p.servicio}</span></div>}
        {p.pequeno && <div className="flex justify-between" data-pedido-pequeno><button type="button" onClick={() => setVerCargos((x) => !x)} aria-expanded={verCargos} className="flex items-center gap-1.5 text-left">
          <span>{E2("Pedido pequeño", "Small order fee")}</span><Icon name="info" size={13} color="rgba(11,14,18,.6)" /></button><span className="font-mono text-ink">{p.pequeno}</span></div>}
        {verCargos && (p.servicio || p.pequeno) && <div className="text-pretty text-[11.5px] font-medium leading-[1.5] text-ink/60" data-cargos-info>
          {E2("El cargo de servicio y el de pedido pequeño son de To’Latino (no del negocio): pagan el cobro seguro con tarjeta, la app y la ayuda. Solo se cobran con tarjeta. Si te devolvemos todo el pedido, también se devuelven.",
            "The service fee and the small order fee are To’Latino’s (not the business’s): they pay for secure card payments, the app and support. They are only charged when you pay by card. If we refund the whole order, they are refunded too.")}
        </div>}
        <div className="h-px bg-line" />
        <div className="flex items-baseline justify-between"><span className="text-[13.5px] font-bold text-ink">Total</span><span className="font-display text-[20px] font-extrabold leading-none tracking-[-0.02em] text-ink">{p.total}</span></div>
      </div>
    </div>
  );
  /* P-2 · Lo personalizado, solo para quien encargó (el servidor solo se lo da a él y al negocio). */
  const personal = E && E.personal.length > 0 ? (
    <div data-personalizado className={`${caja} p-[15px]`}>
      <div className={K}>{E2("LO QUE PEDISTE PERSONALIZADO", "YOUR PERSONALIZATION")}</div>
      {E.personal.map((x, i) => (
        <div key={i} className="mt-3">
          <div className="text-[12px] font-medium text-ink/60">{es ? x.etiqueta.es : x.etiqueta.en}</div>
          {x.texto && <div className="mt-0.5 break-words text-[13.5px] font-bold leading-[1.4]">“{x.texto}”</div>}
          {x.foto && <a href={x.foto} target="_blank" rel="noopener" aria-label={E2("Ver la foto", "View the photo")} className="mt-1.5 block size-24 rounded-[14px] bg-photo-bg bg-cover bg-center" style={{ backgroundImage: fotoFondo(x.foto, 96) }} />}
        </div>
      ))}
    </div>
  ) : null;
  // Volver a pedir: las mismas líneas al carrito de ese negocio (las que ya no existen se caen al abrir el menú).
  const [sinCopiar, setSinCopiar] = useState<string | null>(null);
  const otraVez = async () => {
    if (p.encargo?.clase === "semana") return router.push(`/semana/${p.negocio.id}`);
    if (p.encargo?.clase === "fogon") return router.push(`/n/${p.negocio.id}?tab=menu`); // aquella venta ya pasó: su página, sin llenar el carrito con el menú de hoy
    const ls = await conRed(() => lineasDelPedido(p.numero));
    if (esFallo(ls)) { setSinCopiar(E2(ls.msg.es, ls.msg.en)); return; }
    setSinCopiar(null);
    if (ls.length) guardarCarrito(p.negocio.id, ls.map(({ id, ch, k, q, nt, lb }) => ({ id, ch, k, q, nt, ...(lb ? { lb } : {}) })));
    // P-2 · Lo que era por encargo no se copia: se abre su hoja para personalizarlo otra vez.
    const enc = E ? await conRed(() => encargoOtraVez(p.numero)) : null;
    if (enc && esFallo(enc)) { setSinCopiar(E2(enc.msg.es, enc.msg.en)); return; }
    if (enc && enc.items[0]) pedirAbrir({ negocio: enc.negocio, id: enc.items[0], otra: true });
    router.push(`/n/${p.negocio.id}?tab=menu`);
  };
  // R1 · Con el dibujo nuevo, primero el carrito de hoy (cuenta/pedidos/repetir.tsx); lo de siempre queda para cuando comida.repetir está apagado o es de otra pantalla.
  const repe = useRepetir(es, setSinCopiar);
  const botones = (
    <div className="flex flex-col gap-2.5">
      {!fin && <div className="flex"><Button variant={p.status === "pending" ? "secondary" : "primary"} icon="chat" block onClick={() => router.push(`/cuenta/mensajes/${p.negocio.id}?op=${encodeURIComponent(p.numero)}`)}>{E2("Escribir al negocio", "Message the business")}</Button></div>}
      {/* 9w-12p1 · Al repartidor con número oculto, solo mientras la entrega está activa (lo decide el servidor). */}
      {chatRep != null ? <ContactoRepartidor numero={p.numero} es={es} llamar={llamarRep} nombre={chatRep} /> : llamarRep && <LlamarRepartidor numero={p.numero} es={es} />}
      {llamar && <div className="flex"><Button variant="secondary" icon="phone" block onClick={llamar}>{E2("Llamar al negocio", "Call the business")}</Button></div>}
      {/* Prototipo ord.lbl.review: al terminar, «Escribir una reseña» (sale verificada por este pedido). */}
      {p.status === "done" && <div className="flex"><Button variant="primary" icon="star" block onClick={() => router.push(`/n/${p.negocio.id}/resena?pedido=${encodeURIComponent(p.numero)}`)}>{E2("Escribir una reseña", "Write a review")}</Button></div>}
      {ayuda && <AyudaEstado numero={p.numero} negocio={p.negocio.nombre} a={ayuda.a} puede={ayuda.puede} es={es} />}
      {luego && !fin && !cerrado && !ayuda?.puede && !ayuda?.a && <SiAlgoSaleMal es={es} entrega={p.delivery} />}
      {(fin || cerrado) && <div className="flex"><Button variant="secondary" icon="bag" block onClick={otraVez}>{E2("Volver a pedir", "Order again")}</Button></div>}
      {sinCopiar && <div role="alert" className="text-[13px] font-semibold leading-[1.45] text-danger">{sinCopiar}</div>}
      {puedeCancelar && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => router.push(`/pedido/${p.numero}/cancelar`)} className="text-[13px] font-bold text-danger">{E ? E2("Cancelar encargo", "Cancel special order") : E2("Cancelar pedido", "Cancel order")}</button>
          <span className="text-[12px] font-medium text-ink/60">{cancelaT}</span>
        </div>
      )}
      {yaNo && <div data-ya-no-cancela className="text-pretty text-[12px] font-medium leading-[1.5] text-ink/60">{E2("La preparación ya empezó: para cancelarlo, habla con el negocio.", "Preparation has started: to cancel, talk to the business.")}</div>}
    </div>
  );

  if (limpio) {
    // El título del dibujo donde dice lo mismo que el de siempre; en todo lo demás (cerrado, tarde, encargo, un cambio, DoorDash falló, alcohol), el de siempre.
    const propio = cerrado || cambio || tarde || E || falloDD || noEntregado, rep = p.repartidor, llego = dl && stage === "on_the_way" && !!rep?.llego && !DD, va = DD ? DD.dasher?.replace(/\.$/, "") : rep?.nombre;
    const tN = propio ? null : fin ? (dl ? E2("Entregado. Buen provecho", "Delivered. Enjoy your meal") : E2("Recogido. Buen provecho", "Picked up. Enjoy your meal")) : st === 0 ? E2("Esperando que el negocio acepte", "Waiting for the business to accept")
      : dl ? (st === 1 ? E2("Están preparando tu comida", "Your food is being prepared") : llego ? E2(`${va} llegó`, `${va} is here`) : va ? E2(`${va} va en camino`, `${va} is on the way`) : E2("Va en camino", "On the way"))
      : st === 1 ? null : st === 2 ? E2("Están preparando tu comida", "Your food is being prepared") : E2("Tu pedido está listo", "Your order is ready");
    const aL = (h: string) => (!es ? h : /^1:/.test(h) ? `la ${h}` : /^\d/.test(h) ? `las ${h}` : h), en = (a: string, b: string) => ({ k: E2(a, b), v: eta }), entre = eta.match(/^(\S+) (AM|PM)–(\S+ (AM|PM))$/), // «Llega entre 5:19 y 5:34 PM»
      con = (a: string, b: string) => (entre ? { k: E2(a.replace(/ a$/, " entre").replace(/ para$/, " para entre"), b.replace(/ at$/, " between")), v: `${entre[1]}${entre[2] === entre[4] ? "" : ` ${entre[2]}`} ${E2("y", "and")} ${entre[3]}` } : { k: E2(a, b), v: aL(eta) }), era = (E && cerrado) || p.noEntregado;
    const hora0 = !etaK || !eta || (llego && tN) || sinLlegar || (p.contestaTarde && st === 0 && !E && !cerrado) || cambio || (tarde && !nuevaHora && V.sub.includes(eta)) ? null : { fin: false, ...(nuevaHora ? { k: E2("Ahora para", "Now for"), v: C(tarde!.hora!) } : (tarde && !tarde.acepto) || era ? (E ? { ...en("Era para el", "It was for"), fin: !!era } : con("Era para", "It was for")) : E ? { ...(E.entrega ? en("Llega el", "Arrives") : en("Para el", "For")), fin }
      : cerrado ? { ...con("Cancelado a", "Cancelled at"), fin: true } : fin ? { ...(dl ? con("Entregado a", "Delivered at") : con("Recogido a", "Picked up at")), fin: true } : dl ? con("Llega a", "Arrives at") : yaListo ? con("Listo desde", "Ready since") : con("Listo a", "Ready at")) };
    // Tarde y quedaron en otra hora, un cambio por la alergia y un pedido que nadie contestó: con las palabras del dibujo; las horas, los plazos y el dinero son los de arriba.
    const viejo = p.status === "done" && !!ayuda && !ayuda.puede && !ayuda.a, propone = !!tarde?.nueva && !tarde.acepto && !tarde.paso, quedo = !!tarde?.acepto && !tarde.paso && !cerrado && !!hora0, cs = limpio.codigo,
      encA = !!E && !cerrado && !tarde && !cambio && !falloDD && !noEntregado && !E.noSalio && V.sub === HE![1][1]; // un encargo aceptado: su día va en la frase, como en el dibujo
    const hora = (tarde && !cerrado) || encA || (!dl && st === 3 && !!tN) ? null : hora0;
    const dE = encA && limpio.esp && E!.fecha ? diaLargo(E!.fecha) : null, hE = E ? E.franja ?? E.largo.slice(E.largo.lastIndexOf(", ") + 2) : ""; // venta con fecha o pastel: el día y la hora como los dice su dibujo
    const tL = dE && p.pago?.estado === "captured" && !limpio.venta ? E2("Pagado. Ya tienes la fecha", "Paid. Your date is set") : dE && limpio.venta ? E2("Pedido confirmado", "Order confirmed") : cambio ? E2("El negocio te contestó", "The business answered") : tarde && !cerrado && !falloDD ? (quedo ? `${dl ? con("Llega a", "Arrives at").k : E2("Listo a", "Ready at")} ${dl ? con("Llega a", "Arrives at").v : hora0!.v.replace(/^a /, "")}` : E2("Tu pedido se está tardando", "Your order is running late"))
      : cerrado && !cx && !E && (p.sinRespuesta || p.status === "expired") ? E2("No lo aceptaron a tiempo", "They did not accept it in time") : viejo && !E ? (dl ? E2("Entregado", "Delivered") : E2("Recogido", "Picked up")) : tN ?? V.title;
    const subL = dE ? (E!.entrega ? E2(`Te lo llevan el ${dE.es.split(" de ")[0]}, ${hE}.`, `It arrives ${dE.en}, ${hE}.`) : E2(`Lo recoges el ${dE.es.split(" de ")[0]} a ${/^1:/.test(hE) ? "la" : "las"} ${hE}.`, `You pick it up ${dE.en} at ${hE}.`)) : encA ? (E!.entrega ? E2(`Te llega el ${E!.para}.`, `It arrives ${E!.para}.`) : E2(`Lo recoges el ${E!.para}.`, `You pick it up ${E!.para}.`)) : cambio ? E2("Míralo y decide. Todavía no se cobra nada.", "Take a look and decide. Nothing is charged yet.") : quedo && !falloDD ? E2(`Esa es la hora nueva. Te avisamos cuando ${dl ? "salga" : "esté"}.`, `That is the new time. We’ll let you know when it ${dl ? "leaves" : "is ready"}.`) : propone && !cerrado && !falloDD ? E2(`Era para ${C(tarde!.era)}.`, `It was for ${C(tarde!.era)}.`)
      : cerrado && !cx && !E && (p.sinRespuesta || p.status === "expired") ? sinCobro : !tN ? (tarde && !cerrado && !falloDD ? V.sub.replace(E2(`Ya le avisamos a ${p.negocio.nombre}.`, `We already told ${p.negocio.nombre}.`), E2("Ya le avisamos al negocio.", "We already told the business.")) : V.sub) : fin ? "" : st === 0 ? `${V.sub} ${E2("Si no, no se cobra nada.", "If not, nothing is charged.")}`
      : dl ? (st === 1 ? (p.listo ? E2(`Lista a ${/^1:/.test(p.listo) ? "la" : "las"} ${p.listo}.`, `Ready at ${p.listo}.`) : "") : llego ? (p.rep9n?.codigo ? E2("Dale el código para recibir tu comida.", "Give them the code to get your food.") : "") : DD || ENT?.ext ? V.sub : "")
      : st === 2 ? "" : cs ? E2("Pasa a recogerlo y di tu código.", "Go pick it up and give your code.") : E2("Pasa a recogerlo y di tu número de pedido.", "Go pick it up and give your order number.");
    const prep = E ? E2("Preparación", "Preparing") : E2("Cocina", "Kitchen");
    const pagoL = dichoDelPago(p, es, cerrado, fin);
    const pasos = noEntregado && alc && !cerrado ? pasosAlcohol(alc, es, p.tiempos.sent ?? p.enviado ?? "").map((x) => ({ t: x.label, hora: x.time })) : !conPasos || fin || cambio || tarde || encA ? null
      : dl ? [{ t: E2("Enviado", "Sent") }, { t: prep }, { t: E2("En camino", "On the way") }, { t: E2("En la puerta", "At the door") }]
        : [{ t: E2("Enviado", "Sent") }, { t: prep }, { t: E2("Listo", "Ready") }];
    const ya = noEntregado ? (alc?.fase === "vuelta" ? 3 : 4) : fin ? 4 : dl ? (llego ? 3 : st) : Math.min(2, [0, 1, 1, 2, 3][st]!);
    const D2: DatosPedido = { p, es, calle: ENT?.to ? `${ENT.to.street}${ENT.to.apt ? `, ${ENT.to.apt}` : ""}` : null, dib: limpio.dib, esp: limpio.esp, codigo: limpio.codigo, franja, volverL: `${E2("Volver a ", "Back to ")}${p.negocio.nombre}`, t: tL, sub: subL, viejo, hora: viejo && limpio.fecha ? { k: `${dia12(limpio.fecha.ymd, -1, es)},`, v: limpio.fecha.h, fin: true } : hora, guarda: guardaT, mas: masT,
      pasos, ya, avance: !dl && st === 1 ? 0.25 : !dl && st === 3 ? 1 : 0.5, cerrado, fin, pagoL, avisos, tarde: cerrado ? null : tarde, alc, alcSin: noEntregado, alergia, sinAlergia, pendiente,
      cambio: cambio ? { hasta: p.respondeHasta, ocupado: apr, error: errA, aprobar: () => void aprobar() } : null, mapa: conMapa && !llego, contacto: chatRep != null ? { chat: chatRep, llamar: llamarRep } : llamarRep ? { chat: null, llamar: true } : null, drive: DD, entrega: ENT, apertura: AP,
      ayuda, luego: luego && !fin && !cerrado && !ayuda?.puede && !ayuda?.a, cancela: puedeCancelar ? { l: E ? E2("Cancelar encargo", "Cancel special order") : E2("Cancelar pedido", "Cancel order"), d: E ? cancelaT : E2("Gratis hasta que acepten", "Free until they accept") } : null, yaNo, sinCopiar,
      camino: { titulo: V.title, que: V.sub.replace(cx ? C(cx.dinero) : sinCobro, "").trim(), recibe: limpio.recibe, propina: limpio.propina, persona: limpio.persona, tz: limpio.tz },
      volver, ve: (x) => router.push(x), llamar, otraVez: () => { setSinCopiar(null); void repe.repite(p.numero, () => void otraVez()); } };
    return <><PedidoNuevo {...D2} />{repe.hoja}</>;
  }
  return (
    <div data-pantalla="APP-NEG-PEDIDO" className="min-h-dvh bg-paper pb-10 lg:px-[30px] lg:pb-[60px] lg:pt-[22px]">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:hidden">
        <button type="button" aria-label={E2("Cerrar", "Close")} onClick={volver} className="grid size-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{p.negocio.nombre}</div>
          <div className="mt-[5px] font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{E2("PEDIDO #", "ORDER #")}{p.numero}</div>
        </div>
      </div>
      <div className="mx-auto hidden max-w-[1180px] lg:block">
        <button type="button" onClick={volver} className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-action"><Icon name="chevronLeft" size={16} strokeWidth={2} />{E2("Volver a ", "Back to ")}{p.negocio.nombre}</button>
        <div className="mt-2.5 font-mono text-[11px] font-semibold tracking-[0.06em] text-ink/60">{E2("PEDIDO #", "ORDER #")}{p.numero}</div>
      </div>
      <div className="mx-auto flex max-w-[1180px] flex-col gap-3 px-4 pt-4 lg:mt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_372px] lg:items-start lg:gap-x-12 lg:gap-y-4 lg:px-0 lg:pt-0">
        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          {franja}
          {hero}
          {tarde && !cerrado && <DecideTarde numero={p.numero} t={tarde} es={es} pago={p.pago} />}
          {avisos.map((a) => <AvisoAyuda key={a.boton + a.t} href={a.href} boton={a.boton} texto={a.t} />)}
          {alc && !cerrado && <AvisoEstadoAlcohol a={alc} es={es} />}
          {noEntregado && alc && !cerrado && <><PasosAlcoholNoEntregado a={alc} es={es} enviado={p.tiempos.sent ?? p.enviado ?? ""} /><PasosAlcoholNoEntregado a={alc} es={es} enviado={p.tiempos.sent ?? p.enviado ?? ""} horizontal /></>}
          {conPasos && <div className="grid lg:hidden"><OrderTracker steps={steps} /></div>}
          {conPasos && <div className="hidden lg:grid"><OrderTracker steps={steps} horizontal /></div>}
          {/* 8e · El repartidor en el mapa, desde «Recogí» hasta que entrega (el servidor decide si se ve). */}
          {conMapa ? <MapaVivo pedido={p.numero} es={es} repartidor={p.repartidor?.nombre ?? null} /> : null}
          {sinAlergia && pendiente && <AlergiaNoLlego es={es} negocio={p.negocio.nombre} pendiente={p.status === "pending"} />}
          {alergia && <AlergiaEnviada es={es} p={alergia} vivo={pendiente} {...(cambio ? { decide: { hasta: p.respondeHasta, ocupado: apr, error: errA, aprobar: () => void aprobar(), cancelar: () => router.push(`/pedido/${p.numero}/cancelar`) } } : {})} />}
          {donde}
          {personal}
          <div className="lg:hidden">{lineas}</div>
          <div className="lg:hidden">{botones}</div>
        </div>
        <div className="hidden flex-col gap-3.5 lg:flex lg:sticky lg:top-[96px]">{lineas}{botones}</div>
      </div>
    </div>
  );
}
