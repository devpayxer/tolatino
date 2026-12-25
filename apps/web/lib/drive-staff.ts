import "server-only";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { cancelarEntregaDrive, driveVivo, mandarDrive, recobrosDe } from "./drive-despacho";
import { cerrarDrive, creditoDoorDash, devolverCulpaDoorDash, previaCierre } from "./drive-dinero";
import { CULPA_DE, DETALLE_CULPA, type Culpa } from "./drive-dinero-calculo";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { usd } from "./dinero-comun";
import { esSuNegocio, esSuPersona } from "./su-persona";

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

/* 23 dic (docs/diseno/plan/doordash-culpas.md) · Las tres acciones de dinero sobre UNA entrega (decidir, anotar un crédito, devolver por culpa de DoorDash): nadie las hace sobre un pedido
   suyo o de un negocio suyo, ni con una disputa viva en el banco (la resuelve la disputa: si no, se devolvería dos veces). */
const EN_DISPUTA = { ok: false as const, msg: { es: "El cliente abrió una disputa con su banco por este pedido: el dinero lo resuelve la disputa.", en: "The customer opened a dispute with their bank for this order: the dispute settles the money." } };
async function puedeCulpa(s: Staff, entrega: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  // Con el acceso declarado: los cobros tienen RLS, y sin él la disputa no se vería.
  const d = (await qAcceso<{ uid: string | null; biz: string; disputa: boolean }>({ sistema: "drive" },
    `select o.user_id::text as uid, d.business_id as biz, exists (select 1 from payments p join disputes x on x.payment_id = p.id where p.operation_id = o.id and x.status in ('needs_response', 'under_review', 'lost', 'accepted')) as disputa
       from drive_deliveries d join operations o on o.id = d.operation_id where d.id = $1::bigint`, [entrega])).rows[0];
  if (!d) return no("Esa entrega no existe.", "That delivery does not exist.");
  if (await esSuPersona(db(), s.id, d.uid)) return no("Ese pedido es tuyo: lo resuelve otra persona del equipo.", "That order is yours: someone else on the team handles it.");
  if (await esSuNegocio(db(), s.id, d.biz)) return no("Ese pedido es de un negocio tuyo: lo resuelve otra persona del equipo.", "That order belongs to a business of yours: someone else on the team handles it.");
  if (d.disputa) return no(EN_DISPUTA.msg.es, EN_DISPUTA.msg.en);
  return { ok: true };
}
const TARDE: Bi = { es: "Este pedido ya no se puede resolver así. Actualiza la pantalla para ver cómo quedó.", en: "This order can no longer be resolved this way. Refresh the screen to see how it ended." };
/* Lo que pasaría con cada respuesta, con los montos de la MISMA cuenta que cierra (previaCierre). Se enseña antes de confirmar y se vuelve a mirar al confirmar. */
export type PagaCulpa = { cliente: number; negocio: number; tolatino: number };
async function montosCulpa(c: Pick<PoolClient, "query">, entrega: string, cierre: Culpa, real: number): Promise<PagaCulpa | null> {
  const p = await previaCierre(c, { entrega, cierre, real });
  return p && { cliente: p.cliente, negocio: p.reverso + p.deuda, tolatino: p.absorbe };
}
/* Mercados: lo que se va a cobrar si todavía está retenido (lo real, nunca más de lo retenido). */
async function realDe(entrega: string): Promise<number> {
  const o = (await db().query<{ num: string }>(`select o.number as num from drive_deliveries d join operations o on o.id = d.operation_id where d.id = $1::bigint and o.kind = 'market_order'`, [entrega])).rows[0];
  const v = o ? await (await import("./mercado")).vistaMercado(o.num, { equipo: true }) : null;
  return v ? Math.max(0, Math.min(v.t.real, v.t.ret)) : 0;
}
export async function previaCulpaStaff(s: Staff, x: { entrega: string }): Promise<{ ok: true; perdido: PagaCulpa; culpa_cliente: PagaCulpa } | { ok: false; msg: Bi }> {
  const p = await puede(s, x.entrega);
  if (!p.ok) return p;
  const k = await puedeCulpa(s, x.entrega);
  if (!k.ok) return k;
  const real = await realDe(x.entrega), [a, b] = await txAcceso({ sistema: "drive" }, async (c) => [await montosCulpa(c, x.entrega, "perdido", real), await montosCulpa(c, x.entrega, "culpa_cliente", real)] as const);
  return a && b ? { ok: true, perdido: a, culpa_cliente: b } : no("El pedido no tiene un cobro hecho con tarjeta.", "The order has no completed card charge.");
}

