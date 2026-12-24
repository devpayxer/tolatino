import "server-only";
import { randomUUID } from "node:crypto";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { cancelarEntregaDrive, driveVivo, mandarDrive, recobrosDe } from "./drive-despacho";
import { cerrarDrive, creditoDoorDash, devolverCulpaDoorDash } from "./drive-dinero";
import type { Cierre } from "./drive-dinero-calculo";

/* 9dd-3 · El DINERO de Drive desde las acciones del equipo (Super Admin, Ayuda): la ÚNICA puerta. Cada una exige el permiso de dinero (tx:aprobar) y que la
   ciudad de la entrega sea de su rol, ANTES de mover nada, y deja la auditoría. Las funciones crudas de lib/drive-dinero.ts (cerrarDrive, creditoDoorDash,
   devolverCulpaDoorDash) solo las llaman el despacho (lib/drive-despacho.ts, sin persona) y esta puerta: nada de app/ las importa (guardián
   driveDineroConPermiso). Igual las del despacho que mueven dinero con una persona detrás (mandarDrive con actor, cancelarEntregaDrive, recobrosDe):
   solo desde aquí. Las pantallas son de 9dd-6. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });

/* La misma puerta para «Avanzar entrega» del simulador y para las acciones sobre un pedido (por su ciudad). */
export const puedeDrive = (s: Staff, entrega: string) => puede(s, entrega);
async function puedePedido(s: Staff, opId: string): Promise<{ ok: true; ciudad: string } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para mover dinero de DoorDash (es el permiso de dinero).", "You don't have permission to move DoorDash money (it's the money permission).");
  if (!/^\d{1,18}$/.test(String(opId))) return no("Ese pedido no existe.", "That order does not exist.");
  const c = (await db().query<{ ciudad: string }>(`select city_id as ciudad from operations where id = $1::bigint and kind in ('order', 'market_order')`, [opId])).rows[0];
  if (!c) return no("Ese pedido no existe.", "That order does not exist.");
  if (s.ciudadesRol.length && !s.ciudadesRol.includes(c.ciudad)) return no("Esa ciudad no es de tu rol.", "That city isn't in your role.");
  return { ok: true, ciudad: c.ciudad };
}
// La auditoría lleva la ciudad del pedido o de la entrega (la que miró la puerta): se filtra y se reparte por ciudad como las demás.
const anotarPedido = (s: Staff, accion: string, opId: string, despues: Record<string, unknown>, motivo: string, ciudad: string) =>
  tx((c) => auditar(c, { actor: s.id, action: accion, targetKind: "operation", targetId: opId, city: ciudad, after: despues, reason: motivo }));
async function puede(s: Staff, entrega: string): Promise<{ ok: true; ciudad: string } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para mover dinero de DoorDash (es el permiso de dinero).", "You don't have permission to move DoorDash money (it's the money permission).");
  if (!/^\d{1,18}$/.test(String(entrega))) return no("Esa entrega no existe.", "That delivery does not exist.");
  const c = (await db().query<{ ciudad: string }>(`select city_id as ciudad from drive_deliveries where id = $1::bigint`, [entrega])).rows[0];
  if (!c) return no("Esa entrega no existe.", "That delivery does not exist.");
  if (s.ciudadesRol.length && !s.ciudadesRol.includes(c.ciudad)) return no("Esa ciudad no es de tu rol.", "That city isn't in your role.");
  return { ok: true, ciudad: c.ciudad };
}
const anotar = (s: Staff, accion: string, entrega: string, despues: Record<string, unknown>, motivo: string, ciudad: string) =>
  tx((c) => auditar(c, { actor: s.id, action: accion, targetKind: "drive_delivery", targetId: entrega, city: ciudad, after: despues, reason: motivo }));

