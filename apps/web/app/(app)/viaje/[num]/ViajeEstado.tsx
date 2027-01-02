"use client";
/* APP-NEG-TRANS-ESTADO (neg-trans-flow.js citaVals L56–74): PENDIENTE · CONFIRMADO · OTRA SALIDA PROPUESTA · NO PUEDEN · SIN RESPUESTA ·
   EN CAMINO · LLEGASTE · CANCELADO. La línea fija «El precio del viaje es cerrado antes de salir.» Pasos (Enviado · Confirmado · En
   camino · Llegó), tu viaje, tu dinero (retenido / cobrado / liberado / devuelto / la mitad) y las acciones: Cómo llegar · Llamar ·
   Cancelar (con la regla de 24 h) · Aceptar esta salida / No me sirve.
   4y-2: la caja (CONFIRMADO → CAJA RECOGIDA → CAJA EN CAMINO con rastreo → ENTREGADA; el destinatario solo aquí y en el panel) y la
   mudanza (PENDIENTE «Te mandan el precio cerrado con tus fotos» → PRECIO CERRADO «Aceptar $X» con tu tarjeta / «No, gracias»). */
import { volverA } from "@/lib/volver-atras";
import { verAviso } from "@/lib/ver-aviso";
import { cancelaViaje } from "@/lib/puede-cancelar";
import { refrescar } from "@/lib/nativo/senal";
import * as UI from "@tolatino/ui";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useRef, useState, type ComponentType, type ReactNode } from "react";
import { lineaTrans } from "@/lib/transporte-comun";
import type { ViajeVista } from "@/lib/viajes";
import { MetodoPago, marcaB, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../pago/MetodoPago";
import { useVerificacion } from "../../pago/Verificacion";
import { cambioAccion, precioAccion, viajeAccion } from "./acciones";
import { useLlave } from "../../llave/useLlave"; // Seguridad · S-65
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { dicePago, quedoPago, rotuloPago } from "@/lib/como-se-pago";
import { cobradoVisto, notaAlSoltar, pideAlCancelar, pideSoltarSi, quedaVisto } from "@/lib/devolucion-cancelar";
import { fotoFondo } from "@tolatino/ui";

// La vista con el estilo nuevo (cliente.limpio): se pide solo con el interruptor encendido.
const ViajeLimpio = dynamic(() => import("./limpio/Vista").then((m) => m.ViajeLimpio), { loading: () => null });
const TarjetasLimpias = dynamic(() => import("../../pago/limpio/Tarjetas").then((m) => m.TarjetasLimpias), { loading: () => null });
type N = "Icon" | "Button" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
import { usd as dinero } from "@/lib/dinero-comun";
import { fechaConSigla, type Zonas } from "@/lib/zona";
const horaL = (m: number) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
const horaZ = (t: number | undefined, z: Zonas) => (t ? fechaConSigla(t, false, z.tz, { hour: "numeric", minute: "2-digit" }, z.yo) : "");
const DS = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("dom", "Sun"), E2("lun", "Mon"), E2("mar", "Tue"), E2("mié", "Wed"), E2("jue", "Thu"), E2("vie", "Fri"), E2("sáb", "Sat")]; };
const MS = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };

