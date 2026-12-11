import "server-only";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { cancelarEntregaDrive, mandarDrive, recobrosDe } from "./drive-despacho";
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
  const r = await cancelarEntregaDrive({ opId: x.opId, por: "tolatino", actorId: s.id, cancelaPedido: x.cancelaPedido, motivo: x.motivo });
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
