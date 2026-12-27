import "server-only";
import { db, tx } from "./db";
import { usd } from "./dinero-comun";
import { pasarela } from "./pagos/pasarela";
import { qAcceso } from "./acceso-db";

/* E1 (LAUNCH 966, 6i) · El saldo negativo de una cuenta conectada. Todo cobro con tarjeta de un negocio es un cobro con destino: el dinero queda en SU saldo de
   Stripe y una devolución (reverse_transfer), una reversión de su liquidación o una disputa se lo llevan de ahí. Si ya se lo había pagado al banco (los
   martes), el saldo queda NEGATIVO: Stripe lo recupera de lo próximo que entre y, si no alcanza, de su banco (debit_negative_balances, que cuentaCrear y
   cuentaPagos fijan: pasarela › CALENDARIO); lo que no se recupere lo pone To'Latino (la plataforma responde por sus cuentas Express).
   Este barrido mira el saldo (pasarela › saldoCuenta: disponible + pendiente) SOLO de las cuentas con dinero que volvió hace poco (devoluciones,
   reversiones o disputas de los últimos DIAS días) o con su alerta abierta, cada CADA_H horas por cuenta y hasta TANDA por vuelta (escala: nunca todas las
   cuentas). Cada lectura queda en connected_balance_checks (solo inserción, 0321). Con saldo total negativo: alerta connected_negative al equipo de dinero
   (una por episodio: sujeto saldo:<cuenta>:<día>); al volver a cero o más, se cierra sola. Una cuenta que no contesta no se da por buena ni por mala: se
   anota el intento sin saldo (answered = false), que NO cuenta como mirada: se vuelve a preguntar pasados REINTENTO_MIN minutos (la vuelta siguiente).
   Una alerta que el equipo resolvió (resuelta o resuelta a mano) con el saldo todavía negativo no se repite cada día: esa cuenta no vuelve a alertar en
   CALMA_DIAS días, salvo que el saldo EMPEORE (más negativo que su última lectura antes de resolverla) o que haya vuelto a cero o más después (episodio
   nuevo). Cada vuelta tiene un tope de TOPE_MS y mira de LOTE en LOTE cuentas a la vez: lo que no alcanzó sigue en la próxima (barridoCentral no espera).
   Guardián stripeCostoSaldoCalendario; prueba pruebas/e2e/stripe9q.cjs. */
export const DIAS = 8, CADA_H = 6, TANDA = 100, REINTENTO_MIN = 15, CALMA_DIAS = 7, TOPE_MS = 20_000, LOTE = 5;
const SUJETO = (acct: string) => `saldo:${acct}:`;
const NOTA_CIERRE = { es: "Cerrada sola: el saldo de la cuenta en Stripe volvió a cero o más.", en: "Closed by itself: the account's Stripe balance is back to zero or more." };

/* Abierta = su ÚLTIMA nota no la cierra (una reabierta_sola después de una resuelta_sola vuelve a estar abierta). */
const ABIERTA = (a: string) => `coalesce((select n.action from money_alert_notes n where n.alert_id = ${a}.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta_sola', 'resuelta', 'resuelta_a_mano')`;
type Cuenta = { acct: string; biz: string; city: string | null; nombre: string };
/* ahora: solo las pruebas (para ver las esperas sin esperar); en el barrido, now(). */
type Opc = { solo?: string[]; conEspera?: boolean; ahora?: Date; topeMs?: number };
/* Las cuentas que tocan ahora (también lo usa la prueba). Desde las filas recientes (índices por fecha), no recorriendo todas las cuentas. solo: esas
   cuentas y, salvo conEspera, sin las esperas (CADA_H horas tras una lectura con respuesta, REINTENTO_MIN minutos tras un intento sin respuesta). */
