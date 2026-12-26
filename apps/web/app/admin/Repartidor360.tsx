"use client";
/* 9n · ADM-DLV · 360° de un repartidor (apps-delivery-checkin.md §1.5: entregas, calificación —todavía no hay—, documentos —solo para los de
   To'Latino, después de abrir—, sanciones; aprobar / suspender / banear). Compuesta con los bloques del sistema (REVISION). Sancionar pide el
   motivo (lo ve la persona) y queda en la auditoría; el baneo, solo un Admin, y lo levanta otra persona. */
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { TerminoFijo } from "@/lib/admin-reparto-9w";
import type { Rep360 } from "@/lib/repartidor-admin";
import type { AjustePorAprobar, Movimiento, Saldo } from "@/lib/repartidor-dinero";
import type { PapelDe } from "@/lib/papeles-admin";
import { papelEnlace, papelRevisar } from "./acciones-reparto";
import { NOMBRE_PAPEL, cuandoVence } from "./PapelesVencen";
import { dlvAbrir, dlvLevantar, dlvPagosAlSaldo, dlvPausarPagos, dlvResolver, dlvSancionar, dlvSeguirRevision } from "./acciones-repartidores";
import { repAjuste, repAjusteDecidir, repReclamo } from "./acciones-reparto";
import { fechaCorta, retirarConf } from "./Reparto9w";
import { conRedAdm } from "@/lib/con-red";
import { abrirLlave } from "@/lib/llave-pantalla"; // Seguridad · S-65
import type { ResAdm } from "./acciones-colas";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { KIND_INC, cuandoDlv as cuandoEs, cuandoLugar } from "./Repartidores";
import { useE2 } from "./idioma-admin";
import { numVisible } from "@/lib/reparto-comun";

type EF = (es: string, en: string) => string;

const VEH = (E2: EF): Record<string, string> => ({ pie: E2("a pie", "on foot"), bici: E2("bici", "bike"), moto: E2("moto", "motorcycle"), auto: E2("auto", "car"), camioneta: E2("camioneta", "van") });
const SK = (E2: EF): Record<string, string> => ({ aviso: E2("AVISO", "WARNING"), suspension: E2("SUSPENSIÓN", "SUSPENSION"), baneo: E2("BANEO", "BAN") });
const PR = (E2: EF): Record<string, string> => ({ foto: E2("foto", "photo"), codigo: E2("código", "code"), negocio: E2("el negocio", "the business") });
const EST = (E2: EF): Record<string, string> => ({ Entregado: E2("ENTREGADO", "DELIVERED"), "En curso": E2("EN CURSO", "IN PROGRESS"), Cancelado: E2("CANCELADO", "CANCELLED") });
const money = (c: number) => `$${(c / 100).toFixed(2)}`;
const tel = (p: string) => p.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3");

/* 9w-9b · Lo que dice la verificación de antecedentes (solo estado y fechas, de antecedentesDe) y los tramos de un reclamo. */
type Ant = { id: string; estado: string; resultado: string | null; previo: string | null; espera: string | null; final: string | null; renovar: string | null; disputa: string | null; disputaCerrada: string | null; tz: string; revisado: string | null };
const ANT_E = (E2: EF): Record<string, string> => ({ pending: E2("PENDIENTE", "PENDING"), clear: E2("APROBADA", "CLEAR"), consider: E2("POR DECIDIR", "TO DECIDE"), adverse_pending: E2("DECISIÓN ADVERSA EN ESPERA", "ADVERSE DECISION WAITING"), adverse_final: E2("DECISIÓN ADVERSA", "ADVERSE DECISION"), expired: E2("VENCIDA", "EXPIRED"), cancelled: E2("CANCELADA", "CANCELED"), invited: E2("INVITADA", "INVITED") });

const TERM_E = (E2: EF): Record<string, string> => ({ vigente: E2("VIGENTE", "CURRENT"), propuesta: E2("PROPUESTA", "PROPOSED"), rechazada: E2("RECHAZADA", "REJECTED"), terminada: E2("TERMINADA", "ENDED") });
const PERIODO = (E2: EF): Record<string, string> => ({ weekly: E2("cada semana", "weekly"), biweekly: E2("cada 2 semanas", "every 2 weeks"), monthly: E2("cada mes", "monthly") });

