import "server-only";
import type { PoolClient } from "pg";
import { auditar } from "./admin";
import { ponerAcceso } from "./acceso-db";
import { db, tx } from "./db";
import { usd } from "./dinero-comun";
import { fechaEn } from "./zona";

/* Seguridad · S-114 · Cada pago a un repartidor se vuelve a mirar justo antes de mandarse (lib/repartidor-dinero.ts › ejecutarPago), y una sanción grave
   pasa sus pagos a revisión, 7 días como máximo (la base la abre con la sanción: 1005, driver_pay_holds). El saldo no cambia: lo que trabajó se le paga
   siempre. Lo que espera sale en las alertas del dinero (driver_hold), una por persona, y se cierra sola cuando sus pagos siguen.
   Guardián pagoRepartidorSeVuelveAMirar. */
export type Freno = "pausa" | "revision" | "disputa";

/* Por qué no sale ESTE pago ahora, o null. Con su fila y la cuenta de pagos tomadas (en ese orden): pausar, reanudar y sancionar toman la cuenta, así que
   o esperan a que esto termine, o esto ya los ve. `marcar` corre en la misma transacción, solo si nada lo frena. */
export async function mirarPago<T>(pago: string, u: string, marcar: (c: PoolClient) => Promise<T>): Promise<{ freno: Freno } | { freno: null; r: T }> {
  return tx(async (c) => {
    await ponerAcceso(c, { sistema: "pagos-repartidor" });
    await c.query(`select 1 from driver_payouts where id = $1::bigint for update`, [pago]);
    await c.query(`select 1 from driver_stripe_accounts where user_id = $1::uuid for update`, [u]);
    const freno = (await c.query<{ f: Freno | null }>(`select driver_pago_freno($1::uuid) as f`, [u])).rows[0]!.f;
    return freno ? { freno } : { freno: null, r: await marcar(c) };
  });
}

const POR: Record<Freno, { es: string; en: string }> = {
  pausa: { es: "el equipo pausó sus pagos", en: "the team paused their payouts" },
  revision: { es: "sus pagos están en revisión por una sanción grave", en: "their payouts are under review after a serious sanction" },
  disputa: { es: "parte de ese dinero es de un cobro en disputa", en: "part of that money comes from a disputed charge" },
};
/* El pago espera, tal cual (creado, sin intento nuevo): el equipo lo ve una vez y el barrido lo vuelve a mirar en cada vuelta. */
export async function pagoEnEspera(p: { u: string; monto: number; ciudad: string }, freno: Freno): Promise<void> {
  const n = await nombre(p.u), fin = freno === "disputa"
    ? { es: "No hay nada que pulsar: sale solo cuando el banco decida.", en: "There is nothing to press: it goes out by itself when the bank decides." }
    : { es: "Se decide en su ficha, en Repartidores: «Reanudar pagos» lo manda.", en: "Decide it on their page, in Couriers: “Resume payouts” sends it." };
  await (await import("./dinero-alertas")).alertarOReabrir("driver_hold", `repartidor:${p.u}`, { monto: p.monto, ciudad: p.ciudad, detalle: {
    es: `Un pago de ${usd(p.monto)} a ${n} espera: ${POR[freno].es}. Nada se pierde. ${fin.es}`,
    en: `A ${usd(p.monto)} payout to ${n} is waiting: ${POR[freno].en}. Nothing is lost. ${fin.en}` } }).catch(() => undefined);
}
const nombre = async (u: string): Promise<string> => (await db().query<{ n: string | null }>(`select nullif(trim(concat_ws(' ', first_name, last_name)), '') as n from users where id = $1::uuid`, [u])).rows[0]?.n ?? "un repartidor";

