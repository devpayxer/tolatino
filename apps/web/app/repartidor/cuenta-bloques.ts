import type { PanelBloqueT as Bloque, PanelFila as Fila } from "@tolatino/ui";
import type { Movimiento, Saldo } from "@/lib/repartidor-dinero";
import type { Ganancias, PerfilRep, VistaCobro, ViajeG } from "@/lib/repartidor-ganancias";
import type { MisPapeles } from "@/lib/repartidor-papeles";
import type { Terminos } from "@/lib/repartidor-terminos";
import type { MiCalificacion } from "@/lib/repartidor-tramo";
import type { MiRep } from "@/lib/repartidor";
import { usd as money } from "@/lib/dinero-comun";

/* 9w-8 · Las pantallas de Ganancias y Cuenta de la app del Repartidor (R-001 «3a Ganancias · 3b Cuenta · 3c Unirme con un código»), como bloques del sistema
   (PanelBloques): funciones puras de lo que el servidor dio y de los toques de la persona. NINGUNA cifra se calcula aquí: el saldo, lo disponible, lo de hoy
   y de la semana, el total de los 7 días, el alto de cada barra, el cargo de «Cobrar ahora» y lo que sale de su saldo vienen hechos del servidor (el libro,
   lib/repartidor-ganancias.ts); la pantalla solo los formatea y los ordena (guardián gananciasSoloDelLibro). Una pieza del diseño que el sistema no tiene no
   se inventa: queda en LAUNCH → 9w-10. */
type Tr = (a: string, b: string) => string;
type Fn = () => void;
const sgn = (c: number) => (c > 0 ? `+${money(c)}` : money(c));
const fecha = (iso: string, es: boolean, tz: string, conAnio = false) => new Date(iso).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "short", ...(conAnio ? { year: "numeric" } : {}), timeZone: tz }).replace(/\./g, "");
const fechaDia = (dia: string, es: boolean) => new Date(`${dia}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(/\./g, "");
const letra = (dia: string, es: boolean) => new Date(`${dia}T12:00:00Z`).toLocaleDateString(es ? "es-US" : "en-US", { weekday: "narrow", timeZone: "UTC" }).toUpperCase();
const PERIODO = (E2: Tr): Record<string, string> => ({ weekly: E2("se paga cada semana", "paid every week"), biweekly: E2("se paga cada dos semanas", "paid every two weeks"), monthly: E2("se paga cada mes", "paid every month") });
const VEH = (E2: Tr): Record<string, string> => ({ pie: E2("A pie", "On foot"), bici: E2("Bici", "Bike"), moto: E2("Moto", "Motorbike"), auto: E2("Auto", "Car"), camioneta: E2("Camioneta", "Van") });
/* Lo que el negocio propone, dicho en una línea: el turno, lo que paga por entrega y cada cuánto. */
export const textoTerminos = (E2: Tr, t: Terminos) => `${t.turno ? `${E2("Turno", "Shift")}: ${t.turno} · ` : ""}${money(t.pagoCents)} ${E2("por entrega", "per delivery")} · ${PERIODO(E2)[t.periodo] ?? ""}`;

const MOV = (E2: Tr): Record<string, string> => ({
  delivery_pay: E2("Entrega", "Delivery"), tip: E2("Propina", "Tip"), return_pay: E2("Vuelta de un envío", "Return trip"), cancel_pay: E2("Cancelación con el pedido en camino", "Cancellation with the order on the way"),
  adjustment: E2("Ajuste de To'Latino", "To'Latino adjustment"), clawback: E2("Reclamo", "Claim"), payout: E2("Pago a tu banco", "Payout to your bank"),
  cashout_fee: E2("Cargo de cobrar ahora", "Cash out now fee"), cashout_fee_back: E2("Cargo de cobrar ahora, devuelto", "Cash out now fee, returned"), payout_failed: E2("Pago devuelto a tu saldo", "Payout returned to your balance") });
export const filaMov = (E2: Tr, es: boolean, m: Movimiento, tz: string): Fila => ({ key: m.id, icon: m.monto > 0 ? "dollar" : "wallet", t: MOV(E2)[m.clase] ?? m.clase, s: fecha(m.at, es, tz), r: sgn(m.monto), chev: false });

const filaViaje = (E2: Tr, es: boolean, v: ViajeG, tz: string): Fila => {
  const prop = `${v.propinaCents > 0 ? ` · ${E2("propina", "tip")} ${money(v.propinaCents)}` : ""}${v.reclamoCents > 0 ? ` · ${E2("reclamo", "claim")} -${money(v.reclamoCents)}` : ""}`;
  return { key: v.id, icon: v.estado === "returned" ? "truck" : "check", t: `#${v.numero}`,
    s: `${fecha(v.cuando, es, tz)} · ${v.estado === "returned" ? E2("Devuelto", "Returned") : E2("Entregado", "Delivered")} · ${v.fuente === "negocio" ? (v.negocio ?? E2("Tu negocio", "Your business")) : "To'Latino"}${prop}`,
    r: v.fuente === "negocio" ? undefined : v.pagoCents != null ? money(v.pagoCents) : E2("Por confirmar", "To confirm"),
    tag: v.fuente === "negocio" ? E2("TE PAGA EL NEGOCIO", "YOUR BUSINESS PAYS") : undefined, tone: "neutral", chev: false };
};

