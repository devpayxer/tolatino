import "server-only";
import { db, tx } from "./db";
import { anotarDevolucionPago, devolverAlCancelar, devDeLaLlave, ejecutarDevolucionPago } from "./cobros";
import { contar, sinDevoluciones, dineroAlCancelar, type DevCancelar, type DevCuenta } from "./devolucion-cancelar";
import { leerMotivoCxNeg, motivoCxNegTexto } from "./pedido-cancelar-comun";
import { cancelarDriveConPedidoNegocio, cerrarCierreNegocio, turnoDelPedido } from "./drive-staff";
import { devolver as devolverInventario } from "./pedidos";
import { hayAcceso, ponerAcceso, qAcceso } from "@/lib/acceso-db";
import type { PoolClient } from "pg";

/* BX (fundador, 12 dic) · «El negocio puede cancelar un pedido ya aceptado, con motivo». Panel › Pedidos › el pedido › «Cancelar pedido».
   Comparado con DoorDash Merchant (cancelar desde la tableta con motivo de una lista; el cliente recibe todo de vuelta; cuenta en la tasa de cancelaciones
   evitables de Operations Quality, objetivo < 1.1 %), Uber Eats Manager (motivo obligatorio con «otro» de texto; la tasa afecta la visibilidad) y Grubhub
   (cancelar seguido pausa al restaurante). Lo decide el SERVIDOR:
   · Estados: aceptado, en cocina o listo (status confirmed, stage accepted · preparing · ready). Ni pendiente (eso es «Rechazar»), ni en camino, ni entregado.
     Con repartidor propio que ya lo RECOGIÓ (código de recogida o «Salió en camino»): no (la comida ya salió: Ayuda / soporte).
   · Permisos: la acción del panel (app/panel/acciones-pedidos.ts › pedidoCancelar) exige el dueño, «todo el panel» o «Hoy y pedidos» + «Cobros» (mueve
     dinero, como «Devolver dinero»). Con DoorDash vivo, solo el dueño o «todo el panel» (lo que DoorDash cobre lo paga el negocio, como «Cancelar DoorDash»).
   · Una a la vez por pedido: el turno del pedido (drive-staff › turnoDelPedido: unaCancelacion, el mismo de «Cancelar DoorDash»). Y la base: UNA fila por pedido en
     order_business_cancellations (llave única; solo inserción). Dos toques no cancelan ni devuelven dos veces: el segundo encuentra la fila y solo termina lo
     que faltara (la devolución con su MISMA llave, el aviso con su marca una vez).
   · DoorDash vivo: primero se cancela el viaje (drive-staff › cancelarDriveConPedidoNegocio; cierre «cancela_negocio» con cancelaPedido). Si DoorDash ya
     asignó Dasher (o la entrega está en soporte) el pedido NO se cancela: pasa a soporte y se dice. Si el cierre devolvió, aquí no se devuelve otra vez (BW).
   · Repartidor propio asignado sin recoger: la oferta abierta se cierra, la ruta en vivo termina sola (trigger operations_ruta al cambiar el estado), el
     repartidor deja de verlo en su app (solo ve pedidos aceptados) y recibe el aviso drv_ord_cx.
   · Dinero: devolución COMPLETA al cliente por el camino de siempre (cobros › devolverAlCancelar: lo retenido se suelta, de lo cobrado se devuelve lo que
     queda; lo que pasó de verdad, nunca lo decidido). Efectivo: nada que devolver.
   · Rastro: operations (cancelled por 'business', cancel_reason = el motivo), operation_events («cancelled» con la nota del motivo), audit_entries
     (pedido.cancelar_aceptado, en la transacción del cambio) y la fila de order_business_cancellations (la tasa del Super Admin, derivada: 0433).
   · Aviso al cliente: ord_cx_neg con el motivo en su idioma y {dinero}. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
export type ResCxNeg = { ok: true; ya?: true; devolucion: DevCuenta } | { ok: false; msg: Bi; soporte?: true };
const ETAPAS = ["accepted", "preparing", "ready"];
const CANCELANDO: Bi = { es: "Ya se está cancelando este pedido. Espera un momento.", en: "This order is already being cancelled. Wait a moment." };

type Op = { id: string; status: string; stage: string | null; mode: string; ciudad: string; uid: string; negocio: string; drv: string | null; drvUid: string | null;
  recogido: boolean; drive: boolean; pagoApp: boolean; cx: boolean; encargo: boolean };
async function leerPedidoCx(negocio: string, numero: string): Promise<Op | null> {
  return (await qAcceso<Op>({ negocio },
    `select o.id::text, o.status, o.stage, coalesce(o.mode, 'pickup') as mode, o.city_id as ciudad, o.user_id::text as uid, b.name as negocio, o.driver_id::text as drv,
            (select d.user_id::text from delivery_drivers d where d.id = o.driver_id) as "drvUid",
            exists (select 1 from delivery_codes k where k.operation_id = o.id and k.recogido_at is not null) as recogido,
            exists (select 1 from drive_deliveries d where d.operation_id = o.id and d.status not in ('delivered', 'returned', 'cancelled', 'quote_rejected')) as drive,
            o.pay_mode = 'app' as "pagoApp", exists (select 1 from operation_encargos e where e.operation_id = o.id) as encargo,
            exists (select 1 from order_business_cancellations x where x.operation_id = o.id) as cx
       from operations o join businesses b on b.id = o.business_id
      where o.business_id = $1 and o.number = $2 and o.kind = 'order'`, [negocio, numero])).rows[0] ?? null;
}
/* Por qué no se puede (o null si se puede). */
function porQueNo(o: Op): Bi | null {
  if (o.status === "pending") return { es: "Este pedido todavía no está aceptado: usa «Rechazar».", en: "This order is not accepted yet: use “Decline”." };
  if (o.status === "done") return { es: "Este pedido ya se entregó: ya no se cancela. Si hubo un problema, devuélvele dinero desde el pedido.", en: "This order was already delivered: it can no longer be cancelled. If there was a problem, refund from the order." };
  if (o.status !== "confirmed") return { es: "Este pedido ya no está activo.", en: "This order is no longer active." };
  if (!ETAPAS.includes(o.stage ?? "preparing")) return { es: "El pedido ya va en camino: ya no se cancela desde aquí. Escríbele al cliente o pide ayuda a To'Latino.", en: "The order is already on its way: it can't be cancelled from here. Message the client or ask To'Latino for help." };
  if (o.recogido) return { es: "Tu repartidor ya lo recogió: ya no se cancela desde aquí. Escríbele al cliente o pide ayuda a To'Latino.", en: "Your driver already picked it up: it can't be cancelled from here. Message the client or ask To'Latino for help." };
  return null;
}

