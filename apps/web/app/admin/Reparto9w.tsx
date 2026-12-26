"use client";
/* 9w-9b · Super Admin › las pantallas del reparto que esperaban a su servidor: Envíos y Mandao (la lista y el detalle con la búsqueda, lo soltado antes de
   recoger, las llamadas y los cobros con «Devolver»), Pagos y Costos de los repartidores, Papeles por revisar (Colas) y Antecedentes (Confianza). Todo
   compuesto con los bloques del sistema (PanelBloques, ConfirmarMotivo), como Repartidores y Tarifas: ninguna pieza nueva (lo que faltó, en el informe).
   El servidor decide: la pantalla solo enseña lo que él devuelve y cada acción pide su motivo; ningún teléfono, dirección ni archivo se muestra. */
import { direccionDe } from "@/app/_buscar/ir";
import { refrescar } from "@/lib/nativo/senal";
import { PanelBloques, type PanelBloqueT as Bloque, type PanelFila as Fila } from "@tolatino/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ExpedienteTramo as ExpedienteT } from "@/lib/admin-disputas";
import type { AntecedenteFila, CadaSemana, CobroDia, CorridaSemana, Costos, Envio, FilaCadaSemana, FilaEnvio, FiltroEnvios, PagoFallido, TramoAdmin } from "@/lib/admin-reparto-9w";
import type { DocPorRevisar } from "@/lib/repartidor-papeles";
import { antDecidir, antRetirar, lkRevocar, papelEnlace, papelRevisar, repDevolver, repRevertirVarios, tramoQuitar } from "./acciones-reparto";
import type { PagoVarios, RevVarios } from "@/lib/revision-pasarela";
import type { FilaAlerta } from "@/lib/dinero-alertas";
import { alertaDecidir, alertaNota, alertaPreguntar } from "./acciones-conciliacion";
import { CONSULTA } from "./Planes";
import { cadaSemanaCambiar, envioCancelar, tramoCodigoAbrir, tramoRebuscar } from "./acciones-reparto-vivo";
import type { ResAdm } from "./acciones-colas";
import { ConfirmarMotivo, Toast, useAncho, useToast, type Confirmar } from "./Colas";
import { cuandoDlv, cuandoLugar } from "./Repartidores";
import { useE2 } from "./idioma-admin";
import { conRedAdm } from "@/lib/con-red";
import { abrirLlave } from "@/lib/llave-pantalla"; // Seguridad · S-65
import { usd } from "@/lib/dinero-comun";
import { numVisible } from "@/lib/reparto-comun";

type EF = (es: string, en: string) => string;
const money = (c: number) => usd(c);
const mins = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
/* 5 dic (revisión 9w-9b) · Nada crudo del proveedor ni de la base en pantalla: el código del banco, el motivo de una llamada, el resultado revisado y la
   ciudad salen en palabras, ES/EN; los conteos con su singular. */
