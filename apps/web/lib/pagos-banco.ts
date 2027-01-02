import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { db } from "./db";
import { pasarela } from "./pagos/pasarela";

/* 9k · Pagos al banco (Payout; LAUNCH L358, L829): cada negocio recibe lo suyo los MARTES (decisión del fundador; Configuración › Dinero
   «pagos_banco_dia»). Con Stripe de verdad, el calendario semanal de cada cuenta conectada (cuentaCrear lo fija; pausar lo pasa a manual y reanudar lo
   vuelve al martes) y el webhook payout.* escribe el libro propio (payouts). En el sandbox, el simulador paga el martes el saldo de cada cuenta simulada
   que no está pausada y el libro se escribe igual que con el webhook. La conciliación compara los dos lados cada día. */
type Bi = { es: string; en: string };

/* Barrido: el martes de la ciudad del negocio que cobra, una vez por cuenta y fecha. Con Stripe no hace nada (paga Stripe con su calendario). */
export async function pagarAlBanco(): Promise<number> {
  if (!pasarela.haySimulador()) return 0; // 9 dic (modo por cuenta) · las cuentas simuladas cobran su martes aunque haya clave
  if (!(await db().query<{ si: boolean }>(`select exists (select 1 from cities ci where extract(dow from now() at time zone ci.timezone)::int = cfg_int('pagos_banco_dia')) as si`)).rows[0]!.si) return 0;
  const C = (await qAcceso<{ acct: string; biz: string; city: string; hoy: string }>({ sistema: "pagos-banco" },
    `select a.stripe_account_id as acct, a.business_id as biz, b.city_id as city, to_char((now() at time zone ci.timezone)::date, 'YYYY-MM-DD') as hoy from (select stripe_account_id, business_id, simulated, payouts_enabled, payouts_paused from stripe_accounts union all select stripe_account_id, business_id, simulated, payouts_enabled, payouts_paused from stripe_accounts_past where restored_at is null) a join businesses b on b.id = a.business_id join cities ci on ci.id = b.city_id
      where a.simulated and a.payouts_enabled and not a.payouts_paused and extract(dow from now() at time zone ci.timezone)::int = cfg_int('pagos_banco_dia') order by a.business_id, a.stripe_account_id limit 20000`)).rows;
  if (!C.length) return 0;
  const por = new Map(C.map((x) => [x.acct, x]));
  let n = 0;
  // 9t9 · Cada pago por su cuenta (lib/barrido-uno.ts): uno que no se anota no deja a los demás fuera del libro; la tarea sale fallida diciendo cuál.
  // Cada fecha local (con las ciudades de hoy, una sola) se paga aparte: la fecha va en el pago.
  const B = new (await import("./barrido-uno")).Fallos("pagosAlBanco");
  await B.cada([...new Set(C.map((x) => x.hoy))], (hoy) => hoy, async (hoy) => B.cada(await pasarela.simPagarAlBanco(C.filter((x) => x.hoy === hoy).map((x) => x.acct), hoy), (p) => p.id, async (p) => {
    const c = por.get(p.destino);
    const r = await db().query(
      `insert into payouts (stripe_payout_id, stripe_account_id, business_id, city_id, amount_cents, status, arrival_date, simulated)
       values ($1::text, $2::text, $3::text, $4::text, $5::int, 'paid', $6::date + 2, true) on conflict (stripe_payout_id) do nothing`,
      [p.id, p.destino, c?.biz ?? null, c?.city ?? null, p.centavos, hoy]);
    n += r.rowCount ?? 0;
  }));
  B.fin();
  return n;
}

/* Webhook payout.created / updated / paid / failed / canceled de una cuenta conectada: el libro se pone al día (nada se borra; un pago terminado no
   vuelve; el monto no cambia: la base lo impone). */
