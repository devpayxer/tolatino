import "server-only";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { ponerAcceso } from "./acceso-db";
import { db, tx } from "./db";
import { sinControl, usd } from "./dinero-comun";
import { esSuPersona } from "./su-persona";
import { fechaEn } from "./zona";

/* Seguridad · S-114 · Cada pago a un repartidor se vuelve a mirar justo antes de mandarse (lib/repartidor-dinero.ts › ejecutarPago), y una sanción grave
   pasa sus pagos a revisión, 7 días como máximo (la base la abre con la sanción: 1005, driver_pay_holds). El saldo no cambia: lo que trabajó se le paga
   siempre. Lo que espera sale en las alertas del dinero (driver_hold), una por persona, y se cierra sola cuando sus pagos siguen.
   (1350) Una disputa del cliente con su banco no espera nada: solo avisa al equipo si la marcó como fraude. El baneo de la CUENTA por fraude o seguridad también abre
   la revisión. Pasados los 7 días el equipo elige cada día: pagar, o seguir con su motivo escrito.
   Guardián pagoRepartidorSeVuelveAMirar. */
export type Freno = "pausa" | "revision";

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
};
type Bi = { es: string; en: string };
/* El pago espera, tal cual (creado, sin intento nuevo): el equipo lo ve una vez y el barrido lo vuelve a mirar en cada vuelta. El cargo de un «Cobrar ahora» que
   hicimos esperar vuelve a su saldo solo, una vez (la base lo asienta: 1350), si el dinero no salió (driver_cargo_puede_volver, 1383: sin transferencia y, si se intentó mandar, con Stripe diciendo que no la tiene; se mira con la fila tomada, no con lo que esta ejecución leyó al empezar)
   y si sus pagos siguen frenados ahora, con la fila de la persona, el pago y la cuenta tomados en ese orden. */
export async function pagoEnEspera(id: string, p: { u: string; monto: number; ciudad: string }, freno: Freno): Promise<void> {
  await tx(async (c) => { await ponerAcceso(c, { sistema: "pagos-repartidor" });
    await c.query(`select 1 from users where id = $1::uuid for key share`, [p.u]);
    await c.query(`select 1 from driver_payouts where id = $1::bigint for update`, [id]);
    await c.query(`select 1 from driver_stripe_accounts where user_id = $1::uuid for update`, [p.u]);
    await c.query(`update driver_payouts set fee_waived_at = now() where id = $1::bigint and status = 'created' and kind = 'instant' and fee_cents > 0 and fee_waived_at is null and driver_cargo_puede_volver(id) and driver_pago_freno(user_id) is not null`, [id]); });
  const n = await nombre(p.u), fin = { es: "Se decide en su ficha, en Repartidores: «Reanudar pagos» lo manda.", en: "Decide it on their page, in Couriers: “Resume payouts” sends it." };
  await (await import("./dinero-alertas")).alertarOReabrir("driver_hold", `repartidor:${p.u}`, { monto: p.monto, ciudad: p.ciudad, detalle: {
    es: `Un pago de ${usd(p.monto)} a ${n} espera: ${POR[freno].es}. Nada se pierde. ${fin.es}`,
    en: `A ${usd(p.monto)} payout to ${n} is waiting: ${POR[freno].en}. Nothing is lost. ${fin.en}` } }).catch(() => undefined);
}
const nombre = async (u: string): Promise<string> => (await db().query<{ n: string | null }>(`select nullif(trim(concat_ws(' ', first_name, last_name)), '') as n from users where id = $1::uuid`, [u])).rows[0]?.n ?? "un repartidor";