const n1 = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
type Ciu = Record<string, string>;
/* Una fecha sin hora (AAAA-MM-DD: vence, se renueva) en palabras: «22 jun 2027». */
export const fechaCorta = (d: string, en = false) => /^\d{4}-\d\d-\d\d$/.test(d)
  ? new Intl.DateTimeFormat(en ? "en-US" : "es-US", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${d}T12:00:00Z`)).replace(/\./g, "") : d;
const ciudadDe = (ciu: Ciu, id: string) => ciu[id] ?? id.toUpperCase();
export const FALLO_PAGO = (E2: EF): Record<string, string> => ({
  account_closed: E2("la cuenta del banco está cerrada", "the bank account is closed"), account_frozen: E2("la cuenta del banco está congelada", "the bank account is frozen"),
  bank_account_restricted: E2("la cuenta del banco tiene restricciones", "the bank account is restricted"), bank_ownership_changed: E2("la cuenta del banco cambió de dueño", "the bank account changed owners"),
  could_not_process: E2("el banco no pudo procesarlo", "the bank could not process it"), debit_not_authorized: E2("el banco no autorizó el movimiento", "the bank did not authorize it"),
  declined: E2("el banco lo rechazó", "the bank declined it"), incorrect_account_holder_address: E2("la dirección del titular no coincide", "the account holder’s address does not match"),
  incorrect_account_holder_name: E2("el nombre del titular no coincide", "the account holder’s name does not match"), incorrect_account_holder_tax_id: E2("el número fiscal del titular no coincide", "the account holder’s tax ID does not match"),
  insufficient_funds: E2("no había saldo suficiente en Stripe", "there was not enough balance in Stripe"), invalid_account_number: E2("el número de cuenta no es válido", "the account number is not valid"),
  invalid_currency: E2("la cuenta no recibe dólares", "the account does not take dollars"), no_account: E2("esa cuenta del banco no existe", "that bank account does not exist"),
  unsupported_card: E2("esa tarjeta no recibe pagos al momento", "that card does not take instant payouts"),
});
export const falloPago = (E2: EF, codigo: string | null) => (codigo ? FALLO_PAGO(E2)[codigo] ?? E2("el banco lo devolvió", "the bank returned it") : null);
const FIN_LLAMADA = (E2: EF): Record<string, string> => ({
  viaje_terminado: E2("el viaje ya había terminado", "the trip had already ended"), apagada: E2("«Llamar» estaba apagado en la ciudad", "“Call” was off in the city"),
  sin_parte: E2("esa persona ya no está en el viaje", "that person is no longer on the trip"), tope_mes: E2("se llegó al tope del mes", "the monthly cap was reached"),
  sin_aviso: E2("el proveedor no avisó cómo terminó", "the provider never said how it ended"), sin_puente: E2("no se pudo conectar", "it could not connect"), error: E2("falla del proveedor", "provider error"),
  timeout: E2("no contestaron", "no answer"), no_answer: E2("no contestaron", "no answer"), user_busy: E2("ocupado", "busy"), call_rejected: E2("la rechazaron", "they declined it"),
  originator_cancel: E2("quien llamó colgó antes", "the caller hung up first"),
  // 9w-12o1 (B8) · El PIN que se pide cuando el número de quien llama no viene verificado.
  pin_malo: E2("marcó mal el PIN las veces que se permiten", "entered the wrong PIN too many times"), pin_tarde: E2("tardó en marcar el PIN", "took too long to enter the PIN"),
  pin_sin_marcar: E2("no marcó el PIN", "never entered the PIN"), colgo_pin: E2("colgó antes de marcar el PIN", "hung up before entering the PIN"),
  sin_pin: E2("el número no venía verificado y el intento no tenía PIN", "the number was not verified and the attempt had no PIN"),
});
const RESULTADO_ANT = (E2: EF): Record<string, string> => ({ clear: E2("sin nada que revisar", "clear"), consider: E2("con algo que revisar", "something to review") });

/* Las llamadas ocultas de un tramo o de un pedido, como filas (quién a quién por su papel, cuándo, cuánto duró, cuánto costó y cómo terminó). Nunca un número.
   10 dic (W4) · La usan el detalle del envío y «Ver llamadas» de un pedido de comida o mercado (Transacciones). */
export type LlamadaFila = { de: string; a: string; estado: string; creada: string; duracion: number | null; costoCents: number; motivo: string | null };
export function filasLlamadas(E2: EF, en: boolean, llamadas: LlamadaFila[], clave: string, vacio: string, tz: string): Bloque {
  const P = PAPEL(E2), LL = LLAMADA(E2), FL = FIN_LLAMADA(E2);
  return { type: "rows", k: E2("LLAMADAS", "CALLS"), items: llamadas.length ? llamadas.map((l, i): Fila => ({ key: `${clave}-${i}`, icon: "phone", t: E2(`${P[l.de] ?? l.de} a ${(P[l.a] ?? l.a).toLowerCase()}`, `${P[l.de] ?? l.de} to ${(P[l.a] ?? l.a).toLowerCase()}`),
    s: [cuandoLugar(l.creada, en, tz), l.duracion != null ? E2(`duró ${mins(l.duracion)}`, `lasted ${mins(l.duracion)}`) : null, l.costoCents ? money(l.costoCents) : null, l.motivo && l.estado !== "completed" ? FL[l.motivo] ?? null : null].filter(Boolean).join(" · "),
    tag: LL[l.estado] ?? l.estado, tone: l.estado === "failed" || l.estado === "blocked" ? "danger" : "neutral", chev: false }))
    : [{ icon: "phone", t: vacio, chev: false, compact: true }] };
}

const TRAMO = (E2: EF): Record<string, string> => ({
  scheduled: E2("PROGRAMADO", "SCHEDULED"), waiting_counterpart: E2("ESPERA A LA OTRA PERSONA", "WAITING FOR THE OTHER PERSON"), searching: E2("BUSCANDO REPARTIDOR", "LOOKING FOR A DRIVER"),
  offered: E2("OFRECIDO", "OFFERED"), accepted: E2("ACEPTADO", "ACCEPTED"), at_pickup: E2("EN LA RECOGIDA", "AT PICKUP"), picked_up: E2("RECOGIDO", "PICKED UP"), at_dropoff: E2("EN LA ENTREGA", "AT DROP-OFF"),
  delivered: E2("ENTREGADO", "DELIVERED"), returning: E2("VOLVIENDO", "RETURNING"), returned: E2("DEVUELTO", "RETURNED"), no_driver: E2("NADIE LO TOMÓ", "NO ONE TOOK IT"), cancelled: E2("CANCELADO", "CANCELLED"),
});
const PAPEL = (E2: EF): Record<string, string> => ({ customer: E2("Cliente", "Customer"), driver: E2("Repartidor", "Driver"), requester: E2("Quien pidió", "Requester"), business: E2("Negocio", "Business"), counterpart: E2("La otra persona", "The other person"), origin: E2("Quien envía", "Sender"), admin: E2("Equipo", "Team"), system: E2("Sistema", "System") });
const LLAMADA = (E2: EF): Record<string, string> => ({ intent: E2("PEDIDA", "REQUESTED"), expired: E2("VENCIÓ", "EXPIRED"), blocked: E2("BLOQUEADA", "BLOCKED"), pin: E2("ESPERA EL PIN", "WAITING FOR PIN"), bridging: E2("CONECTANDO", "CONNECTING"), connected: E2("EN LLAMADA", "ON CALL"), completed: E2("TERMINÓ", "COMPLETED"), missed: E2("NO CONTESTÓ", "MISSED"), failed: E2("FALLÓ", "FAILED") });
const OFERTA = (E2: EF): Record<string, string> => ({ accepted: E2("ACEPTÓ", "ACCEPTED"), declined: E2("RECHAZÓ", "DECLINED"), expired: E2("DEJÓ VENCER", "LET IT EXPIRE"), lost: E2("LA TOMÓ OTRO", "TAKEN BY ANOTHER"), cancelled: E2("SE CANCELÓ", "CANCELLED") });
const FASE = (E2: EF): Record<string, string> => ({ fijo: E2("equipo del negocio", "business team"), uno: E2("de uno en uno", "one by one"), tres: E2("a los más cercanos", "to the nearest"), directa: E2("directa del equipo", "direct from the team") });
const BUSQ = (E2: EF): Record<string, string> => ({ accepted: E2("aceptado", "accepted"), no_driver: E2("nadie lo tomó", "no one took it"), cancelled: E2("cancelado", "cancelled") });
const COBRO = (E2: EF): Record<string, string> => ({ leg: E2("Tramo", "Leg"), tip: E2("Propina", "Tip"), return: E2("Vuelta", "Return"), cancel: E2("Cancelación", "Cancellation") });
const PRUEBA = (E2: EF): Record<string, string> => ({ recogida: E2("Foto al recoger", "Pickup photo"), puerta: E2("Foto en la puerta", "Doorstep photo"), devuelto: E2("Foto al devolver", "Return photo"), codigo: E2("Código de quien recibe", "Recipient's code") });
/* 9w-12l2 · Los mensajes fijos del viaje (los que el repartidor manda desde su app: las mismas frases, sin texto libre) y «Cada semana». */
const FRASE = (E2: EF): Record<string, string> => ({ afuera: E2("Llegué, estoy afuera", "I’m here, I’m outside"), puerta: E2("Estoy en la puerta, ¿me abres?", "I’m at the door, can you open?"), direccion: E2("No encuentro la dirección", "I can’t find the address"), cinco: E2("Llego en unos 5 minutos", "About 5 minutes out"), nadie: E2("Nadie abre, espero unos minutos", "No one is answering, I’ll wait a few minutes") });
const A_QUIEN = (E2: EF): Record<string, string> => ({ requester: E2("a quien lo pidió", "to the requester"), business: E2("al negocio", "to the business") });
const DIA = (E2: EF): string[] => [E2("domingo", "Sunday"), E2("lunes", "Monday"), E2("martes", "Tuesday"), E2("miércoles", "Wednesday"), E2("jueves", "Thursday"), E2("viernes", "Friday"), E2("sábado", "Saturday")];
const CADA = (E2: EF): Record<string, string> => ({ active: E2("ACTIVO", "ACTIVE"), paused: E2("PAUSADO", "PAUSED"), ended: E2("TERMINADO", "ENDED") });
const ROL_LINK = (E2: EF): Record<string, string> => ({ counterpart: E2("La otra persona", "The other person"), origin: E2("Quien envía", "The sender"), follow: E2("Seguimiento compartido", "Shared tracking") });
const PAGO = (E2: EF): Record<string, string> => ({ pending: E2("PENDIENTE", "PENDING"), held: E2("RETENIDO", "HELD"), captured: E2("COBRADO", "CHARGED"), released: E2("SOLTADO", "RELEASED"), refunded: E2("DEVUELTO", "REFUNDED"), partially_refunded: E2("DEVUELTO EN PARTE", "PARTLY REFUNDED"), failed: E2("FALLÓ", "FAILED") });

function Marco({ conf, setConf, eyebrow, titulo, onDone, children, toast, desk }: { conf: Confirmar | null; setConf: (c: Confirmar | null) => void; eyebrow: string; titulo: string; onDone: (r: ResAdm) => void; children: React.ReactNode; toast: string | null; desk: boolean }) {
  if (conf) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
      <ConfirmarMotivo objeto={titulo} c={conf} desk={desk} onBack={() => setConf(null)} onDone={onDone} />
      <Toast t={toast} desk={desk} />
    </div>);
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>{children}<Toast t={toast} desk={desk} /></div>;
}

/* ════════════════════ Transacciones › Envíos y Mandao: la lista ════════════════════ */
export function EnviosLista({ filas, mas, q, antes, ciu = {}, f: fl = { estado: "", servicio: "", ciudad: "", negocio: "", repartidor: "" }, quien = null, cuenta = { nadie: 0, buscando: 0 }, ciudades = [] }: { filas: FilaEnvio[]; mas: string | null; q: string; antes: string | null; ciu?: Ciu; f?: FiltroEnvios; quien?: string | null; cuenta?: { nadie: number; buscando: number; codigo?: number }; ciudades?: string[] }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), T = TRAMO(E2);
  const [txt, setTxt] = useState(q), [neg, setNeg] = useState(fl.negocio);
  useEffect(() => setTxt(q), [q]); // ADM-14 · la caja sigue a la búsqueda de la dirección (volver atrás)
  // 9w-12q2 · Los filtros viajan por la URL (estado, servicio, ciudad, negocio) junto con la búsqueda por número; cambiar uno vuelve al principio (sin cursor).
  const ir = async (p: Record<string, string | null>) => { const u = new URLSearchParams(); const v = { q: q || null, antes, estado: fl.estado || null, servicio: fl.servicio || null, ciudad: fl.ciudad || null, negocio: fl.negocio || null, repartidor: fl.repartidor || null, ...p }; for (const [k, x] of Object.entries(v)) if (x) u.set(k, x); const h = await direccionDe("/admin/transacciones/envios", u); if (h) router.push(h); };
  const en = E2("", "x") === "x";
  const B: Bloque[] = [
    { type: "head", eye: E2("TRANSACCIONES", "TRANSACTIONS"), t: E2("Envíos y Mandao", "Deliveries and Errands"), s: E2("Cada envío con sus tramos: la búsqueda del repartidor, las llamadas, los cobros y lo que se puede corregir.", "Every delivery with its legs: the driver search, the calls, the charges and what can be fixed."), onBack: () => router.push("/admin/transacciones"), h1: desk ? 26 : 22 },
    { type: "search", val: txt, ph: E2("# de envío o Mandao", "Delivery or errand #"), onChange: (v: string) => setTxt(v.slice(0, 24)), onClear: () => { setTxt(""); ir({ q: null, antes: null }); }, link: E2("Buscar", "Search"), onLink: () => ir({ q: txt.trim() || null, antes: null }) } as Bloque,
    { type: "search", val: neg, ph: E2("Negocio (parte del nombre)", "Business (part of the name)"), onChange: (v: string) => setNeg(v.slice(0, 40)), onClear: () => { setNeg(""); ir({ negocio: null, antes: null }); }, link: E2("Filtrar", "Filter"), onLink: () => ir({ negocio: neg.trim() || null, antes: null }) } as Bloque,
    { type: "chips", items: ([["", E2("Todos", "All")], ["nadie", `${E2("Nadie lo tomó", "No one took it")}${cuenta.nadie ? ` · ${cuenta.nadie}` : ""}`], ["buscando", `${E2("Buscando", "Looking")}${cuenta.buscando ? ` · ${cuenta.buscando}` : ""}`], ["codigo", `${E2("Código bloqueado", "Code locked")}${cuenta.codigo ? ` · ${cuenta.codigo}` : ""}`], ["curso", E2("En curso", "In progress")], ["delivered", E2("Entregados", "Delivered")], ["returned", E2("Devueltos", "Returned")], ["cancelled", E2("Cancelados", "Cancelled")]] as const).map(([k, l]) => ({ l, v: fl.estado === k ? "selected" : "filter", onClick: () => ir({ estado: k || null, antes: null }) })) } as Bloque,
    { type: "chips", items: ([["", E2("Envío y Mandao", "Delivery and errand")], ["envio", E2("Envío", "Delivery")], ["mandao", E2("Mandao", "Errand")]] as const).map(([k, l]) => ({ l, v: fl.servicio === k ? "selected" : "filter", onClick: () => ir({ servicio: k || null, antes: null }) })) } as Bloque,
  ];
  // 9w-12r2 · El filtro por repartidor llega por la URL (el enlace «Ver sus envíos» del 360°): una ficha con su nombre que lo quita.
  if (fl.repartidor) B.push({ type: "chips", items: [{ l: E2(`Repartidor: ${quien ?? "—"} · quitar`, `Driver: ${quien ?? "—"} · clear`), v: "selected", onClick: () => ir({ repartidor: null, antes: null }) }] } as Bloque);
  if (ciudades.length > 1) B.push({ type: "chips", items: [["", E2("Todas las ciudades", "All cities")], ...ciudades.map((c) => [c, ciudadDe(ciu, c)] as const)].map(([k, l]) => ({ l, v: fl.ciudad === k ? "selected" : "filter", onClick: () => ir({ ciudad: k || null, antes: null }) })) } as Bloque);
  B.push(filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filas.map((f): Fila => ({ key: f.cursor, icon: f.reservado ? "lock" : f.servicio === "mandao" ? "bag" : "truck",
    t: `${f.servicio === "mandao" ? E2("Mandao", "Errand") : E2("Envío", "Delivery")} ${f.reservado ? `· ${E2("Reservado", "Private")}` : numVisible(f.numero)}${f.negocio ? ` · ${f.negocio}` : ""}`,
    s: [ciudadDe(ciu, f.ciudad), cuandoLugar(f.creado, en, f.tz), f.estados.map((e) => T[e] ?? e).join(" → ")].filter(Boolean).join(" · "), tag: f.bloqueado ? E2("CÓDIGO BLOQUEADO", "CODE LOCKED") : f.estados.some((e) => e === "no_driver") ? E2("NADIE LO TOMÓ", "NO ONE TOOK IT") : null, tone: "danger", chev: true,
    onClick: f.numero ? () => router.push(`/admin/transacciones/envio/${encodeURIComponent(f.numero)}`) : undefined })) }
    : { type: "empty", icon: "truck", t: E2("Ningún envío con eso", "No delivery matches"), s: q || fl.estado || fl.servicio || fl.ciudad || fl.negocio || fl.repartidor ? E2("Revisa el número o quita la búsqueda y los filtros.", "Check the number or clear the search and the filters.") : E2("Cuando un negocio pida un Envío o alguien un Mandao, sale aquí.", "When a business requests a delivery or someone an errand, it shows here.") });
  B.push({ type: "acts", items: [{ l: E2("Mandaos «Cada semana»", "Weekly errands"), v: "secondary", icon: "calendar", onClick: () => router.push("/admin/transacciones/cada-semana") }] });
  if (mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => ir({ antes: mas }) }] });
  if (antes) B.push({ type: "acts", items: [{ l: E2("Volver al principio", "Back to the start"), v: "secondary", onClick: () => ir({ antes: null }) }] });
  return <div style={{ display: "flex", flexDirection: "column", gap: 14 }}><PanelBloques bloques={B} h1={desk ? 26 : 22} /></div>;
}

/* 9w-12i4 · Una prueba del tramo (foto al recoger, en la puerta, al devolver, o el código verificado): la usan el detalle del envío y el expediente de la disputa.
   La foto es privada: «Ver foto» la abre por la ruta que revisa permiso y ciudad y deja el renglón de auditoría de quién la vio. */
type PruebaFila = { id: string; tipo: string; foto: string | null; purgada: boolean; repartidor?: string | null; en: string };
const filaPrueba = (E2: EF, cuando: (iso: string) => string, PR: Record<string, string>, x: PruebaFila, puedeFotos: boolean): Fila => ({ key: `p${x.id}`, icon: x.tipo === "codigo" ? "lock" : "image", t: PR[x.tipo] ?? x.tipo,
  s: [x.repartidor, cuando(x.en), x.tipo === "codigo" ? E2("verificado", "verified") : null].filter(Boolean).join(" · "), tag: x.purgada ? E2("YA SE QUITÓ", "REMOVED") : x.tipo === "codigo" ? E2("VERIFICADO", "VERIFIED") : null, tone: "neutral", chev: false,
  acts: x.foto && !x.purgada && puedeFotos ? [{ l: E2("Ver foto", "See photo"), v: "secondary", icon: "image", onClick: () => window.open(`/api/entrega/foto/${x.foto}`, "_blank", "noopener") }] : undefined });

/* ════════════════════ Transacciones › Envíos y Mandao: el detalle ════════════════════ */
export function EnvioDetalle({ e, ciu = {} }: { e: Envio; ciu?: Ciu }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x", cuando = (iso: string) => cuandoLugar(iso, en, e.tz);
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); refrescar(router); };
  const T = TRAMO(E2), P = PAPEL(E2), LL = LLAMADA(E2), OF = OFERTA(E2), FA = FASE(E2), BU = BUSQ(E2), CO = COBRO(E2), PG = PAGO(E2), FL = FIN_LLAMADA(E2);
  const titulo = `${e.servicio === "mandao" ? E2("Mandao", "Errand") : E2("Envío", "Delivery")} ${numVisible(e.numero)}`;
  const quitar = (t: TramoAdmin) => setConf({ titulo: E2(`Quitar y reasignar · tramo ${t.seq}`, `Remove and reassign · leg ${t.seq}`), cta: E2("Quitar y buscar otro", "Remove and look for another"), peligro: true,
    sub: E2("Quita al repartidor de este tramo (antes de recoger) y vuelve a buscar. A quien se lo quitas no se le sanciona. El motivo queda en el tramo y en la auditoría.", "Removes the driver from this leg (before pickup) and it looks again. The driver is not sanctioned. The reason stays on the leg and in the audit log."),
    plantillas: [E2("El repartidor no avanza hacia la recogida", "The driver is not moving toward the pickup"), E2("El repartidor pidió que lo cambiemos", "The driver asked us to change them"), E2("El negocio pidió otro repartidor", "The business asked for another driver")], nota: "interna", hacer: (m) => tramoQuitar(t.id, m) });
  const abrirCodigo = (t: TramoAdmin) => setConf({ titulo: E2(`Abrir el código · tramo ${t.seq}`, `Open the code · leg ${t.seq}`), cta: E2("Abrir el código", "Open the code"),
    sub: E2("El repartidor se equivocó cinco veces y el código quedó bloqueado. Esto reinicia sus intentos (el código no cambia y el historial se queda) y se le avisa que puede escribirlo otra vez. Solo se abre una vez por tramo. El motivo queda en la auditoría.", "The driver got it wrong five times and the code locked. This resets the attempts (the code does not change and the history stays) and the driver is told they can enter it again. It only opens once per leg. The reason stays in the audit log."),
    plantillas: [E2("El repartidor y quien recibe confirman que se equivocó al escribirlo", "The driver and the recipient confirm it was a typing mistake"), E2("Quien recibe tenía el código y no lo encontraba", "The recipient had the code but could not find it")], nota: "interna", hacer: (m) => tramoCodigoAbrir(t.id, m) });
  const devolver = (c: TramoAdmin["cobros"][number]) => { const suya = abrirLlave("devolucion_tramo", c.id), resto = c.porDevolver; setConf({ titulo: E2(`Devolver al cliente · ${CO[c.clase] ?? c.clase}`, `Refund the customer · ${CO[c.clase] ?? c.clase}`), cta: E2("Devolver", "Refund"), peligro: true,
    sub: E2(`Cobrado ${money(c.monto)}, devuelto ${money(c.devuelto)}. Al repartidor no se le quita nada: To’Latino lo absorbe. Un reclamo al repartidor es aparte (en su 360°). Si pasa lo que se devuelve sin segunda firma, espera a que otra persona del equipo la apruebe. Queda en la auditoría.`, `Charged ${money(c.monto)}, refunded ${money(c.devuelto)}. Nothing is taken from the driver: To’Latino absorbs it. A clawback from the driver is separate (in their 360°). If it is over what can be refunded without a second signature, it waits for another team member to approve it. It’s in the audit log.`),
    valor: { k: E2("MONTO EN DÓLARES", "AMOUNT IN DOLLARS"), dinero: true, ini: (resto / 100).toFixed(2), max: 14 },
    plantillas: [E2("El repartidor no llegó a la recogida", "The driver never reached the pickup"), E2("El envío llegó dañado", "The delivery arrived damaged"), E2("Cobro duplicado", "Duplicate charge")], nota: "interna", hacer: (m, _x, v) => suya.mandar((llave) => conRedAdm(() => repDevolver(c.id, v, m, llave, resto), E2("", "x") === "x", { repetible: true }), (t) => ({ ok: false as const, mensaje: E2(t.es, t.en) })) }); };
  const PR = PRUEBA(E2), RL = ROL_LINK(E2);
  const revocar = (l: Envio["links"][number]) => setConf({ titulo: E2(`Revocar el link · ${RL[l.rol] ?? l.rol}`, `Revoke the link · ${RL[l.rol] ?? l.rol}`), cta: E2("Revocar", "Revoke"), peligro: true,
    sub: E2("El link deja de abrir en el acto; la persona verá «Este link ya no abre». El envío sigue su camino y se le puede mandar otro link desde quien lo pidió. El motivo queda en la auditoría.", "The link stops opening right away; the person will see “This link no longer opens”. The delivery carries on and the requester can send another link. The reason stays in the audit log."),
    plantillas: [E2("El link llegó a quien no era", "The link reached the wrong person"), E2("Quien pidió me pidió revocarlo", "The requester asked me to revoke it"), E2("Se compartió por error", "It was shared by mistake")], nota: "interna", hacer: (m) => lkRevocar(l.id, m) });
  // 9w-12i4 · «Cancelar» el envío entero y «Volver a buscar» un tramo que nadie tomó (plan §6.5): con motivo; cancelar no cobra nada.
  // 9w-12p2 · «Cancelar con devolución» (plan §6.5): si los tramos que se cancelan ya tienen algo cobrado, la misma hoja ofrece devolverlo (encendido de entrada;
  // se puede apagar). Lo que se ofrece es lo que falta por devolver según el servidor (porDevolver); al guardar, el servidor vuelve a decidir cada monto.
  const aDevolver = e.tramos.filter((t) => !["delivered", "returned", "cancelled"].includes(t.estado)).flatMap((t) => t.cobros).reduce((n, c) => n + (c.porDevolver ?? 0), 0);
  const cancelar = () => { const suya = aDevolver > 0 ? abrirLlave("cancelar_envio", e.numero) : null; setConf({ titulo: E2(`Cancelar ${titulo}`, `Cancel ${titulo}`), cta: E2("Cancelar el envío", "Cancel the delivery"), peligro: true,
    sub: aDevolver > 0
      ? E2(`Cancela todos los tramos que siguen en pie (sin repartidor en camino) y suelta lo retenido. Ya se cobraron ${money(aDevolver)} de esos tramos: con «Cancelar y devolver» se le devuelven al cliente en la misma acción (al repartidor no se le quita nada); si pasa lo que se devuelve sin segunda firma, espera a que otra persona del equipo la apruebe. Si es un Mandao, avisamos a quien lo pidió. El motivo queda en la auditoría.`,
          `Cancels every leg still in progress (with no driver on the way) and releases what was held. ${money(aDevolver)} was already charged on those legs: with “Cancel and refund” it is refunded to the customer in the same action (nothing is taken from the driver); if it is over what can be refunded without a second signature, it waits for another team member to approve it. If it is an errand, we let the requester know. The reason stays in the audit log.`)
      : E2("Cancela todos los tramos que siguen en pie (sin repartidor en camino) y suelta lo retenido. No se le cobra nada a nadie. Si es un Mandao, avisamos a quien lo pidió. El motivo queda en la auditoría.", "Cancels every leg still in progress (with no driver on the way) and releases what was held. Nobody is charged. If it is an errand, we let the requester know. The reason stays in the audit log."),
    ...(aDevolver > 0 ? { elegir: { label: E2(`LO YA COBRADO · ${money(aDevolver)}`, `ALREADY CHARGED · ${money(aDevolver)}`), items: [{ k: "devolver", l: E2(`Cancelar y devolver ${money(aDevolver)}`, `Cancel and refund ${money(aDevolver)}`) }, { k: "no", l: E2("Cancelar sin devolver", "Cancel without refunding") }], ini: "devolver" } } : {}),
    plantillas: [E2("Quien lo pidió nos pidió cancelarlo", "The requester asked us to cancel it"), E2("No hay repartidor y no se va a conseguir", "There is no driver and none will be found"), E2("El negocio nos pidió cancelarlo", "The business asked us to cancel it")], nota: "interna",
    hacer: (m, x) => (suya && x === "devolver" ? suya.mandar((llave) => conRedAdm(() => envioCancelar(e.numero, m, llave), E2("", "x") === "x", { repetible: true }), (t) => ({ ok: false as const, mensaje: E2(t.es, t.en) })) : envioCancelar(e.numero, m, "")) }); };
  const rebuscar = (t: TramoAdmin) => setConf({ titulo: E2(`Volver a buscar · tramo ${t.seq}`, `Search again · leg ${t.seq}`), cta: E2("Volver a buscar", "Search again"), peligro: false,
    sub: E2("Nadie tomó este tramo. Abre la búsqueda otra vez con la primera ronda de repartidores. El motivo queda en el tramo y en la auditoría.", "Nobody took this leg. It reopens the search with the first round of drivers. The reason stays on the leg and in the audit log."),
    plantillas: [E2("El negocio pidió que se intente otra vez", "The business asked to try again"), E2("Ahora hay más repartidores en línea", "More drivers are online now"), E2("Quien lo pidió cambió la hora", "The requester changed the time")], nota: "interna", hacer: (m) => tramoRebuscar(t.id, m) });
  const cs = e.cadaSemana, CA = CADA(E2), DI = DIA(E2), FR = FRASE(E2), AQ = A_QUIEN(E2);
  const cambiarCada = (a: "paused" | "ended") => setConf(cadaConf(E2, cs!.id, a, cs!.plantilla ? e.numero : cs!.numero));
  const B: Bloque[] = [
    { type: "head", eye: E2(`ENVÍOS Y MANDAO · ${ciudadDe(ciu, e.ciudad).toUpperCase()}`, `DELIVERIES AND ERRANDS · ${ciudadDe(ciu, e.ciudad).toUpperCase()}`), t: titulo, s: [e.negocio, cuando(e.creado)].filter(Boolean).join(" · "), onBack: () => router.push("/admin/transacciones/envios"), h1: desk ? 26 : 22 },
  ];
  if (e.suyo) B.push({ type: "note", tone: "warn", icon: "lock", t: E2("En este envío está tu cuenta o un negocio tuyo (lo pidió, lo lleva o es su negocio): lo decide otra persona del equipo, así que salen sin acciones.", "Your account or a business of yours is part of this delivery (it requested it, delivers it or is its business): another team member decides it, so it shows without actions.") });
  if (e.puede.cancelar) B.push({ type: "acts", items: [{ l: E2("Cancelar el envío", "Cancel the delivery"), v: "danger", icon: "close", onClick: cancelar }] });
  // Revisión de Opus (9w-12i4) · Con un repartidor en camino el equipo no cancela: cancelar gratis le quitaría lo de la cancelación.
  else if (e.enCamino && !e.suyo) B.push({ type: "note", tone: "info", icon: "info", t: E2("Un repartidor va en camino: el equipo no cancela gratis (le quitaría lo de la cancelación). Quien lo pidió cancela desde su app; si el problema es el repartidor, «Quitar y reasignar».", "A driver is on the way: the team does not cancel for free (the driver would lose the cancellation fee). The requester cancels from their app; if the problem is the driver, “Remove and reassign”.") });
  if (e.calificacion) B.push({ type: "rows", k: E2("CALIFICACIÓN DEL MANDAO", "ERRAND RATING"), items: [{ key: "cal", icon: "star", t: E2(`${e.calificacion.estrellas} de 5`, `${e.calificacion.estrellas} of 5`),
    s: [e.calificacion.repartidor && e.calificacion.repartidor !== "—" ? E2(`repartidor ${e.calificacion.repartidor}`, `driver ${e.calificacion.repartidor}`) : null, cuando(e.calificacion.en), e.calificacion.conNota ? E2("con comentario (no se muestra aquí)", "with a comment (not shown here)") : null].filter(Boolean).join(" · "),
    tag: e.calificacion.estrellas <= 2 ? E2("BAJA", "LOW") : null, tone: e.calificacion.estrellas <= 2 ? "danger" : "neutral", chev: false }] });
  if (cs) B.push({ type: "rows", k: E2("CADA SEMANA", "WEEKLY"), items: [{ key: `cs${cs.id}`, icon: "calendar", t: E2(`Cada ${DI[cs.dia]} · ${cs.desde} a ${cs.hasta}`, `Every ${DI[cs.dia]} · ${cs.desde} to ${cs.hasta}`),
    s: [cs.plantilla ? E2("este Mandao es la plantilla", "this errand is the template") : E2(`nació del Mandao ${numVisible(cs.numero)}`, `born from errand ${numVisible(cs.numero)}`), cs.estado === "active" && cs.proxima ? E2(`próximo ${fechaCorta(cs.proxima)}`, `next ${fechaCorta(cs.proxima, true)}`) : null, cs.termino ? E2(`terminó ${cuando(cs.termino)}`, `ended ${cuando(cs.termino)}`) : null, cs.motivo].filter(Boolean).join(" · "),
    tag: CA[cs.estado], tone: cs.estado === "active" ? "signal" : "neutral", chev: false,
    acts: e.puede.cadaSemana && cs.estado !== "ended" ? [...(cs.estado === "active" ? [{ l: E2("Pausar", "Pause"), v: "secondary" as const, icon: "clock", onClick: () => cambiarCada("paused") }] : []), { l: E2("Terminar", "End"), v: "danger" as const, icon: "close", onClick: () => cambiarCada("ended") }] : undefined }] });
  for (const t of e.tramos) {
    B.push({ type: "group", k: E2(`TRAMO ${t.seq} · ${T[t.estado] ?? t.estado}`, `LEG ${t.seq} · ${T[t.estado] ?? t.estado}`), first: t.seq === 1 });
    B.push({ type: "kv", cols: desk ? 4 : 2, items: [
      { k: E2("REPARTIDOR", "DRIVER"), v: t.repartidor ?? E2("Sin repartidor", "No driver") }, { k: E2("DESDE", "SINCE"), v: cuando(t.desde) },
      { k: E2("GANA EL REPARTIDOR", "DRIVER EARNS"), v: t.pagoRepartidor == null ? "—" : money(t.pagoRepartidor) }, { k: E2("CARGO AL CLIENTE", "CUSTOMER FEE"), v: t.cargoCliente == null ? "—" : money(t.cargoCliente) },
    ] });
    if (t.puedeQuitar && e.puede.quitar) B.push({ type: "acts", items: [{ l: E2("Quitar y reasignar", "Remove and reassign"), v: "danger", icon: "users", onClick: () => quitar(t) }] });
    // 9w-12q1 · El código de entrega bloqueado: la nota y «Abrir el código» (una vez por tramo; la base lo decide).
    if (t.codigoBloqueado) B.push({ type: "note", tone: "warn", icon: "lock", t: t.codigoAbierto
      ? E2("El código se volvió a bloquear después de abrirlo una vez: ya no se abre otra vez. Si no puede entregar, el repartidor marca «Nadie recibe» y lo lleva de vuelta.", "The code locked again after being opened once: it does not open again. If the driver cannot deliver, they mark “No one is there” and take it back.")
      : E2("El código de entrega está bloqueado por intentos equivocados. El repartidor no lo abre solo: el equipo lo abre con «Abrir el código», con su motivo.", "The delivery code is locked after wrong attempts. The driver cannot open it alone: the team opens it with “Open the code”, with a reason.") });
    if (t.puedeAbrirCodigo) B.push({ type: "acts", items: [{ l: E2("Abrir el código", "Open the code"), v: "secondary", icon: "lock", onClick: () => abrirCodigo(t) }] });
    if (t.codigoAbierto && !t.codigoBloqueado) B.push({ type: "note", tone: "info", icon: "info", t: E2(`Código abierto ${cuandoDlv(t.codigoAbierto.en, en)} por ${t.codigoAbierto.por} (llevaba ${t.codigoAbierto.intentos} intentos): ${t.codigoAbierto.motivo}`, `Code opened ${cuandoDlv(t.codigoAbierto.en, en)} by ${t.codigoAbierto.por} (it had ${t.codigoAbierto.intentos} attempts): ${t.codigoAbierto.motivo}`) });
    if (t.puedeRebuscar) B.push({ type: "acts", items: [{ l: E2("Volver a buscar", "Search again"), v: "secondary", icon: "search", onClick: () => rebuscar(t) }] });
    if (t.conTarjeta) B.push({ type: "note", tone: "info", icon: "info", t: E2("Nadie lo tomó. Se paga con la tarjeta de quien lo pidió y ese dinero se suelta solo: no se vuelve a buscar sin él. Cancélalo, y quien lo pidió puede pedirlo otra vez.", "Nobody took it. It is paid with the requester’s card and that money is released on its own: it is not searched again without it. Cancel it, and the requester can order it again.") });
    // La búsqueda (solo lectura): a quién se le ofreció, en qué fase, qué dijo y cuánto tardaba en llegar.
    B.push(t.busquedas.length ? { type: "rows", k: E2("LA BÚSQUEDA", "THE SEARCH"), items: t.busquedas.flatMap((b): Fila[] => [
      { key: `b${b.id}`, icon: "search", t: E2(`Búsqueda · ${b.resultado ? BU[b.resultado] ?? b.resultado : "abierta"}`, `Search · ${b.resultado ? BU[b.resultado] ?? b.resultado : "open"}`), s: E2(`Empezó ${cuando(b.inicio)} · vence ${cuando(b.vence)}${b.fin ? ` · cerró ${cuando(b.fin)}` : ""}`, `Started ${cuando(b.inicio)} · expires ${cuando(b.vence)}${b.fin ? ` · closed ${cuando(b.fin)}` : ""}`), tag: b.fin ? null : E2("ABIERTA", "OPEN"), tone: "action", chev: false },
      ...b.ofrecidos.map((o): Fila => ({ key: `o${b.id}-${o.oferta}-${o.repartidor}`, icon: "truck", compact: true, t: o.repartidor,
        s: [o.fase ? FA[o.fase] ?? o.fase : null, o.ronda ? E2(`ronda ${o.ronda}`, `round ${o.ronda}`) : null, o.eta != null ? E2(`llega en ${mins(o.eta)}`, `arrives in ${mins(o.eta)}`) : null, o.motivo, o.decidido ? cuando(o.decidido) : null].filter(Boolean).join(" · "),
        tag: o.resultado ? OF[o.resultado] ?? o.resultado : E2("ESPERANDO", "WAITING"), tone: o.resultado === "accepted" ? "signal" : "neutral", chev: false })),
    ]) } : { type: "rows", k: E2("LA BÚSQUEDA", "THE SEARCH"), items: [{ icon: "search", t: E2("Todavía no se buscó repartidor", "No driver search yet"), chev: false, compact: true }] });
    // La línea del tramo: «soltó antes de recoger» con su motivo, sin tono de sanción.
    B.push({ type: "rows", k: E2("LÍNEA DEL TRAMO", "LEG TIMELINE"), items: t.eventos.length ? t.eventos.map((x): Fila => ({ key: x.id, icon: x.suelta ? "clock" : "clock",
      t: `${x.de ? `${T[x.de] ?? x.de} → ` : ""}${T[x.a] ?? x.a}`, s: [`${P[x.papel] ?? x.papel}${x.quien !== "—" && x.papel !== "system" ? ` · ${x.quien}` : ""}`, cuando(x.en), x.nota].filter(Boolean).join(" · "),
      tag: x.suelta ? E2("SOLTÓ ANTES DE RECOGER", "RELEASED BEFORE PICKUP") : null, tone: "neutral", chev: false }))
      : [{ icon: "clock", t: E2("Sin movimientos", "No movements"), chev: false, compact: true }] });
    if (t.eventos.some((x) => x.suelta)) B.push({ type: "note", tone: "info", icon: "info", t: E2("«Soltó antes de recoger» es una línea del tramo con su motivo: no es una sanción. Después de recoger ya no se suelta (va por «Problema» y Soporte).", "“Released before pickup” is a line on the leg with its reason: it is not a sanction. After pickup it can no longer be released (it goes through “Problem” and Support).") });
    B.push({ type: "rows", k: E2("COBROS", "CHARGES"), items: t.cobros.length ? t.cobros.map((c): Fila => ({ key: `c${c.id}`, icon: "card", t: `${CO[c.clase] ?? c.clase} · ${money(c.monto)}`,
      s: [c.repartidor, c.devuelto ? E2(`devuelto ${money(c.devuelto)}`, `refunded ${money(c.devuelto)}`) : null, c.simulado ? E2("simulado", "simulated") : null].filter(Boolean).join(" · "), tag: PG[c.estado] ?? c.estado, tone: c.estado === "failed" ? "danger" : "neutral", chev: false,
      acts: e.puede.devolver && (c.estado === "captured" || c.estado === "partially_refunded") && c.porDevolver > 0 ? [{ l: E2("Devolver al cliente", "Refund the customer"), v: "secondary", icon: "card", onClick: () => devolver(c) }] : undefined }))
      : [{ icon: "card", t: E2("Sin cobros", "No charges"), chev: false, compact: true }] });
    // 9w-12h3 · La evidencia del tramo (solo lectura): la foto al recoger, en la puerta y al devolver, y que el código se verificó (nunca su valor). La foto es privada:
    // «Ver foto» la abre por la ruta que revisa permiso y ciudad y deja el renglón de auditoría de quién la vio.
    B.push({ type: "rows", k: E2("EVIDENCIA", "EVIDENCE"), items: t.pruebas.length ? t.pruebas.map((x) => filaPrueba(E2, cuando, PR, x, e.puede.fotos)) : [{ icon: "image", t: E2("Todavía sin evidencia", "No evidence yet"), chev: false, compact: true }] });
    // 9w-12l2 · Los mensajes fijos del viaje (los intentos de contacto que «Nadie recibe» exige): qué frase, a quién, en qué paso y cuándo. Nunca un teléfono.
    B.push({ type: "rows", k: E2("MENSAJES DEL VIAJE", "TRIP MESSAGES"), items: t.contactos.length ? t.contactos.map((c): Fila => ({ key: `m${c.id}`, icon: "chat", t: FR[c.frase] ?? c.frase,
      s: [AQ[c.para] ?? c.para, T[c.paso] ?? c.paso, c.repartidor && c.repartidor !== "—" ? c.repartidor : null, cuando(c.en)].filter(Boolean).join(" · "), tag: c.frase === "nadie" ? E2("NADIE RECIBE", "NO ONE RECEIVES") : null, tone: "neutral", chev: false }))
      : [{ icon: "chat", t: E2("Sin mensajes del repartidor en este tramo", "No driver messages on this leg"), chev: false, compact: true }] });
    // 9w-12m2 · Los intentos que la geocerca rechazó (el repartidor tocó el paso lejos del lugar o sin su ubicación): el paso, la clase, el radio y cuándo. Nunca una posición.
    B.push({ type: "rows", k: E2("INTENTOS FUERA DEL LUGAR", "ATTEMPTS OUTSIDE THE PLACE"), items: t.fueraDeZona.length ? t.fueraDeZona.map((f): Fila => ({ key: `z${f.id}`, icon: "pin",
      t: f.razon === "lejos" ? E2(`Tocó «${T[f.paso] ?? f.paso}» lejos del lugar`, `Tapped “${T[f.paso] ?? f.paso}” far from the place`) : E2(`Tocó «${T[f.paso] ?? f.paso}» sin su ubicación`, `Tapped “${T[f.paso] ?? f.paso}” without its location`),
      s: [f.radio ? E2(`rige ${f.radio} m`, `${f.radio} m applies`) : null, f.repartidor && f.repartidor !== "—" ? f.repartidor : null, cuando(f.en)].filter(Boolean).join(" · "), tag: f.razon === "lejos" ? E2("LEJOS", "FAR") : E2("SIN UBICACIÓN", "NO LOCATION"), tone: "neutral", chev: false }))
      : [{ icon: "pin", t: E2("Ningún intento fuera del lugar en este tramo", "No attempts outside the place on this leg"), chev: false, compact: true }] });
    // Las llamadas: quién a quién (por papel), el estado, la duración y el costo. Nunca un número de teléfono.
    B.push(filasLlamadas(E2, en, t.llamadas, `l${t.id}`, E2("Sin llamadas en este tramo", "No calls on this leg"), e.tz));
  }
  // 9w-12h3 · Los links del envío: quién, cuándo vence, si lo abrieron y si ya hicieron su parte. Nunca el link ni su huella. Revocar pide su motivo.
  B.push({ type: "group", k: E2("LINKS DEL ENVÍO", "DELIVERY LINKS") });
  B.push({ type: "rows", items: e.links.length ? e.links.map((l): Fila => ({ key: `k${l.id}`, icon: "share", t: RL[l.rol] ?? l.rol,
    s: [E2(`creado ${cuando(l.creado)}`, `created ${cuando(l.creado)}`), E2(`vence ${cuando(l.vence)}`, `expires ${cuando(l.vence)}`), l.abierto ? E2(`abierto ${n1(l.aperturas, "vez", "veces")}`, `opened ${n1(l.aperturas, "time", "times")}`) : E2("sin abrir", "not opened"), l.actuo ? E2("ya puso su parte", "already did their part") : null].filter(Boolean).join(" · "),
    tag: l.revocado ? E2("REVOCADO", "REVOKED") : l.vivo ? E2("VIVO", "LIVE") : E2("VENCIDO", "EXPIRED"), tone: l.vivo ? "signal" : "neutral", chev: false,
    acts: l.vivo && e.puede.revocar ? [{ l: E2("Revocar link", "Revoke link"), v: "danger", icon: "lock", onClick: () => revocar(l) }] : undefined }))
    : [{ icon: "share", t: E2("Este envío no tiene links", "This delivery has no links"), chev: false, compact: true }] });
  B.push({ type: "note", tone: "ink", icon: "shield", t: E2("Las llamadas pasan por un número de To’Latino: aquí solo se ve quién llamó a quién, cuánto duró y cuánto costó, nunca un teléfono.", "Calls go through a To’Latino number: here you only see who called whom, how long it lasted and what it cost, never a phone number.") });
  return <Marco conf={conf} setConf={setConf} eyebrow={E2("ENVÍOS Y MANDAO", "DELIVERIES AND ERRANDS")} titulo={titulo} onDone={hecho} toast={toast} desk={desk}><PanelBloques bloques={B} h1={desk ? 26 : 22} /></Marco>;
}

/* 9w-12l2 · Pausar o terminar un «Cada semana»: con motivo (queda en la auditoría; a quien lo pidió no le llega aviso: lo ve pausado o terminado en su pantalla; revisión Opus de 9w-12l2: nada que no pase). */
const cadaConf = (E2: EF, id: string, a: "paused" | "ended", numero: string): Confirmar => ({ titulo: a === "paused" ? E2(`Pausar «Cada semana» · ${numVisible(numero)}`, `Pause weekly · ${numVisible(numero)}`) : E2(`Terminar «Cada semana» · ${numVisible(numero)}`, `End weekly · ${numVisible(numero)}`),
  cta: a === "paused" ? E2("Pausar", "Pause") : E2("Terminar", "End"), peligro: a === "ended",
  sub: a === "paused" ? E2("Deja de pedirse cada semana hasta que se reanude. Lo ya pedido sigue su camino. A quien lo pidió no le llega aviso: lo ve pausado en su pantalla y puede reanudarlo. El motivo queda en la auditoría.", "It stops being ordered every week until resumed. What was already ordered carries on. The requester gets no notice: they see it paused on their screen and can resume it. The reason stays in the audit log.")
    : E2("Deja de pedirse para siempre (nada se borra; si lo quieren otra vez, lo piden de nuevo). Lo ya pedido sigue su camino. A quien lo pidió no le llega aviso: lo ve terminado en su pantalla. El motivo queda en la auditoría.", "It stops being ordered for good (nothing is deleted; if they want it again they order it again). What was already ordered carries on. The requester gets no notice: they see it ended on their screen. The reason stays in the audit log."),
  plantillas: a === "paused" ? [E2("Quien lo pidió nos pidió pausarlo", "The requester asked us to pause it"), E2("Hubo un problema con el pago de quien lo pidió", "There was a problem with the requester’s payment")]
    : [E2("Quien lo pidió nos pidió quitarlo", "The requester asked us to remove it"), E2("Se usaba mal el servicio", "The service was being misused"), E2("Se pidió por error", "It was ordered by mistake")], nota: "interna", hacer: (m) => cadaSemanaCambiar(id, a, m) });

/* ════════════════════ Transacciones › Envíos y Mandao › «Cada semana» ════════════════════ */
export function CadaSemanaLista({ filas, mas, estado, antes, puede, ciu = {} }: { filas: FilaCadaSemana[]; mas: string | null; estado: string | null; antes: string | null; puede: boolean; ciu?: Ciu }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x", DI = DIA(E2), CA = CADA(E2);
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); refrescar(router); };
  const ir = (p: Record<string, string | null>) => { const u = new URLSearchParams(); const v = { estado, antes, ...p }; for (const [k, x] of Object.entries(v)) if (x) u.set(k, x); router.push(u.size ? `/admin/transacciones/cada-semana?${u}` : "/admin/transacciones/cada-semana"); };
  const B: Bloque[] = [
    { type: "head", eye: E2("TRANSACCIONES", "TRANSACTIONS"), t: E2("Mandaos «Cada semana»", "Weekly errands"), s: E2("Los Mandaos que la gente repite cada semana: quién, qué día, cuándo toca el próximo y su estado. Se pueden pausar o terminar con motivo.", "The errands people repeat every week: who, which day, when the next one is due and its state. They can be paused or ended with a reason."), onBack: () => router.push("/admin/transacciones/envios"), h1: desk ? 26 : 22 },
    { type: "chips", items: [{ l: E2("Todos", "All"), v: !estado ? "selected" : "filter", onClick: () => ir({ estado: null, antes: null }) }, { l: E2("Activos", "Active"), v: estado === "active" ? "selected" : "filter", onClick: () => ir({ estado: "active", antes: null }) },
      { l: E2("Pausados", "Paused"), v: estado === "paused" ? "selected" : "filter", onClick: () => ir({ estado: "paused", antes: null }) }, { l: E2("Terminados", "Ended"), v: estado === "ended" ? "selected" : "filter", onClick: () => ir({ estado: "ended", antes: null }) }] } as Bloque,
  ];
  B.push(filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filas.map((f): Fila => ({ key: f.id, icon: "calendar", t: `${f.persona} · ${E2(`cada ${DI[f.dia]}`, `every ${DI[f.dia]}`)} ${f.desde}–${f.hasta}`,
    s: [ciudadDe(ciu, f.ciudad), f.numero ? E2(`plantilla ${numVisible(f.numero)}`, `template ${numVisible(f.numero)}`) : null, f.estado === "active" && f.proxima ? E2(`próximo ${fechaCorta(f.proxima)}`, `next ${fechaCorta(f.proxima, true)}`) : null, f.termino ? E2(`terminó ${cuandoLugar(f.termino, en, f.tz)}`, `ended ${cuandoLugar(f.termino, en, f.tz)}`) : null, f.motivo].filter(Boolean).join(" · "),
    tag: CA[f.estado], tone: f.estado === "active" ? "signal" : "neutral", chev: !!f.numero, onClick: f.numero ? () => router.push(`/admin/transacciones/envio/${encodeURIComponent(f.numero)}`) : undefined,
    acts: puede && !f.suya && f.estado !== "ended" ? [...(f.estado === "active" ? [{ l: E2("Pausar", "Pause"), v: "secondary" as const, icon: "clock", onClick: () => setConf(cadaConf(E2, f.id, "paused", f.numero)) }] : []), { l: E2("Terminar", "End"), v: "danger" as const, icon: "close", onClick: () => setConf(cadaConf(E2, f.id, "ended", f.numero)) }] : undefined })) }
    : { type: "empty", icon: "calendar", t: E2("Ningún «Cada semana»", "No weekly errands"), s: E2("Cuando alguien pida un Mandao «Cada semana», sale aquí.", "When someone orders a weekly errand, it shows here.") });
  if (mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => ir({ antes: mas }) }] });
  if (antes) B.push({ type: "acts", items: [{ l: E2("Volver al principio", "Back to the start"), v: "secondary", onClick: () => ir({ antes: null }) }] });
  return <Marco conf={conf} setConf={setConf} eyebrow={E2("MANDAOS «CADA SEMANA»", "WEEKLY ERRANDS")} titulo={E2("Pausar o terminar", "Pause or end")} onDone={hecho} toast={toast} desk={desk}><PanelBloques bloques={B} h1={desk ? 26 : 22} /></Marco>;
}

/* ════════════════════ Transacciones › Disputas › el expediente de un tramo ════════════════════ */
/* 9w-12i4 · Lo que el sistema ya junta de un envío cuando el banco disputa el cobro de un tramo (plan §3.7): la cotización aceptada, los pasos con su hora, las
   fotos y que el código se verificó, y la aceptación de lo que no se manda. Solo lectura; responder sigue en el caso de Colas. */
export function ExpedienteDisputa({ x }: { x: ExpedienteT }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x", cuando = (iso: string) => cuandoLugar(iso, en, x.tz);
  const T = TRAMO(E2), P = PAPEL(E2), PR = PRUEBA(E2), CO = COBRO(E2);
  const B: Bloque[] = [
    { type: "head", eye: E2("DISPUTAS · EXPEDIENTE DEL TRAMO", "DISPUTES · LEG FILE"), t: E2(`Disputa ${money(x.monto)} · ${numVisible(x.numero)}`, `Dispute ${money(x.monto)} · ${numVisible(x.numero)}`),
      s: E2(`Tramo ${x.tramo.seq} · ${T[x.tramo.estado] ?? x.tramo.estado} · cobro ${CO[x.cobro.clase] ?? x.cobro.clase} ${money(x.cobro.monto)}`, `Leg ${x.tramo.seq} · ${T[x.tramo.estado] ?? x.tramo.estado} · charge ${CO[x.cobro.clase] ?? x.cobro.clase} ${money(x.cobro.monto)}`), onBack: () => router.push("/admin/transacciones/disputas"), h1: desk ? 26 : 22 },
    { type: "group", k: E2("COTIZACIÓN ACEPTADA", "ACCEPTED QUOTE"), first: true },
    x.cotizacion ? { type: "kv", cols: desk ? 4 : 2, items: [
      { k: E2("PRECIO AL CLIENTE", "CUSTOMER PRICE"), v: money(x.cotizacion.precioCents) }, { k: E2("RUTA", "ROUTE"), v: E2(`${x.cotizacion.millas.toFixed(1)} mi · ${x.cotizacion.minutos} min`, `${x.cotizacion.millas.toFixed(1)} mi · ${x.cotizacion.minutos} min`) },
      { k: E2("HORA PICO", "PEAK HOUR"), v: x.cotizacion.pico ? E2("Sí", "Yes") : E2("No", "No") }, { k: E2("MAL TIEMPO", "BAD WEATHER"), v: x.cotizacion.lluvia ? E2("Sí", "Yes") : E2("No", "No") }] }
      : { type: "note", tone: "info", icon: "info", t: E2("Este cobro no tiene su cotización guardada.", "This charge has no saved quote.") },
    { type: "group", k: E2("LO QUE NO SE MANDA", "WHAT IS NOT SENT") },
    { type: "rows", items: [{ icon: "check", t: E2(`Aceptó la lista de lo que no se manda (versión ${x.prohibidos.lista})`, `Accepted the list of what is not sent (version ${x.prohibidos.lista})`), s: cuando(x.prohibidos.aceptado), chev: false, compact: true }] },
    { type: "group", k: E2("PASOS DEL TRAMO", "LEG STEPS") },
    { type: "rows", items: x.pasos.length ? x.pasos.map((p): Fila => ({ key: `s${p.id}`, icon: "clock", t: `${p.de ? `${T[p.de] ?? p.de} → ` : ""}${T[p.a] ?? p.a}`, s: [P[p.papel] ?? p.papel, cuando(p.en), p.nota].filter(Boolean).join(" · "), chev: false }))
      : [{ icon: "clock", t: E2("Sin pasos", "No steps"), chev: false, compact: true }] },
    { type: "group", k: E2("EVIDENCIA", "EVIDENCE") },
    { type: "rows", items: x.pruebas.length ? x.pruebas.map((p) => filaPrueba(E2, cuando, PR, p, x.puedeFotos)) : [{ icon: "image", t: E2("Todavía sin evidencia", "No evidence yet"), chev: false, compact: true }] },
    { type: "note", tone: "ink", icon: "shield", t: E2("Las fotos son privadas: abrirlas queda en la auditoría con quién las vio. Aquí no sale ningún teléfono ni dirección.", "Photos are private: opening one is recorded in the audit log with who saw it. No phone or address shows here.") },
  ];
  return <PanelBloques bloques={B} h1={desk ? 26 : 22} />;
}

/* ════════════════════ Repartidores › Pagos y Costos ════════════════════ */
/* 9w-12j2 · Lo del dinero del repartidor que espera a Stripe (sus alertas abiertas): qué es, en palabras. */
const ATASCO = (E2: EF, a: FilaAlerta): string => /^leg_charge_refunds:/.test(a.sujeto) ? E2("Devolución de un tramo sin cerrar", "Leg refund not closed")
  : /^driver_payout_reversals:/.test(a.sujeto) ? E2("Reversión de un pago fallido sin cerrar", "Failed payout reversal not closed")
  : /^driver_payouts:/.test(a.sujeto) ? E2("Pago a un repartidor sin salir", "Driver payout not sent out") : E2("Cobro de un tramo sin respuesta de Stripe", "Leg charge with no answer from Stripe");
export function PagosYCostos({ fallidos, mas = null, despues = null, enCamino, costos, puedeConfig, ciu = {}, corridas = [], cobros = [], masCorridas = null, masCobros = null, cursores = { corridas: null, cobros: null }, atascos = [], masAtascos = null, dinero = false, varios = { pagos: [], reversiones: [] } }: { fallidos: PagoFallido[]; mas?: string | null; despues?: string | null; enCamino: number; costos: Costos | null; puedeConfig: boolean; ciu?: Ciu; corridas?: CorridaSemana[]; cobros?: CobroDia[]; masCorridas?: string | null; masCobros?: string | null; cursores?: { corridas: string | null; cobros: string | null }; atascos?: FilaAlerta[]; masAtascos?: string | null; dinero?: boolean; varios?: { pagos: PagoVarios[]; reversiones: RevVarios[] } }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x", CO = CONSULTA(E2);
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); refrescar(router); };
  const c = costos;
  // 9w-12i4 · Cada lista tiene su cursor (corridas, cobros, pagos fallidos): al pasar una página, las otras se quedan donde estaban.
  const ir = (p: Record<string, string | null>) => { const u = new URLSearchParams(); const v = { despues, corridas: cursores.corridas, cobros: cursores.cobros, ...p }; for (const [k, x] of Object.entries(v)) if (x) u.set(k, x); router.push(`/admin/repartidores/pagos${u.size ? `?${u}` : ""}`); };
  const B: Bloque[] = [
    { type: "head", eye: E2("OPERAR · ADM-DLV", "OPERATE · ADM-DLV"), t: E2("Pagos y costos", "Payouts and costs"), s: E2("Los pagos a los repartidores que fallaron y lo que cuestan al mes Connect y las llamadas. Cada ajuste, reclamo o devolución se hace con su motivo en el 360° del repartidor o en el detalle del envío.", "Payouts to drivers that failed and what Connect and calls cost per month. Every adjustment, clawback or refund is done with its reason in the driver’s 360° or the delivery detail."), onBack: () => router.push("/admin/repartidores"), h1: desk ? 26 : 22 },
    { type: "tabs", items: [{ l: E2("Pagos fallidos", "Failed payouts"), n: fallidos.length ? `${fallidos.length}${mas ? "+" : ""}` : undefined, on: true, onClick: () => undefined }, { l: E2("Envíos y Mandao", "Deliveries and errands"), on: false, onClick: () => router.push("/admin/transacciones/envios") }] },
  ];
  if (c) {
    B.push({ type: "group", k: E2("COSTOS DEL MES", "COSTS THIS MONTH"), first: true });
    B.push({ type: "kpis", cols: desk ? "repeat(4,minmax(0,1fr))" : "repeat(2,minmax(0,1fr))", items: [
      { k: E2("CONNECT", "CONNECT"), v: money(c.connect.costo), s: E2(`${n1(c.connect.cuentas, "cuenta", "cuentas")} · ${n1(c.connect.pagos, "pago", "pagos")}`, `${n1(c.connect.cuentas, "account", "accounts")} · ${n1(c.connect.pagos, "payout", "payouts")}`), bg: "var(--tl-ink)", fg: "var(--tl-white)" },
      { k: E2("AVISO DE CONNECT", "CONNECT ALERT"), v: c.connect.tope ? money(c.connect.tope) : E2("SIN AVISO", "NO ALERT"), s: c.connect.tope && c.connect.costo > c.connect.tope ? E2("pasó el aviso", "over the alert") : E2("dentro del aviso", "within the alert"), sFg: c.connect.tope && c.connect.costo > c.connect.tope ? "var(--tl-danger)" : undefined },
      // El costo de las llamadas ya lleva lo fijo del mes del número de To’Latino: «0 llamadas» cuesta el número, y se dice.
      { k: E2("LLAMADAS", "CALLS"), v: money(c.llamadas.costo), s: c.llamadas.numero > 0
        ? E2(`${n1(c.llamadas.llamadas, "llamada", "llamadas")} · incluye el número, ${money(c.llamadas.numero)} al mes`, `${n1(c.llamadas.llamadas, "call", "calls")} · includes the number, ${money(c.llamadas.numero)} a month`)
        : E2(n1(c.llamadas.llamadas, "llamada", "llamadas"), n1(c.llamadas.llamadas, "call", "calls")) },
      { k: E2("TOPE DE LLAMADAS", "CALL CAP"), v: c.llamadas.tope ? money(c.llamadas.tope) : E2("SIN TOPE", "NO CAP"), s: c.llamadas.tope && c.llamadas.costo >= c.llamadas.tope ? E2("«Llamar» está apagado", "“Call” is off") : E2("«Llamar» disponible", "“Call” available") },
    ] });
    B.push({ type: "note", tone: "info", icon: "info", t: puedeConfig
      ? E2("Son estimados con los costos de Configuración › Dinero (cuenta al mes, por pago y porcentaje del pago al momento). Si pasan el aviso llega la alerta al equipo de dinero.", "They are estimates using the costs in Settings › Money (per account per month, per payout and the instant payout percentage). If they pass the alert, the money team is notified.")
      : E2("Son estimados con los costos de Configuración › Dinero, que cambia un Admin.", "They are estimates using the costs in Settings › Money, which an Admin changes.") });
    if (puedeConfig) B.push({ type: "acts", items: [{ l: E2("Ver los costos en Configuración", "See the costs in Settings"), v: "secondary", icon: "edit", onClick: () => router.push("/admin/sistema/configuracion") }] });
  } else B.push({ type: "note", tone: "info", icon: "lock", t: E2("Los costos del mes son de toda la plataforma: los ve un rol de todas las ciudades.", "The month’s costs are for the whole platform: a role for all cities sees them.") });
  // 9w-12h3 · La corrida de cada lunes y los «Cobrar ahora» de cada día: solo sumas (nunca una persona); lo de alguien está en su 360°.
  B.push({ type: "group", k: E2("CORRIDA DE CADA LUNES", "EVERY MONDAY'S RUN") });
  B.push(corridas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: corridas.map((c): Fila => ({ key: `w${c.semana}`, icon: "dollar", t: `${c.semana} · ${money(c.montoCents)}`,
    s: [E2(n1(c.pagos, "pago", "pagos"), n1(c.pagos, "payout", "payouts")), E2(`${c.pagados} pagados`, `${c.pagados} paid`), c.enCamino ? E2(`${c.enCamino} en camino`, `${c.enCamino} on the way`) : null, c.fallidos ? E2(`${c.fallidos} fallidos`, `${c.fallidos} failed`) : null].filter(Boolean).join(" · "),
    tag: c.fallidos ? E2("CON FALLIDOS", "WITH FAILURES") : c.enCamino ? E2("EN CAMINO", "ON THE WAY") : E2("COMPLETA", "COMPLETE"), tone: c.fallidos ? "danger" : c.enCamino ? "action" : "signal", chev: false }))
    } : { type: "empty", icon: "dollar", t: E2("Todavía no hay corridas", "No runs yet"), s: E2("Cada lunes se paga lo ganado a quienes tienen su cuenta de pagos lista; aquí sale cuánto y en qué estado.", "Every Monday what was earned is paid to those with their payout account ready; here you see how much and in what state.") });
  if (masCorridas) B.push({ type: "acts", items: [{ l: E2("Ver más semanas", "See more weeks"), v: "secondary", onClick: () => ir({ corridas: masCorridas }) }] });
  if (cursores.corridas) B.push({ type: "acts", items: [{ l: E2("Volver a las más nuevas", "Back to the newest"), v: "secondary", onClick: () => ir({ corridas: null }) }] });
  B.push({ type: "group", k: E2("«COBRAR AHORA» POR DÍA", "“CASH OUT NOW” BY DAY") });
  B.push(cobros.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: cobros.map((c): Fila => ({ key: `i${c.dia}`, icon: "dollar", t: `${fechaCorta(c.dia, en)} · ${money(c.montoCents)}`,
    s: [E2(n1(c.cobros, "cobro", "cobros"), n1(c.cobros, "charge", "charges")), E2(`cargo ${money(c.cargoCents)}`, `fee ${money(c.cargoCents)}`), c.fallidos ? E2(`${c.fallidos} fallidos`, `${c.fallidos} failed`) : null].filter(Boolean).join(" · "),
    tag: c.fallidos ? E2("CON FALLIDOS", "WITH FAILURES") : null, tone: "danger", chev: false }))
    } : { type: "empty", icon: "dollar", t: E2("Todavía no hay cobros al momento", "No instant cash-outs yet"), s: E2("Cuando un repartidor use «Cobrar ahora», sale aquí por día (hora del este).", "When a driver uses “Cash out now”, it shows here by day (Eastern time).") });
  if (masCobros) B.push({ type: "acts", items: [{ l: E2("Ver más días", "See more days"), v: "secondary", onClick: () => ir({ cobros: masCobros }) }] });
  if (cursores.cobros) B.push({ type: "acts", items: [{ l: E2("Volver a los más nuevos", "Back to the newest"), v: "secondary", onClick: () => ir({ cobros: null }) }] });
  B.push({ type: "group", k: E2(`PAGOS QUE FALLARON · ${enCamino} EN CAMINO`, `FAILED PAYOUTS · ${enCamino} ON THE WAY`) });
  B.push(fallidos.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: fallidos.map((p): Fila => ({ key: p.id, icon: "dollar", t: `${p.repartidor} · ${money(p.monto)}`,
    s: [p.clase === "instant" ? E2("pago al momento", "instant payout") : E2("pago del lunes", "Monday payout"), p.fallo ? cuandoDlv(p.fallo, en) : null, falloPago(E2, p.codigo), p.revertido ? E2("transferencia revertida", "transfer reversed") : E2("el dinero vuelve a su saldo", "the money goes back to their balance"), ciudadDe(ciu, p.ciudad)].filter(Boolean).join(" · "),
    tag: p.estado === "reversed" ? E2("REVERTIDO", "REVERSED") : E2("FALLÓ", "FAILED"), tone: "danger", chev: true, onClick: () => router.push(`/admin/repartidores/${p.repartidorId}`) })) }
    : { type: "empty", icon: "check", t: E2("Ningún pago fallido", "No failed payouts"), s: E2("Cuando el banco devuelve un pago, el dinero vuelve al saldo del repartidor y sale aquí.", "When the bank returns a payout, the money goes back to the driver’s balance and it shows here.") });
  if (mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => ir({ despues: mas }) }] });
  if (despues) B.push({ type: "acts", items: [{ l: E2("Volver al principio", "Back to the start"), v: "secondary", onClick: () => ir({ despues: null }) }] });
  // 9w-12j2 (LAUNCH «Consultar a Stripe pasadas 23 h y "a mano"») · Lo que espera a Stripe, con las MISMAS acciones que Planes › Ingresos › alertas: el
  // servidor dice qué se ofrece (preguntar: sigue en camino; aMano: la regla de la base) y vuelve a decidir al guardar. El pago a un repartidor no tiene
  // «Resolver a mano» (decisión del fundador abierta): se cierra preguntándole a Stripe.
  B.push({ type: "group", k: E2("ESPERAN A STRIPE", "WAITING ON STRIPE"), link: E2("Todas las alertas", "All alerts"), onLink: () => router.push("/admin/planes?tab=ing") });
  B.push(atascos.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: atascos.map((a): Fila => ({ key: `a${a.id}`, icon: "warning", t: `${ATASCO(E2, a)}${a.monto ? ` · ${money(a.monto)}` : ""}`,
    s: [(en ? a.detalle.en : a.detalle.es) || a.detalle.es, a.consulta ? `${E2("Última consulta a Stripe", "Last Stripe query")} (${cuandoDlv(a.consulta.at, en)}): ${CO[a.consulta.resultado] ?? a.consulta.resultado}` : null, a.nota ? `${a.nota.quien}: ${a.nota.nota}` : null, ciudadDe(ciu, a.ciudad ?? "")].filter(Boolean).join(" · "),
    tag: a.estado === "con_dueno" ? E2("CON DUEÑO", "OWNED") : E2("ABIERTA", "OPEN"), tone: "danger", chev: false,
    acts: dinero && (a.preguntar || a.aMano || (a.revisar && !a.suya)) ? [
      // 9w-12r1 · Stripe con VARIAS para una devolución de tramo o la reversión de un pago y una hecha: «Elegir cuál vale» (solo «vale»), como en Planes ›
      // Ingresos. Lo que se ofrece lo dice el servidor; al guardar vuelve a preguntar a Stripe, decide con eso y suelta lo retenido una vez.
      ...(a.revisar && !a.suya ? [{ l: E2("Elegir cuál vale", "Choose which counts"), v: "secondary", onClick: () => setConf({ titulo: E2("Qué vale de lo que tiene Stripe", "What counts of what Stripe has"), cta: E2("Decidir", "Decide"), peligro: true,
        sub: E2("Se vuelve a preguntar a Stripe antes de guardar. La que elijas queda como la hecha, una sola vez (una reversión suelta lo retenido del repartidor); lo que salió de más no se deshace desde aquí (queda en la auditoría). La nota queda en la auditoría con tu nombre.",
          "Stripe is asked again before saving. The one you choose stays as the done one, only once (a reversal releases the driver’s held money); what went out in excess isn’t undone from here (it stays in the audit log). The note stays in the audit log with your name."),
        elegir: { label: E2("VALE", "COUNTS"), items: a.revisar!.hallados.filter((h) => h.vale).map((h) => ({ k: h.id, l: [h.centavos != null ? money(h.centavos) : null, h.creado ? cuandoDlv(h.creado, en) : null, h.id].filter(Boolean).join(" · ") })) },
        plantillas: [E2("Lo vi en Stripe: vale la primera.", "I checked Stripe: the first one counts.")], nota: "interna", hacer: (m, x) => alertaDecidir(a.id, x ?? "", m) }) }] : []),
      ...(a.preguntar ? [{ l: E2("Preguntar a Stripe ahora", "Ask Stripe now"), v: "secondary", onClick: () => setConf({ titulo: E2("Preguntar a Stripe qué pasó", "Ask Stripe what happened"), cta: E2("Preguntar a Stripe", "Ask Stripe"),
        sub: E2("El servidor le pregunta a Stripe por su dato y lo cierra con lo que diga; nadie dice aquí que salió. Tu nota queda en la auditoría.", "The server asks Stripe for its reference and closes it with the answer; nobody says here that it went through. Your note stays in the audit log."),
        plantillas: [E2("El repartidor pregunta por este dinero.", "The driver is asking about this money."), E2("Reviso la alerta de hoy.", "I’m reviewing today’s alert.")], nota: "interna", hacer: (m) => alertaPreguntar(a.id, m) }) }] : []),
      ...(a.aMano ? [{ l: E2("Resolver a mano", "Resolve manually"), v: "secondary", onClick: () => setConf({ titulo: /^driver_payout_reversals:/.test(a.sujeto) ? E2("El dinero volvió fuera de Stripe", "The money came back outside Stripe") : E2("La devolución se hizo fuera de Stripe", "The refund was made outside Stripe"),
        cta: E2("Resolver a mano", "Resolve manually"), peligro: true,
        sub: E2("Antes de guardar, se le pregunta a Stripe: si dice que salió, se cierra como hecha y no se marca a mano; si no contesta, no cambia nada. Ya no se reintenta. La nota queda en la auditoría con tu nombre.", "Before saving, Stripe is asked: if it says it went out, it closes as done and isn’t marked manually; if it doesn’t answer, nothing changes. It is no longer retried. The note stays in the audit log with your name."),
        plantillas: /^driver_payout_reversals:/.test(a.sujeto) ? [E2("El repartidor devolvió el dinero por transferencia; comprobante en el caso.", "The driver returned the money by transfer; receipt in the case.")] : [E2("Se le mandó un cheque al cliente.", "A check was sent to the customer."), E2("Se le devolvió por transferencia bancaria; comprobante en el caso.", "Refunded by bank transfer; receipt in the case.")],
        nota: "interna", hacer: (m) => alertaNota(a.id, "resuelta_a_mano", m) }) }] : []),
    ] : undefined })) }
    : { type: "empty", icon: "check", t: E2("Nada espera a Stripe", "Nothing is waiting on Stripe"), s: E2("Una devolución, una reversión, un pago o un cobro de tramo que Stripe no cierra solo sale aquí con lo que el servidor ofrece hacer.", "A refund, reversal, payout or leg charge that Stripe doesn’t close by itself shows here with what the server offers to do.") });
  if (masAtascos) B.push({ type: "acts", items: [{ l: E2("Ver todas en Ingresos", "See all in Revenue"), v: "secondary", onClick: () => router.push("/admin/planes?tab=ing") }] });
  // 9w-12n1 · El pago con varias transferencias en Stripe: «Revertir lo que sobra» (solo si quien mira aprueba dinero y no es su persona). La pantalla no
  // manda ningún id de Stripe ni monto: el servidor vuelve a preguntar y decide cuál vale (revision-pasarela › revertirVarios). Y lo que sobró que no cerró.
  if (varios.pagos.length || varios.reversiones.length) {
    B.push({ type: "group", k: E2("PAGOS CON VARIAS TRANSFERENCIAS", "PAYOUTS WITH SEVERAL TRANSFERS") });
    B.push({ type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: [
      ...varios.pagos.map((p): Fila => ({ key: `v${p.pago}`, icon: "warning", t: `${E2("Pago a un repartidor", "Driver payout")} ${p.pago} · ${money(p.monto)}`,
        s: [E2(`Stripe tiene ${p.n} transferencias para este pago`, `Stripe has ${p.n} transfers for this payout`), p.hallados.map((h) => `${h.id} ${money(h.centavos)}`).join(", "),
          `${E2("Última consulta a Stripe", "Last Stripe query")} (${cuandoDlv(p.consulta, en)})`, p.suya ? E2("Es de tu cuenta: lo decide otra persona del equipo", "It’s your account: another team member decides") : null, ciudadDe(ciu, p.ciudad)].filter(Boolean).join(" · "),
        tag: E2("VARIAS", "SEVERAL"), tone: "danger", chev: false,
        acts: dinero && !p.suya ? [{ l: E2("Revertir lo que sobra", "Reverse the extra"), v: "secondary", onClick: () => setConf({ titulo: E2("Revertir lo que sobra", "Reverse the extra"), cta: E2("Revertir lo que sobra", "Reverse the extra"), peligro: true,
          sub: E2("El servidor vuelve a preguntar a Stripe: el pago sigue con la primera transferencia del monto del pago y cada una de las demás se revierte entera. Si Stripe ya no dice lo mismo, no cambia nada. Tu nota queda en la auditoría.", "The server asks Stripe again: the payout goes on with the first transfer for the payout amount and each of the others is fully reversed. If Stripe no longer says the same, nothing changes. Your note stays in the audit log."),
          plantillas: [E2("La transferencia salió dos veces; reviso la alerta de hoy.", "The transfer went out twice; I’m reviewing today’s alert.")], nota: "interna", hacer: (m) => repRevertirVarios(p.pago, m) }) }] : undefined })),
      ...varios.reversiones.map((r): Fila => ({ key: `x${r.id}`, icon: "dollar", t: `${E2("Reversión de lo que sobró", "Reversal of the extra")} · ${money(r.monto)}`,
        s: [`${r.tr} · ${E2("pago", "payout")} ${r.pago}`, r.st === "failed" ? E2(`Stripe dijo que no (${r.err ?? "sin código"}): míralo en Stripe`, `Stripe said no (${r.err ?? "no code"}): check it in Stripe`) : E2("Stripe no ha contestado: el barrido la termina con la misma llave", "Stripe hasn’t answered: the sweep finishes it with the same key"), cuandoDlv(r.at, en), ciudadDe(ciu, r.ciudad)].filter(Boolean).join(" · "),
        tag: r.st === "failed" ? E2("NO SALIÓ", "NOT DONE") : E2("EN CAMINO", "ON THE WAY"), tone: r.st === "failed" ? "danger" : "action", chev: false })),
    ] });
  }
  if (atascos.length && !dinero) B.push({ type: "note", tone: "info", icon: "lock", t: E2("Tu rol ve lo que espera a Stripe, pero no le pregunta ni lo resuelve: eso lo hace quien aprueba el dinero.", "Your role sees what is waiting on Stripe but doesn’t ask or resolve it: whoever approves money does.") });
  return <Marco conf={conf} setConf={setConf} eyebrow={E2("OPERAR · ADM-DLV", "OPERATE · ADM-DLV")} titulo={E2("Pagos y costos", "Payouts and costs")} onDone={hecho} toast={toast} desk={desk}><PanelBloques bloques={B} h1={desk ? 26 : 22} /></Marco>;
}

/* ════════════════════ Colas › Repartidores: papeles por revisar ════════════════════ */
export type RechazoL = { k: string; es: string; en: string };
const DOC = (E2: EF): Record<string, string> => ({ license: E2("Licencia de conducir", "Driver’s license"), insurance: E2("Seguro del vehículo", "Vehicle insurance"), registration: E2("Registro del vehículo", "Vehicle registration") });
export function PapelesPorRevisar({ filas, mas, rechazos, puedeRevisar, ciu = {} }: { filas: DocPorRevisar[]; mas: string | null; rechazos: RechazoL[]; puedeRevisar: boolean; ciu?: Ciu }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x", D = DOC(E2);
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); refrescar(router); };
  const ver = async (id: string) => { const r = await papelEnlace(id); if (r.ok) window.open(r.url, "_blank", "noopener"); else setToast(r.mensaje); };
  const aprobar = (d: DocPorRevisar) => setConf({ titulo: E2(`Aprobar · ${D[d.tipo]}`, `Approve · ${D[d.tipo]}`), cta: E2("Aprobar", "Approve"),
    sub: E2(`${d.nombre}. Se le avisa. Tu nota queda en la auditoría.`, `${d.nombre}. They are notified. Your note stays in the audit log.`),
    plantillas: [E2("Se lee bien y está vigente", "Legible and current"), E2("Coincide con su cuenta", "Matches their account")], nota: "interna", hacer: (m) => papelRevisar(d.id, true, null, m) });
  const rechazar = (d: DocPorRevisar) => setConf({ titulo: E2(`Rechazar · ${D[d.tipo]}`, `Reject · ${D[d.tipo]}`), cta: E2("Rechazar", "Reject"), peligro: true,
    sub: E2(`${d.nombre}. Elige el motivo: es lo que le decimos al repartidor. Con «Protección de menores» él lee el motivo general y el caso pasa a un Admin. Tu nota queda en la auditoría.`, `${d.nombre}. Choose the reason: it is what we tell the driver. With “Child protection” they read the general reason and the case goes to an Admin. Your note stays in the audit log.`),
    elegir: { label: E2("MOTIVO PARA EL REPARTIDOR", "REASON FOR THE DRIVER"), items: rechazos.map((r) => ({ k: r.k, l: en ? r.en : r.es })) },
    plantillas: [E2("Revisado contra la foto", "Checked against the photo")], nota: "interna", hacer: (m, e) => papelRevisar(d.id, false, e, m) });
  const B: Bloque[] = [
    { type: "head", eye: E2("COLAS", "QUEUES"), t: E2("Repartidores · papeles", "Drivers · documents"), s: E2("Licencia, seguro y registro de los repartidores independientes. Los más viejos primero. «Ver» abre el archivo con un enlace de 5 minutos que queda en la auditoría; el archivo nunca sale en un aviso.", "License, insurance and registration of independent drivers. Oldest first. “See” opens the file with a 5-minute link that is recorded in the audit log; the file never goes in a notice."), onBack: () => router.push("/admin/colas"), h1: desk ? 26 : 22 },
  ];
  B.push(filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filas.map((d): Fila => ({ key: d.id, icon: "image", t: `${D[d.tipo] ?? d.tipo} · ${d.nombre}`,
    s: [ciudadDe(ciu, d.ciudad), E2(`vence ${fechaCorta(d.vence, en)}`, `expires ${fechaCorta(d.vence, en)}`), E2(`subido ${cuandoLugar(d.subido, en, d.tz)}`, `uploaded ${cuandoLugar(d.subido, en, d.tz)}`)].join(" · "), tag: E2("POR REVISAR", "TO REVIEW"), tone: "action", chev: false,
    // «Ver» abre el archivo: solo quien lo revisa (Repartidores › aprobar; el servidor lo exige igual).
    acts: puedeRevisar ? [{ l: E2("Ver", "See"), v: "secondary", icon: "image", onClick: () => { void ver(d.id); } }, { l: E2("Aprobar", "Approve"), v: "secondary", icon: "check", onClick: () => aprobar(d) }, { l: E2("Rechazar", "Reject"), v: "danger", icon: "close", onClick: () => rechazar(d) }] : undefined })) }
    : { type: "empty", icon: "check", t: E2("Nada por revisar", "Nothing to review"), s: E2("Cuando un repartidor independiente suba un documento, llega aquí.", "When an independent driver uploads a document, it arrives here.") });
  if (mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => router.push(`/admin/colas/repartidores?despues=${encodeURIComponent(mas)}`) }] });
  // 9w-12q2 · Por vencer (30 días) y pausados por papeles: lectura aparte, mismo permiso.
  B.push({ type: "acts", items: [{ l: E2("Por vencer y pausados", "Expiring and paused"), v: "secondary", icon: "calendar", onClick: () => router.push("/admin/colas/repartidores/vencimientos") }] });
  if (!puedeRevisar) B.push({ type: "note", tone: "info", icon: "lock", t: E2("Tu rol ve la cola, pero no abre los documentos ni los aprueba o rechaza: eso lo hace quien los revisa.", "Your role sees the queue but does not open, approve or reject documents: whoever reviews them does.") });
  return <Marco conf={conf} setConf={setConf} eyebrow={E2("COLAS", "QUEUES")} titulo={E2("Papeles", "Documents")} onDone={hecho} toast={toast} desk={desk}><PanelBloques bloques={B} h1={desk ? 26 : 22} /></Marco>;
}

/* ════════════════════ Confianza › Antecedentes ════════════════════ */
/* 10 dic (W4) · «Retirar la verificación»: la hoja con la nota (queda en la auditoría); la usan esta lista y el 360° del repartidor. */
export const retirarConf = (E2: EF, id: string, persona: string): Confirmar => ({ titulo: E2(`Retirar la verificación · ${persona}`, `Withdraw the check · ${persona}`), cta: E2("Retirar", "Withdraw"), peligro: true,
  sub: E2("Se cancela la verificación (también con el proveedor, si sigue abierta) y la persona vuelve a necesitar una para recibir como independiente: queda en pausa hasta que complete otra. Se le avisa. Tu nota queda en la auditoría.",
    "The check is canceled (also with the provider, if still open) and the person needs a new one to receive as an independent: they stay paused until they complete another. They are notified. Your note stays in the audit log."),
  plantillas: [E2("Se cargó a la persona equivocada", "It was run on the wrong person"), E2("La persona pidió que se retire", "The person asked for it to be withdrawn")], nota: "interna", hacer: (m) => antRetirar(id, m) });
const ANT = (E2: EF): Record<string, string> => ({ consider: E2("POR DECIDIR", "TO DECIDE"), adverse_pending: E2("DISPUTADA", "DISPUTED") });
export function AntecedentesPorDecidir({ filas, puedeDecidir, puedeRetirar = false, dias, mas = null, ciu = {} }: { filas: AntecedenteFila[]; puedeDecidir: boolean; puedeRetirar?: boolean; dias: number; mas?: string | null; ciu?: Ciu }) {
  const router = useRouter(), desk = useAncho() >= 1024, { E2 } = useE2(), en = E2("", "x") === "x", A = ANT(E2), RA = RESULTADO_ANT(E2);
  const [conf, setConf] = useState<Confirmar | null>(null), [toast, setToast] = useToast();
  const hecho = (r: ResAdm) => { setToast(r.mensaje ?? E2("Listo. Quedó en la auditoría.", "Done. It’s in the audit log.")); setConf(null); refrescar(router); };
  const decidir = (f: AntecedenteFila, decision: "approve" | "adverse" | "adverse_final") => setConf({
    titulo: decision === "approve" ? E2(`Aprobar · ${f.persona}`, `Approve · ${f.persona}`) : decision === "adverse" ? E2(`Aviso previo de decisión adversa · ${f.persona}`, `Pre-adverse notice · ${f.persona}`) : E2(`Aviso final de decisión adversa · ${f.persona}`, `Final adverse notice · ${f.persona}`),
    cta: decision === "approve" ? E2("Aprobar", "Approve") : E2("Mandar el aviso", "Send the notice"), peligro: decision !== "approve",
    sub: decision === "approve" ? E2("Queda aprobado y puede repartir. Tu nota queda en la auditoría.", "It is approved and they can deliver. Your note stays in the audit log.")
      : decision === "adverse" ? E2(`El proveedor le manda el aviso previo con la copia del reporte y el resumen de derechos. La persona tiene ${dias} días hábiles para disputar antes del aviso final. Tu nota queda en la auditoría.`, `The provider sends the pre-adverse notice with the report copy and the summary of rights. They have ${dias} business days to dispute before the final notice. Your note stays in the audit log.`)
      : E2("El proveedor manda el aviso final. Solo después de la espera y de cerrada la disputa. Tu nota queda en la auditoría.", "The provider sends the final notice. Only after the wait and once the dispute is closed. Your note stays in the audit log."),
    plantillas: [E2("Revisado el reporte con el aviso previo", "Report reviewed with the pre-adverse notice"), E2("El reporte no afecta el puesto", "The report does not affect the role")], nota: "interna", hacer: (m) => antDecidir(f.id, decision, m) });
  const retirar = (id: string, persona: string) => setConf(retirarConf(E2, id, persona));
  const B: Bloque[] = [
    { type: "head", eye: E2("CONFIANZA", "TRUST"), t: E2("Antecedentes de repartidores", "Driver background checks"), s: E2("Solo el estado y las fechas: el reporte nunca se ve aquí. «Por decidir» lo decide una persona; una decisión adversa va en dos pasos, con la espera para que la persona dispute.", "Only the status and the dates: the report is never shown here. “To decide” is decided by a person; an adverse decision takes two steps, with a wait so the person can dispute."), onBack: () => router.push("/admin/confianza"), h1: desk ? 26 : 22 },
  ];
  B.push(filas.length ? { type: "rows", cols: desk ? "repeat(2,minmax(0,1fr))" : "1fr", items: filas.map((f): Fila => ({ key: f.id, icon: "shield", t: f.persona,
    s: [ciudadDe(ciu, f.ciudad), f.previo ? E2(`aviso previo ${cuandoDlv(f.previo, en)}`, `pre-adverse ${cuandoDlv(f.previo, en)}`) : null, f.espera ? (f.esperaTermino ? E2("la espera terminó", "the wait is over") : E2(`espera hasta ${cuandoLugar(f.espera, en, f.tz)}`, `waiting until ${cuandoLugar(f.espera, en, f.tz)}`)) : null,
      f.disputa ? (f.disputaCerrada ? E2("disputa cerrada", "dispute closed") : E2("disputa abierta con el proveedor", "dispute open with the provider")) : null, f.revisado ? E2(`reporte revisado: ${RA[f.revisado] ?? E2("cambió", "changed")}`, `report reviewed: ${RA[f.revisado] ?? E2("cambió", "changed")}`) : null].filter(Boolean).join(" · "),
    tag: A[f.estado] ?? f.estado, tone: f.estado === "consider" ? "action" : "danger", chev: true, onClick: () => router.push(`/admin/repartidores/${f.personaId}`),
    acts: f.suya ? undefined : [...(!puedeDecidir ? [] : f.estado === "consider"
      ? [{ l: E2("Aprobar", "Approve"), v: "secondary", icon: "check", onClick: () => decidir(f, "approve") }, { l: E2("Decisión adversa", "Adverse decision"), v: "danger", icon: "lock", onClick: () => decidir(f, "adverse") }]
      : [{ l: E2("Aprobar", "Approve"), v: "secondary", icon: "check", onClick: () => decidir(f, "approve") }, ...(f.disputaCerrada && f.esperaTermino ? [{ l: E2("Aviso final", "Final notice"), v: "danger", icon: "lock", onClick: () => decidir(f, "adverse_final") }] : [])]),
      ...(puedeRetirar ? [{ l: E2("Retirar la verificación", "Withdraw the check"), v: "secondary", icon: "ban", onClick: () => retirar(f.id, f.persona) }] : [])] })) }
    : { type: "empty", icon: "check", t: E2("Nada por decidir", "Nothing to decide"), s: E2("Cuando una verificación vuelva con algo que revisar, llega aquí.", "When a check comes back with something to review, it arrives here.") });
  if (mas) B.push({ type: "acts", items: [{ l: E2("Ver más", "See more"), v: "secondary", onClick: () => router.push(`/admin/confianza/antecedentes?despues=${encodeURIComponent(mas)}`) }] });
  if (filas.some((f) => f.suya)) B.push({ type: "note", tone: "warn", icon: "lock", t: E2("Las verificaciones tuyas, o de una cuenta que se juntó con la tuya, salen sin acciones: las decide otra persona del equipo.", "Checks that are yours, or from an account merged with yours, show without actions: another team member decides them.") });
  if (!puedeDecidir) B.push({ type: "note", tone: "info", icon: "lock", t: E2("Tu rol puede ver las verificaciones pero no decidirlas.", "Your role can see the checks but not decide them.") });
  return <Marco conf={conf} setConf={setConf} eyebrow={E2("CONFIANZA", "TRUST")} titulo={E2("Antecedentes", "Background checks")} onDone={hecho} toast={toast} desk={desk}><PanelBloques bloques={B} h1={desk ? 26 : 22} /></Marco>;
}