/* El cierre que DoorDash no hizo solo (soporte: cancelada después de recoger, perdida, culpa del cliente). */
export async function cerrarDriveStaff(s: Staff, x: { entrega: string; cierre: Cierre; cobroDoorDash?: number; cancelaPedido?: boolean; motivo: string }) {
  const p = await puede(s, x.entrega);
  if (!p.ok) return p;
  const r = await cerrarDrive({ ...x, actorId: s.id });
  if (r.ok) await anotar(s, "drive.cerrar", x.entrega, { cierre: x.cierre, cobro: x.cobroDoorDash ?? 0, cancela: !!x.cancelaPedido }, x.motivo, p.ciudad);
  return r;
}
export async function creditoDoorDashStaff(s: Staff, x: { entrega: string; centavos: number; ref: string; motivo: string }) {
  const p = await puede(s, x.entrega);
  if (!p.ok) return p;
  const r = await creditoDoorDash({ entrega: x.entrega, centavos: x.centavos, ref: x.ref, actorId: s.id });
  if (r.ok) await anotar(s, "drive.credito", x.entrega, { centavos: x.centavos, ref: x.ref, alNegocio: r.alNegocio }, x.motivo, p.ciudad);
  return r;
}
export async function devolverCulpaDoorDashStaff(s: Staff, x: { entrega: string; centavos: number; motivo: string; idem: string }) {
  const p = await puede(s, x.entrega);
  if (!p.ok) return p;
  const r = await devolverCulpaDoorDash({ ...x, actorId: s.id });
  if (r.ok) await anotar(s, "drive.culpa_doordash", x.entrega, { centavos: x.centavos }, x.motivo, p.ciudad);
  return r;
}

/* Mandar a DoorDash a mano (el equipo). */
export async function mandarDriveStaff(s: Staff, x: { opId: string; motivo: string }) {
  const p = await puedePedido(s, x.opId);
  if (!p.ok) return p;
  const r = await mandarDrive(x.opId, "a_mano", s.id);
  await anotarPedido(s, "drive.mandar", x.opId, { ok: r.ok, entrega: r.ok ? r.entrega : null }, x.motivo, p.ciudad);
  return r;
}
/* Cancelar la entrega de DoorDash (el equipo): el cierre devuelve si cancela el pedido. */
export async function cancelarEntregaDriveStaff(s: Staff, x: { opId: string; cancelaPedido: boolean; motivo: string }) {
  const p = await puedePedido(s, x.opId);
  if (!p.ok) return p;
  const k = await unaCancelacion(x.opId, async () => await cancelarEntregaDrive({ opId: x.opId, por: "tolatino", actorId: s.id, cancelaPedido: x.cancelaPedido, motivo: x.motivo }));
  if (!k.tomado) return { ok: false as const, soporte: false, msg: CANCELANDO };
  const r = k.r;
  await anotarPedido(s, "drive.cancelar", x.opId, { ok: r.ok, soporte: r.soporte, cancela: x.cancelaPedido }, x.motivo, p.ciudad);
  return r;
}
/* Volver a correr los recobros pendientes de un pedido. */
export async function recobrosDeStaff(s: Staff, x: { opId: string; motivo: string }) {
  const p = await puedePedido(s, x.opId);
  if (!p.ok) return p;
  const r = await recobrosDe(x.opId);
  await anotarPedido(s, "drive.recobros", x.opId, r, x.motivo, p.ciudad);
  return r;
}

/* 9dd-6 (revisión) · El NEGOCIO cancela la entrega de DoorDash de su pedido (Panel › Pedidos › «Cancelar DoorDash»). Es la puerta del dueño (no del equipo de
   To'Latino): quien llama (app/panel/acciones-drive.ts) ya comprobó su acceso al panel de ESE negocio y que es el dueño (o tiene todo el panel).
   Cancela SOLO la entrega (plan doordash-drive.md §1.3; docs/ayuda/admin-doordash-respaldo.md: «el negocio canceló la entrega de DoorDash sin cancelar el
   pedido»): el pedido sigue aceptado y vuelve a su panel para que lo lleve su equipo; no se vuelve a mandar solo a DoorDash (mandarDrive: cancelled_by
   'business'). El cierre es «cancela_negocio» SIN cancelar el pedido: el cliente no recibe devolución (su pedido llega igual) y lo que DoorDash cobre por
   cancelar lo paga el negocio (planCierre, §4.7). Cancelar el PEDIDO es otra acción (la de siempre). Con Dasher asignado DoorDash no deja cancelar por la API:
   la entrega queda en soporte y el pedido sigue (cancelarEntregaDrive).
   · El pedido es de ESE negocio y tiene una entrega viva ANTES de mover nada: una ya cancelada (dos toques, otra pestaña) dice que no hay qué cancelar.
   · Una a la vez por pedido (el turno details.drive_cx del pedido, el mismo que el del equipo): dos «Cancelar» a la vez no llegan dos veces a DoorDash (el
     segundo leería un 409 «ya cancelada» como Dasher asignado y la mandaría a soporte).
   · Auditoría (solo inserción) con el resultado, y el rastro en el pedido. */
