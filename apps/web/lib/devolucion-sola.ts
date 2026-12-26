import "server-only";
import { soloCobros } from "./aviso-dinero";
import { ANTES_DE_SQL, REVISADO_ANTES_SQL, SUJETO_RESUELTO_SQL, SUJETOS_MERCADO } from "./cobro-revisado";
import type { PoolClient } from "pg";
import { qAcceso } from "./acceso-db";
import { devolverPago, refDe, soltarRetencion } from "./cobros";
import { db } from "./db";
import { dineroAlCancelar, dineroAlCancelarVarios, dineroAlNegocio, type DevCancelar } from "./devolucion-cancelar";
import { usd } from "./dinero-comun";
import type { Duda } from "./cobro-queda";

/* 24 dic (S-82) · Lo que se debe devolver, en UN solo lugar. Contrato, para cualquier motor:
   1. `seDebe(c, …)` DENTRO de la transacción que termina la operación (o SE_DEBE_SQL en la misma sentencia): «todo lo pagado o retenido de esta operación vuelve, menos seQueda».
      Vale aunque hoy solo esté retenido, o no haya cobro. La misma llave dos veces es una sola deuda.
   2. `saldar(idem)` después del commit: suelta lo retenido y devuelve lo cobrado, cobro por cobro, a la tarjeta que pagó; lo que devuelve es para el {dinero} de TU aviso.
   3. `dicho(idem)` cuando ya mandaste tu aviso a las dos partes. Si el proceso se corta antes, el barrido (barrerDeudas) salda y avisa.
   Lo que garantiza:
   - Una sola devolución por cobro: llave propia `<idem>-p<cobro>`, y el saldo de cada cobro se mira con su candado (cobros › anotarDevolucionPago).
   - El importe exacto: lo cobrado menos lo ya devuelto, lo que va en camino, lo que el banco ya devolvió por una disputa perdida y seQueda (que sale del cobro más viejo).
   - Con una disputa abierta o con otra devolución en camino, espera. Nunca manda dinero por dos lados.
   - Se cierra SOLO cuando no falta nada, leído de la base después de mover. Una devolución que Stripe rechazó no cuenta: queda `stuck` con su alerta, y se cierra cuando el dinero vuelva.
   - El equipo se entera solo si Stripe falla (o si en 12 vueltas no se pudo): mientras la deuda está abierta, cobros no abre la alerta «cobrada:».
   Guardián ningunaSalidaSoloAvisa; al revés alrevesNingunaSalidaSoloAvisa; prueba devolucion-sola. */
type Bi = { es: string; en: string };
type Q = Pick<PoolClient, "query">;
export type Deuda = { opId: string; idem: string; motivo: Bi; por: "business" | "policy"; actorId: string | null; seQueda?: number; kinds?: string[] };
export async function seDebe(c: Q, x: Deuda): Promise<void> {
  await c.query(`insert into refund_dues (operation_id, idem_key, keep_cents, kinds, reason, initiated_by, actor_id) values ($1::bigint, $2, $3, $4::text[], $5::jsonb, $6, $7::uuid) on conflict (idem_key) do nothing`,
    [x.opId, x.idem, Math.max(0, Math.round(x.seQueda ?? 0)), x.kinds ?? [], JSON.stringify(x.motivo), x.por, x.actorId]);
}
/* Para quien termina varias de una vez con un solo `update … returning o.id, o.number` (en un with llamado `v`): la deuda entra en la misma sentencia. $M = el motivo (jsonb). */
export const SE_DEBE_SQL = (param: string) => `insert into refund_dues (operation_id, idem_key, reason, initiated_by) select v.id, 'sal-' || v.number, ${param}::jsonb, 'policy' from v on conflict (idem_key) do nothing`;
/* Algo cambió en sus cobros (la pasarela contestó, o cobró mientras se cerraba): la deuda abierta se mira ya, sin esperar su turno. */
/* Quien va a dar su aviso de una tanda larga: dos minutos más antes de que el barrido lo diga por él. false: ya se dijo. Sin deuda, o si el barrido la cerró callado porque no había dinero (decir), nadie más lo dice: true. */
export async function voyADecirlo(idem: string): Promise<boolean> {
  if ((await db().query(`update refund_dues set created_at = now() where idem_key = $1 and told_at is null`, [idem])).rowCount) return true;
  return !(await db().query(`select 1 from refund_dues where idem_key = $1 and told_at > '-infinity'`, [idem])).rowCount;
}
export async function yaToca(c: Q, opId: string | null): Promise<void> { await c.query(`update refund_dues set next_at = now() where operation_id = $1::bigint and status = 'open' and next_at > now()`, [opId]); }
/* La llave de una salida sin pérdida (rechazo, vencida, «otra hora» que no fue). */
export const llaveSalida = (numero: string) => `sal-${numero}`;

