import "server-only";
import { qAcceso, txAcceso } from "./acceso-db";
import { devolverOperacion } from "./cobros";
import { usd as money } from "./dinero-comun";

/* 23 dic (Hogar H-1a, P3; decisión DS) · En Auto y Hogar, lo que sobre del depósito vuelve a la tarjeta: el cliente nunca paga más que el total final.
   - Cuánto: operations.surplus_cents, que pone la base al cerrar (0587) y ya no cambia. No se calcula aquí ni en ninguna pantalla. Lo que se lleva la rebaja acordada en la Ayuda va aparte
     (ayuda-acuerdo › devolverRebaja) y ya está descontado.
   - Una sola vez: la llave es la de la cita («dsb-<operación>»). Se busca por lo que hay en la base, no por una marca: así también sale la de una cita que cerró la versión anterior de la app.
   - Espera si hay otra devolución de esa cita en camino o una disputa abierta. Si el banco ya le dio la razón al cliente, no se devuelve otra vez.
   - Al cerrar la pide cobrarLiquidacion (lib/estimados.ts); lo que se cortó a la mitad lo termina barrerSobras, cada minuto. El aviso al cliente es el de toda devolución (pay_refund).
   Guardián loQueSobraVuelve. */
const COBRADOS = ["deposit", "estimate", "extra"];
/* Con «o» = operations. Una parte fallida suelta su llave con «~fallida-»: esa ya la tiene el equipo de dinero con su alerta y no se repite sola. */
const FALTA = `o.kind = 'appointment' and o.status = 'done' and o.status_detail = 'done' and o.surplus_cents > 0
  and o.surplus_cents - coalesce((select sum(d.amount_cents) from disputes d join payments p on p.id = d.payment_id where p.operation_id = o.id and p.kind in ('deposit', 'estimate', 'extra') and d.status in ('lost', 'accepted')), 0) > coalesce((select sum(r.amount_cents) from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and split_part(r.idem_key, '~fallida-', 1) = 'dsb-' || o.id::text || '-p' || p.id::text), 0)
  and not exists (select 1 from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.status = 'pending')
  and not exists (select 1 from disputes d join payments p on p.id = d.payment_id where p.operation_id = o.id and d.status in ('needs_response', 'under_review'))`;
/* Lo que una disputa perdida (o aceptada) ya le devolvió el banco: se descuenta de la sobra, para que no salga dos veces ni se pierda lo que nadie disputó. */
export const PERDIDO = `coalesce((select sum(d.amount_cents) from disputes d join payments p on p.id = d.payment_id where p.operation_id = o.id and p.kind in ('deposit', 'estimate', 'extra') and d.status in ('lost', 'accepted')), 0)::int`;

export async function devolverSobra(opId: string): Promise<void> {
  const o = (await txAcceso({ sistema: "deposito-sobra" }, (c) => c.query<{ sobra: number; libre: number; ya: number }>(
    `select o.surplus_cents - ${PERDIDO} as sobra,
            coalesce((select sum(cobro_queda(p.id)) from payments p where p.operation_id = o.id and p.kind = any($2::text[]) and p.status in ('captured', 'partially_refunded')), 0)::int as libre,
            coalesce((select sum(r.amount_cents) from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.idem_key = 'dsb-' || o.id::text || '-p' || p.id::text), 0)::int as ya
       from operations o where o.id = $1::bigint and ${FALTA}`, [opId, COBRADOS]))).rows[0];
  const n = o ? Math.min(o.sobra, o.ya + Math.max(0, o.libre)) : 0;
  if (!o || n <= o.ya) return; // nada que mandar, o lo pagado ya volvió por otro lado
  const d = await devolverOperacion({ opId, centavos: n, kinds: COBRADOS, por: "policy", actorId: null, motivo: "Lo que sobró del depósito al cerrar la cita", idem: `dsb-${opId}` });
  // Un «no»: nadie mira una pantalla que lo repita, así que lo ve el equipo de dinero, una vez.
  if (!d.ok && !("enCamino" in d && d.enCamino) && (await qAcceso({ sistema: "deposito-sobra" }, `select 1 from operations o where o.id = $1::bigint and ${FALTA}`, [opId])).rowCount) await (await import("./dinero-alertas")).alertar("refund_stuck", `sobra:${opId}`, { monto: n - o.ya, negocio: null, ciudad: null, detalle: {
    es: `Lo que sobró del depósito de una cita no se pudo devolver completo (${d.msg.es}). Faltan ${money(n - o.ya)}: revisa los cobros de la cita.`,
    en: `What was left of a booking deposit could not be fully refunded (${d.msg.en}). ${money(n - o.ya)} is missing: check the booking charges.` } }).catch(() => undefined);
}

/* Cada minuto. 180 días: una disputa que se gana tarde todavía suelta lo que esperaba. */
export async function barrerSobras(): Promise<number> {
  // S-95 · Las que se cerraron sin saber con certeza cuánto quedaba: la base fija su sobra en cuanto se sabe, con la misma cuenta (cita_sobra_fijar, 0612).
  const E = (await txAcceso({ sistema: "deposito-sobra" }, (c) => c.query<{ op: string }>(`select o.id::text as op from operations o where o.kind = 'appointment' and o.details ? 'sobraEspera' and o.done_at > now() - interval '180 days' order by o.done_at, o.id limit 100`))).rows;
  await (await import("./barrido-uno")).cadaUno("sobraEspera", E, (x) => `op ${x.op}`, (x) => txAcceso({ sistema: "deposito-sobra" }, (c) => c.query(`select cita_sobra_fijar($1::bigint)`, [x.op])));
  const L = (await txAcceso({ sistema: "deposito-sobra" }, (c) => c.query<{ op: string }>(
    `select o.id::text as op from operations o where o.done_at > now() - interval '180 days' and ${FALTA}
        and exists (select 1 from payments p where p.operation_id = o.id and p.status in ('captured', 'partially_refunded') and p.amount_cents > p.refunded_cents) order by o.done_at, o.id limit 100`))).rows;
  await (await import("./barrido-uno")).cadaUno("depositoSobra", L, (x) => `op ${x.op}`, (x) => devolverSobra(x.op));
  return L.length;
}