const SIN_VIVA: Bi = { es: "Este pedido ya no tiene un viaje de DoorDash que cancelar.", en: "This order no longer has a DoorDash trip to cancel." };
const CANCELANDO: Bi = { es: "Ya se está cancelando el viaje de DoorDash de este pedido. Espera un momento.", en: "This order's DoorDash trip is already being cancelled. Wait a moment." };
async function unaCancelacion<T>(opId: string, fn: () => Promise<T>): Promise<{ tomado: false } | { tomado: true; r: T }> {
  // Un turno con vencimiento en el propio pedido (details.drive_cx: la marca y hasta cuándo), tomado con un update condicional (atómico): sirve detrás de
  // un pooler en modo transacción (un candado de sesión no; guardián candadoDeSesionCerrado). Si el proceso muere, vence solo a los 2 minutos.
  const marca = randomUUID();
  const t = await db().query(`update operations set details = details || jsonb_build_object('drive_cx', jsonb_build_object('m', $2::text, 'hasta', now() + interval '2 minutes'))
                                where id = $1::bigint and (not (details ? 'drive_cx') or (details->'drive_cx'->>'hasta')::timestamptz < now())`, [opId, marca]);
  if (!t.rowCount) return { tomado: false };
  try { return { tomado: true, r: await fn() }; }
  finally { await db().query(`update operations set details = details - 'drive_cx' where id = $1::bigint and details->'drive_cx'->>'m' = $2`, [opId, marca]).catch(() => undefined); }
}
export async function cancelarEntregaDriveNegocio(x: { negocio: string; numero: string; userId: string; motivo: string }): Promise<{ ok: true; opId: string } | { ok: false; msg: Bi; soporte?: boolean }> {
  if (typeof x.negocio !== "string" || !/^(?:M-)?\d{1,12}$/.test(String(x.numero))) return no("Ese pedido no existe.", "That order does not exist.");
  const o = (await db().query<{ id: string; ciudad: string }>(
    `select id::text, city_id as ciudad from operations where business_id = $1 and number = $2 and kind in ('order', 'market_order')`, [x.negocio, String(x.numero)])).rows[0];
  if (!o) return no("Ese pedido no existe.", "That order does not exist.");
  const k = await unaCancelacion(o.id, async () => {
    // Con el turno: ¿sigue viva? (otra cancelación pudo terminar justo antes.)
    if (!(await db().query(`select 1 from drive_deliveries where operation_id = $1::bigint and status not in ('delivered', 'returned', 'cancelled', 'quote_rejected')`, [o.id])).rowCount)
      return { ok: false as const, msg: SIN_VIVA, soporte: false };
    return cancelarEntregaDrive({ opId: o.id, por: "business", actorId: x.userId, cancelaPedido: false, motivo: x.motivo });
  });
  if (!k.tomado) return { ok: false, msg: CANCELANDO };
  const r = k.r;
  if (!r.ok && r.msg === SIN_VIVA) return { ok: false, msg: SIN_VIVA };
  await tx(async (c) => {
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'drive.cancelar_negocio', 'operation', $2, $3, null, $4::jsonb, $5)`,
      [x.userId, o.id, o.ciudad, JSON.stringify({ pedido: `#${x.numero}`, ok: r.ok, soporte: r.ok ? false : r.soporte, cancelaPedido: false }), x.motivo]);
    // El rastro en el pedido: la entrega se canceló y el pedido sigue con el equipo del negocio.
    if (r.ok) await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'drive_cancelada_negocio', 'member', $2, $3::jsonb)`,
      [o.id, x.userId, JSON.stringify({ es: "Cancelaste DoorDash: lo lleva tu equipo", en: "You cancelled DoorDash: your team delivers it" })]);
  });
  return r.ok ? { ok: true, opId: o.id } : { ok: false, msg: r.msg, soporte: r.soporte };
}

/* BX (12 dic) · El NEGOCIO cancela su pedido ACEPTADO que lleva DoorDash vivo (Panel › Pedidos › «Cancelar pedido»). Quien llama (lib/pedido-cancelar.ts) ya
   tiene el turno del pedido (turnoDelPedido) y la acción del panel ya comprobó que es el dueño (o tiene todo el panel): lo que DoorDash cobre lo paga el
   negocio, como «Cancelar DoorDash». Se cancela el viaje CON el pedido (cancelaPedido): antes de que DoorDash lo acepte, solo se cancela la entrega (no hay
   cierre ni dinero de DoorDash) y la devolución al cliente la hace quien llama; aceptado y sin Dasher, el cierre «cancela_negocio» devuelve TODO al cliente
   (una sola devolución; con un recobro de Drive, keep_transfer: decisión BW) y le recobra al negocio lo que DoorDash cobre; con Dasher asignado DoorDash no
   deja (409): la entrega pasa a SOPORTE y el pedido NO se cancela. Deja la auditoría (solo inserción) con el resultado.
   Revisión de Fable (A2) · Lo que decide si el pedido se cancela es si el viaje SIGUE VIVO, no el ok de cancelarEntregaDrive: si DoorDash ya lo canceló pero
   el cierre (su devolución) dio un «no», la entrega ya no está viva y el pedido se cancela igual (quien llama informa el dinero real por la llave del cierre
   y, si hace falta, lo termina con cerrarCierreNegocio). Soporte (409) o DoorDash sin contestar (sigue viva): no se cancela. */
export async function cancelarDriveConPedidoNegocio(x: { opId: string; ciudad: string; numero: string; userId: string; motivo: string }): Promise<{ ok: true; entrega: string | null } | { ok: false; msg: Bi; soporte: boolean }> {
  const ent = (await db().query<{ id: string }>(`select id::text from drive_deliveries where operation_id = $1::bigint and status not in ('delivered', 'returned', 'cancelled', 'quote_rejected') order by drive_deliveries.id desc limit 1`, [x.opId])).rows[0]?.id ?? null;
  const r = await cancelarEntregaDrive({ opId: x.opId, por: "business", actorId: x.userId, cancelaPedido: true, motivo: x.motivo });
  const sigue = !r.ok && (r.soporte || (await driveVivo(db(), x.opId)));
  await tx((c) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'drive.cancelar_negocio', 'operation', $2, $3, null, $4::jsonb, $5)`,
    [x.userId, x.opId, x.ciudad, JSON.stringify({ pedido: `#${x.numero}`, ok: !sigue, soporte: r.ok ? false : r.soporte, cancelaPedido: true, ...(r.ok || sigue ? {} : { cierreFallo: r.msg.es }) }), x.motivo]));
  if (sigue && !r.ok) return { ok: false, msg: r.msg, soporte: r.soporte };
  return { ok: true, entrega: ent };
}
/* Revisión de Fable (A3) · El cierre «cancela_negocio» de esa entrega otra vez (cerrarDrive es idempotente: lee el cierre y termina lo que falte, con sus
   mismas llaves): lo usa lib/pedido-cancelar.ts cuando el cierre dice que debía devolver al cliente y no hay fila de esa devolución. */
export async function cerrarCierreNegocio(x: { entrega: string; userId: string; motivo: string }): Promise<boolean> {
  // R4 · Solo termina un cierre que YA existe (con el pedido cancelado): nunca lo crea.
  const hay = (await db().query(`select 1 from drive_closures where delivery_id = $1::bigint and order_cancelled`, [x.entrega])).rowCount;
  if (!hay) return false;
  const k = await cerrarDrive({ entrega: x.entrega, cierre: "cancela_negocio", cobroDoorDash: 0, cancelaPedido: true, actorId: x.userId, motivo: x.motivo }).catch(() => null);
  return !!k?.ok;
}
/* BX (12 dic) · El MISMO turno del pedido (unaCancelacion: details.drive_cx) lo toma «Cancelar pedido» del panel (lib/pedido-cancelar.ts) para TODO el pedido,
   con o sin DoorDash: dos toques, dos pestañas o «Cancelar DoorDash» a la vez no cancelan ni devuelven dos veces. */
export function turnoDelPedido<T>(opId: string, fn: () => Promise<T>): Promise<{ tomado: false } | { tomado: true; r: T }> {
  return unaCancelacion(opId, fn);
}