export async function cuentasAMirar(o: Opc = {}): Promise<Cuenta[]> {
  const espera = !o.solo || !!o.conEspera;
  return (await qAcceso<Cuenta>({ sistema: "saldo-conectadas" }, 
    `with b as (select p.business_id as biz from refunds r join payments p on p.id = r.payment_id where r.status = 'done' and r.created_at > now() - make_interval(days => $1::int)
                union select business_id from event_settlement_reversals where created_at > now() - make_interval(days => $1::int)
                union select business_id from disputes where created_at > now() - make_interval(days => $1::int) and business_id is not null),
          c as (select a.stripe_account_id as acct, a.business_id as biz from stripe_accounts a where a.business_id in (select biz from b)
                union select h.stripe_account_id, h.business_id from stripe_accounts_past h where h.restored_at is null and h.business_id in (select biz from b)
                union select m.stripe_account_id, m.business_id from member_payout_accounts m where m.business_id in (select biz from b)
                union select x.acct, x.biz from (select split_part(al.subject_id, ':', 2) as acct, al.business_id as biz from money_alerts al
                                                   where al.kind = 'connected_negative' and ${ABIERTA("al")}) x
                       where x.biz is not null)
     select c.acct, c.biz, bz.city_id as city, bz.name as nombre from c join businesses bz on bz.id = c.biz
      where ($3::text[] is null or c.acct = any($3::text[]))
        and (not $4::boolean or not exists (select 1 from connected_balance_checks k where k.stripe_account_id = c.acct
               and k.checked_at > coalesce($5::timestamptz, now()) - case when k.answered then make_interval(hours => $2::int) else make_interval(mins => $6::int) end))
      order by c.acct limit ${TANDA}`, [DIAS, CADA_H, o.solo ?? null, espera, o.ahora ?? null, REINTENTO_MIN])).rows;
}

let ultima = 0;
/* El barrido (tarea «saldoConectadas»): cada 15 minutos como mucho por proceso. solo: las cuentas de una prueba (sin la espera de la vuelta). */
export async function vigilarSaldos(o: Opc = {}): Promise<{ miradas: number; negativas: number; cerradas: number; calladas: number; quedan: number }> {
  const res = { miradas: 0, negativas: 0, cerradas: 0, calladas: 0, quedan: 0 };
  if (!o.solo && Date.now() - ultima < 15 * 60_000) return res;
  if (!o.solo) ultima = Date.now();
  const L = await cuentasAMirar(o), t0 = Date.now(), tope = o.topeMs ?? TOPE_MS;
  for (let i = 0; i < L.length; i += LOTE) {
    if (i > 0 && Date.now() - t0 >= tope) { res.quedan = L.length - i; break; }
    await Promise.all(L.slice(i, i + LOTE).map((x) => mirarUna(x, o, res).catch((e) => console.error("[saldoConectadas]", x.acct, e))));
  }
  return res;
}