/* 3 dic (tercera revisión de Fable, B1) · c: la transacción del webhook (con el payout tomado); sin ella, el pool. */
export async function registrarPayout(cuenta: string, o: Record<string, unknown>, c?: PoolClient): Promise<boolean> {
  const id = String(o.id ?? ""), st = String(o.status ?? "pending");
  // 3 dic (n1) · Dice si escribió la fila: el webhook marca el evento aplicado (applied_at) solo entonces.
  if (!/^po_[A-Za-z0-9_-]{3,250}$/.test(id) || !/^acct_[A-Za-z0-9_-]{3,200}$/.test(cuenta)) return false;
  const estado = ["pending", "in_transit", "paid", "failed", "canceled"].includes(st) ? st : "pending";
  const llega = Number(o.arrival_date ?? 0) ? new Date(Number(o.arrival_date) * 1000).toISOString().slice(0, 10) : null;
  // Seguridad · S-02 · La cuenta de pagos del repartidor tiene RLS: el webhook verificado (o el pago ya decidido) lo declara como sistema, en la
  // transacción de quien llama (si aún no declara a nadie: nunca cambia otra declaración) o en una propia.
  if (!c) return txAcceso({ sistema: "stripe" }, (k) => registrarPayout(cuenta, o, k));
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "stripe" });
  if (estado === "pending" || estado === "in_transit") await avisarPagoEnPausa(c, id, cuenta, Math.max(0, Math.round(Number(o.amount ?? 0))), Math.floor(Number(o.created)) || null);
  return !!(await (c ?? db()).query(
    `insert into payouts (stripe_payout_id, stripe_account_id, business_id, city_id, amount_cents, status, arrival_date, failure_code)
     select $1::text, $2::text, a.business_id, coalesce(b.city_id, r.city_id), $3::int, $4::text, $5::date, $6::text from (select 1) x
       left join (select stripe_account_id, business_id from stripe_accounts union all select stripe_account_id, business_id from stripe_accounts_past where restored_at is null) a on a.stripe_account_id = $2::text left join businesses b on b.id = a.business_id
       left join driver_stripe_accounts r on r.stripe_account_id = $2::text   -- 9w-2 · el payout de un repartidor independiente (su ciudad)
     -- 9w-12 (0278) · Fallido o cancelado no vuelven; pagado solo pasa a fallido (payout.failed días después de payout.paid: el banco lo devolvió tarde). El
     -- pago de un repartidor sigue por su trigger (vuelve a su saldo y su transferencia se revierte). Guardián pagadoLuegoFallido.
     on conflict (stripe_payout_id) do update set status = case when payouts.status in ('failed', 'canceled') then payouts.status
                                                                when payouts.status = 'paid' and excluded.status <> 'failed' then payouts.status else excluded.status end,
       arrival_date = coalesce(excluded.arrival_date, payouts.arrival_date), failure_code = coalesce(excluded.failure_code, payouts.failure_code)`,
    [id, cuenta, Math.max(0, Math.round(Number(o.amount ?? 0))), estado, llega, o.failure_code ? String(o.failure_code).slice(0, 60) : null])).rowCount;
}
/* 23 dic (0700) · Un pago al banco que nace con la cuenta en pausa y Stripe ya enterado (sin marca) no debería existir: el equipo de dinero lo revisa. Una alerta por pago. El que Stripe
   creó antes de la pausa ya iba en camino: no alerta. */
async function avisarPagoEnPausa(c: PoolClient, po: string, cuenta: string, monto: number, creado: number | null): Promise<void> {
  const x = (await c.query<{ biz: string; city: string | null; nombre: string }>(
    `select b.id as biz, b.city_id as city, b.name as nombre from (select business_id from stripe_accounts where stripe_account_id = $1 and payouts_paused and payouts_sync_at is null
       union all select business_id from member_payout_accounts where stripe_account_id = $1 and payouts_paused and payouts_sync_at is null) a join businesses b on b.id = a.business_id
      where $2::float8 is null or to_timestamp($2::float8) >= (select date_trunc('second', min(h.held_at)) from payout_holds h where h.business_id = b.id and h.released_at is null)`, [cuenta, creado])).rows[0];
  if (x) await (await import("./dinero-alertas")).alertarEnTx(c, "gateway_review", `pago-en-pausa:${po}`, { monto, negocio: x.biz, ciudad: x.city, detalle: {
    es: `Salió un pago al banco de ${x.nombre} con sus pagos en pausa (${po}). Revísalo en Stripe y confirma que la cuenta está en pagos manuales.`,
    en: `A bank payout for ${x.nombre} went out while its payouts are paused (${po}). Check it in Stripe and confirm the account is on manual payouts.` } });
}

/* Panel › Cobros: los últimos pagos al banco del negocio (lo que de verdad salió, del libro). */
export async function pagosAlBancoDe(negocio: string): Promise<{ id: string; monto: number; estado: string; llega: string | null; at: string }[]> {
  // 24 dic (1144) · Solo los de la cuenta de hoy: los del dueño anterior son suyos.
  return (await qAcceso<{ id: string; monto: number; estado: string; llega: string | null; at: string }>({ negocio },
    `select stripe_payout_id as id, amount_cents as monto, status as estado, to_char(arrival_date, 'YYYY-MM-DD') as llega, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at
       from payouts where business_id = $1::text and stripe_account_id = (select a.stripe_account_id from stripe_accounts a where a.business_id = $1::text) order by created_at desc, id desc limit 8`, [negocio])).rows;
}
export const ESTADO_PAYOUT: Record<string, Bi> = { pending: { es: "Programado", en: "Scheduled" }, in_transit: { es: "En camino", en: "In transit" }, paid: { es: "Llegó al banco", en: "Arrived" }, failed: { es: "Falló", en: "Failed" }, canceled: { es: "Cancelado", en: "Canceled" } };

