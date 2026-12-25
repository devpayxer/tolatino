import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, txAcceso } from "./acceso-db";
import { anotarDevolucionOperacion, ejecutarDevolucionPago } from "./cobros";
import { CAPTURA_TERMINAL_SQL } from "./deposito-comun";
import { topeAntes, type SalidaTope, type TopeAntes } from "./deposito-tope-comun";

/* 23 dic (Hogar) · Al aprobar un presupuesto o «Algo más», lo cobrado y lo retenido se compara otra vez con el tope del estado (deposit_rules, 0536 y 0835). Solo Hogar: fuera de Hogar, quien
   llama sigue con su cuenta de siempre.
   - topeAlAprobar: dentro de la transacción que aprueba, con la cita bloqueada. Dice cuánto retener, si hay que soltar lo retenido y cuánto depósito sobra.
   - anotarTope: en la misma transacción; deja en operations.deposit_max_cents el depósito que se permite desde ahora. Lo que falta por devolver no se anota: se calcula siempre contra lo que el
     negocio tiene del depósito en ese momento, así que otra devolución, una disputa o aprobar algo más ya cuentan solos.
   - devolverExceso: DESPUÉS de esa transacción. Bloquea la cita, mira y anota la devolución en una sola transacción: la que se cierra o cancela a la vez espera y ya la ve. Solo con la cita
     abierta: al cerrar o cancelar manda la cuenta final (deposito-sobra.ts). El «no» de Stripe alerta al equipo de dinero (por: "policy") y no se repite solo.
   - Espera si hay otra devolución en camino o una disputa abierta.
   Guardián topeAntesDeTerminar. */
type Q = { query: PoolClient["query"] };
/* Lo que el negocio tiene cobrado del depósito (con «o» = operations): cobrado − devuelto − en camino o resuelto a mano − lo que el banco le quitó en una disputa. Lo que salió por el tope y Stripe
   rechazó también se descuenta, porque lo tiene el equipo de dinero; lo que el equipo ya devolvió después por ese cobro lo repone, para no restarlo dos veces. */
const TIENE = `greatest(0, coalesce((select sum(cobro_queda(p.id)
      - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'failed' and r.chargeback_at is null
            and r.idem_key not like 'dtp-%' and (r.manual_at is not null or r.outside_at is not null)
            and not exists (select 1 from refunds k where k.retry_of = r.id and k.status in ('pending', 'done'))), 0)
      - greatest(0, coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'failed' and r.chargeback_at is null and r.idem_key like 'dtp-%'), 0)
          - coalesce((select sum(k.amount_cents) from refunds k where k.payment_id = p.id and k.status in ('pending', 'done') and k.idem_key not like 'dtp-%'
              and k.id > (select min(r.id) from refunds r where r.payment_id = p.id and r.status = 'failed' and r.chargeback_at is null and r.idem_key like 'dtp-%')), 0))) -- S-98 · lo que ya devolvió el banco lo descuenta cobro_queda (0617)
    from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded', 'refunded')), 0))::int`;
const LISTO = `o.status = 'confirmed' and o.deposit_max_cents is not null
  and exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded') and p.amount_cents - p.refunded_cents > 0)
  and not exists (select 1 from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.status = 'pending' and r.manual_at is null)
  and not exists (select 1 from disputes d join payments p on p.id = d.payment_id where p.operation_id = o.id and d.status in ('needs_response', 'under_review'))`;

/* Los estados que tocan: los que la cita guardó al reservar (details.estados); una cita de antes no los tiene y se miran los de ahora. */
async function reglasDe(c: Q, opId: string): Promise<readonly TopeAntes[] | "cero"> {
  const o = (await c.query<{ biz: string; rubro: string; copia: boolean; neg: string | null; casa: string | null; dom: boolean }>(
    `select o.business_id as biz, coalesce(o.details->>'rubro', '') as rubro, o.details ? 'estados' as copia, coalesce(o.details#>>'{estados,neg}', ci.state) as neg,
            case when o.details ? 'estados' then o.details#>>'{estados,casa}'
                 else (select coalesce(a.state, estado_de_zip(a.zip)) from user_homes h join user_addresses a on a.id = h.address_id where h.id = uuid_o_nulo(o.details#>>'{casa,id}') and h.user_id = o.user_id) end as casa,
            o.details#>>'{casa,id}' is not null as dom
       from operations o join businesses b on b.id = o.business_id join cities ci on ci.id = b.city_id where o.id = $1::bigint`, [opId])).rows[0];
  if (!o || o.rubro !== "hogar") return [];
  const R = (await c.query<TopeAntes & { scope: string; on: boolean }>(`select r.scope, r.over_cents as over, r.max_num::int as num, r.max_den::int as den, r.holds_count as cuenta, r.status = 'on' as on
     from deposit_rules r join businesses b on b.category_id = r.category_id where b.id = $1`, [o.biz])).rows;
  if (!R.length) return [];
  const L = [...new Set(o.dom ? [o.neg, o.casa] : [o.neg])].map((e) => R.find((r) => r.on && !!e && r.scope === e));
  return L.some((r) => !r) ? "cero" : L.map((r) => ({ over: r!.over, num: r!.num, den: r!.den, cuenta: r!.cuenta }));
}

