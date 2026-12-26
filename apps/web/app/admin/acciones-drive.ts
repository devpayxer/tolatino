"use server";
/* 9dd-8 · Super Admin › DoorDash: las acciones de sus pantallas. Cada una comprueba la sesión del equipo y le pasa a la función el motivo que recibió; la
   función (lib/drive-staff.ts, lib/drive-dinero.ts, lib/drive-admin.ts) vuelve a pedir el permiso, mira la ciudad del rol y deja la auditoría. Aquí no se
   decide nada de dinero: el servidor manda y la pantalla solo muestra (regla 5). */
import { revalidatePath } from "next/cache";
import { staff } from "@/lib/admin";
import { cambiarCocinasCasa, entregaDeSuNegocio, pausarDriveNegocio, pedidoDeSuNegocio, reanudarDriveNegocio } from "@/lib/drive-admin";
import { liberarSoporteDrive } from "@/lib/drive-liberar";
import { nuevosLimitesDrive, type LimitesDrive } from "@/lib/drive-dinero";
import { cancelarEntregaDriveStaff, cerrarDriveStaff, creditoDoorDashStaff, devolverCulpaDoorDashStaff, mandarDriveStaff, previaCulpaStaff, recobrosDeStaff, type PagaCulpa } from "@/lib/drive-staff";
import { centavosDeTexto, MONTO_MAL } from "@/lib/dinero-comun";
import { anularCargaDrive, conciliarDriveOtraVez, notaDriveDif, subirReporteDrive, type AccionCarga, type AccionDif } from "@/lib/drive-conciliacion";
import { antesDeCancelarEquipo, avisarCierreSinCancelar, cancelarAceptadoEquipo } from "@/lib/pedido-cancelar";
import { textoPanelCancelar } from "@/lib/devolucion-cancelar";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "@/lib/idioma";
import type { ResAdm } from "./acciones-colas";

const listo = () => { revalidatePath("/admin/repartidores/doordash"); revalidatePath("/admin/transacciones/doordash"); revalidatePath("/admin/negocios"); };
async function lang() {
  const es = (await idioma()) !== "en";
  return { es, E2: (a: string, b: string) => dosIdiomas(es, a, b) };
}
const num = (x: unknown, max = 18) => (typeof x === "string" && new RegExp(`^\\d{1,${max}}$`).test(x) ? x : null);

/* Los límites de la ciudad: una versión nueva con su motivo (3 a 200). `vista` = la versión que se estaba editando (si alguien cambió antes, no se pisa). */
/* 9dd-4: `cat` (opcional) = quién puede usar DoorDash en la ciudad (familias y subcategorías cerradas); sin él, se conservan las vigentes. */
export async function driveLimitesGuardar(ciudad: string, v: LimitesDrive, motivo: string, vista: string | null, cat?: { categorias: string[]; bloqueadas: string[] } | null): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const r = await nuevosLimitesDrive(s, String(ciudad ?? "").slice(0, 40), v, String(motivo ?? ""), vista === null || vista === undefined ? null : String(vista), cat ?? null);
  if (!r.ok) return { ok: false, mensaje: es ? r.msg.es : r.msg.en };
  listo();
  return { ok: true, mensaje: E2("Límites guardados. Ya rigen para los pedidos nuevos. Quedó en el historial.", "Limits saved. They apply to new orders now. It's in the history.") };
}

/* «DoorDash para cocinas de casa», por ciudad. */
export async function driveCocinasCasa(ciudad: string, permitir: boolean, motivo: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const r = await cambiarCocinasCasa(s, String(ciudad ?? "").slice(0, 40), permitir === true, String(motivo ?? ""));
  if (!r.ok) return { ok: false, mensaje: es ? r.msg.es : r.msg.en };
  listo(); revalidatePath("/admin/sistema/flags");
  return { ok: true, mensaje: es ? r.msg.es : r.msg.en };
}