/* ════════ Ganancias (3a) ════════ */
export function bloquesGanancias(a: { tz: string; E2: Tr; es: boolean; g: Ganancias; cobro: VistaCobro | null; pend: boolean; cobrar: Fn; verMovs: Fn; verViajes: Fn; irCobros: Fn }): Bloque[] {
  const { E2, es, g, cobro } = a, B: Bloque[] = [], s = g.saldo;
  B.push({ type: "head", t: E2("Ganancias", "Earnings"), s: g.conLibro ? E2("Lo que ganas con To'Latino y lo de tu negocio.", "What you earn with To'Latino and with your business.") : E2("Tu negocio te paga directo; aquí queda el registro.", "Your business pays you directly; this is the record.") });
  if (g.fallido) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(`Tu pago de ${money(g.fallido.monto)} no llegó a tu banco. El dinero volvió a tu saldo. Revisa tu cuenta de pagos.`, `Your ${money(g.fallido.monto)} payout did not reach your bank. The money is back in your balance. Check your payout account.`), cta: E2("Revisar", "Check"), onCta: a.irCobros });
  if (g.conLibro && s) {
    B.push({ type: "kpis", cols: "repeat(2,minmax(0,1fr))", items: [
      { k: E2("SALDO", "BALANCE"), v: money(s.saldo), bg: "var(--tl-ink)", fg: "var(--tl-white)", s: E2("lo que To'Latino te debe", "what To'Latino owes you") },
      { k: E2("DISPONIBLE", "AVAILABLE"), v: money(s.disponible), s: s.retenido > 0 ? E2(`${money(s.retenido)} en espera`, `${money(s.retenido)} on hold`) : E2("lo que puedes cobrar", "what you can cash out") }] });
    if (g.enCamino.length) B.push({ type: "rows", k: E2("EN CAMINO A TU BANCO", "ON ITS WAY TO YOUR BANK"), items: g.enCamino.map((p): Fila => ({ key: p.id, icon: "clock",
      t: p.clase === "instant" ? E2("Cobrar ahora", "Cash out now") : E2("Pago del lunes", "Monday payout"), s: `${fecha(p.desde, es, a.tz)}${p.banco ? ` · ${E2("banco", "bank")} ${p.banco}` : ""}${p.cargo > 0 ? ` · ${E2("cargo", "fee")} ${money(p.cargo)}` : ""}`,
      r: money(p.monto), tag: p.estado === "in_transit" ? E2("EN CAMINO", "ON THE WAY") : E2("POR SALIR", "ABOUT TO LEAVE"), tone: "action", chev: false })) });
    // «Cobrar ahora»: lo dice la base (vistaCobrarAhora: la misma regla que al pedirlo). Apagado en su ciudad: no se ofrece.
    if (cobro && !(!cobro.ok && cobro.razon === "apagado")) {
      if (cobro.ok) B.push({ type: "acts", items: [{ l: E2("Cobrar ahora", "Cash out now"), v: "primary", icon: "dollar", off: a.pend, onClick: a.cobrar }] });
      else if (cobro.razon === "sin_cuenta") B.push({ type: "note", tone: "info", icon: "wallet", t: E2(cobro.msg.es, cobro.msg.en), cta: E2("Conectar", "Connect"), onCta: a.irCobros });
      else if (cobro.razon === "sin_instante") B.push({ type: "note", tone: "info", icon: "card", t: E2(cobro.msg.es, cobro.msg.en), cta: E2("Ir a Cobros", "Go to Payouts"), onCta: a.irCobros });
      else if (cobro.razon !== "sin_saldo") B.push({ type: "note", tone: "warn", icon: "clock", t: cobro.razon === "minimo" && cobro.minimoCents != null ? E2(`Para cobrar ahora hace falta tener disponible al menos ${money(cobro.minimoCents)}.`, `To cash out now you need at least ${money(cobro.minimoCents)} available.`) : E2(cobro.msg.es, cobro.msg.en) });
    }
    B.push({ type: "note", tone: "ink", icon: "calendar", t: E2("Cada lunes te mandamos lo disponible de la semana pasada a tu banco, sin cargo. «Cobrar ahora» lo adelanta y tiene un cargo que ves antes de confirmar.", "Every Monday we send what was available last week to your bank, free. «Cash out now» moves it up and has a fee you see before confirming.") });
    B.push({ type: "kpis", cols: "repeat(2,minmax(0,1fr))", items: [
      { k: E2("HOY", "TODAY"), v: money(g.hoy.total), s: `${g.hoy.viajes} ${g.hoy.viajes === 1 ? E2("viaje", "trip") : E2("viajes", "trips")} · ${E2("propinas", "tips")} ${money(g.hoy.propinas)}` },
      { k: E2("ESTA SEMANA", "THIS WEEK"), v: money(g.semana.total), s: `${g.semana.viajes} ${g.semana.viajes === 1 ? E2("viaje", "trip") : E2("viajes", "trips")} · ${E2("propinas", "tips")} ${money(g.semana.propinas)}` }] });
    B.push({ type: "chart", k: E2("ÚLTIMOS 7 DÍAS", "LAST 7 DAYS"), v: money(g.totalDias), bars: g.dias.map((d) => ({ h: `${d.pct}%`, on: d.hoy, l: letra(d.dia, es) })), s: E2("Viajes y propinas por día. La semana va de lunes a domingo.", "Trips and tips by day. The week runs Monday to Sunday.") });
  } else {
    // Solo del negocio: no hay libro. Se cuentan sus entregas y propinas; el negocio le paga lo acordado, fuera de la app.
    // 9w-12f · Con lo acordado vigente, lo que vale lo dice el SERVIDOR (lo acordado al momento de cada entrega, driver_terms): aquí solo se formatea. Sin acuerdo,
    // solo se cuentan las entregas. En los dos casos es lo acordado, no un pago hecho: el negocio paga fuera de To'Latino.
    const f = g.entregasFijo, ent = (n: number) => `${n} ${n === 1 ? E2("entrega", "delivery") : E2("entregas", "deliveries")}`;
    const sin = (n: number) => (n > 0 ? ` · ${n} ${E2("sin acordado", "with no agreement")}` : "");
    if (f.conAcuerdo) B.push({ type: "kpis", cols: "repeat(2,minmax(0,1fr))", items: [
      { k: E2("ACORDADO HOY", "AGREED TODAY"), v: money(f.acordadoHoy), bg: "var(--tl-ink)", fg: "var(--tl-white)", s: `${ent(f.hoy)} · ${E2("propinas", "tips")} ${money(f.propinasHoy)}${sin(f.sinAcuerdoHoy)}` },
      { k: E2("ACORDADO ESTA SEMANA", "AGREED THIS WEEK"), v: money(f.acordadoSemana), s: `${ent(f.semana)} · ${E2("propinas", "tips")} ${money(f.propinasSemana)}${sin(f.sinAcuerdoSemana)}` }] });
    else B.push({ type: "kpis", cols: "repeat(2,minmax(0,1fr))", items: [
      { k: E2("ENTREGAS HOY", "DELIVERIES TODAY"), v: String(f.hoy), bg: "var(--tl-ink)", fg: "var(--tl-white)", s: `${E2("propinas", "tips")} ${money(f.propinasHoy)}` },
      { k: E2("ESTA SEMANA", "THIS WEEK"), v: String(f.semana), s: `${E2("propinas", "tips")} ${money(f.propinasSemana)}` }] });
    if (f.conAcuerdo) B.push({ type: "note", tone: "ink", icon: "info", t: E2("Lo acordado lo paga tu negocio, fuera de To'Latino. Aquí ves lo que corresponde según lo que aceptaste, no un pago hecho.", "Your business pays what you agreed outside To'Latino. Here you see what corresponds to what you accepted, not a payment made.") });
  }
  // Por dónde llega: To'Latino (va a tu saldo) y cada negocio donde eres fijo (te paga directo).
  const por: Fila[] = [];
  if (g.conLibro) por.push({ key: "tl", icon: "wallet", t: "To'Latino", s: `${g.semana.viajes} ${g.semana.viajes === 1 ? E2("viaje", "trip") : E2("viajes", "trips")} ${E2("esta semana", "this week")} · ${E2("propinas", "tips")} ${money(g.semana.propinas)}`, r: money(g.semana.total), tag: E2("A TU SALDO", "TO YOUR BALANCE"), tone: "signal", chev: false });
  for (const n of g.negocios) por.push({ key: n.id, icon: "store", t: n.nombre,
    s: `${n.entregas} ${n.entregas === 1 ? E2("entrega", "delivery") : E2("entregas", "deliveries")} ${E2("esta semana", "this week")} · ${E2("propinas", "tips")} ${money(n.propinas)} · ${n.acordadoCents != null ? `${E2("acordado", "agreed")} ${money(n.acordadoCents)} ${E2("por entrega", "per delivery")}${n.periodo ? ` · ${PERIODO(E2)[n.periodo]}` : ""} · ${E2("esta semana", "this week")} ${money(n.acordadoSemanaCents)}${n.sinAcuerdoSemana > 0 ? ` (${n.sinAcuerdoSemana} ${E2("sin acordado", "with no agreement")})` : ""}` : E2("lo acordado con tu negocio", "what you agreed with your business")}`,
    tag: E2("TE PAGA EL NEGOCIO", "YOUR BUSINESS PAYS"), tone: "neutral", chev: false });
  if (por.length) B.push({ type: "rows", k: E2("POR NEGOCIO", "BY BUSINESS"), items: por });
  // QA5 · «Viajes» son los tramos (Envío y Mandao): un repartidor FIJO que ya entregó pedidos de su negocio no tiene ninguno, y «Todavía no hay viajes» junto a «2 entregas esta semana» se contradecía.
  const soloNegocio = !g.conLibro && g.negocios.some((n) => n.entregas > 0);
  if (!(soloNegocio && !g.viajes.length)) B.push(g.viajes.length ? { type: "rows", k: `${E2("VIAJES", "TRIPS")} · ${g.viajesTotal}`, ...(g.viajesTotal > g.viajes.length ? { link: E2("Ver todos", "See all"), onLink: a.verViajes } : {}), items: g.viajes.map((v) => filaViaje(E2, es, v, a.tz)) }
    : { type: "empty", icon: "truck", t: E2("Todavía no hay viajes", "No trips yet"), s: E2("Aquí ves cada viaje que llevas y lo que ganaste por él.", "Here you see each trip you carry and what you earned for it.") });
  if (g.conLibro) B.push(g.movs.filas.length ? { type: "rows", k: E2("MOVIMIENTOS", "ACTIVITY"), link: E2("Ver todos", "See all"), onLink: a.verMovs, items: g.movs.filas.map((m) => filaMov(E2, es, m, a.tz)) }
    : { type: "empty", icon: "wallet", t: E2("Sin movimientos todavía", "No activity yet"), s: E2("Cada entrega, propina y pago aparece aquí y nunca se borra.", "Every delivery, tip and payout shows here and is never deleted.") });
  return B;
}