/* Lo que se le dice a la persona y al equipo de una revisión abierta. Repetible: el aviso y la alerta salen una vez (el barrido termina lo que faltó). */
export async function avisarRevision(u: string): Promise<void> {
  const h = (await db().query<{ id: string; tope: string; ciudad: string | null; vencida: boolean; sigue: boolean; saldo: string; tz: string }>(
    `select h.id::text, to_char(h.review_by at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as tope, h.city_id as ciudad, h.review_by <= now() as vencida, not exists (select 1 from driver_pay_holds o where o.user_id = h.user_id and o.released_at is null and o.review_by <= now() and not exists (select 1 from driver_pay_hold_keeps k where k.hold_id = o.id and k.at > now() - interval '1 day')) as sigue, (driver_saldo(h.user_id) + (select coalesce(sum(p.amount_cents), 0) from driver_payouts p where p.user_id = h.user_id and p.status = 'created'))::text as saldo, zona_persona(h.user_id) as tz
       from driver_pay_holds h where h.user_id = $1::uuid and h.released_at is null order by h.review_by, h.id limit 1`, [u])).rows[0];
  if (!h) return;
  const f = (es: boolean) => fechaEn(h.tope, es, h.tz, { day: "numeric", month: "long" }), n = await nombre(u), monto = Number(h.saldo);
  const D = await import("./dinero-alertas");
  if (!h.vencida) await (await import("./avisos")).avisar(u, "drv_pago_revision", { fecha: f(true), fecha_en: f(false) }, { href: "/repartidor?t=ganancias", unaVez: `drv-rev:${h.id}` }).catch(() => undefined);
  await D.alertarOReabrir("driver_hold", `repartidor:${u}`, { monto, ciudad: h.ciudad, detalle: {
    es: `Revisa los pagos de ${n} a más tardar el ${f(true)}: tiene una sanción grave y ${usd(monto)} por cobrar. Lo que trabajó se le paga siempre; si algo no le toca, va con un reclamo antes de reanudar. Se decide en su ficha, en Repartidores.`,
    en: `Review ${n}'s payouts by ${f(false)}: they have a serious sanction and ${usd(monto)} to be paid. What they worked is always paid; if something is not theirs, add a clawback before resuming. Decide it on their page, in Couriers.` } }).catch(() => undefined);
  // Desde el día 8, urgente y cada día; si alguien del equipo ya escribió por qué sigue, hasta mañana.
  if (h.vencida && !h.sigue) await D.recordarCadaDia("driver_hold", `repartidor-vencida:${u}`, { monto, ciudad: h.ciudad, detalle: {
    es: `URGENTE. Pasaron los 7 días y los pagos de ${n} siguen sin decidirse (${usd(monto)} por cobrar). Elige hoy en su ficha, en Repartidores: pagarle, o seguir con tu motivo escrito.`,
    en: `URGENT. The 7 days are over and ${n}'s payouts are still undecided (${usd(monto)} to be paid). Choose today on their page, in Couriers: pay them, or continue with your written reason.` } }).catch(() => undefined);
}
/* El barrido: cada revisión abierta tiene su aviso y su alerta, y la que pasó su fecha, otra cada día; y lo que ya no frena nada se cierra y se dice. */
export async function terminarRevisiones(B: { cada: <T>(L: T[], n: (x: T) => string, f: (x: T) => Promise<unknown>) => Promise<unknown> }): Promise<void> {
  const L = (await db().query<{ u: string }>(`select h.user_id::text as u from driver_pay_holds h where h.released_at is null group by h.user_id order by min(h.review_by), h.user_id limit 500`)).rows;
  await B.cada(L, (x) => `revisión ${x.u}`, (x) => avisarRevision(x.u));
  const Y = (await db().query<{ u: string }>(
    `select distinct split_part(a.subject_id, ':', 2) as u from money_alerts a where a.kind = 'driver_hold' and a.subject_id ~ '^repartidor(-vencida)?:' and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola')
     union select h.user_id::text from driver_pay_holds h where h.released_at > now() - interval '30 days' and not exists (select 1 from notif_once o where o.key = 'drv-revd:' || h.id || ':' || h.user_id) order by 1 limit 500`)).rows;
  await B.cada(Y, (x) => `siguen ${x.u}`, (x) => pagosSiguen(x.u));
}

/* Pasados los 7 días, seguir revisando: con su motivo escrito, y mañana se vuelve a preguntar. Lo decide quien decide pagos, en sus ciudades y nunca sobre su propia
   cuenta. La persona sigue leyendo que vamos tarde. */
