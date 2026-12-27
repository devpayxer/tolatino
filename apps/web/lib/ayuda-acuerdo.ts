import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { CAPTURA_TERMINAL, devolverOperacion } from "./cobros";
import { COLA_AYUDA_SQL } from "./colas";
import { tx } from "./db";
import { usd as money } from "./dinero-comun";

/* 22 dic (Citas · salidas, S4) · La rebaja que se acuerda en la Ayuda con la cita todavía abierta (Auto y Hogar). A media cita no se devuelve nada: queda acordada en la solicitud
   (help_requests.agreed_*) y se aplica al cerrar, una sola vez:
   - acordarRebaja: dentro del candado de la cita (ayuda-etapa › etapaConCandado). Una por solicitud y nunca más que el total de la cita.
   - El total final ya la trae (cita_total_final, 0584): lib/estimados.ts cobra de lo retenido solo lo que queda, y en persona se pide solo lo que queda.
   - aplicarRebaja (la llama planLiquidar, en la transacción que cierra): si lo ya cobrado pasa del total, anota la diferencia. devolverRebaja la devuelve después, por la puerta de
     siempre (devolverOperacion), con la llave de la solicitud («ayr-<solicitud>»): repetirla no devuelve dos veces, y nunca más de lo que queda cobrado.
   - Si la cita se cancela o no se da, la base cancela lo acordado (disparador de 0584).
   - barrerRebajas termina lo que se cortó a la mitad. Guardián ayudaMediaCitaSinDevolver. */
type Bi = { es: string; en: string };
const COBRADOS = ["deposit", "estimate", "extra"];
const ev = (c: PoolClient, op: string, kind: string, actor: "user" | "member" | "admin" | "system", actorId: string | null, note: Bi) =>
  c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [op, kind, actor, actorId, JSON.stringify(note)]);

/* Lo más que se puede rebajar: el total de la cita como va hoy (y el tope de monto de toda solicitud, $10,000). */
export const topeRebaja = async (c: Pick<PoolClient, "query">, opId: string): Promise<number> =>
  Math.min(1_000_000, Number((await c.query<{ n: number | null }>(`select total as n from cita_total_final($1::bigint)`, [opId])).rows[0]?.n ?? 0));

/* null = quedó acordada; si no, por qué no. No escribe nada cuando dice que no. */
export async function acordarRebaja(c: PoolClient, x: { opId: string; ayuda: string; centavos: number; actor: "user" | "member" | "admin"; actorId: string | null }): Promise<Bi | null> {
  const y = (await c.query<{ n: number | null }>(`select agreed_cents as n from help_requests where id = $1::bigint and operation_id = $2::bigint for update`, [x.ayuda, x.opId])).rows[0];
  if (!y) return { es: "Esa solicitud no existe.", en: "That request does not exist." };
  if (y.n != null) return y.n === x.centavos ? null : { es: `Ya hay una rebaja acordada de ${money(y.n)}.`, en: `A ${money(y.n)} reduction is already agreed.` };
  const tope = await topeRebaja(c, x.opId);
  if (!(Number.isInteger(x.centavos) && x.centavos > 0) || x.centavos > tope) return tope > 0 ? { es: `Puedes rebajar hasta ${money(tope)}, el total de la cita.`, en: `You can take off up to ${money(tope)}, the booking total.` }
    : { es: "Esta cita todavía no tiene un total que rebajar.", en: "This booking has no total to reduce yet." };
  await c.query(`update help_requests set agreed_cents = $2, agreed_state = 'agreed', agreed_at = now(), updated_at = now() where id = $1::bigint and agreed_state is null`, [x.ayuda, x.centavos]);
  await ev(c, x.opId, "rebate_agreed", x.actor, x.actorId, { es: `Rebaja acordada en la Ayuda: ${money(x.centavos)}. Se aplica al cerrar`, en: `Reduction agreed in Help: ${money(x.centavos)}. Applied at closing` });
  return null;
}

/* Dentro de la transacción que cerró la cita (ya con su total final escrito). Una vez: solo pasa de acordada a aplicada. */
export async function aplicarRebaja(c: PoolClient, opId: string): Promise<void> {
  const h = (await c.query<{ rebaja: number; due: number }>(
    `update help_requests h set agreed_state = 'applied', updated_at = now(),
            agreed_due_cents = least(h.agreed_cents, greatest(0, coalesce((select sum(cobro_queda(p.id)) from payments p
              where p.operation_id = o.id and p.kind in ('deposit', 'estimate', 'extra') and p.status in ('captured', 'partially_refunded')), 0) - o.total_cents))::integer
       from operations o where o.id = $1::bigint and h.operation_id = o.id and h.agreed_state = 'agreed' and o.status = 'done' and o.status_detail = 'done'
        and not exists (select 1 from payments p where p.operation_id = o.id and p.kind in ('deposit', 'estimate', 'extra') and cobro_en_duda(p.id) is not null) -- S-95: la aplica barrerRebajas en cuanto se sepa
      returning h.agreed_cents as rebaja, h.agreed_due_cents as due`, [opId])).rows[0];
  if (!h) return;
  await ev(c, opId, "rebate_applied", "system", null, h.due > 0 ? { es: `Se aplicó la rebaja de ${money(h.rebaja)}: se devuelven ${money(h.due)} de lo ya pagado`, en: `The ${money(h.rebaja)} reduction was applied: ${money(h.due)} of what was paid is refunded` }
    : { es: `Se aplicó la rebaja de ${money(h.rebaja)}`, en: `The ${money(h.rebaja)} reduction was applied` });
}

