"use client";
/* Cobros (Panel v2 · DASH-COBROS · det «stripe» y movimientos, dash2-pay.js): conectar la cuenta de cobro con Stripe
   (Tus datos · Datos fiscales · Tu banco · Verificación), revisando, la cuenta lista (banco, cuándo te llega, cargo de la
   tarjeta incluido en la comisión, retención), lo de esta semana y los últimos cobros con tarjeta. «Plan» llega con Pro. */
import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import { alcoholCobros } from "./AlcoholPanel";
import type { CobrosPanel } from "@/lib/cobros";
import { cobrosActualizar, cobrosBancoCodigo, cobrosConectar, cobrosStripe, cobrosTarjeta } from "./acciones-cobros";
import type { Ctx } from "./Panel";
import { cuentaCobroConfirmar } from "../(app)/cuenta/ajustes/negocio/acciones";
import { pagosEventosBloques } from "./EventosCambios";
import { pagosFogonBloques } from "./FogonCobros";

import { usd as money } from "@/lib/dinero-comun";
import { dosIdiomas } from "@/lib/dos-idiomas";
const MES = (es: unknown): string[] => { const E2 = (a: string, b: string) => dosIdiomas(es, a, b); return [E2("ene", "Jan"), E2("feb", "Feb"), E2("mar", "Mar"), E2("abr", "Apr"), E2("may", "May"), E2("jun", "Jun"), E2("jul", "Jul"), E2("ago", "Aug"), E2("sep", "Sep"), E2("oct", "Oct"), E2("nov", "Nov"), E2("dic", "Dec")]; };
const fecha = (c: Ctx, ymd: string) => { const d = new Date(`${ymd}T12:00:00Z`), m = MES(c.es)[d.getUTCMonth()]!; return c.es ? `mar ${d.getUTCDate()} ${m}` : `Tue ${m} ${d.getUTCDate()}`; };
const soloDia = (c: Ctx, ymd: string) => new Intl.DateTimeFormat(c.es ? "es-US" : "en-US", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${ymd}T12:00:00Z`)).replace(/\./g, "");
const cuando = (c: Ctx, iso: string) => new Intl.DateTimeFormat(c.es ? "es-US" : "en-US", { timeZone: "America/New_York", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(/\./g, "");

/* IV (POR-7) · Cada cobro con su nombre y su pantalla: Cobros es de todas las categorías, no solo de pedidos. Sin `det`, no abre nada (un plan, un boleto). */
const QUE: Record<string, { t: [string, string]; det?: string }> = {
  order: { t: ["Pedido", "Order"], det: "ped" }, market_order: { t: ["Pedido", "Order"], det: "merc" }, hold: { t: ["Apartado", "Hold"], det: "apt" }, appointment: { t: ["Cita", "Booking"], det: "cita" },
  quote: { t: ["Estimado", "Estimate"] }, party: { t: ["Fiesta", "Party"], det: "fiesta" }, private_event: { t: ["Evento privado", "Private event"], det: "evp" }, table: { t: ["Reserva", "Reservation"], det: "rsv" },
  night: { t: ["Reserva", "Reservation"], det: "noche" }, trip: { t: ["Viaje", "Trip"], det: "viaje" }, enrollment: { t: ["Inscripción", "Enrollment"], det: "insc" }, visit: { t: ["Visita", "Visit"], det: "vis" },
  tickets: { t: ["Boletos", "Tickets"] }, rental: { t: ["Renta", "Rental"], det: "renta" }, plan: { t: ["Plan", "Plan"] }, shipment: { t: ["Envío", "Shipment"] },
};
const queEs = (tipo: string) => QUE[tipo] ?? { t: ["Cobro", "Charge"] as [string, string] };
const tasaL = (t: { bp: number; fijo: number }) => `${t.bp / 100} %${t.fijo ? ` + ${money(t.fijo)}` : ""}`;

const numL = (p: { num: string }) => (/^\d/.test(p.num) ? `#${p.num}` : p.num); // «#1001» · «C-4801»
const DSP = (E2: (a: string, b: string) => string): Record<string, [string, string]> => ({ needs_response: [E2("EN DISPUTA", "DISPUTED"), "danger"], under_review: [E2("EN DISPUTA", "DISPUTED"), "danger"], won: [E2("GANADA", "WON"), "signal"], lost: [E2("PERDIDA", "LOST"), "danger"], accepted: [E2("DEVUELTO", "REFUNDED"), "danger"] });
/* 1147 · Abrir la cuenta en Stripe (cambiar banco o completar un dato): solo el dueño, con un código a su teléfono. Quien maneja Cobros lo ve apagado. La usan Cobros y, tras un cambio de dueño, «Tu plan». */
function cambioDeBanco(c: Ctx) {
  const { E2, d } = c;
  const ir = (url?: string) => { if (url) { if (url.startsWith("/")) c.nav(url); else window.location.href = url; } };
  const F = c.form("cobros:banco", { abierto: false, codigo: "", prueba: "" });
  const pedirCodigo = () => c.run(() => cobrosBancoCodigo(d.id), E2("Te mandamos un código.", "We sent you a code."), (r) => F.set({ abierto: true, codigo: "", prueba: r?.codigoPrueba ?? "" }));
  const abrirBanco = () => c.run(() => cobrosStripe(d.id, F.d.codigo), (r) => (r?.simulada ? E2("Código confirmado. En el sandbox no hay panel de Stripe que abrir.", "Code confirmed. There is no Stripe dashboard to open in the sandbox.") : undefined), (r) => { F.set({ abierto: false, codigo: "", prueba: "" }); ir(r?.url); });
  const conectar = () => c.run(() => cobrosConectar(d.id), undefined, (r) => ir(r?.url));
  const codigoBanco = () => {
    const out: Bloque[] = [];
    if (!F.d.abierto) return out;
    out.push({ type: "note", tone: "info", icon: "lock", t: E2("Te mandamos un código a tu teléfono. Escríbelo y abrimos tu cuenta en Stripe, donde cambias el banco.", "We sent a code to your phone. Type it and we open your Stripe account, where you change the bank.") });
    if (F.d.prueba) out.push({ type: "note", tone: "warn", icon: "info", t: E2(`Sandbox: el código es ${F.d.prueba} (en producción llega por SMS).`, `Sandbox: the code is ${F.d.prueba} (in production it arrives by text).`) });
    out.push({ type: "field", k: E2("CÓDIGO QUE TE MANDAMOS POR SMS", "CODE WE TEXTED YOU"), val: F.d.codigo, onChange: (v) => F.set({ codigo: v.replace(/\D/g, "").slice(0, 6) }), ph: "482913", im: "numeric", max: 6 });
    out.push({ type: "acts", items: [
      { l: E2("Seguir a Stripe", "Continue to Stripe"), v: "primary", icon: "card", off: c.pending || !/^\d{6}$/.test(F.d.codigo), onClick: abrirBanco },
      { l: E2("Mejor no", "Never mind"), v: "secondary", onClick: () => F.set({ abierto: false, codigo: "", prueba: "" }) },
    ] });
    return out;
  };
  return { F, pedirCodigo, conectar, codigoBanco };
}
/* CTA-2 · Cambió el dueño: los envíos al banco esperan a que el nuevo confirme la cuenta de cobro. En «Tu plan» (los negocios que no ven Cobros) la nota lleva
   los 4 últimos del banco; en Cobros ya están abajo. */
export function pausaTraspaso(c: Ctx, conBanco = false): Bloque[] {
  const { E2, d } = c, p = c.trasp?.pausa;
  if (!p) return [];
  const B = cambioDeBanco(c), banco = conBanco && p.banco ? ` (·· ${p.banco})` : "";
  const out: Bloque[] = [{ type: "note", tone: "warn", icon: "clock", t: p.suya
    ? E2(`Los envíos al banco del negocio están en pausa porque cambió de dueño. Salen cuando confirmes que la cuenta de cobro${banco} es tuya. Las ventas y las devoluciones siguen igual.`, `The business’s bank payouts are on hold because it changed owners. They go out once you confirm the payout account${banco} is yours. Sales and refunds continue as usual.`)
    : E2("Los envíos al banco del negocio están en pausa porque cambió de dueño. Salen cuando el dueño confirme la cuenta de cobro. Las ventas y las devoluciones siguen igual.", "The business’s bank payouts are on hold because it changed owners. They go out once the owner confirms the payout account. Sales and refunds continue as usual.") }];
  if (p.suya) out.push({ type: "acts", items: [{ l: E2("Confirmar que es mía", "Confirm it is mine"), v: "primary", icon: "check", off: c.pending, onClick: () => c.run(() => cuentaCobroConfirmar(d.id), p.otra ? E2("Cuenta confirmada.", "Account confirmed.") : E2("Cuenta confirmada. Los envíos al banco siguen.", "Account confirmed. Bank payouts continue.")) },
    ...(conBanco ? [{ l: E2("Cambiar banco", "Change bank"), v: "secondary", icon: "card", off: c.pending || B.F.d.abierto, onClick: p.banco ? B.pedirCodigo : B.conectar }] : [])] });
  if (p.suya && conBanco) out.push(...B.codigoBanco());
  return out;
}
export function cobrosBloques(c: Ctx, x: (CobrosPanel & { drive?: import("@/lib/drive-panel").DriveSemana | null }) | undefined): Bloque[] {
  const { E2, d } = c;
  if (!x) return [{ type: "head", t: E2("Cobros", "Payouts") }, { type: "empty", icon: "card", t: E2("Sin acceso", "No access"), s: E2("Solo el dueño maneja los cobros.", "Only the owner manages payouts.") }];
  const st = x.cuenta.estado, done = st === "enabled" || st === "restricted";
  const { F, pedirCodigo, conectar, codigoBanco: codigoBloques } = cambioDeBanco(c), codigoBanco = () => out.push(...codigoBloques());
  const dueno = x.cuenta.dueno === true;
  const out: Bloque[] = [{ type: "head", eye: E2("COBROS CON TARJETA", "CARD PAYOUTS"),
    t: done ? E2("Tu cuenta de cobros", "Your payout account") : st === "pending" ? E2("Revisando tu cuenta", "Reviewing your account") : E2("Cobra con tarjeta en la app", "Take cards in the app"),
    s: E2("Solo hace falta para cobrar con tarjeta. Vender, agendar y cobrar en persona funciona sin esto.", "Only needed to take cards. Selling, booking and in-person payments work without it.") }];
  const protegida = x.cuenta.protegida === true;
  const soloDueno: Bloque = { type: "note", tone: "info", icon: "lock", t: E2("Solo el dueño puede cambiar el banco, con un código que le llega a su teléfono.", "Only the owner can change the bank, with a code sent to their phone.") };
  if (x.modo === "simulador") out.push({ type: "note", tone: "info", icon: "info", t: E2("Sandbox: los cobros van contra el simulador de To’Latino. Ninguna tarjeta real se cobra.", "Sandbox: payouts run against To’Latino’s simulator. No real card is charged.") });
  if (x.modo === "apagado" && !done) { out.push({ type: "note", tone: "warn", icon: "clock", t: E2("Los cobros con tarjeta todavía no están encendidos en To’Latino. Sigue vendiendo en el local.", "Card payouts are not on in To’Latino yet. Keep selling in person.") }); return out; }
  if (st === "restricted") out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`Stripe necesita un dato más${x.cuenta.pide.length ? ` (${x.cuenta.pide.length})` : ""}.`, `Stripe needs one more detail${x.cuenta.pide.length ? ` (${x.cuenta.pide.length})` : ""}.`), ...(dueno ? { cta: E2("Completar en Stripe", "Complete in Stripe"), onCta: () => { if (!c.pending) (protegida ? pedirCodigo : conectar)(); } } : {}) });
  // Con el cambio de dueño como única causa, la nota es la suya (con su botón) y no la de una retención del equipo.
  const tr = c.trasp?.pausa, retenido = x.cuenta.pausado && !(tr && !tr.otra);
  if (done) out.push(...pausaTraspaso(c));
  if (retenido) out.push({ type: "note", tone: "danger", icon: "lock", t: `${E2("Pagos al banco retenidos por To’Latino", "Payouts held by To’Latino")}${x.cuenta.motivo ? `: ${x.cuenta.motivo === "En revisión tras el cambio de dueño" ? E2("En revisión tras el cambio de dueño", "Under review after the change of owner") : x.cuenta.motivo}` : ""}. ${E2("Salen cuando se resuelva; no se pierde nada.", "They go out once resolved; nothing is lost.")}` });
  // 24 dic (1144) · El negocio cambió de dueño: cada dueño conecta la suya. Lo cobrado antes le llega al anterior; aquí no se ve su cuenta.
  if (x.cuenta.anterior) out.push({ type: "note", tone: "info", icon: "info", t: E2("El negocio cambió de dueño. Conecta tu propia cuenta: hasta entonces el negocio sigue a la vista y no cobra con tarjeta. Lo que se cobró antes, boletos incluidos, le llega al dueño anterior; lo que se venda desde ahora es tuyo.", "The business changed owners. Connect your own account: until then the business stays visible and does not take cards. What was charged before, tickets included, goes to the previous owner; what sells from now on is yours.") });
  const pasos: [string, string][] = [
    [E2("Tus datos", "Your details"), E2("Nombre, fecha de nacimiento y dirección.", "Name, date of birth and address.")],
    [E2("Datos fiscales", "Tax details"), E2("Stripe te pide tu SSN, ITIN o EIN: lo exige la ley para pagarte. To’Latino no lo ve ni lo guarda.", "Stripe asks for your SSN, ITIN or EIN: the law requires it to pay you. To’Latino never sees or stores it.")],
    [E2("Tu banco", "Your bank"), E2("Número de ruta y de cuenta.", "Routing and account number.")],
    [E2("Verificación", "Verification"), E2("La hace Stripe, nuestro socio de pagos, en minutos.", "Done by Stripe, our payments partner, in minutes.")],
  ];
  out.push({ type: "rows", items: pasos.map(([te, se], i): Fila => { const ok = done; return { icon: ok ? "check" : "lock", ifg: ok ? "var(--tl-open-text)" : "rgba(11,14,18,.6)", ibg: "var(--tl-paper)", t: `${i + 1}. ${te}`, s: se, compact: true, chev: false }; }) });
  if (!dueno) out.push({ type: "note", tone: "info", icon: "lock", t: E2("La cuenta del banco la conecta y la cambia solo el dueño.", "Only the owner connects and changes the bank account.") });
  if (done) {
    out.push({ type: "kv", items: [
      { k: E2("BANCO", "BANK"), v: x.cuenta.banco ? `·· ${x.cuenta.banco}` : E2("En Stripe", "In Stripe") },
      { k: E2("CUÁNDO TE LLEGA", "WHEN IT ARRIVES"), v: E2("Cada martes · lo de lunes a domingo", "Every Tuesday · Monday to Sunday") },
      { k: E2("CARGO DE LA TARJETA", "CARD PROCESSING"), v: E2("Incluido en la comisión", "Included in the fee") },
      ...(tr && !tr.otra ? [] : [{ k: E2("RETENCIÓN", "HOLD"), v: x.cuenta.pausado ? E2("Retenidos por To’Latino", "Held by To’Latino") : E2("Ninguna", "None") }]),
    ] });
    out.push({ type: "acts", items: [
      { l: E2("Cambiar banco", "Change bank"), v: "secondary", icon: "card", off: c.pending || !dueno || !protegida || F.d.abierto, onClick: pedirCodigo },
      // Comida enciende la tarjeta en Pedidos, junto a su efectivo (COM-35: ya encendida, el botón no sale); mercados y tiendas, aquí mismo (abajo); los demás cobran sin interruptor.
      ...(d.cat === "NEG-FOOD" && d.mods.includes("pedidos") && !d.cobro.enPedidos ? [{ l: E2("Encender la tarjeta en Pedidos", "Turn on cards in Orders"), v: "secondary" as const, icon: "bag" as const, onClick: () => c.go("mod", "pedidos") }] : []),
    ] });
    if (!dueno) out.push(soloDueno);
    else codigoBanco();
    if (d.cobro.tarjeta !== null) { const on = d.cobro.tarjeta; out.push({ type: "rows", items: [{ icon: "card", chev: false, t: E2("Tarjeta en la app", "Card in the app"), tgOn: on, lock: !d.cobro.activa,
      s: on ? E2("Encendida: tus clientes pagan con tarjeta al pedir o apartar.", "On: your clients pay by card when they order or hold.") : E2("Apagada: tus clientes solo pagan en tu tienda y no hay envíos.", "Off: your clients only pay at your store and there is no shipping."),
      onTg: () => { if (!c.pending) c.run(() => cobrosTarjeta(d.id, !on), on ? E2("Tarjeta apagada.", "Cards turned off.") : E2("Tarjeta encendida.", "Cards turned on.")); } }] }); }
    // La comisión de cada cosa que este negocio cobra (fee_rules, la de hoy). Los pedidos explican además el cargo de servicio del cliente.
    const T = x.tasas ?? [], ped = T.find((t) => t.ped), otras = T.filter((t) => !t.ped);
    if (ped) out.push({ type: "note", tone: "ink", icon: "dollar", t: E2(`Qué se cobra: en pedidos pagados con tarjeta, To’Latino se queda con el ${ped.bp / 100} % del subtotal; el envío y la propina te llegan completos. El cargo de la tarjeta sale de esa comisión. Con tarjeta, el cliente paga además un cargo de servicio que es de To’Latino: va dentro de lo cobrado y no es tuyo. En efectivo o en el local, nada.`, `What is charged: on orders paid by card, To’Latino keeps ${ped.bp / 100}% of the subtotal; delivery fee and tip reach you in full. Card processing comes out of that fee. By card, the customer also pays a service fee that is To’Latino’s: it is inside what was charged and is not yours. Cash or in person: nothing.`) });
    if (otras.length) out.push({ type: "kv", items: otras.map((t) => ({ k: E2(...(t.que as [string, string])).toUpperCase(), v: t.porBoleto ? E2(`${tasaL(t)} por boleto`, `${tasaL(t).replace(" %", "%")} per ticket`) : E2(`${tasaL(t)} de lo cobrado en la app`, `${tasaL(t).replace(" %", "%")} of what is charged in the app`) })) },
      { type: "note", tone: "ink", icon: "dollar", t: E2("La comisión sale de lo que el cliente paga en la app y ya incluye el cargo de la tarjeta. Lo que te pagan en persona no paga comisión.", "The fee comes out of what the client pays in the app and already includes card processing. What you are paid in person has no fee.") });
    out.push({ type: "group", k: E2("ESTA SEMANA · LUNES A DOMINGO", "THIS WEEK · MONDAY TO SUNDAY") });
    if (!x.semana) out.push({ type: "note", tone: "info", icon: "lock", t: E2("Lo ve quien lleva los cobros.", "Whoever handles payouts can see it.") });
    else out.push({ type: "kpis", cols: c.desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("COBRADO CON TARJETA", "TAKEN BY CARD"), v: money(x.semana.cobrado), s: `${x.semana.n} ${x.semana.n === 1 ? E2("cobro", "charge") : E2("cobros", "charges")}`, bg: "var(--tl-ink)", fg: "var(--tl-white)" },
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
    if (enDisputa.length) out.push({ type: "note", tone: "warn", icon: "warning", t: E2(`${enDisputa.length === 1 ? `El cobro ${numL(enDisputa[0]!)} está` : `${enDisputa.length} cobros están`} en disputa con el banco del cliente. To’Latino responde con la evidencia; no tienes que hacer nada. Te avisamos el resultado.`, `${enDisputa.length === 1 ? `Charge ${numL(enDisputa[0]!)} is` : `${enDisputa.length} charges are`} disputed with the customer’s bank. To’Latino responds with the evidence; you don’t need to do anything. We will tell you the result.`) });
    // Lo del Fogón va antes: con ventas suyas y ningún otro cobro, «Todavía no hay cobros» no se dice.
    const fog = pagosFogonBloques(c, x.fogon); out.push(...fog);
    if (x.cobros.length || !fog.length) out.push(x.cobros.length ? { type: "rows", k: E2("ÚLTIMOS COBROS CON TARJETA", "LATEST CARD CHARGES"), items: x.cobros.map((p, i): Fila => p.tapada ? { key: `r${i}`, icon: "lock", t: E2("Cobro reservado", "Private charge"), s: `${soloDia(c, p.at)} · ${E2("solo lo ve el negocio", "only the business sees it")}`, tag: TG[p.estado]?.[0] ?? p.estado, tone: TG[p.estado]?.[1] ?? "neutral" } : ({
      key: p.num, icon: "card", t: `${E2(...queEs(p.tipo).t)} ${numL(p)} · ${p.quien}`, s: p.silla && !p.silla.mia ? `${cuando(c, p.at)} · ${E2(`el depósito es de ${p.silla.nombre}, que renta la silla`, `the deposit belongs to ${p.silla.nombre}, who rents the chair`)}${p.devuelto ? ` · ${E2("devuelto", "refunded")} ${money(p.devuelto)}` : ""}`
        : `${cuando(c, p.at)}${p.silla ? ` · ${E2("tu depósito: va a tu cuenta de cobro", "your deposit: it goes to your payout account")}` : ""}${p.tarjeta ? ` · ${p.tarjeta}` : ""}${p.estado === "captured" || p.estado === "partially_refunded" ? ` · ${E2("comisión", "fee")} ${money(p.comision) /* COM-27 · ya sin lo devuelto (lib/cobros.ts), la misma cuenta que la semana */}${p.servicio ? ` · ${E2("cargo de servicio del cliente (de To’Latino)", "customer service fee (To’Latino’s)")} ${money(p.servicio)}` : ""}` : ""}${p.devuelto ? ` · ${E2("devuelto", "refunded")} ${money(p.devuelto)}` : ""}`,
      r: money(p.monto), tag: p.disputa ? DSP(E2)[p.disputa]?.[0] ?? p.disputa : TG[p.estado]?.[0] ?? p.estado, tone: p.disputa ? DSP(E2)[p.disputa]?.[1] ?? "danger" : TG[p.estado]?.[1] ?? "neutral", chev: !!queEs(p.tipo).det, ...(queEs(p.tipo).det ? { onClick: () => c.nav(`/panel/${d.id}/hoy?det=${queEs(p.tipo).det}:${p.num}`) } : {}) })) }
      : { type: "empty", icon: "card", t: E2("Todavía no hay cobros con tarjeta", "No card charges yet"), s: E2("Cuando alguien pague con tarjeta, lo ves aquí con su comisión.", "When someone pays by card, you see it here with its fee.") });
    out.push(...pagosEventosBloques(c, x.eventos));
  } else if (st === "pending") {
    out.push({ type: "note", tone: "info", icon: "clock", t: E2("Revisando… te avisamos cuando esté lista. Mientras, sigues vendiendo en el local.", "Reviewing… we will let you know when it is ready. Meanwhile you keep selling in person.") });
    out.push({ type: "acts", items: [
      ...(dueno ? [{ l: E2("Seguir en Stripe", "Continue in Stripe"), v: "primary" as const, icon: "card", off: c.pending || (protegida && (!dueno || F.d.abierto)), onClick: protegida ? pedirCodigo : conectar }] : []),
      { l: E2("Ver si ya está", "Check if it is ready"), v: "secondary", off: c.pending, onClick: () => c.run(() => cobrosActualizar(d.id), E2("Actualizado.", "Updated.")) },
    ] });
    if (protegida && !dueno) out.push(soloDueno); else if (protegida) codigoBanco();
  } else {
    out.push({ type: "acts", items: [
      ...(dueno ? [{ l: E2("Conectar con Stripe", "Connect with Stripe"), v: "primary" as const, icon: "card", off: c.pending, onClick: conectar }] : []),
      { l: E2("Ahora no", "Not now"), v: "secondary", onClick: () => c.go("hoy") },
    ] });
  }
  out.push(...(alcoholCobros(c).filter(Boolean) as Bloque[])); // 9al-7 · los pedidos con alcohol (AlcoholPanel.tsx)
  return out;
}