export function ViajeEstado({ z, x, es, pago, enLugar = false, franja = null, bajo = false, dib = null }: { z: Zonas; dib?: ReactNode /* cliente.limpio: el dibujo del estado; sin él, la pantalla de siempre */; bajo?: boolean; franja?: ReactNode; enLugar?: boolean; x: ViajeVista; es: boolean; pago: { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null }) {
  const hora = (t: number | undefined) => horaZ(t, z);
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es), linea = nm(lineaTrans([x.k]));
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null), [flash, setFlash] = useState<string | null>(null), [confirmar, setConfirmar] = useState(false);
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(pago?.tarjetas ?? []), [tarjeta, setTarjeta] = useState<Tarjeta | null>(pago?.tarjetas.find((t) => t.def) ?? pago?.tarjetas[0] ?? null), [hoja, setHoja] = useState(false);
  const llave = useLlave("viaje_precio", x.numero, es, !!x.precio), clave = llave.clave; // Seguridad · S-65
  const V = useVerificacion(es, pago?.modo, pago?.pk);
  const precio = async (que: "aceptar" | "no") => {
    if (ocupado || !x.precio) return; setOcupado(true); setError(null);
    if (que === "aceptar") { const sinLlave = await llave.lista(); if (sinLlave) { setError(llave.dice(sinLlave)); setOcupado(false); return; } }
    const r = await precioAccion(x.numero, que, x.precio.v, que === "aceptar" ? tarjeta?.pm ?? null : null, clave.current).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    if (que === "aceptar") await llave.contesto(r);
    setOcupado(false);
    if (r.ok) { setFlash(que === "aceptar" ? dib ? E2("Listo: quedó confirmado", "Done: it is confirmed") : E2("Listo: tu mudanza quedó confirmada", "Done: your move is confirmed") : E2("Listo: no se cobró nada", "Done: nothing was charged")); setTimeout(() => setFlash(null), 3200); refrescar(router); }
    // 9n-4 · 3-D Secure: la hoja del banco y, al confirmar, el mismo «Aceptar» con la misma clave.
    else if (que === "aceptar" && V.pide(r, () => { void precio("aceptar"); })) return;
    else setError(es ? r.msg.es : r.msg.en); // la clave es la misma: el servidor lleva la cuenta de los intentos (ADM-50)
  };
  const hacer = async (que: "cancelar" | "aceptar" | "nogracias" | "nollego" | "llegue", ok: string) => {
    if (ocupado) return; setOcupado(true); setError(null);
    const r = await viajeAccion(x.numero, que, tarde ? mitad : 0).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false); setConfirmar(false);
    // 9v (quinta tanda) · «No me sirve» con la retención que la pasarela no soltó todavía (retenida): nunca «se liberó».
    // 26 nov (LAUNCH (2)) · Y la que Stripe ya había cobrado: la acción devuelve soltada y la nota es la del aviso (devolucion-cancelar › notaAlSoltar).
    if (r.ok) { setFlash("soltada" in r && r.soltada ? notaAlSoltar(r.soltada, "cliente", E2) : ok); setTimeout(() => setFlash(null), 3200); } else setError(es ? r.msg.es : r.msg.en);
    refrescar(router); // también con un «no»: lo que cuesta cancelar se enseña como está ahora
  };
  const cambiar = async (si: boolean) => {
    if (ocupado || !x.cambio) return; setOcupado(true); setError(null);
    const r = await cambioAccion(x.numero, x.cambio.id, si).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (r.ok) { setFlash(!si ? E2("Listo: queda como estaba", "Done: it stays as it was") : "dinero" in r && r.dinero ? nm(r.dinero) : E2("Listo: cambio aceptado", "Done: change accepted")); setTimeout(() => setFlash(null), 3200); } else setError(es ? r.msg.es : r.msg.en);
    refrescar(router);
  };
  const dL = (ymd: string) => { const d = new Date(`${ymd}T12:00:00Z`); return es ? `${DS(es)[d.getUTCDay()]} ${d.getUTCDate()} ${MS(es)[d.getUTCMonth()]}` : `${DS(es)[d.getUTCDay()]} ${MS(es)[d.getUTCMonth()]} ${d.getUTCDate()}`; };
  const B = x.negocio.nombre, cuando = `${dL(x.ymd)} · ${horaL(x.m)}`, st = x.pago.st, liberado = st === "released", dev = x.pago.devuelto;
  // 9v · Lo que no está hecho se dice como está (cobros › devolucionesDe): en camino o que no salió; nunca «te devolvemos todo» sin mirar.
  const pendT = [x.devolucion.camino ? E2(`Te devolvemos ${dinero(x.devolucion.camino)}: va en camino a tu tarjeta.`, `We are refunding ${dinero(x.devolucion.camino)}: it is on its way to your card.`) : "",
    x.devolucion.fallida ? E2(`La devolución de ${dinero(x.devolucion.fallida)} no salió: escríbenos en Soporte y lo resolvemos.`, `The ${dinero(x.devolucion.fallida)} refund did not go through: write to us in Support and we will sort it out.`) : ""].filter(Boolean).join(" ");
  const devT = [liberado ? E2(`Liberamos los ${dinero(x.tot)} retenidos.`, `We released the ${dinero(x.tot)} hold.`) : dev ? E2(`Te devolvimos ${dinero(dev)}.`, `We refunded ${dinero(dev)}.`) : "", pendT].filter(Boolean).join(" ");
  const cobrado = cobradoVisto(x.pago), queda = quedaVisto(x.pago), retenido = x.tot > 0 && st === "held";
  // 25 nov (regla 13 del guardián devueltoSoloSiSalio) · Lo que se va a INTENTAR, según el cobro en la base (lib/devolucion-cancelar.ts): al cancelar a tiempo,
  // lo retenido se pide soltar y de lo cobrado se pide la devolución de lo que queda (devolverAlCancelar); si no confirman o la otra salida no te sirve, solo se
  // suelta la retención (soltarRetencion). Tarde (menos de 24 h): se cobra la mitad (lo retenido se cobra primero) y se pide la devolución del resto. Nunca
  // «te devolvemos» antes de actuar: lo que pasó lo dice devT después.
  const pideCx = nm(pideAlCancelar(x.pago, dinero)), sinCargo = E2("No se cobra nada.", "Nothing is charged.");
  const base = retenido ? x.pago.monto : queda, mitad = Math.min(Math.floor(x.tot / 2), base), tarde = x.salida.razon === "tarde", resto = Math.max(0, base - mitad);
  const camino = x.status === "confirmed" && x.detalle === "camino";
  // Cómo quedó el cobro (lib/como-se-pago.ts): «Pagaste» solo con el cobro hecho; sin saberlo o sin poder cobrarlo, se dice.
  const cobroL = !(x.tot > 0) ? "" : `${dicePago(quedoPago(x.pago), E2)}${st === "failed" ? E2(` Ponte de acuerdo con ${B} para el pago.`, ` Agree on payment with ${B}.`) : ""}`, conNegocio = liberado ? E2("No se cobró nada.", "Nothing was charged.") : E2(`El pago de ${dinero(x.tot)} es directo con ${B}.`, `The ${dinero(x.tot)} payment is directly with ${B}.`);
  const H: Record<string, [string, string, string, string, string, string]> = {
    pending: ["clock", "bg-action/10", "var(--tl-action)", E2("PENDIENTE", "PENDING"), `${E2("Esperando a ", "Waiting for ")}${B}`, `${retenido ? `${E2(`Se retuvieron ${dinero(x.pago.monto)}.`, `${dinero(x.pago.monto)} is held.`)}${nm(pideSoltarSi("confirman", x.pago, dinero))}` : cobrado ? "" : E2("Si no confirman, no se cobra nada.", "If they do not confirm, nothing is charged.")} ${linea}`.trim()],
    confirmed: camino ? ["truck", "bg-signal/[.18]", "var(--tl-open-text)", E2("EN CAMINO", "ON THE WAY"), E2("Ya salió", "It left"), x.to ? E2(`Va a ${nm(x.to)}.`, `Going to ${nm(x.to)}.`) : ""]
      : ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("CONFIRMADO", "CONFIRMED"), x.tarde != null ? E2(`${dL(x.ymd)} · sale a las ${horaL(x.tarde)}`, `${dL(x.ymd)} · leaves at ${horaL(x.tarde)}`) : cuando,
        `${st === "captured" ? E2(`Cobrado ${dinero(x.tot)} · precio cerrado.`, `${dinero(x.tot)} charged · fixed price.`) : cobroL}${x.tarde != null ? E2(" La salida va tarde.", " The departure is late.") : ""}`.trim()],
    change_proposed: ["warning", "bg-pro/20", "var(--tl-pro-ink)", E2("OTRA SALIDA PROPUESTA", "ANOTHER DEPARTURE PROPOSED"), x.alt ? `${dL(x.alt.ymd)} · ${horaL(x.alt.m)}` : "", retenido ? nm(pideSoltarSi("sirve", x.pago, dinero)).trim() : cobrado ? E2("Decide abajo.", "Decide below.") : E2("Si no te sirve, no se cobra nada.", "If it does not work, nothing is charged.")],
    declined: ["warning", "bg-danger/10", "var(--tl-danger)", E2("NO PUEDEN", "THEY CAN'T"), E2("No hay cupo", "No room"), devT || E2("No se cobró nada.", "Nothing was charged.")],
    expired: ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("SIN RESPUESTA", "NO REPLY"), E2("No contestaron a tiempo", "No reply in time"), devT || E2("No se cobró nada.", "Nothing was charged.")],
    cancelled: ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADO", "CANCELLED"), x.cx === "no_llego" ? E2("No llegaron", "They did not come") : x.cx === "sin_servicio" ? E2(`${B} ya no da servicio`, `${B} no longer operates`) : x.cx === "equipo" ? E2("Lo canceló To’Latino", "To’Latino cancelled it") : x.motivoNeg ? (x.k === "asiento" ? E2(`${B} canceló la salida`, `${B} cancelled the departure`) : E2(`${B} canceló`, `${B} cancelled`)) : E2("Cancelaste el viaje", "You cancelled the trip"),
      x.motivoNeg ? `«${x.motivoNeg}». ${devT || (cobrado ? E2("La devolución todavía no sale: escríbenos en Soporte y lo resolvemos.", "The refund has not gone out yet: write to us in Support and we will sort it out.") : E2("No se cobró nada.", "Nothing was charged."))}` : x.cobroMitad ? (x.cobroMitad < Math.floor(x.tot / 2) ? E2(`Se cobró lo que quedaba: ${dinero(x.cobroMitad)}. ${devT}`, `What was left was charged: ${dinero(x.cobroMitad)}. ${devT}`) : E2(`Se cobró la mitad: ${dinero(x.cobroMitad)}. ${devT}`, `Half was charged: ${dinero(x.cobroMitad)}. ${devT}`)) : devT || E2("No se cobró nada.", "Nothing was charged.")],
    done: ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("LLEGASTE", "YOU ARRIVED"), cuando, (!x.tot && x.k !== "cotiza" ? E2("Fue gratis: no pagaste nada.", "It was free: you paid nothing.") : cobroL || conNegocio)],
  };
  const cajaK = x.k === "caja", cotK = x.k === "cotiza", P = x.precio;
  const venceL = P ? fechaConSigla(P.vence, es, z.tz, { weekday: "short", hour: "numeric", minute: "2-digit" }, z.yo) : "";
  if (cotK) {
    H.pending = x.detalle === "precio" && P ? ["dollar", "bg-action/10", "var(--tl-action)", E2("PRECIO CERRADO", "FIXED PRICE"), dinero(P.cents), E2(`Incluye: ${P.inc ?? ""}. Nada se agrega ese día. Vale hasta el ${venceL}`, `Includes: ${P.inc ?? ""}. Nothing is added that day. Valid until ${venceL}`)]
      : ["clock", "bg-action/10", "var(--tl-action)", E2("PENDIENTE", "PENDING"), `${E2("Esperando a ", "Waiting for ")}${B}`, E2("Te mandan el precio cerrado con tus fotos. No se cobra nada hasta que lo aceptes.", "They send the fixed price from your photos. Nothing is charged until you accept it.")];
    H.declined = ["warning", "bg-danger/10", "var(--tl-danger)", E2("NO LO HACEN", "THEY CAN'T"), dib ? E2("No lo pueden hacer", "They can’t do it") : E2("No pueden hacer esta mudanza", "They can’t do this move"), E2("No se cobró nada.", "Nothing was charged.")];
    if (x.detalle === "precio_vencido") H.expired = ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("EL PRECIO VENCIÓ", "THE PRICE EXPIRED"), E2("No se aceptó a tiempo", "Not accepted in time"), E2("No se cobró nada.", "Nothing was charged.")];
    if (x.status === "cancelled" && !x.motivoNeg && !x.cobroMitad && x.tot && st !== "captured" && st !== "partially_refunded" && st !== "refunded") H.cancelled = ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADO", "CANCELLED"), E2("No aceptaste el precio", "You declined the price"), E2("No se cobró nada.", "Nothing was charged.")];
  }
  if (cajaK) {
    if (x.status === "confirmed") H.confirmed = x.detalle === "camino" ? ["truck", "bg-signal/[.18]", "var(--tl-open-text)", E2("CAJA EN CAMINO", "BOX ON THE WAY"), E2("Salió del almacén", "Left the warehouse"), x.rastreo ? E2(`Rastreo: ${x.rastreo}.`, `Tracking: ${x.rastreo}.`) : ""]
      : x.detalle === "recogida" ? ["bag", "bg-signal/[.18]", "var(--tl-open-text)", E2("CAJA RECOGIDA", "BOX PICKED UP"), E2("Ya la tienen", "They have it"), E2("Te avisamos cuando salga del almacén, con el rastreo.", "We let you know when it leaves the warehouse, with tracking.")]
      : ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("CONFIRMADO", "CONFIRMED"), `${E2("Recogida: ", "Pickup: ")}${cuando}`, st === "captured" ? E2(`Cobrado ${dinero(x.tot)} · precio cerrado.`, `${dinero(x.tot)} charged · fixed price.`) : cobroL];
    H.done = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("ENTREGADA", "DELIVERED"), E2("Tu caja llegó", "Your box arrived"), (!x.tot && x.k !== "cotiza" ? E2("Fue gratis: no pagaste nada.", "It was free: you paid nothing.") : cobroL || conNegocio)];
  }
  const h = H[x.status] ?? H.pending!;
  const ev = (k: string) => x.linea.find((z) => z.kind === k)?.at;
  const pos = ({ pending: 0, change_proposed: 0, confirmed: camino ? 2 : 1, done: 3 } as Record<string, number>)[x.status];
  const st5 = (L: [string, string][], p: number | undefined) => (p == null ? [] : L.map(([label, time], i) => ({ label, time, state: i < p || x.status === "done" ? "done" : i === p ? "current" : "next" })));
  const steps = cajaK ? st5([[E2("Enviado", "Sent"), hora(ev("sent"))], [E2("Confirmado", "Confirmed"), hora(ev("accepted") ?? ev("alt_accepted"))], [E2("Recogida", "Picked up"), hora(ev("box_picked"))], [E2("En camino", "On the way"), hora(ev("box_departed"))], [E2("Entregada", "Delivered"), hora(ev("box_delivered"))]],
      ({ pending: 0, change_proposed: 0, confirmed: x.detalle === "camino" ? 3 : x.detalle === "recogida" ? 2 : 1, done: 4 } as Record<string, number>)[x.status])
    : cotK ? st5([[E2("Enviado", "Sent"), hora(ev("sent"))], [E2("Precio", "Price"), hora(ev("quote_sent"))], [E2("Confirmado", "Confirmed"), hora(ev("quote_ok"))], [E2("En camino", "On the way"), hora(ev("run_departed"))], [E2("Llegó", "Arrived"), hora(ev("run_arrived"))]],
      ({ pending: x.detalle === "precio" ? 1 : 0, confirmed: camino ? 3 : 2, done: 4 } as Record<string, number>)[x.status])
    : pos == null ? [] : [[E2("Enviado", "Sent"), hora(ev("sent"))], [E2("Confirmado", "Confirmed"), hora(ev("accepted") ?? ev("alt_accepted"))], [E2("En camino", "On the way"), hora(ev("run_departed"))], [E2("Llegó", "Arrived"), hora(ev("run_arrived"))]]
    .map(([label, time], i) => ({ label, time, state: i < pos || x.status === "done" ? "done" : i === pos ? "current" : "next" }));
  const pas = x.k === "asiento" ? `${x.adults} ${x.adults === 1 ? E2("adulto", "adult") : E2("adultos", "adults")}${x.kids ? ` + ${x.kids} ${x.kids === 1 ? E2("niño", "child") : E2("niños", "children")}` : ""}${x.childSeat ? E2(" · asiento de niño", " · child seat") : ""}` : `${x.adults} ${x.adults === 1 ? E2("persona", "person") : E2("personas", "people")}`;
  const rows: [string, string][] = [[E2("SERVICIO", "SERVICE"), nm(x.svc)], [cajaK ? E2("RECOGIDA", "PICKUP") : E2("CUÁNDO", "WHEN"), cuando],
    ...(cajaK ? [[E2("CAJAS", "BOXES"), String(x.boxes)] as [string, string], ...(x.dest ? [[E2("DESTINATARIO", "RECIPIENT"), `${x.dest.nombre} · ${x.dest.tel}`] as [string, string], [E2("ENTREGA EN", "DELIVER TO"), `${x.dest.dir}, ${x.dest.prov}${x.dest.ref ? ` (${x.dest.ref})` : ""}`] as [string, string]] : []), ...(x.rastreo ? [[E2("RASTREO", "TRACKING"), x.rastreo] as [string, string]] : [])]
      : cotK ? (x.drop ? [[E2("VA A", "GOES TO"), x.drop] as [string, string]] : []) : [[E2("PASAJEROS", "PASSENGERS"), pas] as [string, string]]),
    ...(x.k === "asiento" ? [[E2("MALETAS", "BAGS"), `${E2(`${x.bagsIncl} incluidas por persona`, `${x.bagsIncl} included per person`)}${x.bagsExtra ? E2(` + ${x.bagsExtra} extra`, ` + ${x.bagsExtra} extra`) : ""}`] as [string, string]] : []),
    ...(x.from ? [[E2("SALE DE", "LEAVES FROM"), nm(x.from)] as [string, string]] : []), ...(x.pickup ? [[E2("RECOGIDA", "PICKUP"), x.pickup] as [string, string]] : []), ...(x.to ? [[E2("VA A", "GOES TO"), nm(x.to)] as [string, string]] : [])];
  const estDinero = st === "partially_refunded" && x.cobroMitad ? E2("LA MITAD", "HALF") : rotuloPago(x.status, st, E2)?.toUpperCase()
    ?? ( ["pending", "change_proposed"].includes(x.status) ? E2("POR ACEPTAR", "TO ACCEPT") : ["cancelled", "expired", "declined"].includes(x.status) ? E2("SIN COBRO", "NOT CHARGED") : E2("EN EL NEGOCIO", "AT THE BUSINESS"));
  const vivo = cancelaViaje(x);
  const regla = x.status !== "confirmed" ? `${E2("Aún no confirman: es gratis.", "Not confirmed yet: it is free.")} ${pideCx || sinCargo}`
    : x.salida.razon === "no_llego" ? `${E2("El negocio no llegó: es gratis.", "The business did not come: it is free.")} ${pideCx || sinCargo}`
    : x.salida.razon === "sin_servicio" ? `${E2("El negocio ya no da servicio: es gratis.", "The business no longer operates: it is free.")} ${pideCx || sinCargo}`
    : x.salida.razon === "gracia" ? `${E2("Te confirmaron hace poco: es gratis.", "They confirmed a short while ago: it is free.")} ${pideCx || sinCargo}`
    : x.salida.razon === "a_tiempo" ? `${E2("Faltan más de 24 horas: es gratis.", "More than 24 hours left: it is free.")} ${pideCx || sinCargo}`
    : (retenido || cobrado) && mitad > 0 ? `${mitad === Math.floor(x.tot / 2) ? E2(`Faltan menos de 24 horas: se cobra la mitad (${dinero(mitad)}).`, `Less than 24 hours left: half is charged (${dinero(mitad)}).`) : E2(`Faltan menos de 24 horas: se cobra lo que queda (${dinero(mitad)}).`, `Less than 24 hours left: what is left is charged (${dinero(mitad)}).`)}${resto > 0 ? E2(` Pedimos la devolución del resto (${dinero(resto)}) a tu tarjeta; aquí ves cuando salga.`, ` We request a refund of the rest (${dinero(resto)}) to your card; you see here when it goes through.`) : ""}`
    : `${E2("Faltan menos de 24 horas.", "Less than 24 hours left.")} ${pideCx || sinCargo}`;
  // Con una ayuda ya pedida no se pregunta otra vez: se ve su solicitud.
  const noLl = x.ayuda === "abierta" || (x.ayuda === "decidida" && !x.salida.pregunta) ? null : x.salida.noLlego;
  const abierto = ["pending", "change_proposed", "confirmed"].includes(x.status);
  const llegar = () => abrirComoLlegar({ dir: x.from ? nm(x.from) : x.negocio.direccion ?? B });
  const volver = () => volverA(router, `/n/${x.negocio.id}`), llamar = () => { location.href = `tel:${x.negocio.telefono}`; }, faltaTarjeta = !!pago && !tarjeta;
  // Lo que se dice y lo que hace cada decisión, una sola vez para las dos vistas.
  const T = {
    alt: x.alt ? E2(`Pediste ${cuando}. Te proponen ${dL(x.alt.ymd)} a las ${horaL(x.alt.m)}.`, `You asked for ${cuando}. They propose ${dL(x.alt.ymd)} at ${horaL(x.alt.m)}.`) : "",
    cambio: !x.cambio ? "" : x.cambio.cents != null ? E2(`${B} te baja el precio de ${dinero(x.tot)} a ${dinero(x.cambio.cents)}.`, `${B} lowers the price from ${dinero(x.tot)} to ${dinero(x.cambio.cents)}.`) : E2(`${B} te pide cambiar a ${dL(x.cambio.ymd ?? x.ymd)} a las ${horaL(x.cambio.m ?? x.m)}.`, `${B} asks to change to ${dL(x.cambio.ymd ?? x.ymd)} at ${horaL(x.cambio.m ?? x.m)}.`),
    igual: E2(`Si no aceptas, queda ${cuando} por ${dinero(x.tot)}.`, `If you do not accept, it stays ${cuando} for ${dinero(x.tot)}.`),
    noLl: x.salida.pregunta ? E2("¿Llegaste bien?", "Did you arrive well?") : noLl === "equipo" && x.detalle === "camino" ? E2(`${B} marcó que ya salió`, `${B} marked that it left`) : E2("¿Todavía no llegan?", "Not there yet?"),
    noLlD: x.salida.pregunta ? E2(`${B} no marcó cómo terminó.`, `${B} did not mark how it ended.`) : noLl === "espera" ? E2(`Llámalos primero. Si no llegan, desde las ${x.salida.desde} cancelas gratis.`, `Call them first. If they do not come, from ${x.salida.desde} you can cancel for free.`)
      : noLl === "cancela" ? `${E2("Ya puedes cancelar gratis.", "You can now cancel for free.")} ${pideCx || sinCargo}` : E2("Si no llegó contigo, lo revisa el equipo de To’Latino.", "If it did not reach you, the To’Latino team reviews it."),
    precio: !P ? "" : enLugar ? E2(`${B} te manda el precio cerrado: ${dinero(P.cents)}. Al aceptarlo no se cobra nada: pagas en el lugar.`, `${B} sends the fixed price: ${dinero(P.cents)}. Nothing is charged when you accept it: you pay in person.`) : E2(`${B} te manda el precio cerrado: ${dinero(P.cents)}. Al aceptarlo se cobra con tu tarjeta.`, `${B} sends the fixed price: ${dinero(P.cents)}. When you accept it, your card is charged.`),
    tarjeta: tarjeta ? tarjetaL(tarjeta) : tarjetas.length === 0 ? E2("Agrega tu tarjeta", "Add your card") : E2("Elige la tarjeta", "Choose the card"), tarjetaB: tarjeta ? E2("Cambiar", "Change") : tarjetas.length === 0 ? E2("Agregar", "Add") : E2("Elegir", "Choose"),
    aceptar: P ? (faltaTarjeta ? (tarjetas.length === 0 ? E2("Agregar tarjeta", "Add card") : E2("Elegir tarjeta", "Choose card")) : `${E2("Aceptar", "Accept")} ${dinero(P.cents)}`) : "",
    bajo: E2("El precio bajó mientras reservabas: vale lo que ves aquí.", "The price went down while you were booking: what you see here is what applies."),
    incluye: (cotK ? !!P?.inc : x.inc.length > 0) ? `${E2("Incluye: ", "Includes: ")}${cotK ? P!.inc : x.inc.map((z) => nm(z)).join(" · ")}. ${E2("Nada se agrega al llegar.", "Nothing is added on arrival.")}` : null,
    vale: !x.tot && x.k !== "cotiza" ? E2("Gratis", "Free") : null,
  };
  const si = () => void hacer("aceptar", E2("Listo: tu viaje quedó confirmado", "Done: your trip is confirmed")), noSirve = () => void hacer("nogracias", retenido ? E2("Listo: liberamos lo retenido", "Done: we released the hold") : E2("Listo: cancelado", "Done: cancelled"));
  const llegue = () => void hacer("llegue", E2("Listo: viaje terminado", "Done: trip finished")), nollego = () => void hacer("nollego", noLl === "cancela" ? E2("Listo: cancelado", "Done: cancelled") : E2("Listo: lo revisa el equipo", "Done: the team is reviewing it")), noLlB = noLl === "cancela" ? E2("No llegaron: cancelar", "They did not come: cancel") : E2("No llegó", "It did not come");
  const cancelarYa = () => void hacer("cancelar", E2("Listo: cancelado", "Done: cancelled")), aceptarP = () => (faltaTarjeta ? setHoja(true) : void precio("aceptar")), ayuda = () => router.push(`/viaje/${x.numero}/ayuda`), otra = () => router.push(`/n/${x.negocio.id}?tab=svc`), calificar = () => router.push(`/n/${x.negocio.id}/resena?pedido=${x.numero}`);
  const hayAlt = x.status === "change_proposed" && !!x.alt, hayPrecio = cotK && x.status === "pending" && x.detalle === "precio" && !!P, conAyuda = x.status === "done" || !!x.ayuda || (x.status === "cancelled" && !!x.motivoNeg), cerrado = ["declined", "expired", "cancelled"].includes(x.status), conLlamar = !!x.negocio.telefono && abierto && noLl !== "espera", conLlegar = vivo && !!(x.from || x.negocio.direccion) && x.k === "asiento";
  const hojaTarjeta = hoja && pago && P ? (
    <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={null} modo={pago.modo} pk={pago.pk} {...(dib ? { Vista: TarjetasLimpias } : {})}
      nota={`${dib ? E2("Precio cerrado: ", "Fixed price: ") : E2("Para tu mudanza de ", "For your move of ")}${dinero(P.cents)}. ${E2("Se cobra al aceptar.", "Charged when you accept.")}`}
      onClose={() => setHoja(false)}
      onUsar={(t, nueva) => { if (nueva && !tarjetas.some((z) => z.pm === nueva.pm)) setTarjetas((L) => [nueva, ...L]); setTarjeta(t); setHoja(false); }} />
  ) : null;
  if (dib) return <ViajeLimpio es={es} t={cajaK ? E2("Tu envío", "Your shipment") : cotK ? E2("Tu traslado", "Your transport") : E2("Tu viaje", "Your trip")} numero={x.numero} negocio={B} volver={volver} dibujo={dib} franja={franja} flash={flash} aviso={bajo ? T.bajo : null} error={error} sup={`${nm(x.svc)}, ${B}`} estado={h[3]} color={h[2]} h1={h[4]} d={h[5]} pasos={steps.map((z) => ({ label: z.label ?? "", time: z.time ?? "", state: z.state }))}
    decide={[...(hayAlt ? [{ etq: "Viaje · otra salida", t: T.alt, botones: [{ t: E2("Aceptar esta salida", "Accept this departure"), al: si }, { t: E2("No me sirve", "Doesn’t work"), al: noSirve }] }] : []),
      ...(x.cambio ? [{ etq: "Viaje · cambio", t: T.cambio, d: [x.cambio.motivo ? `«${x.cambio.motivo}»` : null, T.igual], botones: [{ t: E2("Aceptar", "Accept"), al: () => void cambiar(true) }, { t: E2("Dejarlo igual", "Keep it as is"), al: () => void cambiar(false) }] }] : []),
      ...(noLl ? [{ etq: "Viaje · no ha llegado", t: T.noLl, d: [T.noLlD], botones: [...(x.salida.pregunta ? [{ t: E2("Llegué bien", "I arrived well"), al: llegue }] : []), ...(x.ayuda === "decidida" ? [] : noLl !== "espera" ? [{ t: noLlB, al: nollego }] : x.negocio.telefono ? [{ t: E2("Llamar", "Call"), al: llamar }] : [])] }] : []),
      ...(hayPrecio ? [{ etq: "Mudanza · precio cerrado", t: T.precio, tarjeta: pago ? { t: T.tarjeta, hay: !!tarjeta, dice: T.tarjetaB, abrir: () => setHoja(true) } : null, botones: [{ t: T.aceptar, al: aceptarP }, { t: E2("No, gracias", "No, thanks"), al: () => void precio("no") }] }] : [])]}
    grande={x.status === "done" ? { t: E2("Calificar", "Rate"), al: calificar } : cerrado ? { t: E2("Reservar otra salida", "Book another departure"), al: otra } : null}
    acciones={[...(conLlegar ? [{ i: "pin" as const, t: E2("Cómo llegar a la salida", "Directions to the departure"), d: x.from ? nm(x.from) : x.negocio.direccion ?? undefined, al: llegar }] : []), ...(conLlamar ? [{ i: "tel" as const, t: E2("Llamar", "Call"), d: B, al: llamar }] : []), ...(conAyuda ? [{ i: "ayu" as const, t: E2("Ayuda con el viaje", "Trip help"), al: ayuda }] : [])]}
    cancelar={vivo ? { t: cotK ? E2("¿Cancelar el traslado?", "Cancel the transport?") : E2("¿Cancelar el viaje?", "Cancel the trip?"), d: regla, no: E2("No, volver", "No, go back"), si: E2("Sí, cancelar", "Yes, cancel"), abre: cotK ? E2("Cancelar el traslado", "Cancel the transport") : E2("Cancelar el viaje", "Cancel the trip"), abierto: confirmar, onAbre: setConfirmar, al: cancelarYa } : null}
    filas={rows} fotos={cotK ? x.fotos : []} dinero={{ v: T.vale ?? (x.tot ? dinero(x.tot) : null), est: T.vale || !x.tot ? "" : estDinero, tarjeta: x.pago.l4 ? `${(x.pago.marca ?? "").replace(/^./, (z) => z.toUpperCase())} ${x.pago.l4}`.trim() : null, incluye: T.incluye }} ocupado={ocupado} hojas={<>{V.hoja}{llave.hoja}{hojaTarjeta}</>} />;
  return (
    <div data-screen-label="APP-NEG-TRANS-ESTADO" className="min-h-[100dvh] bg-paper pb-10">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver al negocio", "Back to the business")} onClick={volver} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="truncate font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{E2("Tu viaje", "Your trip")}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${E2("VIAJE #", "TRIP #")}${x.numero} · ${B}`.toUpperCase()}</div></div>
      </div>
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-4">
        {franja}
        {flash && <div role="status" className="flex items-center gap-[9px] rounded-[14px] bg-signal/[.16] px-3.5 py-[11px]"><Icon name="check" size={15} color="var(--tl-open-text)" strokeWidth={2.4} /><span className="text-[12.5px] font-bold text-open-text">{flash}</span></div>}
        {bajo && !flash && <div role="status" className="rounded-[14px] bg-signal/[.16] px-3.5 py-[11px] text-[12.5px] font-semibold">{T.bajo}</div>}
        {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
        <div data-screen-label="Viaje · estado" className="rounded-[20px] border border-ink/[.07] bg-white px-[18px] pb-5 pt-6 text-center">
          <div className={`mx-auto grid h-[60px] w-[60px] place-items-center rounded-[20px] ${h[1]}`}><Icon name={h[0]} size={26} color={h[2]} strokeWidth={2.2} /></div>
          <div className="mt-[13px] font-mono text-[9.5px] font-bold tracking-[0.14em]" style={{ color: h[2] }}>{h[3]}</div>
          <h1 className="m-0 mt-2 font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.04em]">{h[4]}</h1>
          {h[5] && <p className="m-0 mt-[9px] text-pretty text-[13px] leading-[1.55] text-ink/[.62]">{h[5]}</p>}
        </div>
        {hayAlt && (
          <div data-screen-label="Viaje · otra salida" className="flex flex-col gap-2.5 rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="text-[13.5px] font-bold">{T.alt}</div>
            <div className="flex gap-2.5"><div className="flex min-w-0 flex-1"><Button block icon="check" disabled={ocupado} onClick={si}>{E2("Aceptar esta salida", "Accept this departure")}</Button></div>
              <div className="flex min-w-0 flex-1"><Button block variant="secondary" disabled={ocupado} onClick={noSirve}>{E2("No me sirve", "Doesn’t work")}</Button></div></div>
          </div>)}
        {x.cambio && (
          <div data-screen-label="Viaje · cambio" className="flex flex-col gap-2.5 rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="text-[13.5px] font-bold">{T.cambio}</div>
            {x.cambio.motivo && <div className="text-[12.5px] leading-[1.5] text-ink/65">{`«${x.cambio.motivo}»`}</div>}
            <div className="text-[12.5px] leading-[1.5] text-ink/65">{T.igual}</div>
            <div className="flex gap-2.5"><div className="flex min-w-0 flex-1"><Button block icon="check" disabled={ocupado} onClick={() => void cambiar(true)}>{E2("Aceptar", "Accept")}</Button></div>
              <div className="flex min-w-0 flex-1"><Button block variant="secondary" disabled={ocupado} onClick={() => void cambiar(false)}>{E2("Dejarlo igual", "Keep it as is")}</Button></div></div>
          </div>)}
        {noLl && (
          <div data-screen-label="Viaje · no ha llegado" className="flex flex-col gap-2.5 rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="text-[13.5px] font-bold">{T.noLl}</div>
            <div className="text-[12.5px] leading-[1.5] text-ink/65">{T.noLlD}</div>
            <div className="flex gap-2.5">{x.salida.pregunta && <div className="flex min-w-0 flex-1"><Button block icon="check" disabled={ocupado} onClick={llegue}>{E2("Llegué bien", "I arrived well")}</Button></div>}
              {x.ayuda === "decidida" ? null : noLl !== "espera" ? <div className="flex min-w-0 flex-1"><Button block variant="secondary" disabled={ocupado} onClick={nollego}>{noLlB}</Button></div>
                : x.negocio.telefono && <div className="flex min-w-0 flex-1"><Button block variant="secondary" icon="phone" onClick={llamar}>{E2("Llamar", "Call")}</Button></div>}</div>
          </div>)}
        {hayPrecio && P && (
          <div data-screen-label="Mudanza · precio cerrado" className="flex flex-col gap-2.5 rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="text-[13.5px] font-bold">{T.precio}</div>
            {pago && <button type="button" onClick={() => setHoja(true)} className="flex items-center gap-3 rounded-[14px] border border-ink/10 px-3.5 py-3 text-left">
              <Icon name="card" size={16} /><span className="min-w-0 flex-1 text-[13px] font-bold">{T.tarjeta}{tarjeta ? <span className="ml-1.5 font-mono text-[9.5px] text-ink/60">{marcaB(tarjeta.marca)}</span> : null}</span><span className="text-[12px] font-bold text-action">{T.tarjetaB}</span></button>}
            <div className="flex gap-2.5"><div className="flex min-w-0 flex-1"><Button block icon={faltaTarjeta ? "card" : "check"} disabled={ocupado} onClick={aceptarP}>{T.aceptar}</Button></div>
              <div className="flex min-w-0 flex-1"><Button block variant="secondary" disabled={ocupado} onClick={() => void precio("no")}>{E2("No, gracias", "No, thanks")}</Button></div></div>
          </div>)}
        {steps.length > 0 && <div className="grid"><OrderTracker steps={steps} /></div>}
        <div data-screen-label="Viaje · tu viaje" className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
          <div className="border-b border-ink/[.07] px-[15px] py-3"><span className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("TU VIAJE", "YOUR TRIP")}</span></div>
          <div className="px-[15px] py-0.5">{rows.map(([k, v], n) => <div key={k} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className="flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</span><span className="text-right text-[12.5px] font-bold leading-[1.45]">{v}</span></div>)}</div>
        </div>
        {cotK && x.fotos.length > 0 && <div data-screen-label="Mudanza · fotos" className="flex flex-wrap gap-2.5 rounded-[18px] border border-ink/[.07] bg-white p-4">{x.fotos.map((u) => <span key={u} className="h-[64px] w-[64px] rounded-[12px] bg-photo-bg" style={{ backgroundImage: fotoFondo(u, 64), backgroundSize: "cover", backgroundPosition: "center" }} />)}</div>}
        <div data-screen-label="Viaje · tu dinero" className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
          <div className="border-b border-ink/[.07] px-[15px] py-3"><span className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("TU DINERO", "YOUR MONEY")}</span></div>
          <div className="px-[15px] py-0.5">
            <div className="flex justify-between gap-3 py-[11px]"><span className="text-[12.5px] font-semibold">{E2("Precio cerrado", "Fixed price")}{x.pago.l4 ? <span className="ml-1.5 font-mono text-[9.5px] text-ink/60">{`${(x.pago.marca ?? "").toUpperCase()} ·· ${x.pago.l4}`}</span> : null}</span><span className="text-[12.5px] font-bold">{T.vale ?? `${dinero(x.tot)} · ${estDinero}`}</span></div>
            {T.incluye && <div className="border-t border-ink/[.06] py-[11px] text-[12px] font-medium leading-[1.5] text-ink/65">{T.incluye}</div>}
          </div>
        </div>
        <div className="flex flex-col gap-2.5">
          {conLlegar && <Button variant="secondary" icon="pin" onClick={llegar}>{E2("Cómo llegar a la salida", "Directions to the departure")}</Button>}
          {conLlamar && <Button variant="secondary" icon="phone" onClick={llamar}>{E2("Llamar", "Call")}</Button>}
          {vivo && <Button variant="ghost" icon="close" onClick={() => setConfirmar(true)}>{E2("Cancelar el viaje", "Cancel the trip")}</Button>}
          {x.status === "done" && <Button icon="star" onClick={calificar}>{E2("Calificar", "Rate")}</Button>}
          {conAyuda && <Button variant="secondary" icon="help" onClick={ayuda}>{E2("Ayuda con el viaje", "Trip help")}</Button>}
          {cerrado && <Button variant="secondary" icon="calendar" onClick={otra}>{E2("Reservar otra salida", "Book another departure")}</Button>}
        </div>
      </div>
      {confirmar && (
        <div data-screen-label="Viaje · cancelar" className="fixed inset-0 z-[70]">
          <div onClick={() => setConfirmar(false)} className="absolute inset-0 bg-ink/50" />
          <div role="dialog" aria-modal="true" aria-label={E2("Cancelar", "Cancel")} className="absolute inset-x-0 bottom-0 flex flex-col gap-3 rounded-t-[26px] bg-white px-5 pb-6 pt-5 lg:inset-auto lg:left-1/2 lg:top-1/2 lg:w-[460px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
            <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{E2("¿Cancelar el viaje?", "Cancel the trip?")}</div>
            <p className="m-0 text-pretty text-[13.5px] leading-[1.55] text-ink/70">{regla}</p>
            <div className="flex gap-2.5"><div className="flex min-w-0 flex-1"><Button block variant="secondary" onClick={() => setConfirmar(false)}>{E2("No, volver", "No, go back")}</Button></div>
              <div className="flex min-w-0 flex-1"><Button block disabled={ocupado} onClick={cancelarYa}>{E2("Sí, cancelar", "Yes, cancel")}</Button></div></div>
          </div>
        </div>)}
      {V.hoja}
      {llave.hoja}
      {hojaTarjeta}
    </div>
  );
}