/* 23 dic (D-3) · El negocio propuso una rebaja con la cita abierta, la cita se cerró sola y el cliente la acepta después: vale lo mismo que si la hubiera aceptado antes. Primero vuelve a su
   tarjeta lo que se pueda de lo ya cobrado (ayuda-cita, con su llave); lo que falte, que se paga en persona, se descuenta de lo que debe. Si el negocio ya anotó que le pagaron, el
   total no cambia y se lo devuelve en persona. Una vez: solo quien pasa la solicitud a resuelta. null = ya no estaba por aceptar. */
export async function aceptarTarde(x: { opId: string; ayuda: string; llave: string; negocio: string; propuesta: number; userId: string }): Promise<{ salio: number; persona: number; vuelve: number; pagado: boolean } | null> {
  return tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.negocio]);
    await ponerAcceso(c, { usuario: x.userId });
    // El caso antes que la cita: el orden de quien cierra o da por fallida una devolución (lib/cobros.ts, bloquearCaso). Al revés, si coinciden, una de las dos se cae.
    await c.query(`select 1 from help_requests where id = $1::bigint for update`, [x.ayuda]);
    const o = (await c.query<{ debe: number; ya: number; pagado: boolean }>(`select cita_en_persona(o.id) as debe, cita_en_persona(o.id) - cita_por_pagar(o.id) as ya, coalesce(o.local_paid, 'unpaid') <> 'unpaid' as pagado from operations o where o.id = $1::bigint and o.status = 'done' and o.status_detail = 'done' for update`, [x.opId])).rows[0];
    if (!o) return null;
    const salio = Number((await c.query<{ n: number }>(`select coalesce(sum(r.amount_cents), 0)::int as n from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.idem_key = $2 || '-p' || p.id::text`, [x.opId, x.llave])).rows[0]?.n ?? 0);
    // 24 dic (S-108) · Primero se descuenta de lo que falta por pagar; lo que ya le pagaron (al cerrar o antes) lo devuelve el negocio, en persona.
    const resta = Math.max(0, x.propuesta - salio), debe = o.pagado ? 0 : o.debe - o.ya, persona = Math.min(resta, debe), vuelve = Math.min(resta - persona, o.pagado ? o.debe : o.ya);
    const h = await c.query(`update help_requests set status = 'resolved', closed_by = 'user', resolved_at = now(), updated_at = now() where id = $1::bigint and operation_id = $2::bigint and status = 'answered' and decision = 'alt' and agreed_state is null`, [x.ayuda, x.opId]);
    if (!h.rowCount) return null;
    if (persona > 0) {
      await c.query(`update help_requests set agreed_cents = $2, agreed_state = 'applied', agreed_at = now(), agreed_due_cents = 0 where id = $1::bigint`, [x.ayuda, persona]);
      await (await import("./cita-cierre")).totalTrasRebaja(c, x.opId);
    }
    const p: Bi[] = [];
    if (salio > 0) p.push({ es: `${money(salio)} a su tarjeta`, en: `${money(salio)} to their card` });
    if (vuelve > 0) p.push({ es: `${money(vuelve)} que le devuelve el negocio en persona`, en: `${money(vuelve)} the business gives back in person` });
    if (persona > 0) p.push({ es: `${money(persona)} menos por pagar en persona`, en: `${money(persona)} less to pay in person` });
    await ev(c, x.opId, "rebate_applied", "user", x.userId, { es: `Aceptó la rebaja de ${money(x.propuesta)} con la cita ya cerrada${p.length ? `: ${p.map((z) => z.es).join(" y ")}` : ""}`, en: `Accepted the ${money(x.propuesta)} reduction after closing${p.length ? `: ${p.map((z) => z.en).join(" and ")}` : ""}` });
    return { salio, persona, vuelve, pagado: o.pagado };
  });
}
/* Lo aprobado que se está cobrando ahora mismo: hasta que termine no se sabe cuánto puede volver a la tarjeta. Un cobro que ya no se deja hacer nunca no espera. */
export const cobroEnMarcha = async (opId: string, userId: string): Promise<boolean> => !!(await qAcceso({ usuario: userId },
  `select 1 from payments where operation_id = $1::bigint and kind in ('estimate', 'extra') and status = 'held' and capture_target_cents > 0 and not (coalesce(failure_code, '') = any($2::text[])) limit 1`, [opId, [...CAPTURA_TERMINAL]])).rowCount;