type Fila = { id: string; op: string; idem: string; keep: number; kinds: string[]; reason: Bi; por: Deuda["por"]; actor: string | null; st: "open" | "stuck" | "done"; tries: number; num: string; kind: string; uid: string; biz: string | null; city: string | null };
const FILA = `select d.id::text, d.operation_id::text as op, d.idem_key as idem, d.keep_cents as keep, d.kinds, d.reason, d.initiated_by as por, d.actor_id::text as actor, d.status as st, d.tries,
       o.number as num, o.kind, o.user_id::text as uid, o.business_id as biz, o.city_id as city from refund_dues d join operations o on o.id = d.operation_id`;

/* Un cobro como está AHORA. dev: lo que ya volvió o va de vuelta, y duda: todavía no se sabe con certeza (lib/cobro-queda.ts). espera: hay una que Stripe todavía puede contestar. fuera: fallidas que el equipo resolvió por fuera de Stripe.
   perd: lo que el banco ya devolvió por una disputa perdida. mia: la devolución de esta deuda (una que no llegó a mandarse por una disputa no cuenta: al cerrarse la disputa se decide otra vez). */
type Pago = { id: string; kind: string; st: string; amt: number; ret: number; ref: number; dev: number; duda: Duda; espera: boolean; fuera: number; disp: boolean; perd: number; mia: string | null; mia_amt: number; mia_ok: boolean; rev: boolean };
/* Mercados suelta lo de más en la base antes que en la pasarela (failure_code «soltar»): mientras no conteste, sigue retenido (pudo haberse cobrado). */
/* payments tiene RLS: sin declarar quién lee, cero filas y parecería que no hay nada que devolver. */
/* Mercados (con cualquier llave; mayoreo, ccx-, tiene su motor): un cobro que el equipo resolvió con el pedido vivo no vuelve solo (rev); con mcx-, tampoco el que resolvió antes de abrirse la
   deuda (mercado › deberMercado). Los demás, sí. */
const leerPagos = async (d: Pick<Fila, "op" | "idem" | "kinds" | "kind">): Promise<Pago[]> => {
  const merc = d.kind === "market_order" && !d.idem.startsWith("ccx-"), mcx = d.idem.startsWith("mcx-");
  // Con las dos escritas así (textos fijos), sql9u comprueba cada forma de la consulta.
  const REV_SQL = merc ? REVISADO_ANTES_SQL : "false";
  const FUERA_SQL = !merc ? "false" : mcx ? `p.status in ('captured', 'partially_refunded') and (${REVISADO_ANTES_SQL} or ${SUJETO_RESUELTO_SQL(SUJETOS_MERCADO, ANTES_DE_SQL("(select x.created_at from refund_dues x where x.idem_key = $2)"))})` : `p.status in ('captured', 'partially_refunded') and ${REVISADO_ANTES_SQL}`;
  return (await qAcceso<Pago>({ sistema: "cobros" },
  `select p.id::text, p.kind, case when p.status = 'released' and p.failure_code is not distinct from 'soltar' then 'held' else p.status end as st, p.amount_cents as amt, coalesce(nullif(p.held_cents, 0), p.amount_cents) as ret, coalesce(p.refunded_cents, 0) as ref,
          cobro_devuelto(p.id) as dev, cobro_en_duda(p.id) as duda,
          exists (select 1 from refunds r where r.payment_id = p.id and r.status = 'pending' and r.manual_at is null) as espera,
          coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status = 'failed' and (r.manual_at is not null or r.outside_at is not null)), 0)::int + case when ${FUERA_SQL} then p.amount_cents else 0 end as fuera,
          cobro_en_disputa(p.id) as disp,
          coalesce((select sum(x.amount_cents) from disputes x where x.payment_id = p.id and x.status in ('lost', 'accepted')), 0)::int as perd,
          m.st as mia, coalesce(m.amt, 0) as mia_amt, coalesce(m.bien, false) as mia_ok, p.status in ('captured', 'partially_refunded') and ${REV_SQL} as rev
     from payments p join operations o on o.id = p.operation_id
     left join lateral (select r.status as st, r.amount_cents as amt, r.status = 'done' or r.manual_at is not null or r.outside_at is not null as bien from refunds r
                         where r.payment_id = p.id and split_part(r.idem_key, '~fallida-', 1) in ($2, $2 || '-p' || p.id)
                           and not (r.status = 'failed' and r.sent_at is null and r.last_error = 'charge_disputed' and r.manual_at is null and r.outside_at is null) order by r.id desc limit 1) m on true
    where p.operation_id = $1::bigint and (cardinality($3::text[]) = 0 or p.kind = any($3::text[])) order by p.id`, [d.op, d.idem, d.kinds])).rows;
};

