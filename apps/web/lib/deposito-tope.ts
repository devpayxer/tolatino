import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, txAcceso } from "./acceso-db";
import { devolverOperacion } from "./cobros";
import { topeAntes, type SalidaTope, type TopeAntes } from "./deposito-tope-comun";
import { usd as money } from "./dinero-comun";

/* 23 dic (Hogar) · Al aprobar un presupuesto o «Algo más», lo cobrado y lo retenido se compara otra vez con el tope del estado (deposit_rules, 0536 y 0835). Solo Hogar.
   - topeAlAprobar: dentro de la transacción que aprueba, con la cita bloqueada. Dice cuánto retener, si hay que soltar lo retenido y cuánto depósito sobra.
   - anotarTope: en la misma transacción; deja en operations.cap_excess_cents lo que hay que devolver. Si el servidor se corta después, el barrido lo encuentra ahí.
   - devolverExceso: DESPUÉS de confirmar la transacción, nunca con la cita bloqueada. Solo con la cita abierta: al cerrar o cancelar manda la cuenta final (deposito-sobra.ts).
   - Una sola vez: la llave lleva cuántas devoluciones del tope hay en el libro («dtp-<operación>-<n>»). Dos a la vez cuentan lo mismo, chocan en la llave y sale una; lo que falte, en la vuelta
     siguiente. Espera si hay otra devolución en camino o una disputa abierta, y descuenta lo que el banco ya le devolvió al cliente.
   Guardián topeAntesDeTerminar. */
type Q = { query: PoolClient["query"] };
const PERDIDO = `coalesce((select sum(d.amount_cents) from disputes d join payments p on p.id = d.payment_id where p.operation_id = o.id and p.kind = 'deposit' and d.status in ('lost', 'accepted')), 0)::int`;
/* Lo que falta por devolver (con «o» = operations): lo anotado menos lo que ya salió por el tope —hecho, en camino y también lo fallido (su llave lleva «~fallida-»: esa ya la tiene el equipo
   de dinero y no se repite sola)—, y nunca más de lo que el negocio todavía tiene del depósito: lo que perdió en una disputa ya volvió por el banco. */
const DEBE = `greatest(0, least(
    coalesce(o.cap_excess_cents, 0) - coalesce((select sum(r.amount_cents) from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.idem_key like 'dtp-' || o.id::text || '-%'), 0),
    coalesce((select sum(p.amount_cents - p.refunded_cents) from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded')), 0)
      - coalesce((select sum(d.amount_cents) from disputes d join payments p on p.id = d.payment_id where p.operation_id = o.id and p.kind = 'deposit' and d.status in ('lost', 'accepted')), 0)))`;