/* 23 dic (decisión DE, subida 2, 0700) · Los pagos están en pausa si hay alguna causa abierta (payout_holds): 'equipo' (una persona, con su motivo) o 'suspension' (el
   negocio está suspendido: la base la abre y la cierra con su estado). La pausa vale para la cuenta del negocio y para las de sus sillas; no toca cobrar, capturar,
   devolver ni la paga de un repartidor. Para el equipo (Negocio 360° › Dinero): las abiertas, con quién y por qué. El motivo se escribe para el dueño: lo lee en Panel › Cobros (paused_reason); el aviso no lo repite. */
export type CausaPausa = "equipo" | "suspension" | "seguridad" | "traspaso"; // traspaso: cambió el dueño y falta que confirme la cuenta de cobro (1124) · la de seguridad guarda un texto neutro (lib/frenar-negocio.ts)
export async function pausasDe(negocio: string): Promise<{ causa: CausaPausa; motivo: string | null; quien: string | null; desde: string }[]> {
  return (await qAcceso<{ causa: CausaPausa; motivo: string | null; quien: string | null; desde: string }>({ sistema: "pagos-banco" },
    `select h.cause as causa, h.reason as motivo, u.first_name as quien, to_char(h.held_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde
       from payout_holds h left join users u on u.id = h.held_by where h.business_id = $1::text and h.released_at is null order by h.id`, [negocio])).rows;
}
/* Al suspender y al restaurar (acciones-negocios.ts), con el estado ya guardado: Stripe queda como dice la base y el negocio lo sabe, solo si de verdad cambió: si otra
   causa (el equipo, un cambio de dueño) ya los tenía en pausa, suspender no avisa otra vez y restaurar no los suelta. Lo que Stripe no conteste lo repite el barrido. */
export async function pausaPorEstado(negocio: string): Promise<{ pausados: boolean }> {
  const h = (await qAcceso<{ id: string | null; suelta: boolean | null; otra: boolean; cuenta: boolean; nombre: string }>({ sistema: "pagos-banco" },
    `select s.id::text, s.released_at is not null as suelta, exists (select 1 from payout_holds e where e.business_id = b.id and e.cause <> 'suspension' and e.released_at is null) as otra,
            exists (select 1 from stripe_accounts a where a.business_id = b.id) as cuenta, b.name as nombre
       from businesses b left join lateral (select id, released_at from payout_holds where business_id = b.id and cause = 'suspension' order by payout_holds.id desc limit 1) s on true where b.id = $1::text`, [negocio])).rows[0];
  await aplicarPausaEnStripe(negocio);
  if (h?.id && !h.otra && h.cuenta) await (await import("./avisos")).avisarNegocio(negocio, h.suelta ? "pay_resume" : "pay_hold", { negocio: h.nombre }, { href: `/panel/${negocio}/cobros`, unaVez: `pausa_estado:${h.id}:${h.suelta ? "fin" : "ini"}` });
  return { pausados: !!h && (h.otra || (!!h.id && !h.suelta)) };
}

/* 9t2 · Pausar o reanudar los pagos al banco (Negocio 360° › Dinero, acciones-dinero.ts): la base ya tiene la decisión (payouts_paused) y
   payouts_sync_at dice que Stripe todavía no la confirmó. Aquí se le pide a Stripe ese estado (fijar el calendario: repetirlo no mueve dinero) y,
   si contesta, se limpia la marca solo si nadie cambió la decisión mientras tanto (el estado y la marca en el where). Lo llaman la acción y el
   barrido (sincronizarPausas), así que si el proceso muere entre la base y Stripe, el siguiente barrido deja los dos iguales. */