/* ════════ Cobrar ahora ════════ */
export function bloquesCobrar(a: { E2: Tr; cobro: VistaCobro; pend: boolean; confirmar: Fn; volver: Fn; irCobros: Fn }): Bloque[] {
  const { E2, cobro } = a, B: Bloque[] = [];
  B.push({ type: "head", eye: E2("COBRAR AHORA", "CASH OUT NOW"), t: E2("Cobrar ahora", "Cash out now"), s: E2("Lo disponible, a tu cuenta en minutos.", "What is available, to your account in minutes."), onBack: a.volver });
  if (!cobro.ok) {
    B.push({ type: "note", tone: "warn", icon: "warning", t: cobro.razon === "minimo" && cobro.minimoCents != null ? E2(`Para cobrar ahora hace falta tener disponible al menos ${money(cobro.minimoCents)}.`, `To cash out now you need at least ${money(cobro.minimoCents)} available.`) : E2(cobro.msg.es, cobro.msg.en) });
    B.push({ type: "acts", items: [...(cobro.razon === "sin_cuenta" || cobro.razon === "sin_instante" ? [{ l: E2("Ir a Cobros", "Go to Payouts"), v: "primary", onClick: a.irCobros }] : []), { l: E2("Volver", "Back"), v: "secondary", onClick: a.volver }] });
    return B;
  }
  B.push({ type: "kpis", cols: "repeat(2,minmax(0,1fr))", items: [{ k: E2("RECIBES", "YOU GET"), v: money(cobro.monto), bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: E2("CARGO", "FEE"), v: money(cobro.cargo) }] });
  B.push({ type: "kv", items: [{ k: E2("SALE DE TU SALDO", "COMES OUT OF YOUR BALANCE"), v: money(cobro.total) }, { k: E2("A", "TO"), v: cobro.banco ? `${E2("Cuenta", "Account")} •••• ${cobro.banco}` : E2("Tu cuenta de pagos", "Your payout account") }, { k: E2("LLEGA", "ARRIVES"), v: E2("En minutos", "In minutes") }] });
  B.push({ type: "acts", items: [{ l: a.pend ? E2("Cobrando…", "Cashing out…") : E2(`Cobrar ${money(cobro.monto)} ahora`, `Cash out ${money(cobro.monto)} now`), v: "primary", icon: "dollar", off: a.pend, onClick: a.confirmar }, { l: E2("Mejor espero al lunes", "I'll wait for Monday"), v: "secondary", off: a.pend, onClick: a.volver }] });
  B.push({ type: "note", tone: "ink", icon: "info", t: E2("El pago del lunes no tiene cargo. Si tocas dos veces, es el mismo cobro: nunca se hace dos veces.", "Monday's payout has no fee. If you tap twice it is the same cash out: it never happens twice.") });
  return B;
}