const LISTO = `o.kind = 'appointment' and o.status = 'confirmed' and o.cap_excess_cents > 0 and ${DEBE} > 0
  and not exists (select 1 from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.status = 'pending')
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

/* Lo que la persona tiene puesto ahora mismo. El depósito: cobrado − devuelto − en camino − lo que perdió el negocio en una disputa − lo que ya se anotó para devolver, más el que sigue
   retenido sin cobrar. Lo retenido: toda retención viva, menos la que ya tiene su cambio cerrado y solo espera que Stripe la suelte (como en lib/estimados.ts). «viejo»: ya había aprobado líneas antes de esta regla. */
async function puesto(c: Q, opId: string): Promise<{ deposito: number; retenido: number; viejo: boolean }> {
  const r = (await c.query<{ cobrado: number; pendiente: number; sinCobrar: number; retenido: number; viejo: boolean }>(
    `select greatest(0, coalesce((select sum(p.amount_cents - p.refunded_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'pending'), 0))
                            from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded', 'refunded')), 0) - ${PERDIDO})::int as cobrado,
            ${DEBE}::int as pendiente,
            coalesce((select sum(coalesce(p.held_cents, p.amount_cents)) from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status = 'held'), 0)::int as "sinCobrar",
            coalesce((select sum(coalesce(p.held_cents, p.amount_cents)) from payments p where p.operation_id = o.id and p.kind in ('estimate', 'extra') and p.status = 'held'
                         and not exists (select 1 from hold_renewals h where h.payment_id = p.id and h.status in ('done', 'failed'))), 0)::int as retenido,
            o.cap_excess_cents is null and exists (select 1 from estimate_lines l where l.operation_id = o.id and l.decision = 'ok' and l.decided_at < now()) as viejo
       from operations o where o.id = $1::bigint`, [opId])).rows[0]!;
  return { deposito: Math.max(0, r.cobrado - r.pendiente) + r.sinCobrar, retenido: r.retenido, viejo: r.viejo };
}

/** `total`: lo aprobado, con impuesto. Fuera de Hogar, o sin regla que toque, da lo de siempre: se retiene lo que falta. */
export async function topeAlAprobar(c: Q, opId: string, total: number): Promise<SalidaTope & { viejo: boolean }> {
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "deposito-tope" });
  const [reglas, p] = [await reglasDe(c, opId), await puesto(c, opId)];
  return { ...topeAntes({ total, reglas, ...p }), viejo: p.viejo };
}
/** En la misma transacción que aprueba. Una cita de antes no se marca: sigue como estaba. */
export async function anotarTope(c: Q, opId: string, t: { sobra: number; viejo: boolean }): Promise<void> {
  if (t.viejo) return;
  await c.query(`update operations set cap_excess_cents = coalesce(cap_excess_cents, 0) + $2::int, updated_at = now() where id = $1::bigint and kind = 'appointment' and details->>'rubro' = 'hogar'`, [opId, t.sobra]);
}

export async function devolverExceso(opId: string): Promise<void> {
  type Foto = { debe: number; n: number };
  const foto = async () => (await txAcceso({ sistema: "deposito-tope" }, (c) => c.query<Foto>(
    `select ${DEBE}::int as debe,
            (select count(*)::int from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and r.idem_key like 'dtp-' || o.id::text || '-%') as n
       from operations o where o.id = $1::bigint and ${LISTO}`, [opId]))).rows[0];
  const o = await foto(), n = o?.debe ?? 0;
  if (!o || n <= 0) return;
  const d = await devolverOperacion({ opId, centavos: n, kinds: ["deposit"], por: "policy", actorId: null, motivo: "El depósito pasaba del máximo que permite el estado para este trabajo", idem: `dtp-${opId}-${o.n}` });
  if (d.ok || ("enCamino" in d && d.enCamino)) return;
  const ahora = await foto(); // otra vuelta la devolvió a la vez: no es un fallo
  if (!ahora || ahora.n !== o.n) return;
  await (await import("./dinero-alertas")).alertar("refund_stuck", `tope:${opId}`, { monto: ahora.debe, negocio: null, ciudad: null, detalle: {
    es: `El depósito de un trabajo del hogar pasa del máximo del estado y no se pudo devolver lo que sobra (${d.msg.es}). Faltan ${money(ahora.debe)}: revisa los cobros de la cita.`,
    en: `The deposit of a home job is over the state maximum and the extra could not be refunded (${d.msg.en}). ${money(ahora.debe)} is missing: check the booking charges.` } }).catch(() => undefined);
}

/* Cada minuto: lo que se cortó entre aprobar y devolver, y lo que esperaba otra devolución o una disputa. */
export async function barrerTopes(): Promise<number> {
  const L = (await txAcceso({ sistema: "deposito-tope" }, (c) => c.query<{ op: string }>(
    `select o.id::text as op from operations o where ${LISTO}
        and exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status in ('captured', 'partially_refunded') and p.amount_cents > p.refunded_cents) order by o.id limit 100`))).rows;
  await (await import("./barrido-uno")).cadaUno("depositoTope", L, (x) => `op ${x.op}`, (x) => devolverExceso(x.op));
  return L.length;
}