/* DoorDash lo recogió y no lo entregó: el equipo decide. (1) La DECISIÓN primero, en una transacción con la entrega, los cobros y el pedido bloqueados: el pedido termina ('done' con
   dd_perdido o dd_cliente; la base repite la regla, 0858) con su auditoría y su rastro. Dos personas a la vez: gana una y a la otra se le dice cómo quedó. (2) El cobro (Mercados) y el
   cierre OBEDECEN esa decisión; si algo falla ahí, lo termina el barrido (drive-despacho › terminarDecidida), no otro toque. `visto`: lo que la pantalla enseñó. */
export async function cerrarDriveStaff(s: Staff, x: { entrega: string; cierre: Culpa; visto: PagaCulpa | null; motivo: string }): Promise<{ ok: true; pendiente: boolean; ya?: true } | { ok: false; msg: Bi; montos?: PagaCulpa }> {
  const p = await puede(s, x.entrega);
  if (!p.ok) return p;
  if (!Object.hasOwn(DETALLE_CULPA, String(x.cierre))) return no("Elige qué pasó con el pedido.", "Choose what happened to the order.");
  const k = await puedeCulpa(s, x.entrega);
  if (!k.ok) return k;
  const m = typeof x.motivo === "string" ? x.motivo.replace(/\s+/g, " ").trim() : "";
  if (m.length < 3 || m.length > 200) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  const real = await realDe(x.entrega);
  const d = await tx(async (c): Promise<{ ok: true; negocio: string; kind: string; ya: boolean } | { ok: false; msg: Bi; montos?: PagaCulpa }> => {
    if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "drive" });
    // El mismo orden que el cierre y la lectura de DoorDash: primero la entrega, luego los cobros y el pedido (al revés, dos personas a la vez se traban).
    const op = (await c.query<{ op: string }>(`select operation_id::text as op from drive_deliveries where id = $1::bigint for update`, [x.entrega])).rows[0]?.op;
    if (!op) return no("Esa entrega no existe.", "That delivery does not exist.");
    await c.query(`select id from payments where operation_id = $1::bigint and kind in ('full', 'extra') order by payments.id for update`, [op]);
    const o = (await c.query<{ st: string; det: string | null; kind: string; negocio: string }>(`select status as st, status_detail as det, kind, business_id as negocio from operations where id = $1::bigint for update`, [op])).rows[0]!;
    const e = (await c.query<{ st: string; recogida: boolean; ultima: boolean; viva: boolean; cerrada: boolean }>(
      `select d.status as st, d.picked_up_at is not null as recogida, d.id = (select max(y.id) from drive_deliveries y where y.operation_id = d.operation_id) as ultima,
              exists (select 1 from drive_deliveries y where y.operation_id = d.operation_id and not drive_estado_final(y.status)) as viva,
              exists (select 1 from drive_closures k where k.delivery_id = d.id) as cerrada from drive_deliveries d where d.id = $1::bigint`, [x.entrega])).rows[0]!;
    const antes = CULPA_DE[o.det ?? ""];
    if (antes) return antes === x.cierre && e.ultima ? { ok: true, negocio: o.negocio, kind: o.kind, ya: true }
      : antes === "perdido" ? no("Otra persona ya lo resolvió: DoorDash lo perdió y al cliente se le devuelve todo.", "Someone else already resolved it: DoorDash lost it and the customer gets everything back.")
      : no("Otra persona ya lo resolvió: fue por el cliente y no se devuelve nada.", "Someone else already resolved it: it was on the customer and nothing is refunded.");
    if (o.st !== "confirmed" || !e.recogida || !e.ultima || e.viva || e.cerrada || !["cancelled", "returned"].includes(e.st)) return { ok: false, msg: TARDE };
    if ((await c.query(`select 1 from payments p join disputes x on x.payment_id = p.id where p.operation_id = $1::bigint and x.status in ('needs_response', 'under_review', 'lost', 'accepted') limit 1`, [op])).rowCount) return EN_DISPUTA; // otra vez, con los cobros ya bloqueados
    const v = await montosCulpa(c, x.entrega, x.cierre, real);
    if (!v) return no("El pedido no tiene un cobro hecho con tarjeta.", "The order has no completed card charge.");
    if (!x.visto || x.visto.cliente !== v.cliente || x.visto.negocio !== v.negocio || x.visto.tolatino !== v.tolatino)
      return { ok: false, montos: v, msg: { es: "Los montos cambiaron. Todavía no se hizo nada: míralos y confirma otra vez.", en: "The amounts changed. Nothing was done yet: check them and confirm again." } };
    await c.query(`update operations set status = 'done', status_detail = $2, done_at = now(), updated_at = now() where id = $1::bigint`, [op, DETALLE_CULPA[x.cierre]]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, $2, 'system', $3::jsonb)`, [op, DETALLE_CULPA[x.cierre], JSON.stringify(x.cierre === "perdido"
      ? { es: "DoorDash no entregó el pedido: se devuelve todo lo que se pagó", en: "DoorDash did not deliver the order: everything paid is refunded" } : { es: "DoorDash no pudo entregar el pedido al cliente", en: "DoorDash could not deliver the order to the customer" })]);
    await auditar(c, { actor: s.id, action: "drive.decidir", targetKind: "drive_delivery", targetId: x.entrega, city: p.ciudad, after: { cierre: x.cierre, ...v }, reason: m });
    return { ok: true, negocio: o.negocio, kind: o.kind, ya: false };
  });
  if (!d.ok) return d;
  if (d.kind === "market_order") await (await import("./mercado")).repararMercado(d.negocio).catch(() => undefined);
  const r = await cerrarDrive({ entrega: x.entrega, cierre: x.cierre, cobroDoorDash: 0, actorId: s.id, motivo: m }).catch(() => ({ ok: false as const }));
  if (r.ok && !d.ya) await anotar(s, "drive.cerrar", x.entrega, { cierre: x.cierre }, m, p.ciudad);
  return { ok: true, pendiente: !r.ok, ...(d.ya ? { ya: true as const } : {}) };
}
export async function creditoDoorDashStaff(s: Staff, x: { entrega: string; centavos: number; ref: string; motivo: string }) {
  const p = await puede(s, x.entrega);
  if (!p.ok) return p;
  const k = await puedeCulpa(s, x.entrega);
  if (!k.ok) return k;
  const r = await creditoDoorDash({ entrega: x.entrega, centavos: x.centavos, ref: x.ref, actorId: s.id });
  if (r.ok && !r.ya) await anotar(s, "drive.credito", x.entrega, { centavos: x.centavos, ref: x.ref, alNegocio: r.alNegocio }, x.motivo, p.ciudad);
  return r;
}
export async function devolverCulpaDoorDashStaff(s: Staff, x: { entrega: string; centavos: number; motivo: string; idem: string }) {
  const p = await puede(s, x.entrega);
  if (!p.ok) return p;
  const k = await puedeCulpa(s, x.entrega);
  if (!k.ok) return k;
  // Una hoja, un monto: si con esta misma hoja (la llave antes del «-<monto>») ya salió otro monto y se perdió la respuesta, corregirlo no devuelve dos veces.
  const hoja = String(x.idem).replace(/-\d+$/, ""), lleva = async (otra: boolean) => (await qAcceso<{ n: number }>({ sistema: "drive" },
    `select coalesce(sum(r.amount_cents), 0)::int as n from drive_deliveries d join payments p on p.operation_id = d.operation_id join refunds r on r.payment_id = p.id
      where d.id = $4::bigint and r.status <> 'failed' and starts_with(r.idem_key, $1) and starts_with(r.idem_key, $2) <> $3::boolean`, [`drive-ayuda-${hoja}-`, `drive-ayuda-${x.idem}-p`, otra, x.entrega])).rows[0]!.n;
  const antes = await lleva(true);
  if (antes > 0) return no(`Con esta hoja ya se devolvieron ${usd(antes)}. Ciérrala y mira la entrega antes de devolver más.`, `${usd(antes)} was already refunded from this sheet. Close it and check the delivery before refunding more.`);
  const r = await devolverCulpaDoorDash({ ...x, actorId: s.id });
  const salio = r.ok ? x.centavos : await lleva(false);
  if (salio > 0) await anotar(s, "drive.culpa_doordash", x.entrega, { centavos: x.centavos, ...(r.ok ? {} : { salio }) }, x.motivo, p.ciudad);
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
/* S-89 · tarde: el pedido se cierra porque pasó su hora. Lo pidió el cliente (userId) o nadie contestó (null). por: «tolatino» si el que no llegó fue DoorDash con la
   comida lista (lo que DoorDash cobre no lo paga el negocio); si no estaba lista, «business». */
export async function cancelarDriveConPedidoNegocio(x: { opId: string; ciudad: string; numero: string; userId: string; motivo: string } | { opId: string; ciudad: string; numero: string; userId: string | null; motivo: string; tarde: "business" | "tolatino" }): Promise<{ ok: true; entrega: string | null } | { ok: false; msg: Bi; soporte: boolean }> {
  const ent = (await db().query<{ id: string }>(`select id::text from drive_deliveries where operation_id = $1::bigint and status not in ('delivered', 'returned', 'cancelled', 'quote_rejected') order by drive_deliveries.id desc limit 1`, [x.opId])).rows[0]?.id ?? null;
  const r = await cancelarEntregaDrive({ opId: x.opId, por: "tarde" in x ? x.tarde : "business", actorId: x.userId, cancelaPedido: true, motivo: x.motivo });
  const sigue = !r.ok && (r.soporte || (await driveVivo(db(), x.opId)));
  const datos = [x.userId, x.opId, x.ciudad, JSON.stringify({ pedido: `#${x.numero}`, ok: !sigue, soporte: r.ok ? false : r.soporte, cancelaPedido: true, ...(r.ok || sigue ? {} : { cierreFallo: r.msg.es }) }), x.motivo];
  await tx((c) => ("tarde" in x
    ? c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values (case when $1::text is null then 'system' else 'user' end, $1, 'drive.cancelar_tarde', 'operation', $2, $3, null, $4::jsonb, $5)`, datos)
    : c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'drive.cancelar_negocio', 'operation', $2, $3, null, $4::jsonb, $5)`, datos)));
  if (sigue && !r.ok) return { ok: false, msg: r.msg, soporte: r.soporte };
  return { ok: true, entrega: ent };
}
/* Revisión de Fable (A3) · El cierre «cancela_negocio» de esa entrega otra vez (cerrarDrive es idempotente: lee el cierre y termina lo que falte, con sus
   mismas llaves): lo usa lib/pedido-cancelar.ts cuando el cierre dice que debía devolver al cliente y no hay fila de esa devolución. */
export async function cerrarCierreNegocio(x: { entrega: string; userId: string | null; motivo: string }): Promise<boolean> {
  // R4 · Solo termina un cierre que YA existe (con el pedido cancelado): nunca lo crea.
  const hay = (await db().query<{ closing: string }>(`select closing from drive_closures where delivery_id = $1::bigint and order_cancelled`, [x.entrega])).rows[0];
  if (!hay) return false;
  const k = await cerrarDrive({ entrega: x.entrega, cierre: hay.closing === "tolatino_cancel" ? "cancela_tolatino" : "cancela_negocio", cobroDoorDash: 0, cancelaPedido: true, actorId: x.userId, motivo: x.motivo }).catch(() => null);
  return !!k?.ok;
}
/* BX (12 dic) · El MISMO turno del pedido (unaCancelacion: details.drive_cx) lo toma «Cancelar pedido» del panel (lib/pedido-cancelar.ts) para TODO el pedido,
   con o sin DoorDash: dos toques, dos pestañas o «Cancelar DoorDash» a la vez no cancelan ni devuelven dos veces. */
export function turnoDelPedido<T>(opId: string, fn: () => Promise<T>): Promise<{ tomado: false } | { tomado: true; r: T }> {
  return unaCancelacion(opId, fn);
}