/* Pausar o reanudar Drive a un negocio (motivo obligatorio). */
export async function drivePausar(negocio: string, pausar: boolean, motivo: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const r = pausar === true ? await pausarDriveNegocio(s, String(negocio ?? ""), String(motivo ?? "")) : await reanudarDriveNegocio(s, String(negocio ?? ""), String(motivo ?? ""));
  if (!r.ok) return { ok: false, mensaje: es ? r.msg.es : r.msg.en };
  listo();
  return { ok: true, mensaje: pausar === true ? E2("DoorDash quedó en pausa para este negocio. Quedó en la auditoría.", "DoorDash is paused for this business. It's in the audit log.")
    : E2("DoorDash se reanudó para este negocio con lo que tenía antes. Quedó en la auditoría.", "DoorDash is resumed for this business with what it had before. It's in the audit log.") };
}

/* «Cancelar en DoorDash»: la puerta del equipo (permiso de dinero, ciudad del rol, auditoría). `conPedido`: además se cancela el pedido y se devuelve al cliente. */
export async function driveCancelar(opId: string, conPedido: boolean, motivo: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const op = num(opId);
  if (!op) return { ok: false, mensaje: E2("Ese pedido no existe.", "That order does not exist.") };
  const m = String(motivo ?? "").trim();
  // A-1 · «Con el pedido»: antes de tocar el viaje se mira que el pedido se pueda cancelar; con el viaje cancelado se cancela de verdad (antes seguía vivo).
  const P = conPedido === true && m.length >= 3 ? await antesDeCancelarEquipo(s, op) : null;
  if (P && !P.ok) return { ok: false, mensaje: E2(P.msg.es, P.msg.en) };
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo.", "Write the reason.") };
  const ajeno = await pedidoDeSuNegocio(s, op);
  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };
  const r = await cancelarEntregaDriveStaff(s, { opId: op, cancelaPedido: conPedido === true, motivo: m.slice(0, 200) });
  const c = P?.ok && (r.ok || !("soporte" in r && r.soporte)) ? await cancelarAceptadoEquipo(s, { numero: P.numero, motivo: "otro", interno: m.slice(0, 200) }) : null;
  if (P?.ok && !c?.ok) await avisarCierreSinCancelar(op).catch(() => undefined); // A-1 · el barrido la repite si esta no sale
  listo();
  if (c?.ok) { const d = textoPanelCancelar(c.devolucion); return { ok: true, mensaje: E2(`Cancelada en DoorDash y el pedido también. ${d.es} Quedó en la auditoría.`, `Canceled at DoorDash and the order too. ${d.en} It's in the audit log.`) }; }
  if (!r.ok) return { ok: false, mensaje: es ? r.msg.es : r.msg.en };
  if (c) return { ok: false, mensaje: E2(`DoorDash quedó cancelado, pero el pedido no: ${c.msg.es}`, `DoorDash was canceled, but the order was not: ${c.msg.en}`) };
  return { ok: true, mensaje: E2("Cancelada en DoorDash. Quedó en la auditoría.", "Canceled at DoorDash. It's in the audit log.") };
}

/* «Volver a pedir Dasher»: manda el pedido otra vez a DoorDash (la misma función del despacho, a mano). */
export async function driveVolverAPedir(opId: string, motivo: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const op = num(opId);
  if (!op) return { ok: false, mensaje: E2("Ese pedido no existe.", "That order does not exist.") };
  const m = String(motivo ?? "").trim();
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo.", "Write the reason.") };
  const ajeno = await pedidoDeSuNegocio(s, op);
  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };
  const r = await mandarDriveStaff(s, { opId: op, motivo: m.slice(0, 200) });
  listo();
  if (!r.ok) return { ok: false, mensaje: es ? r.msg.es : r.msg.en };
  return { ok: true, mensaje: E2("Pedido otra vez a DoorDash: buscando Dasher. Quedó en la auditoría.", "Order sent to DoorDash again: looking for a Dasher. It's in the audit log.") };
}