export function Repartidor360({ r, saldo = null, libro = [], ant = null, tramos = [], terminos = null, masTerminos = null, terminosDesde = false, porAprobar = [], papeles = null, rechazos = [], puede }: { r: Rep360; saldo?: Saldo | null; libro?: Movimiento[]; ant?: Ant | null; tramos?: { id: string; numero: string; en: string; monto: number }[]; terminos?: TerminoFijo[] | null; masTerminos?: string | null; terminosDesde?: boolean; porAprobar?: AjustePorAprobar[]; papeles?: PapelDe[] | null; rechazos?: { k: string; es: string; en: string }[]; puede: { editar: boolean; sancionar: boolean; banear: boolean; usuarios: boolean; pausar?: boolean; revisarPapeles?: boolean; envios?: boolean; retirarAnt?: boolean } }) {
  const router = useRouter(), w = useAncho(), desk = w >= 1024, { E2 } = useE2(), en = E2("", "x") === "x", veh = VEH(E2), sk = SK(E2), pr = PR(E2), est = EST(E2);
  const cuandoDlv = (iso: string) => cuandoEs(iso, en);
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const hecho = (x: ResAdm) => { setToast(x.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); refrescar(router); };
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo objeto={r.nombre} c={conf} desk={desk} onBack={() => setConf(null)} onDone={hecho} />
      <Toast t={toast} desk={desk} />
    </div>);
  const abiertas = r.incid.filter((i) => i.status === "open");
  const sancionar = () => setConf({ titulo: E2("Sancionar a este repartidor", "Sanction this driver"), cta: E2("Sancionar", "Sanction"), peligro: true,
    sub: E2("El motivo le llega por mensaje y queda en la auditoría. Suspendido: no se pone en línea ni recibe ofertas. Baneado: sale de todos sus equipos (solo un Admin). Si es por seguridad o fraude, o un baneo, sus pagos pasan a revisión: decídelos en 7 días como máximo. Lo que trabajó se le paga siempre.",
      "They get the reason by message and it stays in the audit log. Suspended: can’t go online or get offers. Banned: removed from all their teams (Admins only). For safety or fraud, or a ban, their payouts go under review: decide them within 7 days. What they worked is always paid."),
    elegir: { label: E2("SANCIÓN", "SANCTION"), items: [{ k: "aviso", l: E2("Aviso", "Warning") }, { k: "suspension", l: E2("Suspender", "Suspend") }, { k: "suspension_grave", l: E2("Suspender por seguridad o fraude", "Suspend for safety or fraud") }, ...(puede.banear ? [{ k: "baneo", l: E2("Banear", "Ban") }] : [])] },
    valor: { k: E2("DÍAS DE SUSPENSIÓN (1 A 90; SOLO SI SUSPENDES)", "SUSPENSION DAYS (1 TO 90; ONLY IF SUSPENDING)"), ini: "7", max: 14 },
    plantillas: [E2("Entregas sin prueba repetidas", "Repeated deliveries without proof"), E2("Trato irrespetuoso con un cliente", "Disrespectful to a customer"), E2("Cobró de más en efectivo", "Overcharged in cash"), E2("No entregó pedidos que aceptó", "Didn’t deliver orders they accepted")],
    nota: "persona", hacer: (m, e, v) => dlvSancionar(r.id, e ?? "", v, m, abiertas[0]?.id ?? null) });
  const B: Bloque[] = [
    { type: "head", eye: E2(`REPARTIDOR · DESDE ${r.creado}`, `DRIVER · SINCE ${r.creado}`), t: r.nombre, s: `${tel(r.tel)}${r.equipos.length ? ` · ${r.equipos.filter((e) => e.estado === "active").map((e) => e.negocio ?? E2("To’Latino · independiente", "To’Latino · independent")).join(", ") || E2("sin equipo activo", "no active team")}` : ""}`,
      onBack: () => router.push("/admin/repartidores"), h1: desk ? 26 : 22 },
  ];
  // 30 nov (0258 · revisión de Fable, I2) · Su propia persona: lo dice y no ofrece sancionar ni levantar.
  if (r.suya) B.push({ type: "note", tone: "warn", icon: "lock", t: E2("Esa cuenta de repartidor es tuya, o se juntó con la tuya: lo decide otra persona del equipo.", "That driver account is yours, or was merged with yours: another team member decides it.") });
  // 30 nov (LAUNCH 9b «Fusión 0260: lo que queda», (1)) · Una incidencia de un negocio suyo (o de su propia entrega): sin «Resolver» (resolverIncidencia lo exige). Guardián equipoNoActuaSobreSuNegocio.
  if (puede.editar && r.incid.some((i) => i.status === "open" && i.suyoNeg)) B.push({ type: "note", tone: "warn", icon: "lock", t: E2("Las incidencias de un negocio tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya) salen sin «Resolver»: las resuelve otra persona del equipo.", "Incidents for a business of yours (you’re its owner or on its team, or an account merged with yours is) show without “Resolve”: another team member resolves them.") });
  if (r.sancion) B.push({ type: "note", tone: "danger", icon: "lock", t: r.sancion === "baneo" ? E2("Baneado: no puede repartir en To’Latino.", "Banned: can’t deliver on To’Latino.") : E2("Suspendido: no se pone en línea ni recibe ofertas.", "Suspended: can’t go online or get offers.") });
  B.push({ type: "kpis", cols: desk ? "repeat(6,minmax(0,1fr))" : "repeat(3,minmax(0,1fr))", items: [
    { k: E2("ENTREGAS 30 D", "DELIVERIES 30 D"), v: String(r.kpi.entregas30), bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: E2("EN CURSO", "IN PROGRESS"), v: String(r.kpi.enCurso) },
    { k: E2("CON PRUEBA 30 D", "WITH PROOF 30 D"), v: String(r.kpi.conPrueba30) }, { k: E2("PROBLEMAS 30 D", "PROBLEMS 30 D"), v: String(r.kpi.problemas30) },
    { k: E2("OFERTAS DEL NEGOCIO 30 D", "BUSINESS OFFERS 30 D"), v: String(r.kpi.ofertas30) }, { k: E2("ACEPTADAS", "ACCEPTED"), v: String(r.kpi.aceptadas30) },
  ] });
  const acts = [
    ...(puede.sancionar ? [{ l: E2("Sancionar", "Sanction"), v: "danger", icon: "lock", onClick: sancionar }] : []),
    ...(puede.editar ? [{ l: E2("Abrir incidencia", "Open incident"), v: "secondary", icon: "warning", onClick: () => setConf({ titulo: E2("Abrir una incidencia", "Open an incident"), cta: E2("Abrir", "Open"), sub: E2("Va a Colas (cola «Incidencias de entrega») con su plazo. El número de pedido es opcional.", "It goes to Queues (the “Delivery incidents” queue) with its deadline. The order number is optional."),
      valor: { k: E2("PEDIDO # (0 SI NO ES DE UN PEDIDO)", "ORDER # (0 IF NOT FROM AN ORDER)"), ini: "0", max: 12 }, plantillas: [E2("Un cliente dice que no recibió su pedido", "A customer says they didn’t get their order"), E2("Un negocio reporta un problema con este repartidor", "A business reports a problem with this driver")], nota: "interna", hacer: (m, _e, v) => dlvAbrir(r.id, v, m) }) }] : []),
    ...(puede.usuarios ? [{ l: E2("Ver su cuenta", "See their account"), v: "secondary", icon: "users", onClick: () => router.push(`/admin/usuarios/${r.id}`) }] : []),
    // 9w-12r2 · «Ver sus envíos»: la lista de Envíos y Mandao con el filtro de este repartidor (Transacciones › ver).
    ...(puede.envios ? [{ l: E2("Ver sus envíos", "See their deliveries"), v: "secondary", icon: "truck", onClick: () => router.push(`/admin/transacciones/envios?repartidor=${encodeURIComponent(r.id)}`) }] : []),
  ];
  if (acts.length) B.push({ type: "acts", items: acts });
  // 9w-9 · Dinero: saldo, disponible, retenido, cuenta de pagos y el libro. Pausar o reanudar pagos pide el motivo (queda en la auditoría).
  if (saldo) {
    const rev = saldo.revision, pausada = !!saldo.cuenta?.pausada || !!rev;
    B.push({ type: "kpis", cols: desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("SALDO", "BALANCE"), v: money(saldo.saldo), bg: "var(--tl-ink)", fg: "var(--tl-white)" }, { k: E2("DISPONIBLE", "AVAILABLE"), v: money(saldo.disponible) },
      { k: E2("RETENIDO", "HELD"), v: money(saldo.retenido) }, { k: E2("PAGOS", "PAYOUTS"), v: rev ? E2("EN REVISIÓN", "UNDER REVIEW") : !saldo.cuenta ? E2("SIN CUENTA", "NO ACCOUNT") : pausada ? E2("PAUSADOS", "PAUSED") : saldo.cuenta.pagos ? E2("ACTIVOS", "ACTIVE") : E2("PENDIENTE", "PENDING") },
    ] });
    const tarde = !!rev && new Date(rev) <= new Date();
    if (rev && tarde) B.push({ type: "note", tone: "danger", icon: "warning", t: E2(`Urgente: la revisión de sus pagos debía terminar el ${cuandoDlv(rev)}. Elige hoy: reanudar sus pagos, o seguir revisando con tu motivo. Lo que trabajó se le paga siempre.`, `Urgent: the review of their payouts was due by ${cuandoDlv(rev)}. Choose today: resume their payouts, or keep reviewing with your reason. What they worked is always paid.`) });
    else if (rev) B.push({ type: "note", tone: "danger", icon: "clock", t: E2(`Sus pagos están en revisión por una sanción grave. Decídelos a más tardar el ${cuandoDlv(rev)}. Lo que trabajó se le paga siempre; si algo no le toca, anota un reclamo antes de reanudar.`, `Their payouts are under review after a serious sanction. Decide them by ${cuandoDlv(rev)}. What they worked is always paid; if something is not theirs, add a clawback before resuming.`) });
    if (puede.pausar && pausada && saldo.espera > 0) B.push({ type: "note", tone: "info", icon: "wallet", t: E2(`${money(saldo.espera)} ya están apartados en un pago que espera: salen al reanudar. Para descontar algo de ahí, primero devuélvelos a su saldo.`, `${money(saldo.espera)} are already set aside in a payout that is waiting: they go out when you resume. To take something from it, return it to their balance first.`) },
      { type: "acts", items: [{ l: E2("Devolver a su saldo", "Return to their balance"), v: "secondary", icon: "wallet", onClick: () => setConf({ titulo: E2("Devolver a su saldo", "Return to their balance"), cta: E2("Devolver", "Return"), peligro: false,
        sub: E2("El pago que espera se deshace y su monto vuelve entero a su saldo. Saldrá en su próximo pago del lunes. Queda en la auditoría.", "The waiting payout is undone and its full amount goes back to their balance. It goes out in their next Monday payout. It stays in the audit log."),
        plantillas: [E2("Revisión de la cuenta", "Account review")], nota: "interna", hacer: (m) => dlvPagosAlSaldo(r.id, m) }) }] });
    if (puede.pausar && (saldo.cuenta || rev)) B.push({ type: "acts", items: [{ l: pausada ? E2("Reanudar pagos", "Resume payouts") : E2("Pausar pagos", "Pause payouts"), v: pausada ? "secondary" : "danger", icon: "lock",
      onClick: () => setConf({ titulo: pausada ? E2("Reanudar los pagos", "Resume payouts") : E2("Pausar los pagos", "Pause payouts"), cta: pausada ? E2("Reanudar", "Resume") : E2("Pausar", "Pause"), peligro: !pausada,
        sub: E2("El motivo queda en la auditoría. Mientras estén pausados no sale ningún pago a su banco; su saldo no cambia.", "The reason stays in the audit log. While paused no payout goes to their bank; their balance does not change."),
        plantillas: rev ? [E2("Revisado: todo lo trabajado le toca", "Reviewed: everything worked is theirs"), E2("Revisado, con el reclamo ya anotado", "Reviewed, with the clawback already added")] : [E2("Revisión de la cuenta", "Account review"), E2("Datos bancarios por confirmar", "Bank details to confirm")], nota: "persona", hacer: (m) => dlvPausarPagos(r.id, !pausada, m) }) },
      ...(tarde ? [{ l: E2("Seguir revisando", "Keep reviewing"), v: "secondary", icon: "clock", onClick: () => setConf({ titulo: E2("Seguir revisando", "Keep reviewing"), cta: E2("Seguir hasta mañana", "Continue until tomorrow"), peligro: false,
        sub: E2("Sus pagos siguen esperando y mañana te lo volvemos a preguntar. Escribe qué falta por revisar: queda en la auditoría.", "Their payouts keep waiting and we ask you again tomorrow. Write what is left to review: it stays in the audit log."),
        plantillas: [E2("Falta la respuesta de Stripe", "Waiting for Stripe’s answer"), E2("Falta revisar sus entregas", "Their deliveries are still to be reviewed")], nota: "interna", hacer: (m) => dlvSeguirRevision(r.id, m) }) }] : [])] });
    // 9w-9b · Ajuste (+ o −) y reclamo (de un tramo): dinero, así que piden la nota y quedan en la auditoría (Transacciones › aprobar).
    if (puede.pausar) B.push({ type: "acts", items: [
      { l: E2("Ajuste al saldo", "Balance adjustment"), v: "secondary", icon: "dollar", onClick: () => { const suya = abrirLlave("ajuste_rep", r.id); setConf({ titulo: E2("Ajuste al saldo", "Balance adjustment"), cta: E2("Anotar el ajuste", "Write the adjustment"), peligro: true,
        sub: E2("Un asiento nuevo en el libro (no se edita ni se borra). Con signo: 5.00 suma, -5.00 resta; nunca deja el saldo bajo cero. Lo que sume por encima de tu tope del día queda por aprobar por otra persona del equipo. Queda en la auditoría con tu nota.", "A new ledger entry (never edited or deleted). With a sign: 5.00 adds, -5.00 subtracts; it never leaves the balance below zero. Anything that adds more than your daily cap waits for another team member to approve it. It’s in the audit log with your note."),
        valor: { k: E2("MONTO EN DÓLARES (CON SIGNO)", "AMOUNT IN DOLLARS (SIGNED)"), dinero: true, signo: true, ini: "", max: 14 }, plantillas: [E2("Corrige un pago que salió mal", "Fixes a payment that went wrong"), E2("Bono por una entrega difícil", "Bonus for a hard delivery")], nota: "interna", hacer: (m, _e, v) => suya.mandar((llave) => conRedAdm(() => repAjuste(r.id, v, m, llave, saldo.saldo), E2("", "x") === "x", { repetible: true }), (t) => ({ ok: false as const, mensaje: E2(t.es, t.en) })) }); } },
      { l: E2("Reclamo al repartidor", "Clawback from the driver"), v: "danger", icon: "warning", onClick: () => { const suya = abrirLlave("reclamo_rep", r.id); setConf({ titulo: E2("Reclamo al repartidor", "Clawback from the driver"), cta: E2("Anotar el reclamo", "Write the clawback"), peligro: true,
        sub: tramos.length ? E2("Se descuenta de su saldo, de UN tramo, y nunca deja el saldo bajo cero: lo que no alcance se gestiona fuera y se anota. No es una devolución al cliente (esa no le quita nada a él). Queda en la auditoría con tu nota.", "It is taken from their balance, for ONE leg, and never leaves the balance below zero: what is not covered is handled outside and noted. It is not a refund to the customer (that takes nothing from them). It’s in the audit log with your note.") : E2("No tiene tramos cobrados para reclamar.", "They have no charged legs to claw back from."),
        elegir: { label: E2("TRAMO", "LEG"), items: tramos.map((x) => ({ k: x.id, l: `${numVisible(x.numero)} · ${cuandoEs(x.en, en)} · ${money(x.monto)}` })) },
        valor: { k: E2("MONTO EN DÓLARES", "AMOUNT IN DOLLARS"), dinero: true, ini: "", max: 14 }, plantillas: [E2("Cobró de más en efectivo", "Overcharged in cash"), E2("Entrega perdida", "Lost delivery")], nota: "interna", hacer: (m, e, v) => suya.mandar((llave) => conRedAdm(() => repReclamo(r.id, e ?? "", v, m, llave, saldo.saldo), E2("", "x") === "x", { repetible: true }), (t) => ({ ok: false as const, mensaje: E2(t.es, t.en) })) }); } },
    ] });
    // 9w-12i3 (B9) · Los ajustes que pasaron el tope del día de quien los pidió: los aprueba o rechaza OTRA persona del equipo (con su nota; queda en la auditoría).
    if (porAprobar.length) B.push({ type: "rows", k: E2(`AJUSTES POR APROBAR · ${porAprobar.length}`, `ADJUSTMENTS TO APPROVE · ${porAprobar.length}`), cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: porAprobar.map((a): Fila => ({ key: `aj${a.id}`, icon: "dollar",
      t: `+${money(a.monto)} · ${E2("ajuste", "adjustment")}`, s: [a.nota, `${a.quien ?? E2("Equipo", "Team")} · ${cuandoDlv(a.at)}`, `${E2("vence", "expires")} ${cuandoDlv(a.vence)}`].join(" · "),
      tag: a.mio ? E2("LO PEDISTE TÚ", "YOU REQUESTED IT") : E2("POR APROBAR", "TO APPROVE"), tone: "action", chev: false,
      acts: puede.pausar && !a.mio ? [
        { l: E2("Aprobar", "Approve"), v: "secondary", icon: "check", onClick: () => setConf({ titulo: E2("Aprobar el ajuste", "Approve the adjustment"), cta: E2("Aprobar", "Approve"), peligro: true,
          sub: E2(`Suma ${money(a.monto)} a su saldo (un asiento nuevo, a tu nombre). Queda en la auditoría con tu nota.`, `Adds ${money(a.monto)} to their balance (a new entry, under your name). It’s in the audit log with your note.`),
          plantillas: [E2("Revisé el motivo y está bien", "I checked the reason and it’s fine"), E2("Confirmado con el repartidor", "Confirmed with the driver")], nota: "interna", hacer: (m) => repAjusteDecidir(a.id, true, m) }) },
        { l: E2("Rechazar", "Reject"), v: "danger", icon: "lock", onClick: () => setConf({ titulo: E2("Rechazar el ajuste", "Reject the adjustment"), cta: E2("Rechazar", "Reject"), peligro: true,
          sub: E2("No entra al libro. Queda en la auditoría con tu nota.", "It doesn’t go into the ledger. It’s in the audit log with your note."),
          plantillas: [E2("El motivo no alcanza", "The reason isn’t enough"), E2("Ya se pagó por otro lado", "It was already paid another way")], nota: "interna", hacer: (m) => repAjusteDecidir(a.id, false, m) }) },
      ] : undefined })) });
    B.push({ type: "rows", k: E2("LIBRO · ÚLTIMOS MOVIMIENTOS", "LEDGER · LATEST ENTRIES"), cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: libro.length ? libro.map((m): Fila => ({ key: m.id, icon: "dollar", t: `${m.monto < 0 ? "-" : ""}${money(Math.abs(m.monto))} · ${m.clase}`,
      s: [cuandoDlv(m.at), m.nota].filter(Boolean).join(" · "), tag: m.monto < 0 ? E2("SALIDA", "OUT") : E2("ENTRADA", "IN"), tone: m.monto < 0 ? "neutral" : "signal", chev: false }))
      : [{ icon: "check", t: E2("Sin movimientos todavía", "No entries yet"), chev: false, compact: true }] });
  }
  // 9w-9b · Antecedentes (solo con Confianza › ver): el estado y sus fechas, nunca el reporte; decidir se hace en Confianza › Antecedentes.
  if (ant) {
    const AE = ANT_E(E2);
    B.push({ type: "rows", k: E2("ANTECEDENTES", "BACKGROUND CHECK"), items: [{ key: "ant", icon: "shield", t: AE[ant.estado] ?? ant.estado.toUpperCase(),
      s: [ant.previo ? E2(`aviso previo ${cuandoDlv(ant.previo)}`, `pre-adverse ${cuandoDlv(ant.previo)}`) : null, ant.espera ? E2(`espera hasta ${cuandoLugar(ant.espera, en, ant.tz)}`, `waiting until ${cuandoLugar(ant.espera, en, ant.tz)}`) : null, ant.final ? E2(`aviso final ${cuandoDlv(ant.final)}`, `final notice ${cuandoDlv(ant.final)}`) : null,
        ant.disputa ? (ant.disputaCerrada ? E2("disputa cerrada", "dispute closed") : E2("disputa abierta", "dispute open")) : null, ant.revisado ? E2(`reporte revisado: ${ant.revisado === "clear" ? "sin nada que revisar" : "con algo que revisar"}`, `report reviewed: ${ant.revisado === "clear" ? "clear" : "something to review"}`) : null, ant.renovar ? E2(`se renueva ${fechaCorta(ant.renovar)}`, `renews ${fechaCorta(ant.renovar, true)}`) : null].filter(Boolean).join(" · ") || E2("Sin fechas todavía", "No dates yet"),
      tag: ant.estado === "consider" || ant.estado === "adverse_pending" ? E2("DECIDIR", "DECIDE") : null, tone: ant.estado === "clear" ? "signal" : ant.estado === "consider" ? "action" : "neutral", chev: true, onClick: () => router.push("/admin/confianza/antecedentes"),
      // 10 dic (W4) · «Retirar la verificación» (Confianza › retirar; no sobre su propia persona): solo mientras la verificación sigue viva o aprobada.
      acts: puede.retirarAnt && ["invited", "pending", "consider", "adverse_pending", "clear"].includes(ant.estado) ? [{ l: E2("Retirar la verificación", "Withdraw the check"), v: "secondary", icon: "ban", onClick: () => setConf(retirarConf(E2, ant.id, r.nombre)) }] : undefined }] });
  }
  // 9w-12q2 · Sus papeles (licencia, seguro, registro): lo vigente de cada tipo con su estado y vencimiento; nunca el archivo (se abre con «Ver», solo quien revisa) ni
  // datos del documento. De los antecedentes, solo el estado (arriba). Aprobar y rechazar son los de la cola (papelRevisar: motivo y auditoría).
  if (papeles && (papeles.length || r.indep)) {
    const D = NOMBRE_PAPEL(E2), RE: Record<string, string> = { approved: E2("APROBADO", "APPROVED"), pending: E2("POR REVISAR", "TO REVIEW"), rejected: E2("RECHAZADO", "REJECTED"), expired: E2("VENCIDO", "EXPIRED") };
    const ver = async (id: string) => { const x = await papelEnlace(id); if (x.ok) window.open(x.url, "_blank", "noopener"); else setToast(x.mensaje); };
    const decidir = (d: PapelDe, aprobar: boolean) => setConf(aprobar
      ? { titulo: E2(`Aprobar · ${D[d.tipo]}`, `Approve · ${D[d.tipo]}`), cta: E2("Aprobar", "Approve"), sub: E2(`${r.nombre}. Se le avisa. Tu nota queda en la auditoría.`, `${r.nombre}. They are notified. Your note stays in the audit log.`),
        plantillas: [E2("Se lee bien y está vigente", "Legible and current"), E2("Coincide con su cuenta", "Matches their account")], nota: "interna", hacer: (m) => papelRevisar(d.id, true, null, m) }
      : { titulo: E2(`Rechazar · ${D[d.tipo]}`, `Reject · ${D[d.tipo]}`), cta: E2("Rechazar", "Reject"), peligro: true, sub: E2(`${r.nombre}. Elige el motivo: es lo que le decimos al repartidor. Con «Protección de menores» él lee el motivo general y el caso pasa a un Admin. Tu nota queda en la auditoría.`, `${r.nombre}. Choose the reason: it is what we tell the driver. With “Child protection” they read the general reason and the case goes to an Admin. Your note stays in the audit log.`),
        elegir: { label: E2("MOTIVO PARA EL REPARTIDOR", "REASON FOR THE DRIVER"), items: rechazos.map((x) => ({ k: x.k, l: en ? x.en : x.es })) }, plantillas: [E2("Revisado contra la foto", "Checked against the photo")], nota: "interna", hacer: (m, e) => papelRevisar(d.id, false, e, m) });
    if (r.indep?.estado === "paused" && r.indep.motivo && (r.indep.motivo.codigo === "papeles" || r.indep.motivo.codigo === "antecedentes")) B.push({ type: "note", tone: "warn", icon: "lock", t: en ? r.indep.motivo.texto.en : r.indep.motivo.texto.es });
    B.push({ type: "rows", k: E2("DOCUMENTOS", "DOCUMENTS"), cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: papeles.length ? papeles.map((d): Fila => ({ key: d.id, icon: "image", t: D[d.tipo] ?? d.tipo,
      s: [E2(`vence ${fechaCorta(d.vence, en)}`, `expires ${fechaCorta(d.vence, en)}`), d.estado === "approved" ? cuandoVence(E2, d.dias) : null, d.estado === "rejected" && d.rechazo ? (rechazos.find((x) => x.k === d.rechazo)?.[en ? "en" : "es"] ?? null) : null, E2(`subido ${cuandoLugar(d.subido, en, d.tz)}`, `uploaded ${cuandoLugar(d.subido, en, d.tz)}`)].filter(Boolean).join(" · "),
      tag: RE[d.estado] ?? d.estado.toUpperCase(), tone: d.estado === "approved" ? (d.dias <= 30 ? "action" : "signal") : d.estado === "pending" ? "action" : "danger", chev: false,
      acts: puede.revisarPapeles ? [...(d.hayArchivo ? [{ l: E2("Ver", "See"), v: "secondary", icon: "image", onClick: () => { void ver(d.id); } }] : []), ...(d.estado === "pending" ? [{ l: E2("Aprobar", "Approve"), v: "secondary", icon: "check", onClick: () => decidir(d, true) }, { l: E2("Rechazar", "Reject"), v: "danger", icon: "close", onClick: () => decidir(d, false) }] : [])] : undefined }))
      : [{ icon: "check", t: E2("Sin documentos todavía", "No documents yet"), chev: false, compact: true }] });
  }
  B.push({ type: "rows", k: E2("EQUIPOS", "TEAMS"), cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: r.equipos.map((e): Fila => ({ key: e.id, icon: "store", t: e.negocio ?? E2("To’Latino · independiente", "To’Latino · independent"),
    s: [e.vehiculo ? veh[e.vehiculo] ?? e.vehiculo : null, e.desde ? E2(`desde ${e.desde}`, `since ${e.desde}`) : null, e.estado === "removed" ? E2(`salió${e.motivo ? `: ${e.motivo}` : ""}`, `left${e.motivo ? `: ${e.motivo}` : ""}`) : null].filter(Boolean).join(" · "),
    tag: e.estado === "removed" ? E2("FUERA", "REMOVED") : e.enLinea ? E2("EN LÍNEA", "ONLINE") : null, tone: e.estado === "removed" ? "neutral" : "signal", chev: !!e.negocioId, onClick: e.negocioId ? () => router.push(`/admin/negocios/${e.negocioId}`) : undefined })) });
  // 9w-12h3 · Los términos del fijo con cada negocio (solo lectura; con Repartidores › ver y Transacciones › ver): lo acordado entre el negocio y la persona, que se paga fuera de la app.
  if (terminos) {
    const TE = TERM_E(E2), PE = PERIODO(E2);
    B.push({ type: "rows", k: E2("TÉRMINOS CON SU NEGOCIO", "TERMS WITH THEIR BUSINESS"), cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: terminos.length ? terminos.map((t): Fila => ({ key: `t${t.id}`, icon: "store", t: `${t.negocio} · ${money(t.pagoCents)} ${E2("por entrega", "per delivery")}`,
      s: [t.turno, PE[t.periodo] ?? t.periodo, E2(`propuesta ${cuandoLugar(t.creado, en, t.tz)}`, `proposed ${cuandoLugar(t.creado, en, t.tz)}`), t.termino ? E2(`terminó ${cuandoLugar(t.termino, en, t.tz)}${t.motivo ? `: ${t.motivo}` : ""}`, `ended ${cuandoLugar(t.termino, en, t.tz)}${t.motivo ? `: ${t.motivo}` : ""}`) : null].filter(Boolean).join(" · "),
      tag: TE[t.estado] ?? t.estado, tone: t.estado === "vigente" ? "signal" : t.estado === "propuesta" ? "action" : "neutral", chev: true, onClick: () => router.push(`/admin/negocios/${t.negocioId}`) }))
      : [{ icon: "store", t: E2("Sin términos con un negocio", "No terms with a business"), chev: false, compact: true }] });
    // 9w-12i4 · Más de 20 términos: «Ver más» por cursor (el id del más viejo que ya se vio); «Volver al principio» si ya se pasó la primera página.
    if (masTerminos) B.push({ type: "acts", items: [{ l: E2("Ver más términos", "See more terms"), v: "secondary", onClick: () => router.push(`/admin/repartidores/${r.id}?terminos=${encodeURIComponent(masTerminos)}`) }] });
    if (terminosDesde) B.push({ type: "acts", items: [{ l: E2("Volver al principio", "Back to the start"), v: "secondary", onClick: () => router.push(`/admin/repartidores/${r.id}`) }] });
    B.push({ type: "note", tone: "info", icon: "info", t: E2("Lo acordado entre el negocio y su repartidor fijo se paga fuera de la app: To’Latino no lo cobra ni lo paga. Aquí solo se ve.", "What the business agreed with its dedicated driver is paid outside the app: To’Latino neither charges nor pays it. Here you only see it.") });
  }
  B.push({ type: "rows", k: E2(`INCIDENCIAS · ${abiertas.length} ${abiertas.length === 1 ? "ABIERTA" : "ABIERTAS"}`, `INCIDENTS · ${abiertas.length} OPEN`), items: r.incid.length ? r.incid.map((i): Fila => ({ key: i.id, icon: i.kind === "accidente" ? "warning" : "truck",
    t: `${KIND_INC(E2)[i.kind] ?? E2("INCIDENCIA", "INCIDENT")}${i.numero ? ` · ${numVisible(i.numero)}` : ""}${i.negocio ? ` · ${i.negocio}` : ""}`, s: [en ? i.nota.en || i.nota.es : i.nota.es, cuandoLugar(i.at, en, i.tz), i.status === "resolved" ? E2(`Resuelta${i.quien ? ` por ${i.quien}` : ""}: ${i.resolucion ?? ""}`, `Resolved${i.quien ? ` by ${i.quien}` : ""}: ${i.resolucion ?? ""}`) : null].filter(Boolean).join(" · "),
    tag: i.status === "open" ? E2("ABIERTA", "OPEN") : E2("RESUELTA", "RESOLVED"), tone: i.status === "open" ? "action" : "neutral", chev: false,
    acts: [...(i.foto ? [{ l: E2("Ver foto", "See photo"), v: "secondary", icon: "image", onClick: () => window.open(`/api/entrega/foto/${i.foto}`, "_blank", "noopener") }] : []),
      ...(i.status === "open" && puede.editar && !i.suya && !i.suyoNeg ? [{ l: E2("Resolver", "Resolve"), v: "secondary", icon: "check", onClick: () => setConf({ titulo: E2("¿Cómo se resolvió?", "How was it resolved?"), cta: E2("Resolver", "Resolve"), sub: E2("Queda en la auditoría.", "It stays in the audit log."),
        plantillas: [E2("Hablamos con el repartidor y el negocio", "We spoke with the driver and the business"), E2("La prueba de la entrega está bien", "The proof of delivery checks out"), E2("Fue un accidente: nadie salió herido", "It was an accident: no one was hurt")], nota: "interna", hacer: (m) => dlvResolver(i.id, m) }) }] : [])] }))
    : [{ icon: "check", t: E2("Sin incidencias", "No incidents"), chev: false, compact: true }] });
  B.push({ type: "rows", k: E2("SANCIONES", "SANCTIONS"), items: r.sanciones.length ? r.sanciones.map((x): Fila => ({ key: x.id, icon: "lock", t: `${sk[x.kind] ?? x.kind}${x.until && x.kind === "suspension" ? E2(` · hasta ${cuandoDlv(x.until)}`, ` · until ${cuandoDlv(x.until)}`) : ""}`,
    s: [x.reason, `${x.por ?? E2("Equipo", "Team")} · ${cuandoDlv(x.at)}`, x.lifted ? E2(`Levantada ${cuandoDlv(x.lifted)}: ${x.liftReason ?? ""}`, `Lifted ${cuandoDlv(x.lifted)}: ${x.liftReason ?? ""}`) : null].filter(Boolean).join(" · "),
    tag: x.vigente ? E2("VIGENTE", "ACTIVE") : x.lifted ? E2("LEVANTADA", "LIFTED") : x.kind === "aviso" ? E2("AVISO", "WARNING") : E2("VENCIDA", "EXPIRED"), tone: x.vigente ? "danger" : "neutral", chev: false,
    acts: x.vigente && puede.sancionar && (x.kind !== "baneo" || puede.banear) ? [{ l: E2("Levantar", "Lift"), v: "secondary", onClick: () => setConf({ titulo: E2("Levantar la sanción", "Lift the sanction"), cta: E2("Levantar", "Lift"), sub: E2("Le llega el aviso y queda en la auditoría.", "They get notified and it stays in the audit log."),
      plantillas: [E2("Se aclaró con el negocio", "Cleared up with the business"), E2("Cumplió el tiempo acordado", "Served the agreed time"), E2("Fue un error", "It was a mistake")], nota: "persona", hacer: (m) => dlvLevantar(x.id, m) }) }] : undefined }))
    : [{ icon: "check", t: E2("Sin sanciones", "No sanctions"), chev: false, compact: true }] });
  // 9w-12l2 · La calificación de los Mandaos que llevó: el promedio y las últimas (estrellas, sin la nota escrita).
  B.push({ type: "rows", k: E2(`CALIFICACIÓN DE MANDAOS${r.calif.n ? ` · ${r.calif.promedio?.toFixed(1)} DE 5 · ${r.calif.n}` : ""}`, `ERRAND RATINGS${r.calif.n ? ` · ${r.calif.promedio?.toFixed(1)} OF 5 · ${r.calif.n}` : ""}`), cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr",
    items: r.calif.ultimas.length ? r.calif.ultimas.map((c): Fila => ({ key: `cal${c.numero}`, icon: "star", t: `${numVisible(c.numero)} · ${E2(`${c.estrellas} de 5`, `${c.estrellas} of 5`)}`,
      s: [cuandoLugar(c.en, en, c.tz), c.conNota ? E2("con comentario", "with a comment") : null].filter(Boolean).join(" · "), tag: c.estrellas <= 2 ? E2("BAJA", "LOW") : null, tone: c.estrellas <= 2 ? "danger" : "neutral", chev: false }))
      : [{ icon: "star", t: E2("Todavía sin calificaciones de Mandao", "No errand ratings yet"), chev: false, compact: true }] });
  B.push({ type: "rows", k: E2("ÚLTIMAS ENTREGAS", "LATEST DELIVERIES"), cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: r.entregas.length ? r.entregas.map((e, i): Fila => ({ key: e.numero || `r${i}`, icon: e.numero ? "bag" : "lock", t: `${e.numero ? numVisible(e.numero) : E2("Reservado", "Private")} · ${e.negocio}`,
    s: [cuandoLugar(e.at, en, e.tz), e.prueba ? E2("prueba: ", "proof: ") + e.prueba.split(",").map((p) => pr[p] ?? p).join(" · ") : e.estado === "Entregado" ? E2("sin prueba", "no proof") : null, e.efectivo != null ? E2(`efectivo ${money(e.efectivo)} · al negocio ${money(e.alNegocio ?? 0)}${e.falto ? ` (faltaron ${money(e.falto)})` : ""} · propina ${money(e.efectivo - (e.alNegocio ?? 0))}`, `cash ${money(e.efectivo)} · to the business ${money(e.alNegocio ?? 0)}${e.falto ? ` (${money(e.falto)} short)` : ""} · tip ${money(e.efectivo - (e.alNegocio ?? 0))}`) : null].filter(Boolean).join(" · "),
    tag: est[e.estado] ?? e.estado.toUpperCase(), tone: e.estado === "Entregado" ? "signal" : "neutral", chev: false,
    acts: e.foto ? [{ l: E2("Ver foto", "See photo"), v: "secondary", icon: "image", onClick: () => window.open(`/api/entrega/foto/${e.foto}`, "_blank", "noopener") }] : undefined }))
    : [{ icon: "truck", t: E2("Todavía no tiene entregas", "No deliveries yet"), chev: false, compact: true }] });
  B.push({ type: "note", tone: "ink", icon: "shield", t: E2("El repartidor nunca ve el teléfono del cliente ni sus códigos. La foto de la entrega es privada: cada vez que alguien del equipo la abre, queda en la auditoría.", "The driver never sees the customer’s phone or their codes. The delivery photo is private: every time someone on the team opens it, it’s recorded in the audit log.") });
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /><Toast t={toast} desk={desk} /></div>;
}

/* dinero fijo: super admin (cifras de contabilidad del equipo, siempre con dos decimales) */