const COBRADO = new Set(["captured", "partially_refunded"]);
/* Cuánto falta por devolver de cada cobro. Lo que se queda el negocio sale del cobro más viejo (vienen en orden). */
function faltan(P: Pago[], keep: number): Map<string, number> {
  const M = new Map<string, number>(); let queda = keep;
  for (const p of P) {
    if (!COBRADO.has(p.st)) continue;
    const resto = Math.max(0, p.amt - p.dev - p.fuera - p.perd), q = Math.min(queda, resto); queda -= q;
    M.set(p.id, resto - q);
  }
  return M;
}
/* Lo que el equipo tiene que decidir de un cobro que ya había revisado con el pedido vivo: lo que no volvió ni va de vuelta. */
const porDecidir = (p: Pago) => (p.rev && !p.mia_ok && p.mia !== "pending" ? Math.max(0, p.amt - p.dev - p.perd) : 0);
const rechazada = (p: Pago) => p.mia === "failed" && !p.mia_ok;

/* Lo que pasó con cada cobro, para decirlo: leído de la base, nunca lo supuesto. */
function contar(P: Pago[], F: Map<string, number>): DevCancelar[] {
  return P.flatMap((p): DevCancelar[] => {
    if (p.st === "released") return [{ e: "liberada", monto: p.ret }];
    if (p.st === "held") return [{ e: "retenida", monto: p.ret }];
    if (p.mia_ok) return [{ e: "hecha", monto: p.mia_amt }];
    if (p.mia === "pending") return [{ e: "en_camino", monto: p.mia_amt }];
    if (porDecidir(p) > 0) return [{ e: "revision", monto: porDecidir(p) }];
    if (p.rev && p.espera && p.amt > p.ref) return [{ e: "en_camino", monto: p.amt - p.ref }]; // la app ya lo está devolviendo entero
    const f = F.get(p.id) ?? 0;
    if (f > 0) return [{ e: rechazada(p) ? "fallida" : p.duda === "mano" ? "fallida" : p.disp ? "disputada" : "en_camino", monto: f }];
    if (p.perd > 0 && COBRADO.has(p.st)) return [{ e: "banco", monto: Math.min(p.perd, p.amt) }]; // S-98 · ya se lo devolvió su banco
    if (p.st === "refunded") return [{ e: "hecha", monto: p.ref }];
    // Cobrado y ya cubierto por otra devolución (del equipo, o la que decidió el banco): nunca «No se cobró nada».
    if (COBRADO.has(p.st) && p.amt - p.dev - p.fuera - p.perd <= 0) return [p.dev > p.ref ? { e: "en_camino", monto: p.dev - p.ref } : { e: "hecha", monto: 0 }];
    return [];
  });
}