/* Volver a correr los recobros pendientes de un pedido (Stripe). */
export async function driveRecobros(opId: string, motivo: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const op = num(opId);
  if (!op) return { ok: false, mensaje: E2("Ese pedido no existe.", "That order does not exist.") };
  const m = String(motivo ?? "").trim();
  if (m.length < 3) return { ok: false, mensaje: E2("Escribe el motivo.", "Write the reason.") };
  const ajeno = await pedidoDeSuNegocio(s, op);
  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };
  const r = await recobrosDeStaff(s, { opId: op, motivo: m.slice(0, 200) });
  listo();
  if ("ok" in r && r.ok === false) return { ok: false, mensaje: E2((r as { msg: { es: string } }).msg.es, (r as { msg: { en: string } }).msg.en) };
  const x = r as { hechos: number; pendientes: number };
  return { ok: true, mensaje: x.pendientes ? E2(`Se mandaron ${x.hechos}; quedan ${x.pendientes} sin respuesta de Stripe. Se vuelven a intentar solos.`, `${x.hechos} sent; ${x.pendientes} still without an answer from Stripe. They are retried on their own.`)
    : E2(`Listo: se mandaron ${x.hechos}.`, `Done: ${x.hechos} sent.`) };
}

/* «DoorDash confirmó que no la tiene»: soltar una entrega en soporte con DOS firmas (lib/drive-liberar.ts). Quien llama es la persona de la sesión; nombra a la otra
   (segundaId). La primera llamada deja su firma y espera; la de la otra persona, que la nombra a ella, libera. */
export async function driveLiberar(entrega: string, motivo: string, segundaId: string): Promise<ResAdm> {
  const { E2, es } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const ent = num(entrega);
  if (!ent) return { ok: false, mensaje: E2("Esa entrega no existe.", "That delivery does not exist.") };
  if (!s.puede("tx", "aprobar")) return { ok: false, mensaje: E2("No tienes permiso para liberar entregas de DoorDash (es el permiso de dinero).", "You don't have permission to release DoorDash deliveries (it's the money permission).") };
  const ajeno = await entregaDeSuNegocio(s, ent);
  if (ajeno) return { ok: false, mensaje: E2(ajeno.es, ajeno.en) };
  const r = await liberarSoporteDrive({ entrega: ent, actorId: s.id, motivo: String(motivo ?? ""), segundaFirmaId: String(segundaId ?? "") });
  listo();
  if (!r.ok) return { ok: false, mensaje: es ? r.msg.es : r.msg.en };
  return { ok: true, mensaje: r.estado === "espera_firma"
    ? E2("Tu firma quedó anotada. Falta la firma de la otra persona: abre esta entrega con su sesión y te nombra a ti. Vale 24 horas.", "Your signature is recorded. The other person's signature is missing: they open this delivery with their session and name you. It is valid for 24 hours.")
    : r.estado === "ya" ? E2("Esa entrega ya estaba liberada.", "That delivery was already released.")
    : E2("Listo: la entrega salió de soporte y el pedido vuelve al panel del negocio. Quedó en la auditoría con las dos firmas.", "Done: the delivery left support and the order goes back to the business dashboard. It is in the audit log with both signatures.") };
}

/* 23 dic (docs/diseno/plan/doordash-culpas.md) · DoorDash recogió un pedido y no lo entregó: el equipo dice qué pasó. Primero la previa (quién paga cada respuesta, con la cuenta del
   servidor) y después la decisión, que compara lo que se vio. La puerta (lib/drive-staff.ts) pide el permiso, la ciudad, que no sea suyo y que no haya disputa. */
