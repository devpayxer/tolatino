"use client";
/* Cobros (Panel v2 · DASH-COBROS · det «stripe» y movimientos, dash2-pay.js): conectar la cuenta de cobro con Stripe
   (Tus datos · Datos fiscales · Tu banco · Verificación), revisando, la cuenta lista (banco, cuándo te llega, cargo de la
   tarjeta incluido en la comisión, retención), lo de esta semana y los últimos cobros con tarjeta. «Plan» llega con Pro. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { alcoholCobros } from "./AlcoholPanel";
import type { CobrosPanel } from "@/lib/cobros";
import { cobrosActualizar, cobrosConectar, cobrosStripe } from "./acciones-cobros";
import type { Ctx } from "./Panel";
import { cuentaCobroConfirmar } from "../(app)/cuenta/ajustes/negocio/acciones";
import { pagosEventosBloques } from "./EventosCambios";

import { usd as money } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
const MES = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const fecha = (c: Ctx, ymd: string) => { const d = new Date(`${ymd}T12:00:00Z`), m = MES(c.es)[d.getUTCMonth()]!; return c.es ? `mar ${d.getUTCDate()} ${m}` : `Tue ${m} ${d.getUTCDate()}`; };
const cuando = (c: Ctx, iso: string) => new Intl.DateTimeFormat(c.es ? "es-US" : "en-US", { timeZone: "America/New_York", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\./g, "");

const DSP = (E2: (a: string, b: string) => string): Record<string, [string, string]> => ({ needs_response: [E2("EN DISPUTA", "DISPUTED"), "danger"], under_review: [E2("EN DISPUTA", "DISPUTED"), "danger"], won: [E2("GANADA", "WON"), "signal"], lost: [E2("PERDIDA", "LOST"), "danger"], accepted: [E2("DEVUELTO", "REFUNDED"), "danger"] });
/* CTA-2 · Cambió el dueño: los envíos al banco esperan a que el nuevo confirme la cuenta de cobro. En «Tu plan» (los negocios que no ven Cobros) la nota lleva
   los 4 últimos del banco; en Cobros ya están abajo. */