class Disputada extends Error {}
/* Mueve lo que falta y dice cómo quedó. Se puede llamar cuantas veces se quiera: una sola a la vez trabaja (reclama la fila); las demás solo leen. */
export async function saldar(idem: string): Promise<DevCancelar[]> {
  const d = (await db().query<Fila>(`${FILA} where d.idem_key = $1`, [idem])).rows[0];
  if (!d) return [];
  const mia = !!(await db().query(`update refund_dues set next_at = now() + interval '10 minutes', tries = tries + 1 where id = $1::bigint and status <> 'done' and next_at <= now()`, [d.id])).rowCount;
  if (mia && d.st === "open") await mover(d).catch((e) => console.error(`[se debe] ${d.num}: ${String((e as Error)?.message ?? e).slice(0, 200)}`)); // si algo falla, se anota igual: así las vueltas cuentan
  const P = await leerPagos(d), F = faltan(P, d.keep);
  if (mia) await anotar(d, P, F);
  return contar(P, faltan(P.map((p) => (p.duda ? { ...p, dev: p.ref } : p)), d.keep)); // para decirlo, en duda manda lo que Stripe enseña
}
async function mover(d: Fila): Promise<void> {
  let P = await leerPagos(d);
  if (P.some((p) => p.st === "held")) {
    if (d.keep > 0) return; // soltar perdería lo que se queda: quien pone seQueda cobra primero (anotar › el equipo se entera a las 12 vueltas)
    if (P.some((p) => p.st === "held" && ["full", "deposit"].includes(p.kind))) { const s = await soltarRetencion(d.op, d.reason); if (s.e === "retenida") return; } // sigue retenida: su alerta ya existe y la próxima vuelta la suelta
    P = await leerPagos(d); // Stripe pudo haberla cobrado, u otro la movió mientras tanto. Los demás retenidos (extra, estimado) los suelta su propio barrido.
  }
  if (d.keep > 0 && P.some((p) => p.espera || p.duda)) return; // lo que se queda sale una vez: primero se sabe qué hay en cada cobro
  const F = faltan(P, d.keep);
  for (const p of [...P].reverse()) { // desde el más nuevo
    const falta = F.get(p.id) ?? 0;
    if (falta <= 0 || p.disp || p.espera || p.mia || p.duda) continue;
    const x = { paymentId: p.id, centavos: falta, actorId: d.actor, motivo: d.reason.es, idem: `${d.idem}-p${p.id}`, nadieMira: true };
    // Ya con el candado del cobro: si el banco abrió una disputa hace un instante, no se anota nada.
    const sinDisputa = async (c: PoolClient) => { if ((await c.query(`select 1 from disputes x where (x.payment_id = $1::bigint or (x.payment_id is null and x.operation_id = $2::bigint)) and x.status in ('needs_response', 'under_review') limit 1`, [p.id, d.op])).rowCount) throw new Disputada(); };
    await (d.por === "business" ? devolverPago({ ...x, por: "business" }, sinDisputa) : devolverPago({ ...x, por: "policy" }, sinDisputa)).catch((e) => { if (!(e instanceof Disputada)) console.error(`[se debe] ${d.num}: ${String((e as Error)?.message ?? e).slice(0, 200)}`); });
  }
}
/* Lo que lee el equipo en la alerta `revisada:<cobro>`. viaje: lo que el negocio se queda de ese cobro porque nadie abrió (mercado › porDevolverCancelado). */
export function detalleRevisada(num: string, motivo: Bi, monto: number, viaje = 0): Bi {
  const resto = monto - viaje, decide: Bi = resto > 0 ? { es: ": decide si se devuelve", en: ": decide whether to refund it" } : { es: "", en: "" }, v: Bi = viaje <= 0 ? { es: "", en: "" } : {
    es: ` El negocio se queda ${usd(viaje)} de este cobro por el viaje (envío y propina): ${resto > 0 ? `si devuelves, descuéntalo; como mucho, ${usd(resto)}` : "no queda nada por devolver"}.`,
    en: ` The business keeps ${usd(viaje)} of this charge for the trip (delivery and tip): ${resto > 0 ? `if you refund, subtract it; at most ${usd(resto)}` : "nothing is left to refund"}.` };
  return { es: `Pedido ${num}: el equipo ya había revisado este cobro de ${usd(monto)} y después el pedido se cerró sin entregarse (${motivo.es}). No vuelve solo${decide.es}.${v.es} Si ya se le devolvió por fuera, no lo devuelvas otra vez.`,
    en: `Order ${num}: the team had already reviewed this ${usd(monto)} charge and the order was closed afterwards without being delivered (${motivo.en}). It does not go back by itself${decide.en}.${v.en} If it was already returned outside the app, do not refund it again.` };
}
const VUELTAS = 12;
async function anotar(d: Fila, P: Pago[], F: Map<string, number>): Promise<void> {
  const deben = P.filter((p) => (F.get(p.id) ?? 0) > 0), viva = P.some((p) => p.st === "held" || p.espera || p.duda), disp = deben.some((p) => p.disp);
  const st = !deben.length && !viva ? "done" : deben.some((p) => !rechazada(p)) || viva ? "open" : "stuck";
  // 24 dic · Revisado con el pedido vivo y cerrado después: una alerta nueva por cobro (no se repite ni se reabre), antes de dar la deuda por saldada: si se corta, la próxima vuelta la abre.
  for (const p of P) if (porDecidir(p) > 0) await (await import("./dinero-alertas")).alertar("refund_stuck", `revisada:${p.id}`, { monto: porDecidir(p), negocio: d.biz, ciudad: d.city, detalle: detalleRevisada(d.num, d.reason, porDecidir(p)) });
  await db().query(`update refund_dues set status = $2, done_at = case when $2 = 'done' then now() end, next_at = now() + make_interval(mins => $3::int) where id = $1::bigint`,
    [d.id, st, disp ? 360 : P.some((p) => p.st === "held") ? 10 : st === "stuck" || viva ? 60 : 10]);
  if (st === "done" && d.tries >= VUELTAS - 1) await (await import("./dinero-alertas")).cerrarAlertaSola("refund_stuck", `deuda:${d.id}`, { es: "El dinero ya volvió a quien pagó", en: "The money is back with the payer" }).catch(() => false);
  if (st === "done") for (const r of (await qAcceso<{ id: string }>({ sistema: "cobros" }, `select r.id::text from refunds r join payments p on p.id = r.payment_id where p.operation_id = $1::bigint and r.status = 'failed' and r.sent_at is null and r.last_error = 'charge_disputed'`, [d.op])).rows)
    await (await import("./dinero-alertas")).cerrarAlertaSola("refund_stuck", r.id, { es: "La disputa se cerró y no falta nada por devolver", en: "The dispute closed and nothing is left to refund" }).catch(() => false);
  if (st !== "open" || disp || d.tries + 1 < VUELTAS) return;
  const monto = deben.reduce((s, p) => s + (F.get(p.id) ?? 0), 0) || P.filter((p) => p.st === "held").reduce((s, p) => s + p.ret, 0);
  if (monto <= 0) return; // solo falta que Stripe conteste una devolución ya mandada, o el cobro está en duda: cada una tiene su propia alerta
  await (await import("./dinero-alertas")).alertar("refund_stuck", `deuda:${d.id}`, { monto, negocio: d.biz, ciudad: d.city, detalle: {
    es: `${d.num} · ${d.reason.es}: después de ${VUELTAS} intentos siguen sin volver ${usd(monto)} a quien pagó. Se sigue intentando solo: mira en Stripe qué lo frena antes de devolver nada a mano.`,
    en: `${d.num} · ${d.reason.en}: after ${VUELTAS} tries ${usd(monto)} still has not gone back to the payer. It keeps retrying by itself: check in Stripe what is holding it before refunding anything by hand.` } })
    .catch((e) => console.error(`[se debe] ${d.num}: la alerta no se anotó: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
}

/* {dinero} para tu aviso. Un cobro, como siempre; varios, cada uno con lo suyo. */
export const dineroCliente = (L: DevCancelar[]): Bi => (L.length > 1 ? dineroAlCancelarVarios(L) : dineroAlCancelar(L[0] ?? { e: "nada", monto: 0 }));
export const dineroNegocio = (L: DevCancelar[]): Bi => (L.length > 1 ? dineroAlCancelarVarios(L, "negocio") : dineroAlNegocio(L[0] ?? { e: "nada", monto: 0 }));
/* A quien pagó, lo que pasó con su dinero, cuando tu operación no le manda otro aviso (por ejemplo, fue su propio toque). */
export async function avisarSuDinero(idem: string, L: DevCancelar[]): Promise<boolean> {
  const d = L.length ? (await db().query<Fila>(`${FILA} where d.idem_key = $1`, [idem])).rows[0] : null;
  if (!d) return true;
  const R = refDe(d.kind, d.num);
  return (await (await import("./avisos")).avisar(d.uid, "dev_sola", { num: R.num, dinero: dineroCliente(L) }, { href: R.href, ref: R.ref, unaVez: `dev_sola:${idem}` })) !== false;
}
/* Las dos partes ya saben qué pasó: el barrido no lo repite. */
export async function dicho(idem: string): Promise<boolean> { return !!(await db().query(`update refund_dues set told_at = now() where idem_key = $1 and told_at is null`, [idem])).rowCount; }

/* Lo mismo cuando quien avisa conoce la operación y no la llave con que se escribió. */
export async function dichoDeLaOperacion(opId: string): Promise<boolean> { return !!(await db().query(`update refund_dues set told_at = now() where operation_id = $1::bigint and told_at is null`, [opId])).rowCount; }

/* Las de un negocio frenado y las de quien ya no sigue: su aviso lo manda y lo repite su propio motor (barrerFrenados, barrerCierres), que sabe a quién y con qué palabras. Aquí solo se salda. */
const DE_SU_MOTOR = /^(seg|cierre)-op-/; // la misma en la consulta de abajo
/* Y el apartado que soltó la tienda: su aviso lleva el motivo y lo pagado en la tienda, y lo repite barrerSoltados (lib/apartado-soltar.ts). */
const SOLTADO = "(o.kind = 'hold' and o.status = 'cancelled' and coalesce(o.status_detail, '') = 'soltado' and d.idem_key = 'pcx-' || o.id)";
/* Cada minuto (lib/barrido.ts): lo que falta por volver y lo que nadie llegó a decir. Dos minutos de espera: la petición que la abrió termina antes. */
export async function barrerDeudas(numero: string | null = null): Promise<void> {
  const L = (await db().query<{ idem: string; soltado: boolean }>(
    `select d.idem_key as idem, ${SOLTADO} as soltado from refund_dues d join operations o on o.id = d.operation_id
      where ((d.status <> 'done' and d.next_at <= now()) or (d.told_at is null and d.idem_key !~ '^(seg|cierre)-op-' and not ${SOLTADO} and d.created_at > now() - interval '2 days')) and d.created_at < now() - interval '2 minutes' and ($1::text is null or o.number = $1)
      order by d.told_at is null desc, d.next_at limit 50`, [numero])).rows;
  const B = new (await import("./barrido-uno")).Fallos("deudas");
  await B.cada(L, (x) => x.idem, async (x) => { const R = await saldar(x.idem); if (x.soltado) return; if (!DE_SU_MOTOR.test(x.idem)) await decir(x.idem, R); });
  B.fin();
}
/* Cada aviso lleva su llave (unaVez): se manda primero y se anota después, solo si quedaron los dos; si no, la próxima vuelta manda el que falta. */
/* yo: la llama quien abrió la deuda y la acaba de saldar (barrerNoEntro): nadie más va a dar ese aviso, sale ya. El barrido espera los dos minutos. */
export async function decir(idem: string, L: DevCancelar[], yo = false): Promise<void> {
  const d = yo ? (await db().query<Fila>(`${FILA} where d.idem_key = $1 and d.told_at is null`, [idem])).rows[0]
    : (await db().query<Fila>(`${FILA} where d.idem_key = $1 and d.told_at is null and d.created_at < now() - interval '2 minutes'`, [idem])).rows[0]; // quien avisa pudo tomarla mientras tanto (voyADecirlo)
  if (!d) return;
  // Sin dinero del que hablar no se dice nada: '-infinity' la saca del barrido sin darla por dicha, y el aviso de quien la cerró sale igual (voyADecirlo, avisarNormal, terminarPendientes).
  if (!L.length) { await db().query(`update refund_dues set told_at = '-infinity' where idem_key = $1 and told_at is null`, [idem]); return; }
  const R = refDe(d.kind, d.num), uno = await avisarSuDinero(idem, L);
  const otro = !d.biz || await (await import("./avisos")).avisarNegocio(d.biz, "biz_dev_sola", { num: R.num, dinero: soloCobros(dineroNegocio(L)) }, { href: `/panel/${d.biz}/hoy`, ref: R.ref, unaVez: `biz_dev_sola:${idem}` });
  if (!uno || !otro) return;
  await dicho(idem);
}
