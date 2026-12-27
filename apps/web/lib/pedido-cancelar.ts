import "server-only";
import { soloCobros } from "./aviso-dinero";
import { COBRO_ABIERTO, cobroPorAclarar } from "./reparto-comun";
import { db, tx } from "./db";
import { anotarDevolucionPago, deberResto, devolverAlCancelar, devDeLaLlave, ejecutarDevolucionPago } from "./cobros";
import { contar, sinDevoluciones, dineroAlCancelar, dineroAlCancelarVarios, type DevCancelar, type DevCuenta } from "./devolucion-cancelar";
import { leerMotivoCxEq, leerMotivoCxNeg, motivoCxNegTexto, SIN_PAGO, SIN_PAGO_L } from "./pedido-cancelar-comun";
import { auditar, type Staff } from "./admin";
import { esSuNegocio, esSuPersona } from "./su-persona";
import { cancelarDriveConPedidoNegocio, cerrarCierreNegocio, turnoDelPedido } from "./drive-staff";
import { devolver as devolverInventario } from "./pedidos";
import { devolverInventarioMercado, dineroDelCancelado, DISPUTA_VIVA, porDevolverCancelado } from "./mercado";
import { dichoDeLaOperacion } from "./devolucion-sola";
import { CON_DOORDASH_SQL } from "./entrega-tarde-comun";
import { CLIENTE_CANCELA_SQL, MOTIVO_TARDE_L, MOTIVO_TARDE_SQL, SE_CANCELA_SOLO_SQL, type MotivoTarde } from "./pedido-tarde-comun";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso, type Acceso } from "@/lib/acceso-db";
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
   · Aviso al cliente: ord_cx_neg con el motivo en su idioma y {dinero}.
   A-1 (22 dic, docs/diseno/plan/a1-pedidos-sin-callejon.md, reglas 1 a 4 y 13) · El MISMO núcleo (cancelar) para tres casos más:
   · Mercados (market_order), armándose, pesado o listo: suelta sus dos retenciones y devuelve lo cobrado (mercado › anotarCancelado en la transacción y
     dineroDelCancelado después, llave mcx-<pedido>-p<cobro>). Queda en order_business_cancellations, pero la tasa solo cuenta Comida.
   · El equipo de To'Latino (cancelarAceptadoEquipo), Comida y Mercados: tx:aprobar, la ciudad de su rol, nunca lo suyo, motivo; cancelled_by 'admin', la
     auditoría y sus avisos (cx_equipo, biz_cx_equipo). No escribe order_business_cancellations: no fue el negocio.
   · Con DoorDash vivo no se cancela («Cancela primero DoorDash»), salvo el dueño en Comida (como antes: viaje y pedido juntos).
   · Con una disputa del cobro, nadie: se resuelve por la disputa.
   S-89 (24 dic, docs/diseno/plan/s89-pedido-que-no-queda-listo.md) · Y para el pedido del día y el encargo que pasaron su hora sin estar listos o sin salir:
   · El cliente (cancelarTardeCliente) o el reloj, si nadie contestó (cancelarTardeSolo). Cuándo, lo dice pedido-tarde-comun; se mira otra vez con los candados puestos.
   · Siempre vuelve todo, con la misma llave pcx-<pedido>. El motivo no lo escribe nadie: sin_listo, sin_salir o dd_tarde (la comida estaba lista y DoorDash no llegó:
     ese viaje lo paga To'Latino). No escribe order_business_cancellations; los dos primeros cuentan en la tasa desde operations (0864).
   Candados, en el orden del proyecto: payments por id → operations → releer el estado → anotar la devolución → commit → pasarela. */
type Bi = { es: string; en: string };
const COBRO_CLIENTE = { es: "El negocio está aclarando el pago de este pedido. Por ahora no se puede cancelar.", en: "The business is sorting out the payment on this order. It cannot be cancelled for now." };
const POR = { negocio: "business", equipo: "admin" } as const;
const CIERRA = { ...POR, cliente: "user", sistema: "system" } as const;
/* Dónde queda el motivo en operations.details. */
const CX = { negocio: "cxNeg", equipo: "cxEq", cliente: "cxTarde", sistema: "cxTarde" } as const;
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
export type ResCxNeg = { ok: true; ya?: true; devolucion: DevCuenta } | { ok: false; msg: Bi; soporte?: true };
const ETAPAS = ["accepted", "preparing", "ready"];
const CANCELANDO: Bi = { es: "Ya se está cancelando este pedido. Espera un momento.", en: "This order is already being cancelled. Wait a moment." };

type Op = { id: string; status: string; stage: string | null; mode: string; ciudad: string; uid: string; negocio: string; drv: string | null; drvUid: string | null;
  recogido: boolean; drive: boolean; llevado: boolean; pagoApp: boolean; cx: boolean; encargo: boolean; merc: boolean; detalle: string | null; disputa: boolean; bid: string; tarde: boolean; motivoTarde: MotivoTarde };
/* Quién cancela. El negocio, ya con su permiso (la acción del panel); el equipo, con el suyo (cancelarAceptadoEquipo) y las ciudades de su rol (vacío = todas). */
type Quien = { k: "negocio"; id: string; negocio: string; puedeDrive: boolean } | { k: "equipo"; id: string; ciudades: string[] } | { k: "cliente"; id: string } | { k: "sistema" };
const acceso = (q: Quien): Acceso => (q.k === "negocio" ? { negocio: q.negocio } : q.k === "equipo" ? { equipo: q.id } : q.k === "cliente" ? { usuario: q.id } : { sistema: "pedido-tarde" });
const idDe = (q: Quien): string | null => (q.k === "sistema" ? null : q.id);
const esTarde = (q: Quien): q is Extract<Quien, { k: "cliente" | "sistema" }> => q.k === "cliente" || q.k === "sistema";
const QUIEN_L: Record<Quien["k"], Bi> = { negocio: { es: "El negocio", en: "The business" }, equipo: { es: "El equipo", en: "The team" }, cliente: { es: "El cliente", en: "The client" }, sistema: { es: "El plazo", en: "The deadline" } };
const NUMERO = /^(?:M-)?\d{1,12}$/;
const RECOGIDO_SQL = `exists (select 1 from delivery_codes k where k.operation_id = o.id and k.recogido_at is not null)`;
const DRIVE_SQL = `exists (select 1 from drive_deliveries d where d.operation_id = o.id and d.status not in ('delivered', 'returned', 'cancelled', 'quote_rejected'))`;
/* A-1 · DoorDash ya no lo tiene vivo, pero lo recogió, lo entregó o lo devolvió (la misma condición del cierre «No se pudo entregar»): el pedido se cierra con lo que
   DoorDash reporte, aunque todavía no lo haya hecho. */
const DRIVE_HECHO_SQL = `(${CON_DOORDASH_SQL} and not ${DRIVE_SQL})`;
async function leerPedidoCx(q: Quien, numero: string): Promise<Op | null> {
  return txAcceso(acceso(q), async (c) => (await c.query<Op>(
    `select o.id::text, o.status, o.stage, coalesce(o.mode, 'pickup') as mode, o.city_id as ciudad, o.user_id::text as uid, b.name as negocio, o.driver_id::text as drv,
            (select d.user_id::text from delivery_drivers d where d.id = o.driver_id) as "drvUid",
            ${RECOGIDO_SQL} as recogido, ${DRIVE_SQL} as drive, ${DRIVE_HECHO_SQL} as llevado, exists (select 1 from payments p join disputes d on d.payment_id = p.id where p.operation_id = o.id and d.status in ${DISPUTA_VIVA}) as disputa, o.kind = 'market_order' as merc, o.status_detail as detalle, o.business_id as bid,
            o.pay_mode = 'app' as "pagoApp", exists (select 1 from operation_encargos e where e.operation_id = o.id) as encargo,
            ${q.k === "cliente" ? CLIENTE_CANCELA_SQL : q.k === "sistema" ? SE_CANCELA_SOLO_SQL : "false"} as tarde, ${MOTIVO_TARDE_SQL} as "motivoTarde",
            case when $5::text is not null then o.status = 'cancelled' and o.details ? $5::text else exists (select 1 from order_business_cancellations x where x.operation_id = o.id) end as cx
       from operations o join businesses b on b.id = o.business_id
      where o.number = $2 and o.kind in ('order', 'market_order') and not o.mayoreo and ($3::boolean or o.business_id = $1) and (cardinality($4::text[]) = 0 or o.city_id = any($4::text[]))
        and ($6::uuid is null or o.user_id = $6::uuid) and (not $7::boolean or o.kind = 'order')`,
    [q.k === "negocio" ? q.negocio : null, numero, q.k !== "negocio", q.k === "equipo" ? q.ciudades : [], q.k === "negocio" ? null : CX[q.k], q.k === "cliente" ? q.id : null, esTarde(q)])).rows[0] ?? null);
}
const DRIVE_VIVO: Bi = { es: "Cancela primero DoorDash: todavía tiene este pedido.", en: "Cancel DoorDash first: it still has this order." };
const ETAPAS_MERC = ["preparando", "pesado", "listo"];
/* Por qué no se puede (o null si se puede). */
function porQueNo(o: Op, q: Quien): Bi | null {
  if (q.k === "equipo") {
    if (o.status === "pending") return { es: "El negocio todavía no acepta este pedido: si no contesta, vence solo.", en: "The business has not accepted this order yet: if it does not answer, it expires on its own." };
    if (o.status === "done") return { es: "Este pedido ya se entregó: ya no se cancela. Si hubo un problema, devuelve el dinero desde Transacciones.", en: "This order was already delivered: it can no longer be cancelled. If there was a problem, refund from Transactions." };
    if (o.status === "confirmed" && (!ETAPAS.includes(o.stage ?? "preparing") || o.recogido || (o.merc && !ETAPAS_MERC.includes(o.detalle ?? "preparando")))) return { es: "Este pedido ya salió: ya no se cancela.", en: "This order already left: it can no longer be cancelled." };
  }
  if (esTarde(q)) {
    if (o.status !== "confirmed") return { es: "Este pedido ya cambió. Actualiza la pantalla.", en: "This order already changed. Refresh the screen." };
    if (!ETAPAS.includes(o.stage ?? "preparing") || o.recogido || o.llevado) return { es: "Tu pedido ya salió: ya no se cancela. Si no llega, dilo en la ayuda.", en: "Your order already left: it can no longer be cancelled. If it does not arrive, say so in help." };
    if (o.disputa) return { es: "Este cobro tiene un reclamo en tu banco: lo resuelve el equipo de To'Latino.", en: "This charge has a claim with your bank: the To'Latino team resolves it." };
    return o.tarde ? null : { es: "Todavía no se puede cancelar: el negocio sigue a tiempo, ya lo marcó listo o tú aceptaste otra hora.", en: "It can't be cancelled yet: the business is still on time, already marked it ready, or you accepted another time." };
  }
  if (o.status === "pending") return o.merc ? { es: "Este pedido todavía no está aceptado: usa «No puedo».", en: "This order is not accepted yet: use “I can’t”." } : { es: "Este pedido todavía no está aceptado: usa «Rechazar».", en: "This order is not accepted yet: use “Decline”." };
  if (o.status === "done") return { es: "Este pedido ya se entregó: ya no se cancela. Si hubo un problema, devuélvele dinero desde el pedido.", en: "This order was already delivered: it can no longer be cancelled. If there was a problem, refund from the order." };
  if (o.status !== "confirmed") return { es: "Este pedido ya no está activo.", en: "This order is no longer active." };
  if (!ETAPAS.includes(o.stage ?? "preparing") || (o.merc && !ETAPAS_MERC.includes(o.detalle ?? "preparando"))) return { es: "El pedido ya va en camino: ya no se cancela desde aquí. Escríbele al cliente o pide ayuda a To'Latino.", en: "The order is already on its way: it can't be cancelled from here. Message the client or ask To'Latino for help." };
  if (o.recogido) return { es: "Tu repartidor ya lo recogió: ya no se cancela desde aquí. Escríbele al cliente o pide ayuda a To'Latino.", en: "Your driver already picked it up: it can't be cancelled from here. Message the client or ask To'Latino for help." };
  if (o.llevado) return { es: "DoorDash ya lo recogió o lo entregó: el pedido se cierra solo con lo que DoorDash reporte. Si hay un problema, escribe a To'Latino.", en: "DoorDash already picked it up or delivered it: the order closes on its own with what DoorDash reports. If there is a problem, contact To'Latino." };
  if (o.disputa) return q.k === "equipo" ? { es: "El cobro de este pedido tiene una disputa: se resuelve desde la disputa, no cancelando.", en: "This order's charge has a dispute: it is resolved from the dispute, not by cancelling." }
    : { es: "El cliente disputó el cobro de este pedido: lo resuelve el equipo de To'Latino.", en: "The client disputed this order's charge: the To'Latino team resolves it." };
  return null;
}

/* Lo que pasó con la devolución del cierre de Drive (devolverOperacion con la llave «drive-dev-<entrega>-p<cobro>»), dicho como devolverAlCancelar.
   Revisión de Fable (A3) · Nunca «hecha» sin su fila: si el cierre debía devolver (customer_refund_cents > 0) y no hay fila con su llave, se vuelve a
   cerrar (cerrarDrive es idempotente y termina lo que falte con sus mismas llaves) y se relee; si sigue sin fila, «fallida» y la alerta refund_stuck. */
async function devDelCierre(o: Op, entrega: string, q: Quien, motivo: string): Promise<DevCancelar> {
  const quien: Bi = { es: `${QUIEN_L[q.k].es} canceló`, en: `${QUIEN_L[q.k].en} cancelled` };
  const p = (await qAcceso<{ id: string; biz: string | null; city: string | null }>({ sistema: "cobros" }, `select id::text, business_id as biz, city_id as city from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [o.id])).rows[0];
  if (!p) return { e: "nada", monto: 0 };
  const llave = `drive-dev-${entrega}-p${p.id}`;
  const debe = Number((await db().query<{ n: number }>(`select customer_refund_cents as n from drive_closures where delivery_id = $1::bigint`, [entrega])).rows[0]?.n ?? 0);
  let d = await devDeLaLlave(p.id, llave);
  if (!d && debe > 0) { await cerrarCierreNegocio({ entrega, userId: idDe(q), motivo }); d = await devDeLaLlave(p.id, llave); }
  // R1 · La devolución del cierre la pide cerrarDrive (por «business», sin nadieMira): si Stripe la rechazó, cobros no alerta. Se alerta aquí, una vez por llave.
  if (d) {
    if (d.e === "fallida") await atascada(llave, d.monto || debe, p, {
      es: `${quien.es} el pedido con DoorDash: Stripe rechazó la devolución de ${((d.monto || debe) / 100).toFixed(2)} USD del cierre. El cliente no la recibió: revisa el cobro en Stripe y devuélvela.`,
      en: `${quien.en} the DoorDash order: Stripe declined the closing's ${((d.monto || debe) / 100).toFixed(2)} USD refund. The client did not get it: check the charge in Stripe and refund it.` });
    return d;
  }
  if (debe <= 0) return { e: "nada", monto: 0 };
  await atascada(llave, debe, p, {
    es: `${quien.es} el pedido con DoorDash: la devolución de ${(debe / 100).toFixed(2)} USD del cierre no quedó anotada. El cliente no la recibió: revisa el cobro en Stripe y devuélvela.`,
    en: `${quien.en} the DoorDash order: the closing's ${(debe / 100).toFixed(2)} USD refund was not recorded. The client did not get it: check the charge in Stripe and refund it.` });
  return { e: "fallida", monto: debe };
}
/* La alerta refund_stuck de una cancelación del negocio: una sola por llave (money_alerts es única por tipo y sujeto). */
async function atascada(llave: string, monto: number, p: { biz: string | null; city: string | null }, detalle: Bi) {
  await (await import("./dinero-alertas")).alertar("refund_stuck", `cancelacion:${llave}`.slice(0, 200), { monto, negocio: p.biz, ciudad: p.city, detalle }).catch(() => undefined);
}
/* A-1 · El cierre de DoorDash «con el pedido» ya quedó hecho (y pudo devolver) pero el pedido sigue vivo: otro cambio ganó entre los dos pasos, o el proceso murió.
   El equipo de dinero recibe UNA alerta por pedido (money_alerts es única por tipo y sujeto) y se cierra sola cuando el pedido se cierra. Con op, solo ese y ya; sin
   op (el barrido), los que llevan 2 minutos así. */
export async function avisarCierreSinCancelar(op: string | null = null): Promise<void> {
  const A = await import("./dinero-alertas"), B = new (await import("./barrido-uno")).Fallos("cierreSinCancelar");
  const L = (await db().query<{ id: string; num: string; biz: string; ciudad: string; monto: number }>(
    `select o.id::text, o.number as num, o.business_id as biz, o.city_id as ciudad, coalesce(sum(k.customer_refund_cents), 0)::int as monto from drive_closures k join operations o on o.id = k.operation_id
      where k.order_cancelled and o.status = 'confirmed' and ($1::bigint is null and k.created_at between now() - interval '3 days' and now() - interval '2 minutes' or o.id = $1::bigint)
        and not exists (select 1 from money_alerts a where a.kind = 'refund_stuck' and a.subject_id = 'cancelacion:drive-vivo-' || o.id)
      group by o.id order by o.id limit 50`, [op])).rows;
  await B.cada(L, (x) => `op ${x.id}`, async (x) => {
    const num = /^\d/.test(x.num) ? `#${x.num}` : x.num, m = (x.monto / 100).toFixed(2);
    await A.alertar("refund_stuck", `cancelacion:drive-vivo-${x.id}`, { monto: x.monto, negocio: x.biz, ciudad: x.ciudad, detalle: {
      es: `DoorDash quedó cancelado con el pedido ${num}, pero el pedido sigue vivo (al cliente se le devuelven ${m} USD por ese cierre). Mira cómo va el pedido: cancélalo o habla con el negocio.`,
      en: `DoorDash was cancelled together with order ${num}, but the order is still open (that closing refunds the client ${m} USD). Check the order: cancel it or contact the business.` } });
  });
  if (!op) for (const x of (await db().query<{ s: string }>(
    `select a.subject_id as s from money_alerts a join operations o on o.id = entero_o_nulo(substr(a.subject_id, 24)) where a.kind = 'refund_stuck' and a.subject_id like 'cancelacion:drive-vivo-%' and o.status <> 'confirmed'
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano') order by a.id limit 50`)).rows)
    await B.uno(x.s, () => A.cerrarAlertaSola("refund_stuck", x.s, { es: "Cerrada sola: el pedido ya se cerró.", en: "Closed by itself: the order is now closed." }));
  B.fin();
}
/* La devolución completa (o lo que falte de ella con la MISMA llave). Efectivo: nada.
   Revisión de Fable (A1) · Con el cobro capturado, la devolución se ANOTA en la misma transacción que cancela (anotarDevolucionPago, llave «pcx-<pedido>»):
   si el proceso cae después del commit, queda pendiente y la termina el barrido de siempre (barrerDevolucionesPago). Aquí se manda (o se vuelve a mandar
   la pendiente, con su misma llave) y se dice lo que de verdad pasó. Lo retenido se suelta por devolverAlCancelar (igual que siempre). */
async function devolverTodo(o: Op, q: Quien, motivo: string): Promise<DevCancelar[]> {
  if (!o.pagoApp) return [{ e: "nada", monto: 0 }];
  if (o.merc) return dineroDelCancelado(o.id, { es: motivo, en: q.k === "negocio" ? "The market cancelled the accepted order" : "The To'Latino team cancelled the order" });
  return [await devolverComida(o, q, motivo)];
}
async function devolverComida(o: Op, q: Quien, motivo: string): Promise<DevCancelar> {
  const cierre = (await db().query<{ ent: string }>(`select delivery_id::text as ent from drive_closures where operation_id = $1::bigint and order_cancelled order by drive_closures.delivery_id desc limit 1`, [o.id])).rows[0];
  if (cierre) return devDelCierre(o, cierre.ent, q, motivo); // el cierre de DoorDash ya devolvió (BW): nunca dos devoluciones
  const y = (await qAcceso<{ pid: string; st: string; amt: number; ref: number }>({ sistema: "cobros" }, 
    `select id::text as pid, status as st, amount_cents as amt, refunded_cents as ref from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [o.id])).rows[0];
  if (!y) return { e: "nada", monto: 0 };
  const llave = `pcx-${o.id}`;
  const pend = (await db().query<{ id: string }>(`select id::text from refunds where payment_id = $1::bigint and idem_key = $2 and status = 'pending' and manual_at is null`, [y.pid, llave])).rows[0];
  if (pend) await ejecutarDevolucionPago(pend.id, { nadieMira: true });
  const k = await devDeLaLlave(y.pid, llave);
  if (k) return k;
  // P-2 · Un encargo con el cobro pendiente: si al soltar resulta que ya se había cobrado, se devuelve todo ahí mismo (el motor, con la llave ccx-<op>).
  if (o.encargo && y.st === "held") return (await import("./encargos")).devolverEncargo(o.id, idDe(q));
  return devolverAlCancelar({ id: o.id, pay: y.st, pid: y.pid, amount: y.amt, refunded: y.ref }, { actorId: idDe(q), motivo, idem: `pcx-${o.id}`, por: esTarde(q) ? "policy" : POR[q.k] });
}
async function avisar(o: Op, numero: string, q: Quien, m: Bi, L0: DevCancelar[]) {
  const L = await (await import("./devuelto-total")).conLoYaDevuelto(o.id, L0).catch(() => L0); // el aviso dice el mismo total que su página
  const A = await import("./avisos");
  if (esTarde(q) || q.k === "equipo" || o.merc) {
    await (esTarde(q) ? avisarTarde(A, o, numero, q, m, L[0]!) : avisarA1(A, o, numero, q, m, L));
    if (o.encargo) await (await import("./encargos")).encargoDicho(o.id); // S-82 · ya se dijo aquí
    if (o.merc) await dichoDeLaOperacion(o.id);
    return;
  }
  const d = L[0]!, din = dineroAlCancelar(d);
  const enc = o.encargo && (await (await import("./encargos-ciclo")).avisarEncargoCanceladoNegocio(o.id, m, d)); // P-2 · con la fecha del encargo
  if (!enc) await A.avisar(o.uid, "ord_cx_neg", { negocio: o.negocio, num: numero, motivo: m, dinero: { es: ` ${din.es}`, en: ` ${din.en}` } },
    { href: `/pedido/${numero}`, ref: ["order", numero], unaVez: `ord_cx_neg:${o.id}` }).catch(() => undefined);
  await avisarRepartidor(A, o, numero, m);
}
/* Al repartidor que lo tenía, una vez. KU (25 dic) · Si se canceló porque no se pudo cobrar, al fijo se le dice que ya no hay que entregarlo y que su pago lo ve con el negocio (es quien le paga); nada del cobro ni de quien pidió. */
async function avisarRepartidor(A: typeof import("./avisos"), o: Op, numero: string, motivo: Bi) {
  if (!o.drvUid) return;
  const sinPago = motivo.es === SIN_PAGO_L.es && !!(await db().query(`select 1 from delivery_drivers d where d.id = $1::bigint and d.kind = 'fixed'`, [o.drv]).catch(() => null))?.rowCount;
  await A.avisar(o.drvUid, sinPago ? "drv_cx_viaje" : "drv_ord_cx", { negocio: o.negocio, num: sinPago ? `#${numero}` : numero }, { href: "/repartidor", ref: ["order", numero], unaVez: `drv_ord_cx:${o.id}` }).catch(() => undefined);
}
/* S-89 · Al cliente, qué pasó y qué fue de su dinero; al negocio, que ya no lo prepare ni lo mande; al repartidor que lo tenía. Una vez cada uno. */
async function avisarTarde(A: typeof import("./avisos"), o: Op, numero: string, q: Quien, motivo: Bi, d: DevCancelar) {
  const mi = (t: string) => (t.startsWith("DoorDash") ? t : t.charAt(0).toLowerCase() + t.slice(1)), mot = { es: mi(motivo.es), en: mi(motivo.en) };
  const din = dineroAlCancelar(d), dinNeg = dineroAlCancelarVarios([d], "negocio"), ref: [string, string] = ["order", numero], con = (t: Bi): Bi => ({ es: t.es.trim() ? ` ${t.es.trim()}` : "", en: t.en.trim() ? ` ${t.en.trim()}` : "" });
  await A.avisar(o.uid, "ord_cx_tarde", { negocio: o.negocio, num: `#${numero}`, motivo: mot, dinero: con(din) }, { href: `/pedido/${numero}`, ref, unaVez: `ord_cx_tarde:${o.id}` }).catch(() => undefined);
  await avisarRepartidor(A, o, numero, motivo);
  const sinPago = motivo.es === SIN_PAGO_L.es, motNeg = sinPago ? { es: mi(MOTIVO_TARDE_L.sin_pago.es), en: mi(MOTIVO_TARDE_L.sin_pago.en) } : mot; // «tu tarjeta» es la de quien pidió
  await A.avisarNegocio(o.bid, "biz_cx_tarde", { num: `#${numero}`, motivo: motNeg, dinero: soloCobros(con(dinNeg)), quien: q.k === "cliente" ? { es: "El cliente canceló", en: "The client cancelled" } : { es: "Se canceló solo", en: "The system cancelled" } },
    { href: `/panel/${o.bid}/hoy?det=ped:${numero}`, ref, unaVez: `biz_cx_tarde:${o.id}` }).catch(() => undefined);
}
/* A-1 · Los avisos de Mercados y del equipo: el número con su forma (#1051, M-…). Al cliente, al repartidor que lo tenía y, si canceló el equipo, al negocio. */
async function avisarA1(A: typeof import("./avisos"), o: Op, numero: string, q: Quien, motivo: Bi, L: DevCancelar[]) {
  const num = o.merc ? numero : `#${numero}`;
  const dinNeg = dineroAlCancelarVarios(L, "negocio");
  const din = dineroAlCancelarVarios(L), ref: [string, string] = ["order", numero], cli = q.k === "equipo" ? "cx_equipo" : "merc_cx_neg";
  await A.avisar(o.uid, cli, { negocio: o.negocio, num, motivo, dinero: { es: ` ${din.es}`, en: ` ${din.en}` } }, { href: o.merc ? `/mercado/${numero}` : `/pedido/${numero}`, ref, unaVez: `${cli}:${o.id}` }).catch(() => undefined);
  if (o.drvUid) await A.avisar(o.drvUid, "drv_cx", { negocio: o.negocio, num }, { href: "/repartidor", ref, unaVez: `drv_cx:${o.id}` }).catch(() => undefined);
  if (q.k === "equipo") await A.avisarNegocio(o.bid, "biz_cx_equipo", { num, motivo, dinero: soloCobros(dinNeg) }, { href: `/panel/${o.bid}/hoy?det=${o.merc ? "merc" : "ped"}:${numero}`, ref, unaVez: `biz_cx_equipo:${o.id}` }).catch(() => undefined);
}

export async function cancelarAceptadoNegocio(x: { negocio: string; numero: string; userId: string; motivo: unknown; texto: unknown; puedeDrive: boolean }): Promise<ResCxNeg> {
  const mo = x.motivo === SIN_PAGO ? { ok: true as const, m: SIN_PAGO, t: null } : leerMotivoCxNeg(x.motivo, x.texto);
  if (!mo.ok) return { ok: false, msg: mo.msg };
  return cancelar({ k: "negocio", id: x.userId, negocio: x.negocio, puedeDrive: x.puedeDrive }, String(x.numero ?? ""), mo);
}
/* S-89 · Pasó su hora: lo cancela quien lo pidió, o el reloj si nadie contestó. El motivo sale de la base. */
export const cancelarTardeCliente = async (userId: string, numero: string): Promise<ResCxNeg> => (numero.startsWith("M-") ? (await import("./mayoreo-tarde")).cancelarMayoreoTardeCliente(userId, numero) : cancelar({ k: "cliente", id: userId }, numero, null)); // M- · mayoreo, por el motor de los encargos
export const cancelarTardeSolo = async (numero: string): Promise<ResCxNeg> => (numero.startsWith("M-") ? (await import("./mayoreo-tarde")).cancelarMayoreoTardeSolo(numero) : cancelar({ k: "sistema" }, numero, null));
/* A-1 · El equipo de To'Latino cancela un pedido aceptado (Comida o Mercados). Su puerta: el permiso de dinero (tx:aprobar), la ciudad de su rol, nunca un
   pedido suyo ni de su negocio, y el motivo. interno: el que escribió en DoorDash › «Cancelar» (queda en la auditoría; el cliente lee «Otro motivo»). */
export async function cancelarAceptadoEquipo(s: Staff, x: { numero: string; motivo: unknown; texto?: unknown; interno?: string }): Promise<ResCxNeg> {
  // P-3 · Uno al por mayor, por su motor (lib/mayoreo-equipo.ts, con esta misma puerta).
  if ((await db().query(`select 1 from operations where number = $1 and mayoreo`, [String(x.numero ?? "")])).rowCount) {
    const MQ = await import("./mayoreo-equipo");
    return MQ.cancelarMayoreoEquipo(s, { numero: String(x.numero), motivo: x.motivo, texto: x.texto });
  }
  const p = await puedeEquipo(s, String(x.numero ?? ""));
  if (!p.ok) return p;
  const interno = String(x.interno ?? "").trim(), mo = interno.length >= 3 ? { ok: true as const, m: "otro", t: null } : leerMotivoCxEq(x.motivo, x.texto);
  if (!mo.ok) return { ok: false, msg: mo.msg };
  return cancelar(p.q, String(x.numero), { ...mo, interno: interno || undefined });
}
/* F-3 · Los pedidos de una venta con fecha que canceló el equipo. Quien la canceló ya pasó por su permiso, su ciudad y «no es suya» (lib/fogon-equipo.ts › cancelarVentaEquipo); el barrido termina con su nombre.
   La persona del equipo dueña de un pedido de la venta no la puede cancelar: aquí se vuelve a mirar en cada uno. */
export async function cancelarDeVentaEquipo(por: string, numero: string, motivo: { m: string; t: string | null }): Promise<ResCxNeg> {
  if (!(await db().query(`select 1 from operations o join fogon_apartados a on a.operation_id = o.id join fogones f on f.id = a.fogon_id where o.number = $1 and f.estado = 'cancelada' and f.cancelada_equipo and f.cancelada_por = $2::uuid`, [numero, por])).rowCount) return no("Ese pedido no es de una venta que canceló el equipo.", "That order is not from a sale the team cancelled.");
  return cancelar({ k: "equipo", id: por, ciudades: [] }, numero, motivo);
}
async function puedeEquipo(s: Staff, numero: string): Promise<{ ok: true; q: Quien; o: Op } | { ok: false; msg: Bi }> {
  if (!s.puede("tx", "aprobar")) return no("Tu rol no cancela pedidos aceptados (es el permiso de dinero).", "Your role does not cancel accepted orders (it's the money permission).");
  const q: Quien = { k: "equipo", id: s.id, ciudades: s.ciudadesRol }, o = NUMERO.test(numero) ? await leerPedidoCx(q, numero) : null;
  if (!o) return no("Ese pedido no existe o no es de tus ciudades.", "That order does not exist or is not in your cities.");
  if (await esSuPersona(db(), s.id, o.uid)) return no("Ese pedido es de tu cuenta, o de una que se juntó con la tuya: lo cancela otra persona del equipo.", "That order belongs to your account, or one merged with yours: another team member cancels it.");
  if (await esSuNegocio(db(), s.id, o.bid)) return no("Ese pedido es de un negocio tuyo: lo cancela otra persona del equipo.", "That order belongs to a business of yours: another team member cancels it.");
  return { ok: true, q, o };
}
/* Antes de cancelar el viaje en DoorDash «con el pedido» (app/admin/acciones-drive.ts): que el pedido de verdad se pueda cancelar después. */
export async function antesDeCancelarEquipo(s: Staff, opId: string): Promise<{ ok: true; numero: string } | { ok: false; msg: Bi }> {
  const numero = (await db().query<{ n: string }>(`select number as n from operations where id = $1::bigint`, [opId])).rows[0]?.n ?? "", p = await puedeEquipo(s, numero);
  if (!p.ok) return p;
  const por = porQueNo(p.o, p.q);
  return por ? { ok: false, msg: por } : { ok: true, numero };
}

/* El núcleo: el mismo para el negocio y el equipo. */
async function cancelar(q: Quien, numero: string, mo0: { m: string; t: string | null; interno?: string } | null): Promise<ResCxNeg> {
  if (!NUMERO.test(numero)) return no("Ese pedido no existe.", "That order does not exist.");
  const o0 = await leerPedidoCx(q, numero);
  if (!o0) return no("Ese pedido no existe.", "That order does not exist.");
  const mo = mo0 ?? { m: o0.motivoTarde, t: null }; // S-89 · lo que faltaba al pedirlo
  const m = motivoCxNegTexto(mo.m, mo.t);
  const nota = (q.k === "sistema" ? `Se canceló solo, nadie contestó: ${m.es}` : `${q.k === "negocio" ? "El negocio" : q.k === "cliente" ? "El cliente" : "El equipo de To'Latino"} canceló el pedido aceptado: ${m.es}`).slice(0, 200);
  // M5 · El aviso (campana, push y SMS) lleva el motivo de la LISTA: el texto libre de «otro» no sale por SMS ni push («Otro motivo»); lo ve en su pedido.
  const mAviso = motivoCxNegTexto(mo.m, null);
  // A-1 · «La cocina no da abasto» es de Comida: un mercado no lo manda (la pantalla no lo ofrece y aquí no entra).
  if (q.k === "negocio" && o0.merc && mo.m === "saturado") return no("Elige otro motivo: ese es para la cocina.", "Pick another reason: that one is for kitchens.");
  // Nadie del equipo saca dinero para su propia persona: el núcleo lo pregunta otra vez (la puerta, puedeEquipo, ya lo dijo; el negocio, sin cuenta del equipo).
  if (await esSuPersona(db(), q.k === "equipo" ? q.id : "", o0.uid)) return no("Ese pedido es de tu cuenta, o de una que se juntó con la tuya: lo cancela otra persona del equipo.", "That order belongs to your account, or one merged with yours: another team member cancels it.");
  const k = await turnoDelPedido(o0.id, async (): Promise<ResCxNeg> => {
    const o = (await leerPedidoCx(q, numero))!;
    // Ya cancelado por el negocio (dos toques, otra pestaña, o el proceso murió después de cancelar): solo se termina lo que falte, con las mismas llaves.
    if (o.cx) { const d = await devolverTodo(o, q, nota); await avisar(o, numero, q, mAviso, d); return { ok: true, ya: true, devolucion: d.reduce(contar, sinDevoluciones()) }; }
    const por = porQueNo(o, q);
    if (por) return { ok: false, msg: por };
    // 0829 · Un repartidor dice que ya cobró en efectivo: se pregunta ANTES de cancelar el viaje de DoorDash (la base no deja cancelar el pedido mientras no se decida). El equipo sí puede.
    if (q.k !== "equipo" && (await cobroPorAclarar(db(), o.id))) return { ok: false, msg: q.k === "negocio" ? COBRO_ABIERTO : COBRO_CLIENTE };
    // DoorDash vivo: primero el viaje. Si no se cancela allá, el pedido sigue (nunca un pedido cancelado con un Dasher en camino).
    // A-1 · Mercados y el equipo: el viaje se cancela aparte y primero.
    if (o.drive && (q.k === "equipo" || o.merc)) return { ok: false, msg: DRIVE_VIVO };
    if (o.drive && esTarde(q)) {
      const r = await cancelarDriveConPedidoNegocio({ opId: o.id, ciudad: o.ciudad, numero, userId: idDe(q), motivo: nota, tarde: mo.m === "dd_tarde" ? "tolatino" : "business" });
      if (!r.ok) return r.soporte ? { ok: false, soporte: true, msg: { es: "DoorDash ya va por tu pedido: nuestro equipo revisa la cancelación y te avisa.", en: "DoorDash is already on its way to your order: our team is reviewing the cancellation and will let you know." } } : { ok: false, msg: r.msg };
    }
    if (o.drive && q.k === "negocio") {
      if (!q.puedeDrive) return no("Este pedido lo lleva DoorDash: lo cancela el dueño (lo que DoorDash cobre lo paga el negocio).", "DoorDash is delivering this order: the owner cancels it (what DoorDash charges is paid by the business).");
      // Revisión de Fable (A2) · Sigue solo si el viaje ya no está vivo (cancelarDriveConPedidoNegocio lo decide así, no por el ok del cierre).
      const r = await cancelarDriveConPedidoNegocio({ opId: o.id, ciudad: o.ciudad, numero, userId: q.id, motivo: nota });
      if (!r.ok) return r.soporte ? { ok: false, soporte: true, msg: { es: `${r.msg.es} El pedido sigue en pie hasta que soporte lo resuelva; te avisamos.`, en: `${r.msg.en} The order stays open until support resolves it; we will let you know.` } }
        : { ok: false, msg: { es: `${r.msg.es} El pedido sigue en pie: DoorDash todavía lo tiene.`, en: `${r.msg.en} The order stays open: DoorDash still has it.` } };
    }
    // El cambio, el rastro, la fila de la tasa y la auditoría: juntos o ninguno, con el candado del pedido y el estado mirado OTRA VEZ.
    let sinAnotar: { pid: string; falta: number; msg: Bi } | null = null; // R2 · la anotación que no entró (otra devolución en camino): se alerta tras el commit
    const hecho = await tx(async (c) => {
      if (!(await hayAcceso(c as PoolClient))) { // Seguridad · S-02 (0471)
        if (q.k === "negocio") await ponerAcceso(c as PoolClient, { negocio: q.negocio });
        else await ponerAcceso(c as PoolClient, acceso(q));
      }
      const anota = (d: { paymentId: string; centavos: number; idem: string }) => (q.k === "equipo"
        ? anotarDevolucionPago(c, { ...d, por: "admin", actorId: q.id, motivo: nota, nadieMira: true })
        : esTarde(q) // S-89 · la del cliente y la del reloj son de la regla
        ? anotarDevolucionPago(c, { ...d, por: "policy", actorId: idDe(q), motivo: nota, nadieMira: true })
        : anotarDevolucionPago(c, { ...d, por: "business", actorId: q.id, motivo: nota, nadieMira: true }));
      sinAnotar = null;
      // El orden de candados del proyecto: primero los cobros (por id), después el pedido; y el estado, en otra consulta, con los dos tomados.
      await c.query(`select 1 from payments where operation_id = $1::bigint order by payments.id for update`, [o.id]);
      await c.query(`select 1 from operations o where o.id = $1::bigint for update of o`, [o.id]);
      const z = (await c.query<{ status: string; stage: string | null; detalle: string | null; recogido: boolean; disputa: boolean; drive: boolean; llevado: boolean; tarde: boolean }>(
        `select o.status, o.stage, o.status_detail as detalle, ${RECOGIDO_SQL} as recogido, exists (select 1 from payments p join disputes d on d.payment_id = p.id where p.operation_id = o.id and d.status in ${DISPUTA_VIVA}) as disputa, ${DRIVE_SQL} as drive, ${DRIVE_HECHO_SQL} as llevado, ${q.k === "cliente" ? CLIENTE_CANCELA_SQL : q.k === "sistema" ? SE_CANCELA_SOLO_SQL : "false"} as tarde from operations o where o.id = $1::bigint`, [o.id])).rows[0];
      const p2 = z ? porQueNo({ ...o, status: z.status, stage: z.stage, detalle: z.detalle, recogido: z.recogido, llevado: z.llevado, disputa: z.disputa, tarde: z.tarde }, q) ?? (z.drive ? DRIVE_VIVO : null) : { es: "Ese pedido no existe.", en: "That order does not exist." };
      if (p2) return p2;
      if (q.k !== "equipo" && (await cobroPorAclarar(c, o.id))) return q.k === "negocio" ? COBRO_ABIERTO : COBRO_CLIENTE; // subió mientras tanto
      // 25 dic · «La tarjeta no se dejó cobrar» no cuenta en su tasa: solo si es verdad, mirado con los candados puestos (el cliente pudo pagar con otra mientras tanto).
      if (q.k === "negocio" && mo.m === SIN_PAGO && !(await (await import("./pedido-sin-cobro")).decideElNegocio(c as PoolClient, o.id))) return { es: "Ese motivo ya no va: el cliente todavía está a tiempo de poner otra tarjeta, o ya pagó. Actualiza la pantalla.", en: "That reason no longer applies: the client still has time to add another card, or already paid. Refresh the screen." };
      // M4 · «Tenía DoorDash»: el viaje vivo, o el que ESTE negocio ya canceló con el pedido (un reintento después de cancelar el viaje: ya no está vivo).
      if (q.k === "negocio") {
        const ins = await c.query(`insert into order_business_cancellations (operation_id, business_id, city_id, reason, reason_text, stage, had_drive, had_driver, actor_id)
                                   values ($1::bigint, $2, $3, $4, $5, $6, $7 or exists (select 1 from audit_entries a where a.action = 'drive.cancelar_negocio' and a.target_kind = 'operation'
                                           and a.target_id = $1::text and a.after->>'cancelaPedido' = 'true' and a.after->>'ok' = 'true'), $8, $9::uuid) on conflict (operation_id) do nothing`,
          [o.id, q.negocio, o.ciudad, mo.m === SIN_PAGO ? "otro" : mo.m, mo.m === SIN_PAGO ? SIN_PAGO_L.es : mo.t, z!.stage ?? "preparing", o.drive, !!o.drv, q.id]);
        if (!ins.rowCount) return CANCELANDO;
      }
      await c.query(`update operations set status = 'cancelled', cancelled_at = now(), cancelled_by = $4, cancel_reason = $2,
                       details = details || jsonb_build_object($5::text, jsonb_build_object('m', $2::text, 't', $3::text)), updated_at = now() where id = $1::bigint`, [o.id, mo.m, mo.t, CIERRA[q.k], CX[q.k]]);
      if (o.merc) {
        await devolverInventarioMercado(c, o.id);
        for (const d of await porDevolverCancelado(c, o.id)) await anota(d); // la que no entre (otra en camino): dineroDelCancelado y el barrido, con la misma llave
      } else await devolverInventario(c, o.id);
      // A1 · Cobro capturado (sin cierre de DoorDash que devuelva): la devolución COMPLETA queda anotada en esta misma transacción, con su llave fija.
      const pg = o.merc ? undefined : (await c.query<{ pid: string; falta: number; espera: boolean }>(
        `select p.id::text as pid, cobro_queda(p.id) as falta, cobro_en_duda(p.id) is not null or exists (select 1 from refunds r where r.payment_id = p.id and r.status = 'pending' and r.manual_at is null) as espera
           from payments p where p.operation_id = $1::bigint and p.kind = 'full' and p.status in ('captured', 'partially_refunded')
            and not exists (select 1 from drive_closures k where k.operation_id = p.operation_id and k.order_cancelled) order by p.id desc limit 1`, [o.id])).rows[0];
      // S-95 · Con otra devolución de ese cobro en camino, lo que falta queda escrito aquí mismo y vuelve solo cuando esa termine.
      if (pg?.espera) await deberResto(c, { opId: o.id, pago: pg.pid, idem: `pcx-${o.id}`, motivo: m, por: esTarde(q) ? "policy" : POR[q.k], actorId: idDe(q) });
      else if (pg && pg.falta > 0) {
        const an = await anota({ paymentId: pg.pid, centavos: pg.falta, idem: `pcx-${o.id}` });
        if (!an.ok) sinAnotar = { pid: pg.pid, falta: pg.falta, msg: an.msg };
      }
      await c.query(`update delivery_offers set status = 'cancelled' where operation_id = $1::bigint and status = 'open'`, [o.id]);
      await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'cancelled', $4, $2, $3::jsonb)`,
        [o.id, idDe(q), JSON.stringify(esTarde(q) ? (q.k === "cliente" ? { es: `Lo canceló el cliente: ${m.es}`, en: `Cancelled by the client: ${m.en}` } : { es: `Se canceló solo: ${m.es}`, en: `Cancelled automatically: ${m.en}` }) : q.k === "negocio" ? { es: `Cancelado por el negocio: ${m.es}`, en: `Cancelled by the business: ${m.en}` } : { es: `Cancelado por el equipo de To'Latino: ${m.es}`, en: `Cancelled by the To'Latino team: ${m.en}` }), q.k === "negocio" ? "member" : CIERRA[q.k]]);
      const ref = o.merc ? numero : `#${numero}`;
      if (q.k === "equipo") await auditar(c as PoolClient, { actor: q.id, action: "pedido.cancelar_equipo", targetKind: "operation", targetId: o.id, city: o.ciudad, before: { pedido: ref, estado: z!.stage ?? "preparing" },
        after: { pedido: ref, estado: "cancelado", motivo: mo.m, texto: mo.t, repartidor: !!o.drv }, reason: mo.interno ?? m.es });
      else if (esTarde(q)) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values (case when $1::text is null then 'system' else 'user' end, $1, 'pedido.cancelar_tarde', 'operation', $2, $3, $4::jsonb, $5::jsonb, $6)`,
        [idDe(q), o.id, o.ciudad, JSON.stringify({ pedido: ref, estado: z!.stage ?? "preparing" }), JSON.stringify({ pedido: ref, estado: "cancelado", motivo: mo.m, doordash: o.drive, repartidor: !!o.drv }), m.es]);
      else await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('user', $1, 'pedido.cancelar_aceptado', 'operation', $2, $3, $4::jsonb, $5::jsonb, $6)`,
        [q.id, o.id, o.ciudad, JSON.stringify({ pedido: ref, estado: z!.stage ?? "preparing" }), JSON.stringify({ pedido: ref, estado: "cancelado", motivo: mo.m, texto: mo.t, doordash: o.drive, repartidor: !!o.drv }), m.es]);
      return null;
    });
    if (hecho) await avisarCierreSinCancelar(o.id);
    if (hecho) return { ok: false, msg: hecho };
    const sa = sinAnotar as { pid: string; falta: number; msg: Bi } | null;
    if (sa) await atascada(`pcx-${o.id}`, sa.falta, { biz: o.bid, city: o.ciudad }, {
      es: `${QUIEN_L[q.k].es} canceló el pedido #${numero}: la devolución de ${(sa.falta / 100).toFixed(2)} USD no se pudo anotar (${sa.msg.es}). Revisa el cobro y termina la devolución.`,
      en: `${QUIEN_L[q.k].en} cancelled order #${numero}: the ${(sa.falta / 100).toFixed(2)} USD refund could not be recorded (${sa.msg.en}). Check the charge and finish the refund.` });
    const d = await devolverTodo(o, q, nota);
    await avisar(o, numero, q, mAviso, d);
    return { ok: true, devolucion: d.reduce(contar, sinDevoluciones()) };
  });
  if (!k.tomado) return { ok: false, msg: CANCELANDO };
  return k.r;
}