export async function aplicarPausaEnStripe(negocio: string): Promise<boolean> {
  const a = (await qAcceso<{ acct: string | null; paused: boolean; marca: string | null }>({ sistema: "pagos-banco" },
    `select stripe_account_id as acct, payouts_paused as paused, payouts_sync_at::text as marca from stripe_accounts where business_id = $1`, [negocio])).rows[0];
  // Las sillas del negocio, siempre, también si el negocio no tiene cuenta propia o la suya no contesta: cada una con su pausa.
  let igual = true;
  for (const m of (await qAcceso<Silla>({ sistema: "pagos-banco" }, `select ${SILLA} from member_payout_accounts where business_id = $1 and payouts_sync_at is not null order by member_id`, [negocio])).rows) igual = (await aplicarEnSilla(m)) && igual;
  if (!a || !a.marca) return igual;
  if (a.acct && !(await pasarela.cuentaPagos(a.acct, a.paused).catch(() => false))) return false;
  await qAcceso({ sistema: "pagos-banco" }, `update stripe_accounts set payouts_sync_at = null where business_id = $1 and payouts_sync_at = $2::timestamptz and payouts_paused = $3`, [negocio, a.marca, a.paused]);
  return igual;
}
/* La cuenta propia de una silla: la misma pausa que su negocio (payouts_paused, la pone la base) y la misma marca. */
type Silla = { m: string; acct: string; marca: string; paused: boolean };
const SILLA = "member_id::text as m, stripe_account_id as acct, payouts_sync_at::text as marca, payouts_paused as paused";
async function aplicarEnSilla(x: Silla): Promise<boolean> {
  if (!(await pasarela.cuentaPagos(x.acct, x.paused).catch(() => false))) return false; // sigue marcada y se vuelve a pedir en la vuelta siguiente
  await qAcceso({ sistema: "pagos-banco" }, `update member_payout_accounts set payouts_sync_at = null where member_id = $1::uuid and payouts_sync_at = $2::timestamptz and payouts_paused = $3`, [x.m, x.marca, x.paused]);
  return true;
}
export async function sincronizarPausas(): Promise<number> {
  let n = 0;
  // 9t9 · Cada cuenta por su cuenta (lib/barrido-uno.ts): una que falla no deja a las demás sin su pausa; la tarea sale fallida diciendo cuál. Una que Stripe
  // no confirma sigue marcada (y primera): por tandas sin repetirla en la corrida, para que no tape a las de detrás.
  const U = await import("./barrido-uno"), B = new U.Fallos("pausasStripe");
  await U.porTandas(B, 50, async (vistos) => (await qAcceso<{ b: string }>({ sistema: "pagos-banco" },
    `select business_id as b from stripe_accounts where payouts_sync_at is not null and payouts_sync_at < now() - interval '1 minute' and not (business_id = any($1::text[]))
      order by payouts_sync_at, business_id limit 50`, [vistos])).rows, (x) => x.b, async (x) => { if (await aplicarPausaEnStripe(x.b)) n++; });
  // E1 (LAUNCH 1957, 0321) · Las cuentas propias de las sillas rentadas (member_payout_accounts): su calendario (martes) y debit_negative_balances
  // también se fijan en Stripe. 23 dic (0700) · Y su pausa, la de su negocio: la marca (payouts_sync_at) dice que Stripe todavía no la confirmó.
  await U.porTandas(B, 50, async (vistos) => (await qAcceso<Silla>({ sistema: "pagos-banco" },
    `select ${SILLA} from member_payout_accounts
      where payouts_sync_at is not null and payouts_sync_at < now() - interval '1 minute' and not (member_id = any($1::uuid[]))
      order by payouts_sync_at, member_id limit 50`, [vistos])).rows, (x) => x.m, async (x) => {
    if (await aplicarEnSilla(x)) n++;
  });
  // 24 dic (1144) · Las cuentas de dueños anteriores: su pausa también se le pide a Stripe hasta que conteste.
  await U.porTandas(B, 50, async (vistos) => (await qAcceso<{ id: string }>({ sistema: "pagos-banco" },
    `select id::text from stripe_accounts_past where payouts_sync_at is not null and payouts_sync_at < now() - interval '1 minute' and restored_at is null and not (id = any($1::bigint[]))
      order by payouts_sync_at, stripe_accounts_past.id limit 50`, [vistos])).rows, (x) => x.id, async (x) => { if (await aplicarPausaAnterior(x.id)) n++; });
  B.fin();
  return n;
}
/* La pausa de la cuenta de un dueño anterior, en Stripe (como aplicarPausaEnStripe: la marca se limpia solo si la decisión no cambió). */
export async function aplicarPausaAnterior(id: string): Promise<boolean> {
  const a = (await qAcceso<{ acct: string; paused: boolean; marca: string | null }>({ sistema: "pagos-banco" },
    `select stripe_account_id as acct, payouts_paused as paused, payouts_sync_at::text as marca from stripe_accounts_past where id = $1::bigint and restored_at is null`, [id])).rows[0];
  if (!a || !a.marca) return true;
  if (!(await pasarela.cuentaPagos(a.acct, a.paused).catch(() => false))) return false;
  await qAcceso({ sistema: "pagos-banco" }, `update stripe_accounts_past set payouts_sync_at = null where id = $1::bigint and payouts_sync_at = $2::timestamptz and payouts_paused = $3`, [id, a.marca, a.paused]);
  return true;
}