export function pausaTraspaso(c: Ctx, conBanco = false): Bloque[] {
  const { E2, d } = c, p = c.trasp?.pausa;
  if (!p) return [];
  const banco = conBanco && p.banco ? ` (·· ${p.banco})` : "";
  const out: Bloque[] = [{ type: "note", tone: "warn", icon: "clock", t: p.suya
    ? E2(`Los envíos al banco del negocio están en pausa porque cambió de dueño. Salen cuando confirmes que la cuenta de cobro${banco} es tuya. Las ventas y las devoluciones siguen igual.`, `The business’s bank payouts are on hold because it changed owners. They go out once you confirm the payout account${banco} is yours. Sales and refunds continue as usual.`)
    : E2("Los envíos al banco del negocio están en pausa porque cambió de dueño. Salen cuando el dueño confirme la cuenta de cobro. Las ventas y las devoluciones siguen igual.", "The business’s bank payouts are on hold because it changed owners. They go out once the owner confirms the payout account. Sales and refunds continue as usual.") }];
  if (p.suya) out.push({ type: "acts", items: [{ l: E2("Confirmar que es mía", "Confirm it is mine"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => cuentaCobroConfirmar(d.id), p.otra ? E2("Cuenta confirmada.", "Account confirmed.") : E2("Cuenta confirmada. Los envíos al banco siguen.", "Account confirmed. Bank payouts continue.")) },
    ...(conBanco ? [{ l: E2("Cambiar banco", "Change bank"), v: "secondary", icon: "card", off: c.pending, onClick: () => c.run(() => cobrosStripe(d.id), undefined, (r) => { if (r?.url) { if (r.url.startsWith("/")) c.nav(r.url); else window.location.href = r.url; } }) }] : [])] });
  return out;
}
export function cobrosBloques(c: Ctx, x: (CobrosPanel & { drive?: import("@/lib/drive-panel").DriveSemana | null }) | undefined): Bloque[] {
  const { E2, d } = c;
  if (!x) return [{ type: "head", t: E2("Cobros", "Payouts") }, { type: "empty", icon: "card", t: E2("Sin acceso", "No access"), s: E2("Solo el dueño maneja los cobros.", "Only the owner manages payouts.") }];
  const st = x.cuenta.estado, done = st === "enabled" || st === "restricted";
  const ir = (url?: string) => { if (url) { if (url.startsWith("/")) c.nav(url); else window.location.href = url; } };
  const out: Bloque[] = [{ type: "head", eye: E2("COBROS CON TARJETA", "CARD PAYOUTS"),
    t: done ? E2("Tu cuenta de cobros", "Your payout account") : st === "pending" ? E2("Revisando tu cuenta", "Reviewing your account") : E2("Cobra con tarjeta en la app", "Take cards in the app"),
    s: E2("Solo hace falta para cobrar con tarjeta. Vender, agendar y cobrar en persona funciona sin esto.", "Only needed to take cards. Selling, booking and in-person payments work without it.") }];
  if (x.modo === "simulador") out.push({ type: "note", tone: "info", icon: "info", t: E2("Sandbox: los cobros van contra el simulador de To’Latino. Ninguna tarjeta real se cobra.", "Sandbox: payouts run against To’Latino’s simulator. No real card is charged.") });
  if (x.modo === "apagado" && !done) { out.push({ type: "note", tone: "warn", icon: "clock", t: E2("Los cobros con tarjeta todavía no están encendidos en To’Latino. Sigue vendiendo en el local.", "Card payouts are not on in To’Latino yet. Keep selling in person.") }); return out; }
  if (st === "restricted") out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`Stripe necesita un dato más${x.cuenta.pide.length ? ` (${x.cuenta.pide.length})` : ""}.`, `Stripe needs one more detail${x.cuenta.pide.length ? ` (${x.cuenta.pide.length})` : ""}.`), cta: E2("Completar en Stripe", "Complete in Stripe"), onCta: () => c.run(() => cobrosStripe(d.id), undefined, (r) => ir(r?.url)) });
  // Con el cambio de dueño como única causa, la nota es la suya (con su botón) y no la de una retención del equipo.
  const tr = c.trasp?.pausa, retenido = x.cuenta.pausado && !(tr && !tr.otra);
  if (done) out.push(...pausaTraspaso(c));
  if (retenido) out.push({ type: "note", tone: "danger", icon: "lock", t: `${E2("Pagos al banco retenidos por To’Latino", "Payouts held by To’Latino")}${x.cuenta.motivo ? `: ${x.cuenta.motivo}` : ""}. ${E2("Salen cuando se resuelva; no se pierde nada.", "They go out once resolved; nothing is lost.")}` });
  const pasos: [string, string][] = [
    [E2("Tus datos", "Your details"), E2("Nombre, fecha de nacimiento y dirección.", "Name, date of birth and address.")],
    [E2("Datos fiscales", "Tax details"), E2("Stripe te pide tu SSN, ITIN o EIN: lo exige la ley para pagarte. To’Latino no lo ve ni lo guarda.", "Stripe asks for your SSN, ITIN or EIN: the law requires it to pay you. To’Latino never sees or stores it.")],
    [E2("Tu banco", "Your bank"), E2("Número de ruta y de cuenta.", "Routing and account number.")],
    [E2("Verificación", "Verification"), E2("La hace Stripe, nuestro socio de pagos, en minutos.", "Done by Stripe, our payments partner, in minutes.")],
  ];
  out.push({ type: "rows", items: pasos.map(([te, se], i): Fila => { const ok = done; return { icon: ok ? "check" : "lock", ifg: ok ? "var(--tl-open-text)" : "rgba(11,14,18,.6)", ibg: "var(--tl-paper)", t: `${i + 1}. ${te}`, s: se, compact: true, chev: false }; }) });
  if (done) {
    out.push({ type: "kv", items: [
      { k: E2("BANCO", "BANK"), v: x.cuenta.banco ? `·· ${x.cuenta.banco}` : E2("En Stripe", "In Stripe") },
      { k: E2("CUÁNDO TE LLEGA", "WHEN IT ARRIVES"), v: E2("Cada martes · lo de lunes a domingo", "Every Tuesday · Monday to Sunday") },
      { k: E2("CARGO DE LA TARJETA", "CARD PROCESSING"), v: E2("Incluido en la comisión", "Included in the fee") },
      ...(tr && !tr.otra ? [] : [{ k: E2("RETENCIÓN", "HOLD"), v: x.cuenta.pausado ? E2("Retenidos por To’Latino", "Held by To’Latino") : E2("Ninguna", "None") }]),
    ] });
    out.push({ type: "acts", items: [
      { l: E2("Cambiar banco", "Change bank"), v: "secondary", icon: "card", off: c.pending, onClick: () => c.run(() => cobrosStripe(d.id), undefined, (r) => ir(r?.url)) },
      { l: E2("Encender la tarjeta en Pedidos", "Turn on cards in Orders"), v: "secondary", icon: "bag", onClick: () => c.go("mod", "pedidos") },
    ] });
    out.push({ type: "note", tone: "ink", icon: "dollar", t: E2(`Qué se cobra: en pedidos pagados con tarjeta, To’Latino se queda con el ${x.tasa / 100} % del subtotal; el envío y la propina te llegan completos. El cargo de la tarjeta sale de esa comisión. Con tarjeta, el cliente paga además un cargo de servicio que es de To’Latino: va dentro de lo cobrado y no es tuyo. En efectivo o en el local, nada.`, `What is charged: on orders paid by card, To’Latino keeps ${x.tasa / 100}% of the subtotal; delivery fee and tip reach you in full. Card processing comes out of that fee. By card, the customer also pays a service fee that is To’Latino’s: it is inside what was charged and is not yours. Cash or in person: nothing.`) });
    out.push({ type: "group", k: E2("ESTA SEMANA · LUNES A DOMINGO", "THIS WEEK · MONDAY TO SUNDAY") });
    out.push({ type: "kpis", cols: c.desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("COBRADO CON TARJETA", "TAKEN BY CARD"), v: money(x.semana.cobrado), s: `${x.semana.n} ${x.semana.n === 1 ? E2("pedido", "order") : E2("pedidos", "orders")}`, bg: "var(--tl-ink)", fg: "var(--tl-white)" },
      { k: E2("COMISIÓN", "FEE"), v: `−${money(x.semana.comision)}` },
      ...(x.semana.servicio ? [{ k: E2("CARGO DE SERVICIO DEL CLIENTE", "CUSTOMER SERVICE FEE"), v: `−${money(x.semana.servicio)}`, s: E2("de To’Latino, no es tuyo", "To’Latino’s, not yours") }] : []),
      { k: E2("DEVUELTO", "REFUNDED"), v: `−${money(x.semana.devuelto)}` },
      // 9dd-6 (BV) · Lo que DoorDash cobró por los viajes (costo + propina entera) sale de lo cobrado, menos lo que te devolvimos: el servidor lo cuenta.
      ...(x.semana.drive ? [{ k: E2("VIAJES DOORDASH", "DOORDASH TRIPS"), v: x.semana.drive > 0 ? `−${money(x.semana.drive)}` : `+${money(-x.semana.drive)}`, s: x.semana.driveDev > 0
        ? E2(`viaje y propina, menos lo devuelto; incluye ${money(x.semana.driveDev)} de tu parte de devoluciones a clientes que pagó To'Latino`, `trip and tip, minus returns; includes ${money(x.semana.driveDev)}, your share of customer refunds To'Latino paid`)
        : E2("viaje y propina, menos lo devuelto", "trip and tip, minus returns") }] : []),
      { k: E2("TE LLEGA", "YOU GET"), v: money(x.semana.neto), s: E2(`el ${fecha(c, x.semana.martes)}`, `on ${fecha(c, x.semana.martes)}`) },
    ] });
    // 9dd-6 · La línea propia de DoorDash de la semana (lo que el negocio cubrió de viajes y lo que le devolvimos). Sale del libro; el detalle por pedido está en cada pedido.
    if (x.drive) out.push({ type: "group", k: E2("ENTREGAS DOORDASH · ESTA SEMANA", "DOORDASH DELIVERIES · THIS WEEK") }, { type: "kv", items: [
      { k: E2("VIAJES", "TRIPS"), v: String(x.drive.n) },
      { k: E2("CUBRISTE", "YOU COVERED"), v: money(x.drive.cubierto) },
      { k: E2("TE DEVOLVIMOS", "WE RETURNED"), v: money(x.drive.devuelto) },
      ...(x.drive.propina ? [{ k: E2("PROPINA AL DASHER", "TIP TO THE DASHER"), v: money(x.drive.propina) }] : []),
      ...(x.drive.deuda > 0 ? [{ k: E2("PENDIENTE", "PENDING"), v: money(x.drive.deuda) }] : []),
    ] }, { type: "note", tone: "ink", icon: "truck", t: E2("Lo que DoorDash cobra por cada viaje sale de ese pedido, con la propina entera. El detalle de cada viaje está en su pedido.", "What DoorDash charges for each trip comes out of that order, with the full tip. The detail of each trip is on its order.") });
    const TG: Record<string, [string, string]> = { held: [E2("RETENIDO", "HELD"), "neutral"], captured: [E2("COBRADO", "CHARGED"), "signal"], released: [E2("LIBERADO", "RELEASED"), "neutral"], refunded: [E2("DEVUELTO", "REFUNDED"), "danger"], partially_refunded: [E2("DEVUELTO EN PARTE", "PARTLY REFUNDED"), "action"], failed: [E2("FALLÓ", "FAILED"), "danger"] };
    // Disputas (2r): el cliente reclamó el cobro con su banco. To'Latino responde con la evidencia del pedido.
    const enDisputa = x.cobros.filter((p) => p.disputa === "needs_response" || p.disputa === "under_review");
    if (enDisputa.length) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`${enDisputa.length === 1 ? `El pedido #${enDisputa[0]!.num} está` : `${enDisputa.length} pedidos están`} en disputa con el banco del cliente. To’Latino responde con la evidencia del pedido; no tienes que hacer nada. Te avisamos el resultado.`, `${enDisputa.length === 1 ? `Order #${enDisputa[0]!.num} is` : `${enDisputa.length} orders are`} disputed with the customer’s bank. To’Latino responds with the order evidence; you don’t need to do anything. We will tell you the result.`) });
    out.push(x.cobros.length ? { type: "rows", k: E2("ÚLTIMOS COBROS CON TARJETA", "LATEST CARD CHARGES"), items: x.cobros.map((p): Fila => ({
      key: p.num, icon: "card", t: `${E2("Pedido", "Order")} #${p.num} · ${p.quien}`, s: `${cuando(c, p.at)}${p.tarjeta ? ` · ${p.tarjeta}` : ""}${p.estado === "captured" || p.estado === "partially_refunded" ? ` · ${E2("comisión", "fee")} ${money(Math.round(p.comision * (p.monto - p.devuelto) / p.monto))}${p.servicio ? ` · ${E2("cargo de servicio del cliente (de To’Latino)", "customer service fee (To’Latino’s)")} ${money(Math.round(p.servicio * (p.monto - p.devuelto) / p.monto))}` : ""}` : ""}${p.devuelto ? ` · ${E2("devuelto", "refunded")} ${money(p.devuelto)}` : ""}`,
      r: money(p.monto), tag: p.disputa ? DSP(E2)[p.disputa]?.[0] ?? p.disputa : TG[p.estado]?.[0] ?? p.estado, tone: p.disputa ? DSP(E2)[p.disputa]?.[1] ?? "danger" : TG[p.estado]?.[1] ?? "neutral", chev: true, onClick: () => c.nav(`/panel/${d.id}/hoy?det=ped:${p.num}`) })) }
      : { type: "empty", icon: "card", t: E2("Todavía no hay cobros con tarjeta", "No card charges yet"), s: E2("Cuando alguien pague con tarjeta, lo ves aquí con su comisión.", "When someone pays by card, you see it here with its fee.") });
    out.push(...pagosEventosBloques(c, x.eventos));
  } else if (st === "pending") {
    out.push({ type: "note", tone: "info", icon: "clock", t: E2("Revisando… te avisamos cuando esté lista. Mientras, sigues vendiendo en el local.", "Reviewing… we will let you know when it is ready. Meanwhile you keep selling in person.") });
    out.push({ type: "acts", items: [
      { l: E2("Seguir en Stripe", "Continue in Stripe"), v: "primary", icon: "card", off: c.pending, onClick: () => c.run(() => cobrosConectar(d.id), undefined, (r) => ir(r?.url)) },
      { l: E2("Ver si ya está", "Check if it is ready"), v: "secondary", off: c.pending, onClick: () => c.run(() => cobrosActualizar(d.id), E2("Actualizado.", "Updated.")) },
    ] });
  } else {
    out.push({ type: "acts", items: [
      { l: E2("Conectar con Stripe", "Connect with Stripe"), v: "primary", icon: "card", off: c.pending, onClick: () => c.run(() => cobrosConectar(d.id), undefined, (r) => ir(r?.url)) },
      { l: E2("Ahora no", "Not now"), v: "secondary", onClick: () => c.go("hoy") },
    ] });
  }
  out.push(...(alcoholCobros(c).filter(Boolean) as Bloque[])); // 9al-7 · los pedidos con alcohol (AlcoholPanel.tsx)
  return out;
}