/* ════════ Viajes (todos los de 90 días, con «Ver más»; 9w-12j4) ════════ */
export function bloquesViajes(a: { tz: string; E2: Tr; es: boolean; filas: ViajeG[]; total: number | null; hayMas: boolean; pend: boolean; verMas: Fn; volver: Fn }): Bloque[] {
  const { E2, es } = a, B: Bloque[] = [];
  B.push({ type: "head", t: E2("Viajes", "Trips"), s: E2(`Cada viaje que llevaste en los últimos 90 días${a.total != null ? ` (${a.total})` : ""} y lo que ganaste por él.`, `Every trip you carried in the last 90 days${a.total != null ? ` (${a.total})` : ""} and what you earned for it.`), onBack: a.volver });
  B.push(a.filas.length ? { type: "rows", items: a.filas.map((v) => filaViaje(E2, es, v, a.tz)) } : { type: "empty", icon: "truck", t: E2("Todavía no hay viajes", "No trips yet"), s: E2("Aquí ves cada viaje que llevas y lo que ganaste por él.", "Here you see each trip you carry and what you earned for it.") });
  if (a.hayMas) B.push({ type: "acts", items: [{ l: a.pend ? E2("Cargando…", "Loading…") : E2("Ver más", "See more"), v: "secondary", off: a.pend, onClick: a.verMas }] });
  return B;
}