/* Lo que se le dice a la persona y al equipo de una revisión abierta. Repetible: el aviso y la alerta salen una vez (el barrido termina lo que faltó). */
export async function avisarRevision(u: string): Promise<void> {
  const h = (await db().query<{ id: string; tope: string; ciudad: string | null; vencida: boolean; saldo: string; tz: string }>(
    `select h.id::text, to_char(h.review_by at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as tope, h.city_id as ciudad, h.review_by <= now() as vencida, (driver_saldo(h.user_id) + (select coalesce(sum(p.amount_cents), 0) from driver_payouts p where p.user_id = h.user_id and p.status = 'created'))::text as saldo, zona_persona(h.user_id) as tz
       from driver_pay_holds h where h.user_id = $1::uuid and h.released_at is null order by h.review_by, h.id limit 1`, [u])).rows[0];
  if (!h) return;
  const f = (es: boolean) => fechaEn(h.tope, es, h.tz, { day: "numeric", month: "long" }), n = await nombre(u), monto = Number(h.saldo);
  const D = await import("./dinero-alertas");
  if (!h.vencida) await (await import("./avisos")).avisar(u, "drv_pago_revision", { fecha: f(true), fecha_en: f(false) }, { href: "/repartidor?t=ganancias", unaVez: `drv-rev:${h.id}` }).catch(() => undefined);
  await D.alertarOReabrir("driver_hold", `repartidor:${u}`, { monto, ciudad: h.ciudad, detalle: {
    es: `Revisa los pagos de ${n} a más tardar el ${f(true)}: tiene una sanción grave y ${usd(monto)} por cobrar. Lo que trabajó se le paga siempre; si algo no le toca, va con un reclamo antes de reanudar. Se decide en su ficha, en Repartidores.`,
    en: `Review ${n}'s payouts by ${f(false)}: they have a serious sanction and ${usd(monto)} to be paid. What they worked is always paid; if something is not theirs, add a clawback before resuming. Decide it on their page, in Couriers.` } }).catch(() => undefined);
  if (h.vencida) await D.recordarCadaDia("driver_hold", `repartidor-vencida:${u}`, { monto, ciudad: h.ciudad, detalle: {
    es: `Pasaron los 7 días y nadie ha decidido los pagos de ${n} (${usd(monto)} por cobrar). Decídelo hoy en su ficha, en Repartidores.`,
    en: `The 7 days are over and nobody has decided ${n}'s payouts (${usd(monto)} to be paid). Decide it today on their page, in Couriers.` } }).catch(() => undefined);
}
/* El barrido: cada revisión abierta tiene su aviso y su alerta, y la que pasó su fecha, otra cada día; y lo que ya no frena nada se cierra y se dice. */
export async function terminarRevisiones(B: { cada: <T>(L: T[], n: (x: T) => string, f: (x: T) => Promise<unknown>) => Promise<unknown> }): Promise<void> {
  const L = (await db().query<{ u: string }>(`select h.user_id::text as u from driver_pay_holds h where h.released_at is null group by h.user_id order by min(h.review_by), h.user_id limit 500`)).rows;
  await B.cada(L, (x) => `revisión ${x.u}`, (x) => avisarRevision(x.u));
  const Y = (await db().query<{ u: string }>(
    `select distinct split_part(a.subject_id, ':', 2) as u from money_alerts a where a.kind = 'driver_hold' and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola')
     union select h.user_id::text from driver_pay_holds h where h.released_at > now() - interval '30 days' and not exists (select 1 from notif_once o where o.key = 'drv-revd:' || h.id || ':' || h.user_id) order by 1 limit 500`)).rows;
  await B.cada(Y, (x) => `siguen ${x.u}`, (x) => pagosSiguen(x.u));
}

/* Cierra las revisiones abiertas de la persona (o solo la de una sanción que se levanta), en la transacción de quien lo decide. Cuántas quedaron cerradas. */
export async function cerrarRevision(c: PoolClient, quien: string, u: string, nota: string, sancion: string | null = null, ciudades: string[] = []): Promise<number> {
  await ponerAcceso(c, { equipo: quien });
  await c.query(`select 1 from driver_stripe_accounts where user_id = $1::uuid for update`, [u]);
  const r = await c.query<{ id: string; ciudad: string | null }>(
    `update driver_pay_holds set released_at = now(), released_by = $2::uuid, release_note = $3 where user_id = $1::uuid and released_at is null and ($4::bigint is null or sanction_id = $4::bigint) and (cardinality($5::text[]) = 0 or city_id is null or city_id = any($5::text[]))
     returning id::text, city_id as ciudad`, [u, quien, nota, sancion, ciudades]);
  for (const h of r.rows) await auditar(c, { actor: quien, action: "repartidor.pagos_revisados", targetKind: "user", targetId: u, city: h.ciudad, after: { revision: h.id }, reason: nota });
  return r.rowCount ?? 0;
}
/* Si ya nada frena sus pagos: sus alertas se cierran y, si hubo revisión, se lo decimos una vez. Repetible: el barrido lo termina. */
export async function pagosSiguen(u: string): Promise<void> {
  const freno = await tx(async (c) => { await ponerAcceso(c, { sistema: "pagos-repartidor" }); return (await c.query<{ f: Freno | null }>(`select driver_pago_freno($1::uuid) as f`, [u])).rows[0]!.f; });
  if (freno) return;
  const D = await import("./dinero-alertas");
  for (const k of [`repartidor:${u}`, `repartidor-vencida:${u}`]) if ((await db().query(`select 1 from money_alerts where kind = 'driver_hold' and subject_id = $1`, [k])).rowCount)
    await D.cerrarAlertaSola("driver_hold", k, { es: "Cerrada sola: sus pagos siguen.", en: "Closed by itself: their payouts are back on." }).catch(() => false);
  const h = (await db().query<{ id: string }>(`select h.id::text from driver_pay_holds h where h.user_id = $1::uuid and h.released_at > now() - interval '30 days' order by h.released_at desc, h.id desc limit 1`, [u])).rows[0];
  if (h) await (await import("./avisos")).avisar(u, "drv_pago_revisado", {}, { href: "/repartidor?t=ganancias", unaVez: `drv-revd:${h.id}` }).catch(() => undefined);
}