export async function seguirRevision(s: Staff, u: string, motivo: string): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
  if (!s.puede("tx", "aprobar")) return no("No tienes permiso para decidir pagos.", "You do not have permission to decide payouts.");
  const m = sinControl(String(motivo ?? "").replace(/\s+/g, " ").trim());
  if (m.length < 3 || m.length > 200) return no("Escribe el motivo (de 3 a 200 letras).", "Write the reason (3 to 200 characters).");
  if (!/^[0-9a-f-]{36}$/i.test(u)) return no("No encontramos esa cuenta.", "We could not find that account.");
  const r = await tx(async (c) => {
    await ponerAcceso(c, { equipo: s.id });
    if (await esSuPersona(c, s.id, u)) return "suyo" as const;
    const L = (await c.query<{ id: string; ciudad: string | null }>(
      `select h.id::text, h.city_id as ciudad from driver_pay_holds h where h.user_id = $1::uuid and h.released_at is null and h.review_by <= now()
          and (cardinality($2::text[]) = 0 or h.city_id is null or h.city_id = any($2::text[])) order by h.id for update`, [u, s.cities])).rows;
    for (const h of L) {
      await c.query(`insert into driver_pay_hold_keeps (hold_id, by_user, note) values ($1::bigint, $2::uuid, $3)`, [h.id, s.id, m]);
      await auditar(c, { actor: s.id, action: "repartidor.revision_sigue", targetKind: "user", targetId: u, city: h.ciudad, after: { revision: h.id }, reason: m });
    }
    return L.length;
  });
  if (r === "suyo") return no("Esa cuenta es tuya, o se juntó con la tuya: lo decide otra persona del equipo.", "That account is yours, or was merged with yours: another team member decides it.");
  if (!r) return no("No hay una revisión tuya que haya pasado su fecha.", "There is no review of yours past its date.");
  await (await import("./dinero-alertas")).cerrarAlertaSola("driver_hold", `repartidor-vencida:${u}`, { es: `Sigue en revisión hasta mañana: ${m}`, en: `Still under review until tomorrow: ${m}` }).catch(() => false);
  return { ok: true };
}

/* Un cliente reclamó a su banco, como fraude, un viaje ya asentado a un repartidor: el equipo lo sabe, una vez por disputa. Sus pagos no esperan por eso; si el equipo ve
   fraude, lo sanciona y eso abre la revisión. */
export async function avisarDisputasDeFraude(B: { cada: <T>(L: T[], n: (x: T) => string, f: (x: T) => Promise<unknown>) => Promise<unknown> }): Promise<void> {
  const L = (await db().query<{ id: string; u: string; ciudad: string | null; monto: number; n: number }>(
    `select d.id::text, c.driver_user::text as u, coalesce(d.city_id, c.city_id) as ciudad, d.amount_cents as monto,
            (select count(*)::int from disputes d2 join leg_charges c2 on c2.id = d2.leg_charge_id where c2.driver_user = c.driver_user and d2.reason = 'fraudulent' and d2.created_at > now() - interval '90 days') as n
       from disputes d join leg_charges c on c.id = d.leg_charge_id
      where d.reason = 'fraudulent' and d.status in ('needs_response', 'under_review') and c.driver_user is not null
        and not exists (select 1 from money_alerts a where a.kind = 'driver_hold' and a.subject_id = 'disputa-fraude:' || d.id) order by d.id limit 200`)).rows;
  await B.cada(L, (x) => `disputa ${x.id}`, async (x) => { const n = await nombre(x.u);
    await (await import("./dinero-alertas")).alertar("driver_hold", `disputa-fraude:${x.id}`, { monto: x.monto, ciudad: x.ciudad, detalle: {
      es: `Un cliente le dijo a su banco que no reconoce un cobro de ${usd(x.monto)} de un viaje de ${n} (${x.n} en 90 días). Esto no frena sus pagos. Si ves señales de fraude suyo, sanciónalo por seguridad o fraude en su ficha, en Repartidores: eso abre la revisión.`,
      en: `A customer told their bank they do not recognize a ${usd(x.monto)} charge from a trip by ${n} (${x.n} in 90 days). This does not hold their payouts. If you see signs of fraud on their side, sanction them for safety or fraud on their page, in Couriers: that opens the review.` } }); });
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