/* ════════ Movimientos (todos, con «Ver más») ════════ */
export function bloquesMovimientos(a: { tz: string; E2: Tr; es: boolean; filas: Movimiento[]; hayMas: boolean; pend: boolean; verMas: Fn; volver: Fn }): Bloque[] {
  const { E2, es } = a, B: Bloque[] = [];
  B.push({ type: "head", t: E2("Movimientos", "Activity"), s: E2("Cada entrega, propina y pago. Nunca se borran: un error se corrige con otro movimiento.", "Every delivery, tip and payout. They are never deleted: a mistake is fixed with another entry."), onBack: a.volver });
  B.push(a.filas.length ? { type: "rows", items: a.filas.map((m) => filaMov(E2, es, m, a.tz)) } : { type: "empty", icon: "wallet", t: E2("Sin movimientos todavía", "No activity yet"), s: E2("Cada entrega, propina y pago aparece aquí.", "Every delivery, tip and payout shows here.") });
  if (a.hayMas) B.push({ type: "acts", items: [{ l: a.pend ? E2("Cargando…", "Loading…") : E2("Ver más", "See more"), v: "secondary", off: a.pend, onClick: a.verMas }] });
  return B;
}

/* ════════ Cuenta (3b) ════════ */
export type CuentaDatos = { nombre: string; tel: string; equipos: MiRep[]; terminos: Terminos[]; perfil: PerfilRep | null; papeles: MisPapeles | null; pagos: Saldo | null; calif?: MiCalificacion | null; altaOn?: boolean };
const ESTADO_INDEP = (E2: Tr): Record<string, [string, string]> => ({ applying: [E2("EN TRÁMITE", "IN PROGRESS"), "neutral"], review: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"], active: [E2("ACTIVO", "ACTIVE"), "signal"], paused: [E2("EN PAUSA", "PAUSED"), "action"], suspended: [E2("SUSPENDIDO", "SUSPENDED"), "danger"], ended: [E2("TERMINADO", "ENDED"), "neutral"] });
const propuestas = (t: Terminos[]) => t.filter((x) => x.estado === "propuesta");
const nombreNegocio = (eq: MiRep[], id: string, E2: Tr) => eq.find((e) => e.negocio.id === id)?.negocio.nombre ?? E2("Tu negocio", "Your business");

export function bloquesCuenta(a: { E2: Tr; es: boolean; d: CuentaDatos; verTrabajo: Fn; verDocs: Fn; verCobros: Fn }): Bloque[] {
  const { E2, d } = a, B: Bloque[] = [];
  const np = propuestas(d.terminos).length, lugares = d.equipos.length + (d.perfil && d.perfil.estado !== "none" ? 1 : 0);
  const filas: Fila[] = [{ key: "trabajo", icon: "store", t: E2("Dónde trabajo", "Where I work"), s: lugares ? E2(`${lugares} ${lugares === 1 ? "lugar" : "lugares"}`, `${lugares} ${lugares === 1 ? "place" : "places"}`) : E2("Todavía no trabajas en ningún lugar", "You don't work anywhere yet"),
    tag: np ? E2(`${np} ${np === 1 ? "PROPUESTA" : "PROPUESTAS"}`, `${np} ${np === 1 ? "OFFER" : "OFFERS"}`) : undefined, tone: "action", chev: true, onClick: a.verTrabajo }];
  const indep = d.perfil != null && d.perfil.estado !== "none";   // sin alta de independiente (un fijo con perfil) no hay documentos ni cobros
  if (indep && d.papeles) {
    const mal = d.papeles.falta != null || d.papeles.documentos.some((x) => x.estado === "rejected" || x.estado === "expired");
    filas.push({ key: "docs", icon: "folder", t: E2("Documentos", "Documents"), s: d.papeles.falta ? E2(d.papeles.falta.es, d.papeles.falta.en) : E2("Licencia, seguro y registro del vehículo", "License, insurance and vehicle registration"),
      tag: mal ? E2("REVISAR", "CHECK") : d.papeles.estado === "active" ? E2("AL DÍA", "UP TO DATE") : undefined, tone: mal ? "action" : "signal", chev: true, onClick: a.verDocs });
  }
  // QA5 · Quien empezó el alta (guardó su vehículo) pero aún no sube el primer papel sigue en «none» (la base lo pasa a «applying» con el primero): sin esta fila no
  // había cómo volver a «Tu alta» desde Cuenta, y Inicio le dice «termina tu alta en Cuenta».
  if (!indep && d.altaOn && d.perfil != null && d.perfil.estado === "none" && d.equipos.length === 0) filas.push({ key: "docs", icon: "folder", t: E2("Termina tu alta", "Finish your sign-up"), s: E2("Tus papeles y tu cuenta de pagos para repartir como independiente.", "Your documents and payout account to deliver as an independent."),
    tag: E2("FALTA", "MISSING"), tone: "action", chev: true, onClick: a.verDocs });
  if (indep) filas.push({ key: "cobros", icon: "wallet", t: E2("Cobros", "Payouts"), s: d.pagos?.cuenta?.estado === "enabled" ? E2(`Cuenta conectada${d.pagos.cuenta.banco ? ` · banco ${d.pagos.cuenta.banco}` : ""}`, `Account connected${d.pagos.cuenta.banco ? ` · bank ${d.pagos.cuenta.banco}` : ""}`) : E2("Conecta tu cuenta de pagos para cobrar", "Connect your payout account to get paid"),
    tag: d.pagos?.revision ? E2("EN REVISIÓN", "UNDER REVIEW") : d.pagos?.cuenta?.pausada ? E2("EN PAUSA", "PAUSED") : d.pagos?.cuenta?.estado === "enabled" ? E2("LISTA", "READY") : E2("FALTA", "MISSING"), tone: d.pagos?.cuenta?.estado === "enabled" && !d.pagos.cuenta.pausada && !d.pagos.revision ? "signal" : "action", chev: true, onClick: a.verCobros });
  B.push({ type: "rows", k: E2("TU CUENTA", "YOUR ACCOUNT"), items: filas });
  // 9w-12m2 (A-2) · Su calificación del Mandao, del servidor: cuántas hay de cada estrella y el promedio (solo desde 5). NUNCA un número de Mandao, una fecha, la nota ni quién calificó.
  const c = d.calif;
  if (c) {
    B.push({ type: "kpis", cols: "minmax(0,1fr)", items: [
      { k: E2("TU CALIFICACIÓN", "YOUR RATING"), v: c.promedio != null ? `${c.promedio.toFixed(1)} / 5` : "—",
        s: c.promedio != null ? E2(`${c.n} calificaciones de Mandao`, `${c.n} Mandao ratings`) : E2("Todavía no hay suficientes calificaciones", "There are not enough ratings yet") }] });
    if (c.n > 0) B.push({ type: "rows", k: E2("CUÁNTAS DE CADA UNA", "HOW MANY OF EACH"), items: c.porEstrella.map((x): Fila => ({ key: `e${x.estrellas}`, icon: "star", t: E2(`${x.estrellas} ${x.estrellas === 1 ? "estrella" : "estrellas"}`, `${x.estrellas} ${x.estrellas === 1 ? "star" : "stars"}`), r: String(x.n), chev: false, compact: true })) });
  }
  return B;
}

/* Dónde trabajo: To'Latino (independiente), cada negocio, las propuestas con términos y unirme con un código. */
export function bloquesTrabajo(a: { E2: Tr; d: CuentaDatos; pend: boolean; volver: Fn; unirme: Fn; responder: (id: string, acepta: boolean) => void; salir: (e: MiRep) => void }): Bloque[] {
  const { E2, d } = a, B: Bloque[] = [], V = VEH(E2);
  B.push({ type: "head", t: E2("Dónde trabajo", "Where I work"), s: E2("Los lugares de donde recibes pedidos y lo que acordaste con cada uno.", "The places you receive orders from and what you agreed with each one."), onBack: a.volver });
  const pr = propuestas(d.terminos);
  if (pr.length) B.push({ type: "rows", k: E2("INVITACIONES CON TÉRMINOS", "INVITATIONS WITH TERMS"), items: pr.map((t): Fila => ({ key: `p${t.id}`, icon: "sign", t: E2(`${nombreNegocio(d.equipos, t.negocio, E2)} te propone`, `${nombreNegocio(d.equipos, t.negocio, E2)} offers you`), s: textoTerminos(E2, t),
    chev: false, bd: "1.5px solid var(--tl-ink)", acts: [{ l: E2("Aceptar", "Accept"), v: "primary", icon: "check", off: a.pend, onClick: () => a.responder(t.id, true) }, { l: E2("Rechazar", "Decline"), v: "secondary", off: a.pend, onClick: () => a.responder(t.id, false) }] })) });
  const lugares: Fila[] = [];
  if (d.perfil && d.perfil.estado !== "none") { const [tag, tone] = ESTADO_INDEP(E2)[d.perfil.estado] ?? ["", "neutral"];
    lugares.push({ key: "tl", icon: "wallet", t: "To'Latino", s: `${E2("Independiente", "Independent")}${d.perfil.vehiculo ? ` · ${V[d.perfil.vehiculo] ?? d.perfil.vehiculo}` : ""} · ${E2("lo que ganas va a tu saldo", "what you earn goes to your balance")}`, tag, tone, chev: false }); }
  for (const e of d.equipos) {
    const vig = d.terminos.find((t) => t.estado === "vigente" && t.negocio === e.negocio.id);
    lugares.push({ key: e.id, icon: "store", t: e.negocio.nombre, s: `${V[e.vehiculo ?? "moto"] ?? ""}${e.enLinea ? E2(" · en línea", " · online") : ""} · ${vig ? E2(`acordado: ${textoTerminos(E2, vig)}`, `agreed: ${textoTerminos(E2, vig)}`) : E2("lo acordado con tu negocio", "what you agreed with your business")}`,
      chev: false, acts: [{ l: E2("Salir del equipo", "Leave team"), v: "secondary", off: a.pend, onClick: () => a.salir(e) }] });
  }
  B.push(lugares.length ? { type: "rows", k: E2("TUS LUGARES", "YOUR PLACES"), items: lugares } : { type: "empty", icon: "store", t: E2("Todavía no trabajas en ningún lugar", "You don't work anywhere yet"), s: E2("Si un negocio te dio un código, úsalo abajo.", "If a business gave you a code, use it below.") });
  B.push({ type: "acts", items: [{ l: E2("Unirme a un negocio con un código", "Join a business with a code"), v: "secondary", icon: "key", onClick: a.unirme }] });
  return B;
}

/* Documentos: el estado de cada papel (solo se ve; el motivo de un rechazo y el vencimiento vienen del servidor). 5 dic (9w-12d) · La verificación
   «cancelada» (la retiró el equipo, o la cuenta) dice que hace falta una nueva, con el tono de lo que no deja repartir (como «vencida»). */
const ESTADO_DOC = (E2: Tr): Record<string, [string, string]> => ({ pending: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"], approved: [E2("APROBADO", "APPROVED"), "signal"], rejected: [E2("RECHAZADO", "REJECTED"), "danger"], expired: [E2("VENCIDO", "EXPIRED"), "danger"] });
const ESTADO_BGC = (E2: Tr): Record<string, [string, string]> => ({ invited: [E2("POR AUTORIZAR", "TO AUTHORIZE"), "action"], pending: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"], consider: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"],
  adverse_pending: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"], adverse_final: [E2("EN REVISIÓN", "IN REVIEW"), "neutral"], clear: [E2("AL DÍA", "UP TO DATE"), "signal"], expired: [E2("VENCIDA", "EXPIRED"), "danger"], cancelled: [E2("CANCELADA", "CANCELED"), "danger"] });
export function bloquesDocumentos(a: { E2: Tr; es: boolean; papeles: MisPapeles | null; volver: Fn; soporte: Fn }): Bloque[] {
  const { E2, es, papeles: p } = a, B: Bloque[] = [];
  B.push({ type: "head", t: E2("Documentos", "Documents"), s: E2("Los papeles que pedimos para repartir como independiente.", "The papers we ask for to deliver as an independent."), onBack: a.volver });
  if (!p) { B.push({ type: "empty", icon: "folder", t: E2("Sin documentos todavía", "No documents yet"), s: E2("Solo los pide To'Latino a quien reparte como independiente.", "To'Latino only asks independent drivers for them.") }); return B; }
  if (p.falta) B.push({ type: "note", tone: "warn", icon: "warning", t: E2(p.falta.es, p.falta.en) });
  const E = ESTADO_DOC(E2);
  B.push(p.documentos.length ? { type: "rows", k: E2("DOCUMENTOS", "DOCUMENTS"), items: p.documentos.map((x): Fila => { const [tag, tone] = E[x.estado] ?? [x.estado.toUpperCase(), "neutral"];
    const cap = E2(x.nombre.es.charAt(0).toUpperCase() + x.nombre.es.slice(1), x.nombre.en.charAt(0).toUpperCase() + x.nombre.en.slice(1));
    const vence = x.estado === "rejected" ? "" : x.dias < 0 ? E2(`Venció el ${fechaDia(x.vence, es)}`, `Expired on ${fechaDia(x.vence, es)}`) : E2(`Vence el ${fechaDia(x.vence, es)}${x.dias <= 30 ? ` · en ${x.dias} ${x.dias === 1 ? "día" : "días"}` : ""}`, `Expires ${fechaDia(x.vence, es)}${x.dias <= 30 ? ` · in ${x.dias} ${x.dias === 1 ? "day" : "days"}` : ""}`);
    return { key: x.id, icon: "insurance", t: cap, s: x.rechazo ? E2(x.rechazo.es, x.rechazo.en) : vence, tag: x.estado === "approved" && x.dias >= 0 && x.dias <= 30 ? E2("POR VENCER", "EXPIRING") : tag, tone: x.estado === "approved" && x.dias >= 0 && x.dias <= 30 ? "action" : tone, chev: false }; }) }
    : { type: "empty", icon: "folder", t: E2("Sin documentos todavía", "No documents yet"), s: E2("Aquí verás el estado de cada papel.", "Here you will see the status of each paper.") });
  if (p.antecedentes) { const [tag, tone] = ESTADO_BGC(E2)[p.antecedentes.estado] ?? ["", "neutral"];
    B.push({ type: "rows", k: E2("ANTECEDENTES", "BACKGROUND CHECK"), items: [{ key: "bgc", icon: "shield", t: E2("Verificación de antecedentes", "Background check"), s: p.antecedentes.estado === "cancelled" ? E2("Se canceló. Para repartir como independiente necesitas una nueva; si tienes dudas, escríbenos.", "It was canceled. To deliver as an independent you need a new one; if you have questions, write to us.")
      : p.antecedentes.renovar ? E2(`Se renueva antes del ${fechaDia(p.antecedentes.renovar, es)}`, `Renews before ${fechaDia(p.antecedentes.renovar, es)}`) : E2("Solo vemos su estado: lo que sale en el reporte no se guarda aquí.", "We only see its status: what is in the report is not kept here."), tag, tone, chev: false }] }); }
  B.push({ type: "note", tone: "ink", icon: "info", t: E2("Para cambiar o subir un papel, escríbenos y lo revisa una persona del equipo de To'Latino.", "To change or upload a paper, write to us and a person on the To'Latino team reviews it.") });
  B.push({ type: "acts", items: [{ l: E2("Escribir a soporte", "Write to support"), v: "secondary", icon: "help", onClick: a.soporte }] });
  return B;
}

/* Cobros: el estado de su cuenta de pagos (Stripe, a su nombre) y cómo conectarla. */
export function bloquesCobros(a: { tz: string; E2: Tr; pagos: Saldo | null; pend: boolean; vuelta: boolean; conectar: Fn; volver: Fn }): Bloque[] {
  const { E2 } = a, B: Bloque[] = [], c = a.pagos?.cuenta ?? null;
  B.push({ type: "head", t: E2("Cobros", "Payouts"), s: E2("La cuenta a donde te mandamos lo que ganas.", "The account we send what you earn to."), onBack: a.volver });
  const rev = a.pagos?.revision ?? null, hasta = (es: boolean) => fecha(rev!, es, a.tz);
  if (rev) B.push({ type: "note", tone: "danger", icon: "clock", t: new Date(rev) > new Date()
    ? E2(`Revisamos tus pagos. La fecha para decidir es el ${hasta(true)}. Mientras tanto no sale ninguno. Lo que trabajaste se te paga siempre: nada se pierde. Escríbenos desde Ayuda si tienes dudas.`, `We are reviewing your payouts. The date to decide is ${hasta(false)}. None go out meanwhile. What you worked is always paid: nothing is lost. Write to us from Help with any questions.`)
    : E2("La revisión de tus pagos se está tardando más de lo que te dijimos. El equipo lo vuelve a mirar cada día. Lo que trabajaste se te paga siempre: nada se pierde.", "The review of your payouts is taking longer than we told you. The team looks at it again every day. What you worked is always paid: nothing is lost.") });
  if (!c) {
    B.push({ type: "note", tone: "info", icon: "wallet", t: E2("Para cobrar conectas una cuenta de pagos a tu nombre (con Stripe): tus datos y tu banco. To'Latino no guarda tu número de cuenta: solo los últimos 4 dígitos.", "To get paid you connect a payout account in your name (with Stripe): your details and your bank. To'Latino does not keep your account number: only the last 4 digits.") });
    B.push({ type: "acts", items: [{ l: a.pend ? E2("Abriendo…", "Opening…") : E2("Conectar mi cuenta de pagos", "Connect my payout account"), v: "primary", icon: "wallet", off: a.pend, onClick: a.conectar }] });
    return B;
  }
  if (c.pausada && !rev) B.push({ type: "note", tone: "danger", icon: "lock", t: E2("Tus pagos están en pausa. Lo que ya va en camino sigue; lo nuevo espera. Escríbenos desde Ayuda.", "Your payouts are paused. What is already on its way continues; new payouts wait. Write to us from Help.") });
  else if (a.vuelta && c.estado === "enabled") B.push({ type: "note", tone: "ok", icon: "check", t: E2("Listo: tu cuenta de pagos está conectada.", "Done: your payout account is connected.") });
  B.push({ type: "kv", items: [
    { k: E2("CUENTA", "ACCOUNT"), v: c.estado === "enabled" ? E2("Lista", "Ready") : c.estado === "restricted" ? E2("Falta información", "Information needed") : E2("Sin terminar", "Not finished") },
    { k: E2("BANCO", "BANK"), v: c.banco ? `•••• ${c.banco}` : "—" },
    { k: E2("PAGO DEL LUNES", "MONDAY PAYOUT"), v: rev ? E2("En revisión", "Under review") : c.pausada ? E2("En pausa", "Paused") : c.pagos ? E2("Activo", "On") : E2("Sin activar", "Off") },
    { k: E2("COBRAR AHORA", "CASH OUT NOW"), v: c.instante ? E2("Disponible", "Available") : E2("Agrega una tarjeta de débito", "Add a debit card") }] });
  if (c.estado !== "enabled" || !c.instante) B.push({ type: "acts", items: [{ l: a.pend ? E2("Abriendo…", "Opening…") : E2("Terminar de conectar mi cuenta", "Finish connecting my account"), v: "primary", icon: "wallet", off: a.pend, onClick: a.conectar }] });
  else B.push({ type: "acts", items: [{ l: a.pend ? E2("Abriendo…", "Opening…") : E2("Cambiar mi banco o mi tarjeta", "Change my bank or card"), v: "secondary", off: a.pend, onClick: a.conectar }] });
  B.push({ type: "note", tone: "ink", icon: "shield", t: E2("Solo tú ves tu saldo y tus movimientos.", "Only you see your balance and activity.") });
  return B;
}