/* Lo que la persona tiene puesto ahora mismo. El depósito: lo que el negocio tiene cobrado más el que sigue retenido sin cobrar. Lo retenido: toda retención viva, menos la que ya tiene su cambio
   cerrado y solo espera que Stripe la suelte (como en lib/estimados.ts). «viejo»: ya había aprobado líneas antes de esta regla. */
async function puesto(c: Q, opId: string): Promise<{ deposito: number; retenido: number; viejo: boolean }> {
  const r = (await c.query<{ tiene: number; sinCobrar: number; retenido: number; viejo: boolean }>(
    `select ${TIENE} as tiene,
            coalesce((select sum(coalesce(p.held_cents, p.amount_cents)) from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status = 'held'), 0)::int as "sinCobrar",
            coalesce((select sum(coalesce(p.held_cents, p.amount_cents)) from payments p where p.operation_id = o.id and p.kind in ('estimate', 'extra') and p.status = 'held' and coalesce(p.failure_code, '') not in ${CAPTURA_TERMINAL_SQL}
                         and not exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status in ('done', 'failed'))), 0)::int as retenido,
            o.deposit_max_cents is null and exists (select 1 from estimate_lines l where l.operation_id = o.id and l.decision = 'ok' and l.decided_at < now()) as viejo
       from operations o where o.id = $1::bigint`, [opId])).rows[0]!;
  return { deposito: r.tiene + r.sinCobrar, retenido: r.retenido, viejo: r.viejo };
}

export type TopeAprobar = SalidaTope & { viejo: boolean; permitido: number };
/** `total`: lo aprobado, con impuesto. «permitido»: el depósito que puede quedarse; sin regla que toque, todo. */
export async function topeAlAprobar(c: Q, opId: string, total: number): Promise<TopeAprobar> {
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "deposito-tope" });
  const [reglas, p] = [await reglasDe(c, opId), await puesto(c, opId)], t = topeAntes({ total, reglas, ...p });
  return { ...t, viejo: p.viejo, permitido: t.tope ?? Math.max(total, p.deposito) };
}
/** En la misma transacción que aprueba. Una cita de antes no se marca: sigue como estaba. */
export async function anotarTope(c: Q, opId: string, t: Pick<TopeAprobar, "permitido" | "viejo">): Promise<void> {
  if (t.viejo) return;
  await c.query(`update operations set deposit_max_cents = $2::int, updated_at = now() where id = $1::bigint and kind = 'appointment' and details->>'rubro' = 'hogar'`, [opId, t.permitido]);
}

export async function devolverExceso(opId: string): Promise<void> {
  const x = await txAcceso({ sistema: "deposito-tope" }, async (c) => {
    // El orden de todos: el candado de la cita, los cobros y la cita. Al revés, dos devoluciones a la vez se bloqueaban entre sí.
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || o.business_id)) from operations o where o.id = $1::bigint`, [opId]);
    await c.query(`select 1 from payments where operation_id = $1::bigint order by id for update`, [opId]);
    if (!(await c.query(`select 1 from operations o where o.id = $1::bigint and o.status = 'confirmed' for update`, [opId])).rowCount) return null;
    // Otra consulta, ya con la cita tomada: ve lo que anotó quien la tenía.
    const o = (await c.query<{ sobra: number; n: number }>(`select ${TIENE} - o.deposit_max_cents as sobra,
              (select count(*)::int from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.idem_key like 'dtp-%') as n
         from operations o where o.id = $1::bigint and o.kind = 'appointment' and ${LISTO}`, [opId])).rows[0];
    if (!o || o.sobra <= 0) return null;
    return { sobra: o.sobra, d: await anotarDevolucionOperacion(c, { opId, centavos: o.sobra, kinds: ["deposit"], por: "policy", actorId: null, motivo: "El depósito pasaba del máximo que permite el estado para este trabajo", idem: `dtp-${opId}-${o.n}` }) };
  });
  if (!x) return;
  if (!x.d.ok) return void await (await import("./dinero-alertas")).alertar("refund_stuck", `tope:${opId}`, { monto: x.sobra, negocio: null, ciudad: null, detalle: {
    es: `El depósito de un trabajo del hogar pasa del máximo del estado y no se pudo devolver lo que sobra (${x.d.msg.es}). Revisa los cobros de la cita.`,
    en: `The deposit of a home job is over the state maximum and the extra could not be refunded (${x.d.msg.en}). Check the booking charges.` } }).catch(() => undefined);
  for (const id of x.d.ids) await ejecutarDevolucionPago(id, { nadieMira: true });
}

/* Cada minuto: lo que se cortó entre aprobar y devolver, y lo que esperaba otra devolución o una disputa. Índice operations_tope_idx (0837). */
export async function barrerTopes(): Promise<number> {
  const L = (await txAcceso({ sistema: "deposito-tope" }, (c) => c.query<{ op: string }>(
    `select o.id::text as op from operations o where o.kind = 'appointment' and ${LISTO} and ${TIENE} > o.deposit_max_cents order by o.id limit 100`))).rows;
  await (await import("./barrido-uno")).cadaUno("depositoTope", L, (x) => `op ${x.op}`, (x) => devolverExceso(x.op));
  return L.length;
}