async function mirarUna(x: Cuenta, o: Opc, res: { miradas: number; negativas: number; cerradas: number; calladas: number }) {
  const s = await pasarela.saldoCuenta(x.acct).catch(() => ({ ok: false as const }));
  await db().query(`insert into connected_balance_checks (stripe_account_id, business_id, city_id, available_cents, pending_cents, answered) values ($1, $2, $3, $4, $5, $6)`,
    [x.acct, x.biz, x.city, s.ok ? s.disponible : null, s.ok ? s.pendiente : null, s.ok]);
  res.miradas++;
  if (!s.ok) return;
  const total = s.disponible + s.pendiente;
  // El episodio abierto de esta cuenta (si hay): el último sujeto saldo:<cuenta>:… sin cierre.
  const abierta = (await db().query<{ sujeto: string }>(
    `select a.subject_id as sujeto from money_alerts a where a.kind = 'connected_negative' and left(a.subject_id, length($1)) = $1 and ${ABIERTA("a")}
      order by a.at desc, a.id desc limit 1`, [SUJETO(x.acct)])).rows[0]?.sujeto ?? null;
  if (total < 0 && !abierta) {
    // La última alerta de la cuenta, si el equipo la resolvió: su fecha, el saldo de la última lectura antes de resolverla y si volvió a cero o más después.
    const r = (await db().query<{ calma: boolean; saldo: string | null; monto: string | null; repuso: boolean }>(
      `select n.action in ('resuelta', 'resuelta_a_mano') and n.at > coalesce($2::timestamptz, now()) - make_interval(days => $3::int) as calma,
              (select k.available_cents + k.pending_cents from connected_balance_checks k where k.stripe_account_id = $4 and k.answered and k.checked_at <= n.at
                order by k.checked_at desc, k.id desc limit 1)::text as saldo, a.amount_cents::text as monto,
              exists (select 1 from connected_balance_checks k where k.stripe_account_id = $4 and k.answered and k.checked_at > n.at and k.available_cents + k.pending_cents >= 0) as repuso
         from money_alerts a
         join lateral (select m.action, m.at from money_alert_notes m where m.alert_id = a.id order by m.at desc, m.id desc limit 1) n on true
        where a.kind = 'connected_negative' and left(a.subject_id, length($1)) = $1 order by a.at desc, a.id desc limit 1`,
      [SUJETO(x.acct), o.ahora ?? null, CALMA_DIAS, x.acct])).rows[0];
    const alResolver = r ? (r.saldo !== null ? Number(r.saldo) : -Number(r.monto ?? 0)) : 0;
    if (r?.calma && !r.repuso && total >= alResolver) { res.calladas++; return; }
    const dia = (await db().query<{ d: string }>(`select to_char((now() at time zone 'America/New_York')::date, 'YYYYMMDD') as d`)).rows[0]!.d;
    // El sujeto del día; si ya existe y no se cerró sola (la resolvió el equipo), otro del mismo día (…-2, …-3): alertarEnTx no reabre lo resuelto.
    const base = `${SUJETO(x.acct)}${dia}`;
    const ya = (await db().query<{ n: number; reabre: boolean }>(
      `select count(*)::int as n, coalesce(bool_or(a.subject_id = $1 and (select m.action from money_alert_notes m where m.alert_id = a.id order by m.at desc, m.id desc limit 1) = 'resuelta_sola'), false) as reabre
         from money_alerts a where a.kind = 'connected_negative' and left(a.subject_id, length($1)) = $1`, [base])).rows[0]!;
    const sujeto = ya.n === 0 || ya.reabre ? base : `${base}-${ya.n + 1}`;
    const debe = -total;
    const nuevo = await tx(async (c) => (await import("./dinero-alertas")).alertarEnTx(c, "connected_negative", sujeto, { monto: debe, negocio: x.biz, ciudad: x.city, detalle: detalle(x, debe) }));
    if (nuevo) { res.negativas++; await (await import("./dinero-alertas")).avisarAlEquipo("connected_negative", { ciudad: x.city, detalle: detalle(x, debe) }).catch(() => undefined); }
  } else if (total >= 0 && abierta) {
    if (await (await import("./dinero-alertas")).cerrarAlertaSola("connected_negative", abierta, NOTA_CIERRE)) res.cerradas++;
  }
}

function detalle(x: Cuenta, debe: number) {
  return {
    es: `La cuenta de cobro de ${x.nombre} (${x.acct}) quedó con saldo negativo en Stripe: debe ${usd(debe)}. Una devolución, una reversión o una disputa se llevó más de lo que tenía (ya se le había pagado al banco). Stripe lo recupera de lo próximo que entre y, si no alcanza, de su banco; lo que no se recupere lo pone To'Latino. Revísala en Stripe y, si hace falta, pausa sus pagos al banco (Negocio 360° › Dinero). Se cierra sola cuando el saldo vuelve a cero.`,
    en: `${x.nombre}'s payout account (${x.acct}) has a negative Stripe balance: it owes ${usd(debe)}. A refund, a reversal or a dispute took more than it had (it had already been paid out to the bank). Stripe recovers it from the next funds and, if that is not enough, from its bank; whatever is not recovered is covered by To'Latino. Check it in Stripe and, if needed, pause its bank payouts (Business 360° › Money). It closes by itself when the balance is back to zero.`,
  };
}
