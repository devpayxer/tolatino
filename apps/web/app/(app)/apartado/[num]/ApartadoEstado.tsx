"use client";
/* APP-NEG-TIENDA-ESTADO (diseño neg-tienda-flow.js › citaVals, sobre la vista del estado de la cita): enviado · te lo
   guardan · falta algo · no lo tienen (P-1: pagado en línea con su código, cobrado, o pasó a caja) · venció · recogido · cancelado; los pasos, tu apartado (cada artículo y cómo) y
   Cómo llegar · Cancelar · Quitarlo · Buscar otra tienda; al recogerlo, «¿Cómo te fue?» con reseña verificada.
   P-2 · Un encargo con fecha (x.encargo; con él, pagado y caja son false) dice sus estados con su fecha, lo personalizado y qué vuelve al cancelar. Se mira
   ANTES que «se paga en la caja». */
import { volverA } from "@/lib/volver-atras";
import { verAlerta, verAviso } from "@/lib/ver-aviso";
import { refrescar } from "@/lib/nativo/senal";
import { dineroAlCancelar, notaAlSoltar } from "@/lib/devolucion-cancelar";
import { diceEligeOtra, dicePago, diceVuelta, quedoCobro } from "@/lib/como-se-pago";
import { fotoFondo } from "@tolatino/ui";
import * as UI from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ComponentType, type ReactNode } from "react";
import type { ApartadoCliente } from "@/lib/apartados";
import { apartadoAccion, pagarPlan } from "./acciones";
import { MetodoPago, tarjetaL, type ModoTarjeta, type Tarjeta } from "../../pago/MetodoPago";
import { useVerificacion } from "../../pago/Verificacion";
import { abrirComoLlegar } from "@/lib/como-llegar";
import { dosIdiomas } from "@/lib/dos-idiomas";

type N = "Icon" | "Button" | "OrderTracker";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { Icon, Button, OrderTracker } = UI as unknown as Record<N, ComponentType<any>>;
import { usd as dinero } from "@/lib/dinero-comun";
import { AvisoAyuda } from "../../pedido/AvisoAyuda";
import type { CierreCliente } from "@/lib/cierre-cliente";
import { fechaConSigla, sigla, type Zonas } from "@/lib/zona";
const horaZ = (t: string | null, z: Zonas) => (t ? fechaConSigla(t, false, z.tz, { hour: "numeric", minute: "2-digit" }, z.yo) : "");
const DIA = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")]; };
const MO = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };

export function ApartadoEstado({ z, x, es, pago = null, cierre = null, guarda = null, ayuda = null, franja = null, otraTarjeta = false }: { z: Zonas; otraTarjeta?: boolean; guarda?: import("@/lib/sin-recoger").Guarda | null; franja?: ReactNode; cierre?: CierreCliente | null; ayuda?: { ya: boolean; puede: boolean; sinLlegar: boolean; noEntregado: boolean } | null; x: ApartadoCliente; es: boolean; pago?: { modo: ModoTarjeta; pk: string | null; tarjetas: Tarjeta[] } | null }) {
  const hora = (t: string | null) => horaZ(t, z);
  const E2 = (a: string, b: string) => dosIdiomas(es, a, b), router = useRouter(), nm = (b: { es: string; en: string }) => (es ? b.es : b.en || b.es);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState<string | null>(null), [flash, setFlash] = useState<string | null>(null), [confirmar, setConfirmar] = useState(false);
  useEffect(() => { if (x.bajo && x.st === "pending") verAlerta("bajo"); }, [x.bajo, x.st]);
  // S-62 · Al cancelar un plan se manda lo que esta pantalla dice que se pierde. Si ahora cuesta más, la hoja sigue abierta, enseña el costo de ahora y pregunta otra vez.
  const [avisoCx, setAvisoCx] = useState<string | null>(null), [releyendo, releer] = useTransition();
  const hacer = async (que: "cancelar" | "quitar" | "otraTalla", ok: string) => {
    if (ocupado || releyendo) return; setOcupado(true); setError(null);
    const r = await apartadoAccion(x.numero, que, que === "cancelar" && x.plan ? (vivo ? x.plan.siCancela.cargo : cobrandose ? x.plan.cargoAlCobrar : 0) : undefined).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (!r.ok && "cambio" in r && r.cambio) { setAvisoCx(es ? r.msg.es : r.msg.en); releer(() => refrescar(router)); return; }
    setConfirmar(false); setAvisoCx(null);
    // 9v (sexta tanda) · Cancelar con la retención que la pasarela no soltó todavía (retenida): se dice, nunca como si se hubiera soltado.
    // 26 nov (LAUNCH (2)) · Y la que Stripe ya había cobrado: la acción devuelve soltada y la nota es la del aviso (devolucion-cancelar › notaAlSoltar).
    if (r.ok) {
      // P-2, S-82 · Cancelado, se dice lo que de verdad pasó con el dinero (soltado, devuelto o en camino).
      const dv = "devolucion" in r && r.devolucion ? dineroAlCancelar(r.devolucion) : null;
      if (dv) setFlash(`${x.encargo ? E2("Listo: encargo cancelado.", "Done: special order cancelled.") : E2("Listo: apartado cancelado.", "Done: hold cancelled.")} ${es ? dv.es : dv.en}`); else setFlash("soltada" in r && r.soltada ? notaAlSoltar(r.soltada, "cliente", E2) : ok); setTimeout(() => setFlash(null), dv ? 8000 : 3200); refrescar(router);
    } else { setError(es ? r.msg.es : r.msg.en); if (que === "otraTalla") refrescar(router); } // la oferta ya se cerró: se ve cómo quedó
  };
  // 9v (sexta tanda) · Lo retenido (el envío o el abono) como está en la base (x.pago): «Se liberó» solo si de verdad se soltó; si sigue retenido, cobrado o
  // devuelto, se dice eso.
  const pg = x.pago;
  // 25 nov (restos de la clase) · Recibe el texto ya hecho con E2("…", "…"): así sus textos siguen en el CMS (Super Admin › Cadenas); un ayudante que
  // recibe los dos idiomas y llama E2(a, b) los sacaba del catálogo (guardián cadenaConLlave).
  const soltado = (siSalio: string) => pg?.st === "released" ? siSalio
    : pg?.st === "held" ? E2(`No se cobró nada, pero la retención de ${dinero(pg.monto)} todavía no se soltó de tu tarjeta: la seguimos soltando sola.`, `Nothing was charged, but the ${dinero(pg.monto)} hold has not come off your card yet: we keep releasing it automatically.`)
      : pg && ["captured", "partially_refunded", "refunded"].includes(pg.st) ? (pg.devuelto ? diceVuelta(pg.monto, pg.devuelto, E2) : `${diceVuelta(pg.monto, 0, E2)} ${E2("La devolución a tu tarjeta está pendiente.", "The refund to your card is pending.")}`)
        : E2("No se cobró nada.", "Nothing was charged.");
  const fH = (iso: string) => { const d = new Date(iso), p = new Intl.DateTimeFormat("en-US", { timeZone: z.tz, weekday: "short", year: "numeric", month: "numeric", day: "numeric" }).formatToParts(d), g = (t: string) => p.find((z) => z.type === t)?.value ?? "";
    const dd = new Date(Date.UTC(Number(g("year")), Number(g("month")) - 1, Number(g("day")), 12)); const s = sigla(d, z.tz, z.yo), h = `${hora(iso)}${s ? ` ${s}` : ""}`; return es ? `${DIA(es)[dd.getUTCDay()]} ${dd.getUTCDate()} de ${MO(es)[dd.getUTCMonth()]} · ${h}` : `${DIA(es)[dd.getUTCDay()]}, ${MO(es)[dd.getUTCMonth()]} ${dd.getUTCDate()} · ${h}`; };
  const falta = x.lineas.find((l) => l.st === "out"), otra = falta?.otra ?? null, HH = x.horas;
  // Lo que se paga en la caja no lleva impuesto en la app (lo suma la tienda). Si pasó a la caja porque la tarjeta no pasó, el total ya lo trae.
  // Cómo quedó el cobro (lib/como-se-pago.ts): «Pagaste» y «Se cobraron» solo con el cobro hecho.
  const quedo = quedoCobro(x.cobro), cobroL = (como: "pagaste" | "cobraron") => dicePago(quedo, E2, como), sinCobrarL = quedo.e === "no_cobrado" ? E2("TOTAL · NO SE COBRÓ", "TOTAL · NOT CHARGED") : E2("TOTAL · COBRO SIN CONFIRMAR", "TOTAL · CHARGE NOT CONFIRMED");
  const LINE = x.imp > 0 ? E2("Pagas en la caja. El total ya incluye el impuesto.", "Pay at the register. Tax is already in the total.") : E2("Pagas en la caja. La tienda suma el impuesto si el artículo lo lleva.", "Pay at the register. The store adds tax if the item is taxable.");
  const vence = x.detalle === "sin_respuesta" ? [E2("No respondieron a tiempo", "They did not reply in time"), E2("No se cobró nada. Puedes apartarlo en otra tienda.", "Nothing was charged. You can hold it at another store.")]
    : x.detalle === "sin_decision" ? [E2("No decidiste a tiempo", "No decision in time"), E2("Lo que faltaba no estaba y el resto volvió al estante. No se cobró nada.", "The missing item was not there and the rest went back on the shelf. Nothing was charged.")]
      : [E2(`No pasaste en ${HH} h`, `You did not come within ${HH} h`), E2("Volvió al estante. No se cobró nada.", "Back on the shelf. Nothing was charged.")];
  const H: Record<ApartadoCliente["st"], [string, string, string, string, string, string]> = {
    pending: ["clock", "bg-action/10", "var(--tl-action)", E2("APARTADO ENVIADO", "HOLD SENT"), `${E2("Esperando a ", "Waiting for ")}${x.bname}`, E2("Confirman que lo tienen antes de tu hora. No se ha cobrado nada.", "They confirm stock before your time. Nothing has been charged.")],
    confirmed: ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("TE LO GUARDAN", "HELD FOR YOU"), `${E2("Hasta el ", "Until ")}${fH(x.hasta)}`, `${E2("En la caja pagas ", "At the register you pay ")}${dinero(x.tot)}${x.imp > 0 ? "" : E2(", más el impuesto si el artículo lo lleva", ", plus tax if the item is taxable")}.`],
    change_proposed: otra && falta ? ["warning", "bg-pro/20", "var(--tl-pro-ink)", E2("FALTA UNA TALLA", "A SIZE IS OUT"), `${nm(falta.n)} · ${falta.talla ?? ""}`, E2(`No tienen la talla ${falta.talla ?? ""}. Te ofrecen la ${otra.label} al mismo precio. Tú decides.`, `They do not have size ${falta.talla ?? ""}. They offer ${otra.label} at the same price. You decide.`)]
      : ["warning", "bg-pro/20", "var(--tl-pro-ink)", E2("FALTA ALGO", "ITEM MISSING"), falta ? nm(falta.n) : "", E2("La tienda no lo tiene. Quítalo y sigue con lo demás, o cancela.", "The store does not have it. Remove it and keep the rest, or cancel.")],
    declined: ["warning", "bg-danger/10", "var(--tl-danger)", E2("NO LO TIENEN", "NOT IN STOCK"), E2("Se agotó antes de apartarlo", "It sold out before your hold"), E2("No se cobró nada.", "Nothing was charged.")],
    expired: ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("VENCIÓ", "EXPIRED"), vence[0]!, vence[1]!],
    done: ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("RECOGIDO", "PICKED UP"), E2("Gracias por usar To'Latino", "Thanks for using To'Latino"), E2("Lo pagaste en la caja.", "You paid at the register.")],
    cancelled: ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADO", "CANCELLED"), E2("Cancelaste el apartado", "You cancelled the hold"), E2("No se cobró nada.", "Nothing was charged.")],
  };
  // P-1 · Pagado en línea para recoger: retenido hasta que se entrega; y si la tarjeta no pasó al entregarlo, se paga en la caja.
  const suelto = () => soltado(E2("Se liberó lo retenido en tu tarjeta. No se cobró nada.", "The hold on your card was released. Nothing was charged."));
  if (x.pagado) {
    const t = dinero(x.tot);
    H.pending = [H.pending[0], H.pending[1], H.pending[2], E2("PAGO EN LÍNEA · ENVIADO", "ONLINE PAYMENT · SENT"), H.pending[4], quedo.e === "no_cobrado" ? diceEligeOtra(E2, otraTarjeta) : E2(`Confirman que lo tienen antes de tu hora. Se retuvieron ${t} en tu tarjeta; se cobra cuando te lo entregan.`, `They confirm stock before your time. ${t} is held on your card; you are charged when they hand it over.`)];
    H.confirmed = [H.confirmed[0], H.confirmed[1], H.confirmed[2], E2("PAGO EN LÍNEA · TE LO GUARDAN", "ONLINE PAYMENT · HELD FOR YOU"), H.confirmed[4], quedo.e === "no_cobrado" ? diceEligeOtra(E2, otraTarjeta) : E2(`${t} retenidos en tu tarjeta. Se cobran cuando te lo entregan.`, `${t} held on your card. Charged when they hand it over.`)];
    H.done = [H.done[0], H.done[1], H.done[2], H.done[3], H.done[4], cobroL("pagaste")];
    H.declined = [H.declined[0], H.declined[1], H.declined[2], H.declined[3], H.declined[4], suelto()];
    H.expired = [H.expired[0], H.expired[1], H.expired[2], H.expired[3], H.expired[4], suelto()];
    H.cancelled = [H.cancelled[0], H.cancelled[1], H.cancelled[2], H.cancelled[3], H.cancelled[4], suelto()];
  }
  if (x.caja) {
    const t = dinero(x.tot), libre = pg?.st === "released" ? E2(" Se liberó lo retenido en tu tarjeta.", " The hold on your card was released.") : pg?.st === "held" ? E2(" La retención todavía no se soltó de tu tarjeta: la seguimos soltando sola.", " The hold has not come off your card yet: we keep releasing it automatically.") : "";
    H.confirmed = ["warning", "bg-pro/20", "var(--tl-pro-ink)", E2("PASÓ A PAGARSE EN LA CAJA", "NOW PAID AT THE REGISTER"), H.confirmed[4], `${E2(`La tarjeta no pasó: paga ${t} en la caja al recogerlo.`, `The card did not go through: pay ${t} at the register when you pick it up.`)}${libre}`];
    H.done = [H.done[0], H.done[1], H.done[2], H.done[3], H.done[4], `${E2(`Pagaste ${t} en la caja.`, `You paid ${t} at the register.`)}${libre}`];
  }
  // Envío de la tienda (4q-2): lo retenido, en camino (con seguimiento) y entregado; se cobra al enviarlo.
  const camino = x.ship && x.etapa === "on_the_way", ret = dinero(x.retenido ?? x.tot);
  if (x.ship) {
    H.pending = ["clock", "bg-action/10", "var(--tl-action)", E2("PEDIDO ENVIADO", "ORDER SENT"), `${E2("Esperando a ", "Waiting for ")}${x.bname}`, quedo.e === "no_cobrado" ? diceEligeOtra(E2, otraTarjeta) : E2(`Confirman que lo tienen. Se retuvieron ${ret} en tu tarjeta; se cobra al enviarlo.`, `They confirm stock. ${ret} is held on your card; you are charged when it ships.`)];
    H.confirmed = camino ? ["truck", "bg-signal/[.18]", "var(--tl-open-text)", E2("VA EN CAMINO", "ON ITS WAY"), E2(`Llega en ${x.dias} días`, `Arrives in ${x.dias} days`), cobroL("cobraron")]
      : quedo.e === "no_cobrado" ? ["card", "bg-pro/20", "var(--tl-pro-ink)", E2("COBRO PENDIENTE", "CHARGE PENDING"), otraTarjeta ? E2("Lo envían cuando elijas otra tarjeta", "It ships once you choose another card") : E2("Todavía no se envía", "Not shipped yet"), diceEligeOtra(E2, otraTarjeta)]
      : ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("LO PREPARAN", "BEING PREPARED"), E2(`Lo envían en ${x.dias} días`, `Ships within ${x.dias} days`), E2(`Te avisamos cuando salga. Se cobra al enviarlo (hasta ${ret}).`, `We let you know when it ships. You are charged then (up to ${ret}).`)];
    H.done = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("ENTREGADO", "DELIVERED"), E2("Gracias por usar To'Latino", "Thanks for using To'Latino"), cobroL("pagaste")];
    H.declined = [H.declined[0], H.declined[1], H.declined[2], H.declined[3], H.declined[4], soltado(E2("Se liberó lo retenido en tu tarjeta. No se cobró nada.", "The hold on your card was released. Nothing was charged."))];
    H.cancelled = [H.cancelled[0], H.cancelled[1], H.cancelled[2], H.cancelled[3], E2("Cancelaste el pedido", "You cancelled the order"), soltado(E2("Se liberó lo retenido. No se cobró nada.", "The hold was released. Nothing was charged."))];
    if (x.detalle === "no_envio") H.expired = [H.expired[0], H.expired[1], H.expired[2], H.expired[3], E2("No lo enviaron a tiempo", "Not shipped in time"), soltado(E2("Se liberó lo retenido en tu tarjeta. No se cobró nada.", "The hold on your card was released. Nothing was charged."))];
  }
  // Layaway (4r): plan por confirmar, vivo (pagos), atrasado, pagado (listo para recoger) y cancelado (lo devuelto).
  const P = x.plan, vivo = !!P && (P.st === "active" || P.st === "late"), cobrandose = !!P && P.st === "pending" && x.st === "confirmed"; // cobrandose: la tienda confirmó y el abono todavía se cobra
  const [tarjetas, setTarjetas] = useState<Tarjeta[]>(pago?.tarjetas ?? []), [tarjeta, setTarjeta] = useState<Tarjeta | null>(pago?.tarjetas.find((t) => t.def) ?? pago?.tarjetas[0] ?? null), [hojaT, setHojaT] = useState(false);
  const fD = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(es ? "es-US" : "en-US", { timeZone: z.tz, weekday: "short", day: "numeric", month: "short" }) : "—");
  // 9k · 3-D Secure: la hoja del banco y, al confirmar, el mismo pago otra vez (la misma clave del plan y la cuota).
  const V = useVerificacion(es, pago?.modo, pago?.pk);
  // S-48 · Se paga la cuota que se ve (su número y su monto), nunca «la que siga». Mientras se vuelve a leer el plan no se puede tocar otra vez.  // Seguridad · S-65
  const pagar = async () => {
    const cuota = P?.siguiente ? { seq: P.siguiente.seq, monto: P.siguiente.monto } : null;
    if (releyendo) return;
    if (!tarjeta || ocupado || !P?.siguiente) { setHojaT(true); return; }
    setOcupado(true); setError(null);
    const r = await pagarPlan(x.numero, tarjeta.pm, cuota).catch(() => ({ ok: false as const, msg: { es: "No se pudo. Revisa tu conexión.", en: "Could not. Check your connection." } }));
    setOcupado(false);
    if (r.ok) { setFlash(r.ya ? E2(`Ese pago de ${dinero(r.monto)} ya estaba hecho: no se cobró otra vez`, `That ${dinero(r.monto)} payment was already made: you were not charged again`) : r.listo ? E2("Terminaste de pagar: pasa a recogerlo", "Fully paid: come pick it up") : "bajo" in r && r.bajo ? E2(`Listo: pagaste ${dinero(r.monto)}, menos de lo que viste`, `Done: you paid ${dinero(r.monto)}, less than you saw`) : E2(`Listo: pagaste ${dinero(r.monto)}`, `Done: you paid ${dinero(r.monto)}`)); setTimeout(() => setFlash(null), 3200); releer(() => refrescar(router)); }
    else if (!V.pide(r, () => { void pagar(); })) { setError(es ? r.msg.es : r.msg.en); if (("ya" in r && r.ya) || ("cambio" in r && r.cambio)) { releer(() => refrescar(router)); verAlerta(); } }
  };
  if (P) {
    if (x.st === "pending") H.pending = ["clock", "bg-action/10", "var(--tl-action)", E2("PLAN ENVIADO", "PLAN SENT"), `${E2("Esperando a ", "Waiting for ")}${x.bname}`, E2(`Confirman que lo tienen. Se retuvo el abono de ${dinero(P.abono)}; se cobra al confirmar.`, `They confirm stock. The ${dinero(P.abono)} down payment is held; charged on confirmation.`)];
    if (P.st === "active") H.confirmed = ["calendar", "bg-signal/[.18]", "var(--tl-open-text)", E2("TU PLAN", "YOUR PLAN"), E2(`Pagado ${dinero(P.pagado)} de ${dinero(P.total)}`, `Paid ${dinero(P.pagado)} of ${dinero(P.total)}`), P.siguiente ? E2(`Tu próximo pago: ${dinero(P.siguiente.monto)} el ${fD(P.siguiente.vence)}. Te lo guardan mientras pagas.`, `Next payment: ${dinero(P.siguiente.monto)} on ${fD(P.siguiente.vence)}. They keep it while you pay.`) : ""];
    if (P.st === "late") H.confirmed = ["warning", "bg-pro/20", "var(--tl-pro-ink)", E2("PAGO ATRASADO", "PAYMENT LATE"), E2(`Debes ${dinero(P.siguiente?.monto ?? 0)}`, `You owe ${dinero(P.siguiente?.monto ?? 0)}`), E2(`Págalo para no perder tu plan. Con ${14} días de atraso la tienda puede cancelarlo.`, `Pay it to keep your plan. At 14 days late the store can cancel it.`)];
    if (P.st === "paid" && x.st === "confirmed") H.confirmed = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("LISTO PARA RECOGER", "READY FOR PICKUP"), E2("Terminaste de pagar", "Fully paid"), E2(`Pagaste ${dinero(P.total)}. Pasa a recogerlo.`, `You paid ${dinero(P.total)}. Come pick it up.`)];
    if (P.st === "cancelled" && x.st === "cancelled") H.cancelled = ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("PLAN CANCELADO", "PLAN CANCELLED"), E2(`Cargo de ${dinero(P.cancelado?.cargo ?? 0)}`, `${dinero(P.cancelado?.cargo ?? 0)} fee`), P.cancelado?.cargo ? E2(`Lo abonado menos ${P.cargo} % vuelve a ti: lo pagado en la app, a tu tarjeta; lo pagado en la tienda, te lo devuelve la tienda.`, `What you paid minus ${P.cargo}% comes back: app payments to your card; store payments from the store.`) : P.pagado ? E2("Todo lo abonado vuelve a ti: lo pagado en la app, a tu tarjeta; lo pagado en la tienda, te lo devuelve la tienda.", "Everything you paid comes back: app payments to your card; store payments from the store.") : soltado(E2("Se liberó el abono retenido. No se cobró nada.", "The held down payment was released. Nothing was charged."))];
    if (x.st === "declined") H.declined = [H.declined[0], H.declined[1], H.declined[2], H.declined[3], H.declined[4], soltado(E2("Se liberó el abono retenido. No se cobró nada.", "The held down payment was released. Nothing was charged."))];
  }
  // Cualquier otro cierre (vencido sin respuesta, cancelado) con algo en la tarjeta que no se soltó: lo que de verdad pasó, no «No se cobró nada» a secas.
  if (pg && pg.st !== "released" && (x.st === "declined" || x.st === "expired" || x.st === "cancelled") && !(P && P.st === "cancelled")) { const z = H[x.st]; H[x.st] = [z[0], z[1], z[2], z[3], z[4], soltado("")]; }
  // P-2 · Encargo: su estado, con su fecha. Lo que pasó con el dinero sale de los cobros (pg y cobro), nunca supuesto.
  const e = x.encargo, para = e ? (es ? e.para.es : e.para.en) : "", tt = (b: { es: string; en: string } | null) => (b ? (es ? b.es : b.en) : "");
  if (e) {
    const t = dinero(x.tot);
    const vuelta = () => pg && ["captured", "partially_refunded", "refunded"].includes(pg.st) && pg.devuelto < pg.monto
      ? `${diceVuelta(pg.monto, 0, E2)} ${E2("La devolución a tu tarjeta va en camino.", "The refund to your card is on its way.")}`
      : soltado(E2("Se liberó lo retenido en tu tarjeta. No se cobró nada.", "The hold on your card was released. No charge was made."));
    H.pending = ["clock", "bg-action/10", "var(--tl-action)", E2("ENCARGO ENVIADO · PAGO RETENIDO", "ORDER SENT · PAYMENT HELD"), `${E2("Esperando a ", "Waiting for ")}${x.bname}`, E2(`Para el ${e.para.es}. La tienda contesta antes del ${e.responde?.es ?? ""}. Se retuvieron ${t}; se cobra todo cuando confirma.`, `For ${e.para.en}. The store answers before ${e.responde?.en ?? ""}. ${t} is held; you are charged in full when it confirms.`)];
    H.confirmed = e.cobro === "pendiente" ? ["warning", "bg-pro/20", "var(--tl-pro-ink)", E2("CONFIRMADO · COBRO PENDIENTE", "CONFIRMED · CHARGE PENDING"), E2(`Para el ${e.para.es}`, `For ${e.para.en}`), E2(`Tu tarjeta todavía no contesta por los ${t}. Lo seguimos intentando; la tienda no lo entrega hasta que pase.`, `Your card has not answered for ${t} yet. We keep trying; the store does not hand it over until it goes through.`)]
      : x.etapa === "ready" ? ["bag", "bg-signal/[.18]", "var(--tl-open-text)", E2("LISTO PARA RECOGER", "READY FOR PICKUP"), E2(`Para el ${e.para.es}`, `For ${e.para.en}`), E2("Tu encargo está listo. Ya está pagado: al recogerlo no pagas nada.", "Your order is ready. It is already paid: nothing to pay at pickup.")]
        : e.futuro ? ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("CONFIRMADO Y COBRADO", "CONFIRMED AND CHARGED"), E2(`Para el ${e.para.es}`, `For ${e.para.en}`), `${cobroL("cobraron")} ${E2(`La tienda empieza a prepararlo el ${e.empieza.es}.`, `The store starts preparing it on ${e.empieza.en}.`)}`]
          : ["clock", "bg-action/10", "var(--tl-action)", E2("PREPARANDO", "BEING PREPARED"), E2(`Para el ${e.para.es}`, `For ${e.para.en}`), `${E2("La tienda lo está preparando.", "The store is preparing it.")} ${cobroL("cobraron")}`];
    H.done = ["check", "bg-signal/[.18]", "var(--tl-open-text)", E2("RECOGIDO", "PICKED UP"), E2("Gracias por usar To'Latino", "Thanks for using To'Latino"), cobroL("pagaste")];
    H.declined = ["warning", "bg-danger/10", "var(--tl-danger)", E2("NO PUDIERON", "DECLINED"), E2("La tienda no puede hacer tu encargo", "The store cannot make your order"), vuelta()];
    H.expired = ["clock", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("VENCIÓ", "EXPIRED"), E2("No respondieron a tiempo", "They did not reply in time"), vuelta()];
    H.cancelled = e.sinCobro ? ["warning", "bg-danger/10", "var(--tl-danger)", E2("TARJETA RECHAZADA", "CARD DECLINED"), E2("El encargo no quedó en pie", "The order did not go through"), E2("La tarjeta no se dejó cobrar cuando la tienda confirmó. No se cobró nada: hazlo otra vez con otra tarjeta.", "The card could not be charged when the store confirmed. Nothing was charged: place it again with another card.")]
      : ["close", "bg-ink/[.06]", "rgba(11,14,18,.6)", E2("CANCELADO", "CANCELLED"), x.cxBy === "business" ? E2("La tienda canceló tu encargo", "The store cancelled your order") : x.cxBy === "user" ? E2("Cancelaste el encargo", "You cancelled the order") : E2("El encargo se canceló", "The order was cancelled"), vuelta()];
  }
  // A-1 · Cerrado sin que la persona lo cancelara: qué pasó y qué fue de su dinero. Nunca «cancelaste».
  if (cierre && !e) H.cancelled = ["close", cierre.noEntregado ? "bg-danger/10" : "bg-ink/[.06]", cierre.noEntregado ? "var(--tl-danger)" : "rgba(11,14,18,.6)", cierre.noEntregado ? E2("NO SE ENTREGÓ", "NOT DELIVERED") : E2("CANCELADO", "CANCELLED"),
    cierre.noEntregado ? E2("Tu pedido no se entregó", "Your order was not delivered") : cierre.por === "equipo" ? E2("El equipo de To’Latino canceló tu pedido", "The To’Latino team cancelled your order") : E2("La tienda canceló tu pedido", "The store cancelled your order"), `${nm(cierre.motivo)}. ${nm(cierre.dinero)}`];
  // TIE-0 · Lo cobrado que después se devolvió (To'Latino o la tienda) se dice junto a «Pagaste…»; un encargo devuelto entero ya no está pagado ni se entrega.
  const devueltoTodo = !!pg && pg.devuelto > 0 && pg.devuelto >= pg.monto;
  if (!P && pg && pg.devuelto > 0 && (x.st === "confirmed" || x.st === "done")) {
    const z = H[x.st], dv = E2(`Te devolvimos ${dinero(pg.devuelto)} a tu tarjeta.`, `We refunded ${dinero(pg.devuelto)} to your card.`);
    H[x.st] = e && x.st === "confirmed" && devueltoTodo ? ["warning", "bg-pro/20", "var(--tl-pro-ink)", E2("SE DEVOLVIÓ EL DINERO", "MONEY REFUNDED"), z[4], `${dv} ${E2("Este encargo ya no está pagado y la tienda no lo entrega.", "This order is no longer paid and the store will not hand it over.")}`] : [z[0], z[1], z[2], z[3], z[4], `${z[5]} ${dv}`];
  }
  const sinLlegar = !!ayuda?.sinLlegar && !ayuda.ya, nadie = cierre?.noEntregado === "enc_nadie" && !!ayuda?.puede, hrefAyuda = `/apartado/${x.numero}/ayuda`;
  const h = H[x.st];
  const pos = ({ pending: 0, change_proposed: 0, confirmed: 1, done: 2 } as Record<string, number>)[x.st];
  const enLinea = x.pagado || x.ship; // el envío siempre va con tarjeta: nunca «Pagas en la caja»
  const pos2 = x.ship ? ({ pending: 0, change_proposed: 0, confirmed: camino ? 2 : 1, done: 3 } as Record<string, number>)[x.st] : pos;
  // Un encargo: Enviado · Confirmado · Listo · Recogido (sin horas: su fecha va en el estado, con el reloj de la tienda).
  const pasos = e ? [[E2("Enviado", "Sent"), ""], [E2("Confirmado", "Confirmed"), ""], [E2("Listo", "Ready"), ""], [E2("Recogido", "Picked up"), ""]] : x.ship ? [[E2("Pedido", "Ordered"), hora(x.enviado)], [E2("Lo tienen", "In stock"), hora(x.guardado)], [E2("En camino", "On its way"), hora(x.salio)], [E2("Entregado", "Delivered"), hora(x.recogido)]]
    : [[E2("Enviado", "Sent"), hora(x.enviado)], [E2("Guardado", "Held"), hora(x.guardado)], [E2("Recogido", "Picked up"), hora(x.recogido)]];
  const posE = e ? ({ pending: 0, change_proposed: 0, confirmed: x.etapa === "ready" ? 2 : 1, done: 3 } as Record<string, number>)[x.st] : pos2;
  const steps = posE == null ? [] : pasos.map(([label, time], i) => ({ label, time, state: i < posE || x.st === "done" ? "done" : i === posE ? "current" : "next" }));
  const llegar = () => abrirComoLlegar({ dir: x.dir || x.bname });
  const acts: [string, string, () => void, boolean?][] = e && (x.st === "pending" || x.st === "confirmed") ? [["pin", E2("Cómo llegar", "Directions"), llegar], ...(e.cancela.puede ? [["close", E2("Cancelar", "Cancel"), () => setConfirmar(true)] as [string, string, () => void]] : [])]
    : P && vivo ? [["card", E2(`Pagar ${dinero(P.siguiente?.monto ?? 0)}`, `Pay ${dinero(P.siguiente?.monto ?? 0)}`), () => void pagar(), true], ["close", E2("Cancelar el plan", "Cancel the plan"), () => setConfirmar(true)]]
    : P && P.st === "paid" && x.st === "confirmed" ? [["pin", E2("Cómo llegar", "Directions"), llegar, true]]
    : x.st === "change_proposed" && otra ? [["check", E2(`Sí, la talla ${otra.label}`, `Yes, size ${otra.label}`), () => void hacer("otraTalla", E2(`Listo: te guardan la talla ${otra.label}`, `Done: they hold size ${otra.label}`)), true], ["close", E2("Quitarlo", "Remove it"), () => void hacer("quitar", E2("Listo: te guardan lo demás", "Done: they keep the rest"))], ["close", E2("Cancelar el apartado", "Cancel the hold"), () => setConfirmar(true)]]
    : x.st === "change_proposed" ? [["check", E2("Quitarlo y seguir", "Remove it and continue"), () => void hacer("quitar", E2("Listo: te guardan lo demás", "Done: they keep the rest")), true], ["close", E2("Cancelar el apartado", "Cancel the hold"), () => setConfirmar(true)]]
    : camino ? (x.track ? [["truck", E2("Ver el seguimiento", "Track it"), () => window.open(x.track!, "_blank", "noopener"), true]] : [])
    : x.ship && (x.st === "pending" || x.st === "confirmed") ? [["close", E2("Cancelar", "Cancel"), () => setConfirmar(true)]]
    : x.st === "pending" || x.st === "confirmed" ? [["pin", E2("Cómo llegar", "Directions"), llegar], ["close", E2("Cancelar", "Cancel"), () => setConfirmar(true)]]
      : x.st === "done" ? [] : [["search", E2("Volver a la tienda", "Back to the store"), () => volverA(router, `/n/${x.biz}?tab=shop`)]];
  const vivas = x.lineas.filter((l) => l.st !== "removed");
  let rows: [string, string, boolean][] = [...vivas.map((l): [string, string, boolean] => [`${nm(l.n)}${l.talla ? ` · ${l.talla}` : ""}${l.qty > 1 ? ` × ${l.qty}` : ""}`.toUpperCase(), l.st === "out" ? (l.otra ? `${E2("Te ofrecen la ", "Offered: ")}${l.otra.label}` : E2("No había", "Out")) : dinero(l.total), l.st === "out"]),
    ...(x.ship ? [[E2("CÓMO", "HOW"), E2("Envío a tu casa", "Ship to your home"), false], [E2("A DÓNDE", "WHERE TO"), x.to ?? "—", false], [E2("ENVÍO", "SHIPPING"), x.envio ? dinero(x.envio) : E2("Gratis", "Free"), false], ...(x.tarjeta ? [[E2("TARJETA", "CARD"), x.tarjeta, false]] : [])] as [string, string, boolean][] : []),
    ...(x.imp > 0 ? [[E2("IMPUESTO", "TAX"), dinero(x.imp), false] as [string, string, boolean]] : []), ...(x.pagado || x.caja ? [[E2("PAGO", "PAYMENT"), x.pagado ? E2("En línea, con tarjeta", "Online, by card") : E2("En la caja", "At the register"), false] as [string, string, boolean], ...(x.pagado && x.tarjeta ? [[E2("TARJETA", "CARD"), x.tarjeta, false] as [string, string, boolean]] : [])] : []), ...(x.ship ? [] : [[E2("CÓMO", "HOW"), P ? E2("Plan de pagos · lo recoges al terminar", "Layaway · pick up when paid") : E2("Recoger en tienda", "Pick up in store"), false] as [string, string, boolean]]), ...(!x.ship && !P && (x.st === "pending" || x.st === "confirmed" || x.st === "change_proposed") ? [[E2("CUÁNDO PASAS", "WHEN YOU COME"), fH(new Date(new Date(x.hasta).getTime() - HH * 3600000).toISOString()), false] as [string, string, boolean]] : []),
    ...(x.nota ? [[E2("TU NOTA", "YOUR NOTE"), `«${x.nota}»`, false] as [string, string, boolean]] : [])];
  if (e) {
    const sg = sigla(new Date(`${e.fecha}T12:00:00Z`), z.tz, z.yo), enTz = sg ? ` ${sg}` : ""; // OA · la hora es la de la tienda
    // P-2 · Lo del apartado de siempre (en la caja, 3 días) no va: un encargo se dice con su fecha, su pago en línea y hasta cuándo se cancela.
    rows = [...vivas.map((l): [string, string, boolean] => [`${nm(l.n)}${l.talla ? ` · ${l.talla}` : ""}${l.qty > 1 ? ` × ${l.qty}` : ""}`.toUpperCase(), dinero(l.total), false]),
      [E2("CÓMO", "HOW"), E2("Por encargo · recoger en tienda", "Made to order · store pickup"), false], [E2("PARA CUÁNDO", "FOR WHEN"), `${para}${enTz}`, false],
      ...(x.st === "pending" || x.st === "confirmed" ? [[E2("CANCELAS GRATIS HASTA", "FREE CANCELLATION UNTIL"), `${tt(e.cancela.hasta)}${enTz}`, false] as [string, string, boolean]] : []),
      ...(x.imp > 0 ? [[E2("IMPUESTO", "TAX"), dinero(x.imp), false] as [string, string, boolean]] : []),
      [E2("PAGO", "PAYMENT"), E2("En línea, con tarjeta", "Online, by card"), false], ...(x.tarjeta ? [[E2("TARJETA", "CARD"), x.tarjeta, false] as [string, string, boolean]] : []),
      ...(x.nota ? [[E2("TU NOTA", "YOUR NOTE"), `«${x.nota}»`, false] as [string, string, boolean]] : [])];
  }
  const totalE = !e ? "" : x.cobrado != null ? E2("COBRADO", "CHARGED") : ["declined", "expired", "cancelled"].includes(x.st) ? E2("TOTAL · NO SE COBRÓ", "TOTAL · NOT CHARGED") : x.st === "pending" ? E2("TOTAL · SE COBRA AL CONFIRMAR", "TOTAL · CHARGED ON CONFIRMATION") : E2("TOTAL · COBRO PENDIENTE", "TOTAL · CHARGE PENDING");
  return (
    <div data-screen-label="APP-NEG-TIENDA-ESTADO" className="min-h-[100dvh] bg-paper pb-10">
      <div className="sticky top-[57px] z-20 flex items-center gap-3 border-b border-ink/[.07] bg-white px-4 py-3 lg:top-0">
        <button type="button" aria-label={E2("Volver a la tienda", "Back to the store")} onClick={() => volverA(router, `/n/${x.biz}?tab=shop`)} className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[13px] bg-ink/5"><Icon name="close" size={15} strokeWidth={2.4} /></button>
        <div className="min-w-0 flex-1"><div className="truncate font-display text-[17px] font-extrabold leading-none tracking-[-0.03em]">{e ? E2("Tu encargo", "Your special order") : E2("Tu apartado", "Your hold")}</div>
          <div className="mt-[5px] truncate font-mono text-[9.5px] font-semibold tracking-[0.06em] text-ink/60">{`${e ? E2("ENCARGO #", "ORDER #") : E2("APARTADO #", "HOLD #")}${x.numero} · ${x.bname}`.toUpperCase()}</div></div>
      </div>
      <div className="mx-auto flex max-w-[560px] flex-col gap-3 px-4 pt-4">
        {franja}
        {flash && <div role="status" className="flex items-center gap-[9px] rounded-[14px] bg-signal/[.16] px-3.5 py-[11px]"><Icon name="check" size={15} color="var(--tl-open-text)" strokeWidth={2.4} /><span className="text-[12.5px] font-bold text-open-text">{flash}</span></div>}
        {x.bajo && x.st === "pending" && <div role="status" data-bajo className="flex items-center gap-[9px] rounded-[14px] bg-signal/[.16] px-3.5 py-[11px]"><Icon name="check" size={15} color="var(--tl-open-text)" strokeWidth={2.4} /><span className="text-[12.5px] font-bold text-open-text">{E2(`El precio bajó desde que lo viste: el total quedó en ${dinero(x.tot)}.`, `The price went down since you saw it: the total is now ${dinero(x.tot)}.`)}</span></div>}
        {error && <div role="alert" ref={verAviso} className="rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{error}</div>}
        <div data-screen-label="Apartado · estado" className="rounded-[20px] border border-ink/[.07] bg-white px-[18px] pb-5 pt-6 text-center">
          <div className={`mx-auto grid h-[60px] w-[60px] place-items-center rounded-[20px] ${h[1]}`}><Icon name={h[0]} size={26} color={h[2]} strokeWidth={2.2} /></div>
          <div className="mt-[13px] font-mono text-[9.5px] font-bold tracking-[0.14em]" style={{ color: h[2] }}>{h[3]}</div>
          <h1 className="m-0 mt-2 font-display text-[22px] font-extrabold leading-[1.15] tracking-[-0.04em]">{h[4]}</h1>
          <p className="m-0 mt-[9px] text-pretty text-[13px] leading-[1.55] text-ink/[.62]">{h[5]}</p>
        </div>
        {guarda && (
          <div data-screen-label="Apartado · hasta cuándo" className="flex items-start gap-3 rounded-[20px] border border-ink/[.07] bg-white p-4">
            <Icon name="clock" size={18} color="var(--tl-ink)" /><p className="m-0 text-pretty text-[13px] font-semibold leading-[1.55] text-ink/75">{guarda.paso
              ? E2("Pasaron los días que la tienda te lo guardaba. No has perdido tu dinero: el equipo de To'Latino lo está viendo con la tienda. Si todavía lo quieres, escríbele hoy.", "The days the store kept it for you have passed. You have not lost your money: the To'Latino team is looking at it with the store. If you still want it, message them today.")
              : E2(`Ya está pagado. La tienda te lo guarda hasta el ${guarda.hasta.es}.`, `It is already paid. The store keeps it for you until ${guarda.hasta.en}.`)}</p>
          </div>)}
        {sinLlegar && <AvisoAyuda href={`${hrefAyuda}?de=compa`} boton={E2("No me llegó", "It never arrived")} texto={E2("Tu pedido lleva más de lo esperado en camino. Si no te llegó, dilo en la ayuda.", "Your order has been on the way longer than expected. If it did not arrive, say so in help.")} />}
        {nadie && <AvisoAyuda href={`${hrefAyuda}?de=compa`} boton={E2("Pedir ayuda", "Ask for help")} texto={E2("¿No estás de acuerdo con que nadie lo recibió? Puedes pedir ayuda hasta 7 días después.", "Do you disagree that nobody received it? You can ask for help for up to 7 days.")} />}
        {x.codigoCerrado && (
          <div data-screen-label="Apartado · código cerrado" className="flex items-start gap-3 rounded-[20px] border border-ink/[.07] bg-white p-4">
            <Icon name="shield" size={18} color="var(--tl-ink)" /><p className="m-0 text-pretty text-[13px] font-semibold leading-[1.55] text-ink/75">{E2("Tu código ya no sirve: se escribió mal varias veces. Muestra tu identificación en la tienda desde la hora que elegiste.", "Your code no longer works: it was typed wrong several times. Show your ID in the store from the time you chose.")}</p>
          </div>
        )}
        {x.codigo && !(e && (e.cobro === "pendiente" || devueltoTodo)) && (
          <div data-screen-label="Apartado · código" className="rounded-[20px] bg-ink px-[18px] py-5 text-center text-white">
            <div className="font-mono text-[9.5px] font-bold tracking-[0.14em] text-white/70">{E2("TU CÓDIGO DE RECOGIDA", "YOUR PICKUP CODE")}</div>
            <div className="mt-2 font-display text-[52px] font-extrabold leading-none tracking-[0.18em]">{x.codigo}</div>
            <p className="m-0 mt-3 text-pretty text-[12.5px] font-medium leading-[1.55] text-white/80">{e ? E2("Dilo en la tienda el día de tu encargo; ya está pagado, no se cobra otra vez. No lo mandes por mensaje. Sin el código, muestra tu identificación desde la hora que elegiste.", "Say it in the store on the day of your order; it is already paid and you are not charged again. Do not send it in a message. Without the code, show your ID from the time you chose.") : quedo.e === "no_cobrado" ? E2("Dilo en la tienda al recogerlo. No lo mandes por mensaje. Sin el código, muestra tu identificación desde la hora que elegiste.", "Say it in the store when you pick it up. Do not send it in a message. Without the code, show your ID from the time you chose.") : E2("Dilo en la tienda al recogerlo; en ese momento se cobra. No lo mandes por mensaje. Sin el código, muestra tu identificación desde la hora que elegiste.", "Say it in the store when you pick it up; that is when you are charged. Do not send it in a message. Without the code, show your ID from the time you chose.")}</p>
          </div>
        )}
        {steps.length > 0 && !(P && P.st !== "pending") && <div className="grid"><OrderTracker steps={steps} /></div>}
        {P && P.st !== "pending" && P.st !== "declined" && (
          <div data-screen-label="Apartado · tu plan" className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
            <div className="flex items-baseline justify-between border-b border-ink/[.07] px-[15px] py-3"><span className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("TU PLAN", "YOUR PLAN")}</span><span className="font-mono text-[9.5px] font-semibold text-ink/60">{E2("SIN INTERESES", "NO INTEREST")}</span></div>
            <div className="grid grid-cols-3 gap-2 px-[15px] py-3 text-center">{([[E2("ABONO", "DOWN"), P.abono], [E2("PAGADO", "PAID"), P.pagado], [E2("FALTA", "LEFT"), P.st === "cancelled" ? 0 : P.falta]] as [string, number][]).map(([k, v]) => <div key={k}><div className="font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{k}</div><div className="mt-1 font-display text-[16px] font-extrabold">{dinero(v)}</div></div>)}</div>
            <div className="border-t border-ink/[.06] px-[15px] py-1">{P.pagos.map((p) => (
              <div key={p.seq} className="flex items-center justify-between gap-3 py-[9px]"><span className="text-[12.5px] font-semibold">{p.seq === 0 ? E2("Abono", "Down payment") : `${E2("Pago", "Payment")} ${p.seq}`}<span className="ml-1.5 font-mono text-[9.5px] font-semibold text-ink/60">{p.st === "paid" || p.st === "waived" ? `${fD(p.pagado)} · ${p.donde === "store" ? E2("EN LA TIENDA", "AT THE STORE") : E2("EN LA APP", "IN THE APP")}` : fD(p.vence)}</span></span>
                <span className={`text-[12.5px] font-bold ${p.st === "late" && P.st !== "cancelled" ? "text-danger" : p.st === "paid" || p.st === "waived" ? "text-open-text" : ""}`}>{`${dinero(p.monto)} · ${p.st === "late" && P.st !== "cancelled" ? E2("ATRASADO", "LATE") : p.st === "paid" || p.st === "waived" ? E2("PAGADO", "PAID") : P.st === "cancelled" ? E2("NO SE COBRA", "NOT CHARGED") : E2("POR PAGAR", "DUE")}`}</span></div>))}</div>
            {vivo && pago && <div className="flex items-center gap-3 border-t border-ink/[.06] px-[15px] py-3"><Icon name="card" size={15} /><span className="min-w-0 flex-1 text-[12.5px] font-semibold">{tarjeta ? tarjetaL(tarjeta) : E2("Agrega una tarjeta", "Add a card")}</span><button type="button" onClick={() => setHojaT(true)} className="inline-flex min-h-11 items-center text-[12.5px] font-bold text-action">{tarjeta ? E2("Cambiar", "Change") : E2("Agregar", "Add")}</button></div>}
            <details className="border-t border-ink/[.06] px-[15px] py-3"><summary className="cursor-pointer text-[12.5px] font-bold text-action">{E2("El acuerdo que aceptaste", "The agreement you accepted")}</summary><p className="m-0 mt-2 text-pretty text-[12.5px] leading-[1.6] text-ink/70">{es ? P.terminos.es : P.terminos.en}</p><div className="mt-1.5 font-mono text-[9px] font-semibold text-ink/60">{`${E2("ACEPTADO", "ACCEPTED")} ${fD(P.aceptado)} · ${P.version.toUpperCase()}`}</div></details>
          </div>
        )}
        {e && x.st === "confirmed" && !e.cancela.puede && <div data-screen-label="Encargo · ya no se cancela" className="rounded-[14px] bg-white px-3.5 py-3 text-pretty text-[12.5px] font-semibold leading-[1.5] text-ink/70">{E2("Ya empezó la preparación: solo lo puede cancelar la tienda, y te devuelve lo cobrado.", "Preparation has started: only the store can cancel it, and you get back what was charged.")}</div>}
        {e && e.personal.length > 0 && (
          <div data-screen-label="Encargo · lo que pediste" className="rounded-[18px] border border-ink/[.07] bg-white p-4">
            <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{E2("LO QUE PEDISTE", "WHAT YOU ASKED FOR")}</div>
            {e.personal.map((p) => { const linea = x.lineas.find((l) => l.id === p.linea); return (
              <div key={`${p.linea}:${p.campo}`} className="mt-2.5">
                <div className="text-[11.5px] font-medium text-ink/60">{`${linea ? `${nm(linea.n)} · ` : ""}${nm(p.etiqueta)}`}</div>
                {p.texto && <div data-personalizado className="mt-0.5 break-words text-[13.5px] font-bold leading-[1.45]">{`«${p.texto}»`}</div>}
                {p.foto && <div role="img" aria-label={nm(p.etiqueta)} className="mt-1.5 h-[200px] w-full rounded-[14px] bg-photo-bg bg-contain bg-center bg-no-repeat" style={{ backgroundImage: fotoFondo(p.foto, 640) }} />}
              </div>); })}
          </div>
        )}
        {(x.st === "done" || (!sinLlegar && !nadie && !!ayuda && (ayuda.ya || ayuda.noEntregado))) && <div className="grid"><Button variant="secondary" icon="help" onClick={() => router.push(hrefAyuda)}>{E2("Ayuda con la compra", "Purchase help")}</Button></div>}
        {x.st === "done" && (
          <div className="rounded-[18px] border border-ink/[.07] bg-white p-4 text-center">
            <div className="font-display text-[17px] font-extrabold tracking-[-0.03em]">{E2("¿Cómo te fue?", "How was it?")}</div>
            <div className="mt-1 text-[12.5px] font-medium text-ink/60">{E2("Tu reseña sale verificada.", "Your review shows as verified.")}</div>
            <div className="mt-3 flex justify-center gap-1.5">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} ${E2(n === 1 ? "estrella" : "estrellas", n === 1 ? "star" : "stars")}`} onClick={() => router.push(`/n/${x.biz}/resena?pedido=${x.numero}&e=${n}`)} className="grid h-10 w-10 place-items-center rounded-xl bg-paper"><Icon name="star" size={20} color="rgba(11,14,18,.35)" /></button>)}</div>
          </div>
        )}
        <div className="overflow-hidden rounded-[18px] border border-ink/[.07] bg-white">
          <div className="border-b border-ink/[.07] px-[15px] py-3 font-mono text-[10px] font-bold tracking-[0.2em] text-ink/60">{e ? E2("TU ENCARGO", "YOUR SPECIAL ORDER") : E2("TU APARTADO", "YOUR HOLD")}</div>
          <div className="px-[15px] py-0.5">{rows.map(([k, v, out], n) => (
            <div key={`${k}${n}`} className={`flex justify-between gap-3.5 py-[11px] ${n ? "border-t border-ink/[.06]" : ""}`}><span className={`flex-none pt-0.5 font-mono text-[9px] font-bold tracking-[0.14em] ${out ? "text-danger line-through" : "text-ink/60"}`}>{k}</span><span className={`text-pretty text-right text-[13px] font-semibold leading-[1.45] ${out ? "text-danger" : ""}`}>{v}</span></div>))}
            <div className="flex justify-between gap-3.5 border-t border-ink/[.06] py-[11px]"><span className="font-mono text-[9px] font-bold tracking-[0.14em] text-ink/60">{e ? totalE : P ? E2("TOTAL DEL PLAN", "PLAN TOTAL") : cierre ? E2("TOTAL", "TOTAL") : (x.ship || x.pagado) && x.cobrado == null && ["declined", "expired", "cancelled"].includes(x.st) ? E2("TOTAL · NO SE COBRÓ", "TOTAL · NOT CHARGED") : x.ship ? (x.cobrado != null ? E2("COBRADO", "CHARGED") : camino || x.st === "done" || quedo.e === "no_cobrado" ? sinCobrarL : E2("TOTAL · SE COBRA AL ENVIARLO", "TOTAL · CHARGED WHEN IT SHIPS")) : x.pagado ? (x.cobrado != null ? E2("COBRADO", "CHARGED") : x.st === "done" || quedo.e === "no_cobrado" ? sinCobrarL : E2("TOTAL · SE COBRA AL ENTREGARLO", "TOTAL · CHARGED AT PICKUP")) : E2("EN LA CAJA", "AT THE REGISTER")}</span><span className="font-display text-[15px] font-extrabold">{dinero(P ? P.total : x.cobrado ?? x.tot)}</span></div></div>
        </div>
        {!cierre && <div className="flex items-start gap-2 rounded-[14px] bg-white px-3.5 py-3"><span className="grid flex-none pt-0.5"><Icon name="dollar" size={14} color="var(--tl-open-text)" /></span><span className="text-pretty text-[12px] font-semibold leading-[1.45] text-ink/70">{enLinea || e || x.plan ? E2("El total que viste al pagar, sin cargo extra.", "The total you saw when paying, no extra fee.") : LINE}</span></div>}
        {acts.length > 0 && <div className="grid grid-cols-2 gap-2">{acts.map(([icon, l, on, prim]) => <div key={l} className="grid"><Button variant={prim ? "primary" : "secondary"} size="md" icon={icon} disabled={ocupado} onClick={on}>{l}</Button></div>)}
          <div className="grid"><Button variant="secondary" size="md" icon="bubble" onClick={() => router.push(`/cuenta/mensajes/${x.biz}`)}>{E2("Mensaje", "Message")}</Button></div></div>}
      </div>
      {V.hoja}
      {hojaT && pago && (
        <MetodoPago es={es} tarjetas={tarjetas} sel={tarjeta?.pm ?? null} declinada={null} modo={pago.modo} pk={pago.pk} nota={`${E2("Pago del plan de ", "Plan payment of ")}${dinero(P?.siguiente?.monto ?? 0)}.`}
          onClose={() => setHojaT(false)} onUsar={(t, nueva) => { if (nueva && !tarjetas.some((z) => z.pm === nueva.pm)) setTarjetas((Z) => [nueva, ...Z]); setTarjeta(t); setHojaT(false); }} />)}
      {confirmar && (
        <div className="fixed inset-0 z-[60]">
          <div onClick={() => { setConfirmar(false); setAvisoCx(null); }} className="absolute inset-0 bg-ink/50" />
          <div role="dialog" aria-modal="true" aria-label={e ? E2("¿Cancelar el encargo?", "Cancel the special order?") : E2("¿Cancelar el apartado?", "Cancel the hold?")} className="absolute inset-x-0 bottom-0 rounded-t-[26px] bg-white px-5 pb-7 pt-6 lg:inset-auto lg:left-1/2 lg:top-1/2 lg:w-[440px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[26px]">
            <div className="font-display text-[20px] font-extrabold tracking-[-0.03em]">{e ? E2("¿Cancelar el encargo?", "Cancel the special order?") : E2("¿Cancelar el apartado?", "Cancel the hold?")}</div>
            <p className="m-0 mt-2 text-pretty text-[13px] leading-[1.55] text-ink/65">{e ? (x.cobrado != null ? E2(`Vuelve todo: los ${dinero(x.cobrado)} cobrados se devuelven a tu tarjeta.`, `Everything comes back: the ${dinero(x.cobrado)} charged is refunded to your card.`) : E2(`Vuelve todo: los ${dinero(x.tot)} retenidos se sueltan de tu tarjeta. No se cobra nada.`, `Everything comes back: the ${dinero(x.tot)} hold comes off your card. Nothing is charged.`)) : P && vivo ? E2(`Te devuelven lo abonado menos ${P.cargo} %: ${dinero(P.siCancela.app)} a tu tarjeta${P.siCancela.tienda ? ` y ${dinero(P.siCancela.tienda)} en la tienda` : ""}. El cargo es ${dinero(P.siCancela.cargo)}.`, `You get back what you paid minus ${P.cargo}%: ${dinero(P.siCancela.app)} to your card${P.siCancela.tienda ? ` and ${dinero(P.siCancela.tienda)} at the store` : ""}. The fee is ${dinero(P.siCancela.cargo)}.`) : P && cobrandose ? (P.cargoAlCobrar ? E2(`La tienda ya confirmó y tu abono se está cobrando. Cancelar cuesta ${dinero(P.cargoAlCobrar)}; lo demás vuelve a tu tarjeta.`, `The store confirmed and your down payment is being charged. Canceling costs ${dinero(P.cargoAlCobrar)}; the rest goes back to your card.`)
              : E2("Tu abono se está cobrando. Cancelar es gratis: vuelve completo a tu tarjeta.", "Your down payment is being charged. Canceling is free: it all goes back to your card."))
              : x.ship || x.pagado ? E2("La tienda lo sabe y se libera lo retenido en tu tarjeta. No se cobra nada.", "The store is told and the hold on your card is released. Nothing is charged.") : E2("Vuelve al estante y la tienda lo sabe. No se cobra nada.", "It goes back on the shelf and the store is told. Nothing is charged.")}</p>
            {avisoCx && <div role="alert" className="mt-3 rounded-[14px] bg-danger/[.08] px-3.5 py-3 text-[12.5px] font-semibold text-danger">{avisoCx}</div>}
            <div className="mt-5 flex flex-col gap-2">
              <div className="grid"><Button variant="danger" disabled={ocupado || releyendo} onClick={() => void hacer("cancelar", e ? E2("Listo: encargo cancelado", "Done: special order cancelled") : E2("Listo: apartado cancelado", "Done: hold cancelled"))}>{E2("Sí, cancelar", "Yes, cancel")}</Button></div>
              <div className="grid"><Button variant="secondary" onClick={() => { setConfirmar(false); setAvisoCx(null); }}>{E2("No, lo quiero", "No, keep it")}</Button></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