/* Lo que pasó con la devolución del cierre de Drive (devolverOperacion con la llave «drive-dev-<entrega>-p<cobro>»), dicho como devolverAlCancelar.
   Revisión de Fable (A3) · Nunca «hecha» sin su fila: si el cierre debía devolver (customer_refund_cents > 0) y no hay fila con su llave, se vuelve a
   cerrar (cerrarDrive es idempotente y termina lo que falte con sus mismas llaves) y se relee; si sigue sin fila, «fallida» y la alerta refund_stuck. */
async function devDelCierre(o: Op, entrega: string, actorId: string, motivo: string): Promise<DevCancelar> {
  const p = (await qAcceso<{ id: string; biz: string | null; city: string | null }>({ sistema: "cobros" }, `select id::text, business_id as biz, city_id as city from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [o.id])).rows[0];
  if (!p) return { e: "nada", monto: 0 };
  const llave = `drive-dev-${entrega}-p${p.id}`;
  const debe = Number((await db().query<{ n: number }>(`select customer_refund_cents as n from drive_closures where delivery_id = $1::bigint`, [entrega])).rows[0]?.n ?? 0);
  let d = await devDeLaLlave(p.id, llave);
  if (!d && debe > 0) { await cerrarCierreNegocio({ entrega, userId: actorId, motivo }); d = await devDeLaLlave(p.id, llave); }
  // R1 · La devolución del cierre la pide cerrarDrive (por «business», sin nadieMira): si Stripe la rechazó, cobros no alerta. Se alerta aquí, una vez por llave.
  if (d) {
    if (d.e === "fallida") await atascada(llave, d.monto || debe, p, {
      es: `El negocio canceló el pedido con DoorDash: Stripe rechazó la devolución de ${((d.monto || debe) / 100).toFixed(2)} USD del cierre. El cliente no la recibió: revisa el cobro en Stripe y devuélvela.`,
      en: `The business cancelled the DoorDash order: Stripe declined the closing's ${((d.monto || debe) / 100).toFixed(2)} USD refund. The client did not get it: check the charge in Stripe and refund it.` });
    return d;
  }
  if (debe <= 0) return { e: "nada", monto: 0 };
  await atascada(llave, debe, p, {
    es: `El negocio canceló el pedido con DoorDash: la devolución de ${(debe / 100).toFixed(2)} USD del cierre no quedó anotada. El cliente no la recibió: revisa el cobro en Stripe y devuélvela.`,
    en: `The business cancelled the DoorDash order: the closing's ${(debe / 100).toFixed(2)} USD refund was not recorded. The client did not get it: check the charge in Stripe and refund it.` });
  return { e: "fallida", monto: debe };
}
/* La alerta refund_stuck de una cancelación del negocio: una sola por llave (money_alerts es única por tipo y sujeto). */
async function atascada(llave: string, monto: number, p: { biz: string | null; city: string | null }, detalle: Bi) {
  await (await import("./dinero-alertas")).alertar("refund_stuck", `cancelacion:${llave}`.slice(0, 200), { monto, negocio: p.biz, ciudad: p.city, detalle }).catch(() => undefined);
}
/* La devolución completa (o lo que falte de ella con la MISMA llave). Efectivo: nada.
   Revisión de Fable (A1) · Con el cobro capturado, la devolución se ANOTA en la misma transacción que cancela (anotarDevolucionPago, llave «pcx-<pedido>»):
   si el proceso cae después del commit, queda pendiente y la termina el barrido de siempre (barrerDevolucionesPago). Aquí se manda (o se vuelve a mandar
   la pendiente, con su misma llave) y se dice lo que de verdad pasó. Lo retenido se suelta por devolverAlCancelar (igual que siempre). */
async function devolverTodo(o: Op, actorId: string, motivo: string): Promise<DevCancelar> {
  if (!o.pagoApp) return { e: "nada", monto: 0 };
  const cierre = (await db().query<{ ent: string }>(`select delivery_id::text as ent from drive_closures where operation_id = $1::bigint and order_cancelled order by drive_closures.delivery_id desc limit 1`, [o.id])).rows[0];
  if (cierre) return devDelCierre(o, cierre.ent, actorId, motivo); // el cierre de DoorDash ya devolvió (BW): nunca dos devoluciones
  const y = (await qAcceso<{ pid: string; st: string; amt: number; ref: number }>({ sistema: "cobros" }, 
    `select id::text as pid, status as st, amount_cents as amt, refunded_cents as ref from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [o.id])).rows[0];
  if (!y) return { e: "nada", monto: 0 };
  const llave = `pcx-${o.id}`;
  const pend = (await db().query<{ id: string }>(`select id::text from refunds where payment_id = $1::bigint and idem_key = $2 and status = 'pending' and manual_at is null`, [y.pid, llave])).rows[0];
  if (pend) await ejecutarDevolucionPago(pend.id, { nadieMira: true });
  const k = await devDeLaLlave(y.pid, llave);
  if (k) return k;
  // P-2 · Un encargo con el cobro pendiente: si al soltar resulta que ya se había cobrado, se devuelve todo ahí mismo (el motor, con la llave ccx-<op>).
  if (o.encargo && y.st === "held") return (await import("./encargos")).devolverEncargo(o.id, actorId);
  return devolverAlCancelar({ id: o.id, pay: y.st, pid: y.pid, amount: y.amt, refunded: y.ref }, { actorId, motivo, idem: `pcx-${o.id}`, por: "business" });
}
async function avisar(o: Op, numero: string, m: Bi, d: DevCancelar) {
  const A = await import("./avisos"), din = dineroAlCancelar(d);
  const enc = o.encargo && (await (await import("./encargos-ciclo")).avisarEncargoCanceladoNegocio(o.id, m, d)); // P-2 · con la fecha del encargo
  if (!enc) await A.avisar(o.uid, "ord_cx_neg", { negocio: o.negocio, num: numero, motivo: m, dinero: { es: ` ${din.es}`, en: ` ${din.en}` } },
    { href: `/pedido/${numero}`, ref: ["order", numero], unaVez: `ord_cx_neg:${o.id}` }).catch(() => undefined);
  if (o.drvUid) await A.avisar(o.drvUid, "drv_ord_cx", { negocio: o.negocio, num: numero }, { href: "/repartidor", ref: ["order", numero], unaVez: `drv_ord_cx:${o.id}` }).catch(() => undefined);
}

export async function cancelarAceptadoNegocio(x: { negocio: string; numero: string; userId: string; motivo: unknown; texto: unknown; puedeDrive: boolean }): Promise<ResCxNeg> {
  const numero = String(x.numero ?? "");
  if (!/^\d{1,12}$/.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  const mo = leerMotivoCxNeg(x.motivo, x.texto);
  if (!mo.ok) return { ok: false, msg: mo.msg };
  const m = motivoCxNegTexto(mo.m, mo.t), nota = `El negocio canceló el pedido aceptado: ${m.es}`.slice(0, 200);
  // M5 · El aviso (campana, push y SMS) lleva el motivo de la LISTA: el texto libre de «otro» no sale por SMS ni push («Otro motivo»); lo ve en su pedido.
  const mAviso = motivoCxNegTexto(mo.m, null);
  const o0 = await leerPedidoCx(x.negocio, numero);
  if (!o0) return no("Ese pedido no existe.", "That order does not exist.");
  const k = await turnoDelPedido(o0.id, async (): Promise<ResCxNeg> => {
    const o = (await leerPedidoCx(x.negocio, numero))!;
    // Ya cancelado por el negocio (dos toques, otra pestaña, o el proceso murió después de cancelar): solo se termina lo que falte, con las mismas llaves.
    if (o.cx) { const d = await devolverTodo(o, x.userId, nota); await avisar(o, numero, mAviso, d); return { ok: true, ya: true, devolucion: contar(sinDevoluciones(), d) }; }
    const por = porQueNo(o);
    if (por) return { ok: false, msg: por };
    // DoorDash vivo: primero el viaje. Si no se cancela allá, el pedido sigue (nunca un pedido cancelado con un Dasher en camino).
    if (o.drive) {
      if (!x.puedeDrive) return no("Este pedido lo lleva DoorDash: lo cancela el dueño (lo que DoorDash cobre lo paga el negocio).", "DoorDash is delivering this order: the owner cancels it (what DoorDash charges is paid by the business).");
      // Revisión de Fable (A2) · Sigue solo si el viaje ya no está vivo (cancelarDriveConPedidoNegocio lo decide así, no por el ok del cierre).
      const r = await cancelarDriveConPedidoNegocio({ opId: o.id, ciudad: o.ciudad, numero, userId: x.userId, motivo: nota });
      if (!r.ok) return r.soporte ? { ok: false, soporte: true, msg: { es: `${r.msg.es} El pedido sigue en pie hasta que soporte lo resuelva; te avisamos.`, en: `${r.msg.en} The order stays open until support resolves it; we will let you know.` } }
        : { ok: false, msg: { es: `${r.msg.es} El pedido sigue en pie: DoorDash todavía lo tiene.`, en: `${r.msg.en} The order stays open: DoorDash still has it.` } };
    }
    // El cambio, el rastro, la fila de la tasa y la auditoría: juntos o ninguno, con el candado del pedido y el estado mirado OTRA VEZ.
    let sinAnotar: { pid: string; falta: number; msg: Bi } | null = null; // R2 · la anotación que no entró (otra devolución en camino): se alerta tras el commit
    const hecho = await tx(async (c) => {
      if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { negocio: x.negocio }); // Seguridad · S-02 (0471)
      sinAnotar = null;
      const z = (await c.query<{ status: string; stage: string | null; recogido: boolean }>(
        `select o.status, o.stage, exists (select 1 from delivery_codes k where k.operation_id = o.id and k.recogido_at is not null) as recogido from operations o where o.id = $1::bigint for update of o`, [o.id])).rows[0];
      const p2 = z ? porQueNo({ ...o, status: z.status, stage: z.stage, recogido: z.recogido }) : { es: "Ese pedido no existe.", en: "That order does not exist." };
      if (p2) return p2;
      // M4 · «Tenía DoorDash»: el viaje vivo, o el que ESTE negocio ya canceló con el pedido (un reintento después de cancelar el viaje: ya no está vivo).
      const ins = await c.query(`insert into order_business_cancellations (operation_id, business_id, city_id, reason, reason_text, stage, had_drive, had_driver, actor_id)
                                 values ($1::bigint, $2, $3, $4, $5, $6, $7 or exists (select 1 from audit_entries a where a.action = 'drive.cancelar_negocio' and a.target_kind = 'operation'
                                         and a.target_id = $1::text and a.after->>'cancelaPedido' = 'true' and a.after->>'ok' = 'true'), $8, $9::uuid) on conflict (operation_id) do nothing`,
        [o.id, x.negocio, o.ciudad, mo.m, mo.t, z!.stage ?? "preparing", o.drive, !!o.drv, x.userId]);
      if (!ins.rowCount) return CANCELANDO;
      await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = 'business', cancel_reason = $2,
                       details = details || jsonb_build_object('cxNeg', jsonb_build_object('m', $2::text, 't', $3::text)), updated_at = now() where id = $1::bigint`, [o.id, mo.m, mo.t]);
      await devolverInventario(c, o.id);
      // A1 · Cobro capturado (sin cierre de DoorDash que devuelva): la devolución COMPLETA queda anotada en esta misma transacción, con su llave fija.
      const pg = (await c.query<{ pid: string; falta: number }>(
        `select p.id::text as pid, p.amount_cents - p.refunded_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'pending'), 0)::int as falta
           from payments p where p.operation_id = $1::bigint and p.kind = 'full' and p.status in ('captured', 'partially_refunded')
            and not exists (select 1 from drive_closures k where k.operation_id = p.operation_id and k.order_cancelled) order by p.id desc limit 1`, [o.id])).rows[0];
      if (pg && pg.falta > 0) {
        const an = await anotarDevolucionPago(c, { paymentId: pg.pid, centavos: pg.falta, por: "business", actorId: x.userId, motivo: nota, idem: `pcx-${o.id}`, nadieMira: true });
        if (!an.ok) sinAnotar = { pid: pg.pid, falta: pg.falta, msg: an.msg };
      }
      await c.query(`update delivery_offers set status = 'cancelled' where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'cancelled', 'member', $2, $3::jsonb)`,
        [o.id, x.userId, JSON.stringify({ es: `Cancelado por el negocio: ${m.es}`, en: `Cancelled by the business: ${m.en}` })]);
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'pedido.cancelar_aceptado', 'operation', $2, $3, $4::jsonb, $5::jsonb, $6)`,
        [x.userId, o.id, o.ciudad, JSON.stringify({ pedido: `#${numero}`, estado: z!.stage ?? "preparing" }), JSON.stringify({ pedido: `#${numero}`, estado: "cancelado", motivo: mo.m, texto: mo.t, doordash: o.drive, repartidor: !!o.drv }), m.es]);
      return null;
    });
    if (hecho) return { ok: false, msg: hecho };
    const sa = sinAnotar as { pid: string; falta: number; msg: Bi } | null;
    if (sa) await atascada(`pcx-${o.id}`, sa.falta, { biz: x.negocio, city: o.ciudad }, {
      es: `El negocio canceló el pedido #${numero}: la devolución de ${(sa.falta / 100).toFixed(2)} USD no se pudo anotar (${sa.msg.es}). Revisa el cobro y termina la devolución.`,
      en: `The business cancelled order #${numero}: the ${(sa.falta / 100).toFixed(2)} USD refund could not be recorded (${sa.msg.en}). Check the charge and finish the refund.` });
    const d = await devolverTodo(o, x.userId, nota);
    await avisar(o, numero, mAviso, d);
    return { ok: true, devolucion: contar(sinDevoluciones(), d) };
  });
  if (!k.tomado) return { ok: false, msg: CANCELANDO };
  return k.r;
}