const montos = (x: unknown): PagaCulpa | null => {
  const v = x as PagaCulpa | null, n = (y: unknown): y is number => Number.isSafeInteger(y) && (y as number) >= 0;
  return v && typeof v === "object" && n(v.cliente) && n(v.negocio) && n(v.tolatino) ? { cliente: v.cliente, negocio: v.negocio, tolatino: v.tolatino } : null;
};
export async function driveCulpaPrevia(entrega: string): Promise<{ ok: true; perdido: PagaCulpa; culpa_cliente: PagaCulpa } | { ok: false; mensaje: string }> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const ent = num(entrega);
  if (!ent) return { ok: false, mensaje: E2("Esa entrega no existe.", "That delivery does not exist.") };
  const r = await previaCulpaStaff(s, { entrega: ent });
  return r.ok ? r : { ok: false, mensaje: es ? r.msg.es : r.msg.en };
}
export async function driveResolver(entrega: string, cierre: string, visto: PagaCulpa | null, motivo: string): Promise<ResAdm & { montos?: PagaCulpa }> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const ent = num(entrega);
  if (!ent) return { ok: false, mensaje: E2("Esa entrega no existe.", "That delivery does not exist.") };
  if (cierre !== "perdido" && cierre !== "culpa_cliente") return { ok: false, mensaje: E2("Elige qué pasó con el pedido.", "Choose what happened to the order.") };
  const r = await cerrarDriveStaff(s, { entrega: ent, cierre, visto: montos(visto), motivo: String(motivo ?? "") });
  listo();
  if (!r.ok) return { ok: false, mensaje: es ? r.msg.es : r.msg.en, montos: r.montos };
  if (r.pendiente) return { ok: true, mensaje: E2("Tu decisión quedó guardada. El dinero se está terminando de mover y se completa solo.", "Your decision is saved. The money is still being moved and completes on its own.") };
  return { ok: true, mensaje: cierre === "perdido" ? E2("Listo: al cliente se le devuelve todo. Quedó en la auditoría.", "Done: the customer gets everything back. It's in the audit log.")
    : E2("Listo: el pedido se cerró sin devolución. Quedó en la auditoría.", "Done: the order was closed with no refund. It's in the audit log.") };
}
/* Devolverle al cliente de un pedido entregado, por culpa de DoorDash: lo pone To'Latino. `llave`: una por hoja abierta; con el monto dentro, dos toques devuelven una vez. */
export async function driveDevolver(entrega: string, monto: string, motivo: string, llave: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const ent = num(entrega), n = centavosDeTexto(monto);
  if (!ent || typeof llave !== "string" || !/^[0-9a-f-]{36}$/.test(llave)) return { ok: false, mensaje: E2("Esa entrega no existe.", "That delivery does not exist.") };
  if (n === null) return { ok: false, mensaje: es ? MONTO_MAL.es : MONTO_MAL.en };
  const r = await devolverCulpaDoorDashStaff(s, { entrega: ent, centavos: n, motivo: String(motivo ?? ""), idem: `${llave}-${n}` });
  listo();
  return r.ok ? { ok: true, mensaje: E2("Devuelto al cliente. Lo pone To’Latino: al negocio no le baja nada.", "Refunded to the customer. To’Latino covers it: the business loses nothing.") } : { ok: false, mensaje: es ? r.msg.es : r.msg.en, ...("otra" in r && r.otra ? { otra: true as const } : {}) };
}
/* El crédito que dio el soporte de DoorDash, con su referencia (vale una vez). */
export async function driveCredito(entrega: string, monto: string, ref: string, motivo: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const ent = num(entrega), n = centavosDeTexto(monto), f = String(ref ?? "").trim();
  if (!ent) return { ok: false, mensaje: E2("Esa entrega no existe.", "That delivery does not exist.") };
  if (n === null) return { ok: false, mensaje: es ? MONTO_MAL.es : MONTO_MAL.en };
  if (!/^[A-Za-z0-9-]{3,80}$/.test(f)) return { ok: false, mensaje: E2("Escribe la referencia que dio DoorDash: letras, números y guiones, sin espacios.", "Write the reference DoorDash gave: letters, numbers and dashes, no spaces.") };
  const r = await creditoDoorDashStaff(s, { entrega: ent, centavos: n, ref: f, motivo: String(motivo ?? "") });
  listo();
  if (!r.ok) return { ok: false, mensaje: es ? r.msg.es : r.msg.en };
  return { ok: true, mensaje: r.ya ? E2("Ese crédito ya estaba anotado: no se sumó otra vez.", "That credit was already recorded: it was not added again.")
    : r.alNegocio > 0 ? E2("Crédito anotado. Al negocio se le devuelve su parte de la entrega.", "Credit recorded. The business gets its share of the delivery back.") : E2("Crédito anotado en el libro.", "Credit recorded in the ledger.") };
}