/* La cita que nadie marcó en 48 h y vence con una rebaja acordada: no se cobra ni se devuelve nada sola (regla 8 del plan), pero lo que el negocio aceptó no se pierde. El caso pasa al
   equipo de To'Latino, que ya puede devolver sobre lo pagado. Antes de cerrarla, en su transacción. Da si había algo acordado. */
export async function rebajaAlEquipo(c: PoolClient, opId: string): Promise<boolean> {
  const h = (await c.query<{ id: string; biz: string; city: string; n: number }>(
    `update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'system', resolved_at = null, closed_by = null, updated_at = now()
      where operation_id = $1::bigint and agreed_state = 'agreed' returning id::text, business_id as biz, city_id as city, agreed_cents as n`, [opId])).rows[0];
  if (!h) return false;
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'normal' on conflict do nothing`, [h.id, h.biz, h.city]);
  await ev(c, opId, "rebate_review", "system", null, { es: `Nadie marcó cómo terminó: la rebaja acordada de ${money(h.n)} la revisa el equipo de To'Latino`, en: `Nobody marked how it ended: the To'Latino team reviews the agreed ${money(h.n)} reduction` });
  return true;
}

/* Lo que falta mandar de una rebaja aplicada: sin devolución con su llave (ni fallida: esa ya la tiene el equipo de dinero con su alerta). */
const FALTA = `h.agreed_state = 'applied' and h.agreed_due_cents > 0
  and h.agreed_due_cents > coalesce((select sum(r.amount_cents) from refunds r join payments p on p.id = r.payment_id where p.operation_id = h.operation_id and split_part(r.idem_key, '~fallida-', 1) = 'ayr-' || h.id::text || '-p' || p.id::text), 0)`;
export async function devolverRebaja(opId: string): Promise<void> {
  const h = (await txAcceso({ sistema: "ayuda-rebaja" }, (c) => c.query<{ id: string; due: number; libre: number; ya: number }>(
    `select h.id::text, h.agreed_due_cents as due,
            coalesce((select sum(cobro_queda(p.id)) from payments p
                       where p.operation_id = h.operation_id and p.kind = any($2::text[]) and p.status in ('captured', 'partially_refunded')), 0)::int as libre,
            coalesce((select sum(r.amount_cents) from refunds r join payments p on p.id = r.payment_id where p.operation_id = h.operation_id and r.idem_key = 'ayr-' || h.id::text || '-p' || p.id::text), 0)::int as ya
       from help_requests h where h.operation_id = $1::bigint and ${FALTA}`, [opId, COBRADOS]))).rows[0];
  const n = h ? Math.min(h.due, h.ya + Math.max(0, h.libre)) : 0;
  if (!h || n <= h.ya) return; // nada que mandar, o lo pagado ya volvió por otro lado
  // «policy»: nadie mira una pantalla que la repita; si Stripe dice que no, el equipo de dinero recibe la alerta. En camino, la termina el barrido de devoluciones.
  const d = await devolverOperacion({ opId, centavos: n, kinds: COBRADOS, por: "policy", actorId: null, motivo: "Rebaja acordada en la Ayuda, aplicada al cerrar la cita", idem: `ayr-${h.id}` });
  // Un «no» (otra parte de esta misma rebaja ya salió, o el cobro cambió): nadie mira una pantalla, así que lo ve el equipo de dinero, una vez.
  if (!d.ok && !("enCamino" in d && d.enCamino) && (await qAcceso({ sistema: "ayuda-rebaja" }, `select 1 from help_requests h where h.id = $1::bigint and ${FALTA}`, [h.id])).rowCount) await (await import("./dinero-alertas")).alertar("refund_stuck", `rebaja:${h.id}`, { monto: n - h.ya, negocio: null, ciudad: null, detalle: {
    es: `Una rebaja acordada en la Ayuda no se pudo devolver completa (${d.msg.es}). Faltan ${money(n - h.ya)}: revisa los cobros de la cita.`,
    en: `A reduction agreed in Help could not be fully refunded (${d.msg.en}). ${money(n - h.ya)} is missing: check the booking charges.` } }).catch(() => undefined);
}

/* Cada minuto: la que se cerró sin aplicarse y la diferencia que no llegó a pedirse (el proceso se cortó, u otra devolución iba en camino). */
export async function barrerRebajas(): Promise<number> {
  const L = (await qAcceso<{ op: string; biz: string }>({ sistema: "ayuda-rebaja" },
    `select h.operation_id::text as op, h.business_id as biz from help_requests h join operations o on o.id = h.operation_id
      where o.status = 'done' and o.status_detail = 'done' and o.done_at > now() - interval '30 days' and (h.agreed_state = 'agreed' or h.agreed_due_cents > 0) and (h.agreed_state = 'agreed' or (${FALTA}))
      order by o.done_at, h.id limit 100`)).rows;
  await (await import("./barrido-uno")).cadaUno("ayudaRebajas", L, (x) => `op ${x.op}`, async (x) => {
    await tx(async (c) => {
      if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "ayuda-rebaja" });
      await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
      await aplicarRebaja(c, x.op);
    });
    await devolverRebaja(x.op);
  });
  return L.length;
}