/* 9dd-9 · Conciliación con DoorDash: explicar, cerrar (o pedir el cierre de una grande: la cierra otra persona) y reabrir una diferencia; conciliar otra vez un
   día; subir el CSV del reporte del portal. lib/drive-conciliacion.ts vuelve a pedir «Transacciones › aprobar», la ciudad del rol, el motivo y deja la
   auditoría en la misma transacción; la base exige el orden y la segunda firma. Aquí no entra ningún monto. */
export async function driveConciliacionNota(dia: string, ciudad: string, key: string, accion: string, dif: number, motivo: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const r = await notaDriveDif(s, { dia: String(dia ?? ""), ciudad: String(ciudad ?? "").slice(0, 40), key: String(key ?? "").slice(0, 120), accion: String(accion ?? "") as AccionDif, dif: Number(dif), motivo: String(motivo ?? "") });
  listo();
  return r.ok ? { ok: true, mensaje: es ? r.msg.es : r.msg.en } : { ok: false, mensaje: es ? r.msg.es : r.msg.en };
}
export async function driveConciliarOtraVez(dia: string, ciudad: string, motivo: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const r = await conciliarDriveOtraVez(s, String(dia ?? ""), String(ciudad ?? "").slice(0, 40), String(motivo ?? ""));
  listo();
  if (!r.ok) return { ok: false, mensaje: es ? r.msg.es : r.msg.en };
  return { ok: true, mensaje: r.r.estado === "cuadra" ? E2(`El ${r.r.dia} cuadra con DoorDash.`, `${r.r.dia} matches DoorDash.`) : r.r.estado === "sin_reporte" ? E2(`El ${r.r.dia} sigue sin reporte de DoorDash: sube el CSV.`, `${r.r.dia} still has no DoorDash report: upload the CSV.`)
    : E2(`El ${r.r.dia} tiene ${r.r.diferencias} ${r.r.diferencias === 1 ? "diferencia" : "diferencias"}.`, `${r.r.dia} has ${r.r.diferencias} ${r.r.diferencias === 1 ? "difference" : "differences"}.`) };
}
export async function driveReporteSubir(texto: string, motivo: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  if (typeof texto !== "string" || texto.length > 600_000) return { ok: false, mensaje: E2("El archivo pasa de 512 KB: bájalo por menos días.", "The file is over 512 KB: download fewer days.") };
  const r = await subirReporteDrive(s, texto, String(motivo ?? ""));
  listo();
  return r.ok ? { ok: true, mensaje: es ? r.msg.es : r.msg.en } : { ok: false, mensaje: es ? r.msg.es : r.msg.en };
}
/* 9dd-9 (revisión de Fable, A4) · Anular un CSV del equipo: pedirlo, confirmarlo (otra persona; la base lo exige) o mantenerlo. */
export async function driveCargaAnular(carga: string, accion: string, motivo: string): Promise<ResAdm> {
  const { es, E2 } = await lang();
  const s = await staff();
  if (!s) return { ok: false, mensaje: E2("Tu sesión terminó. Entra otra vez.", "Your session ended. Sign in again.") };
  const r = await anularCargaDrive(s, { carga: String(carga ?? "").slice(0, 20), accion: String(accion ?? "") as AccionCarga, motivo: String(motivo ?? "") });
  listo();
  return r.ok ? { ok: true, mensaje: es ? r.msg.es : r.msg.en } : { ok: false, mensaje: es ? r.msg.es : r.msg.en };
}
