import "server-only";
import type { PoolClient } from "pg";
import { qAcceso } from "./acceso-db";
import { NO_ENTREGUES, retencionMuerta, SIN_CONFIRMAR } from "./cobro-dicho";
import { cfgSql } from "./config";
import { db } from "./db";
import { CAPTURA_TERMINAL, pagoDicho } from "./deposito-comun";
import { usd } from "./dinero-comun";
import { uuidONulo } from "./llave-sql";
import { recogerQuitaSql } from "./reparto-comun";

/* 25 dic (dinero) · Un pedido aceptado cuya tarjeta ya no se deja cobrar sigue en pie, y lo saben los dos: quien pidió (no se le cobró nada) y el negocio (que se ponga de acuerdo o lo
   cancele). Antes solo lo sabía el equipo de dinero. Lo que se dice sale de la base (pagoDicho), nunca de lo que contestó una llamada suelta: otro pudo cobrarlo a la vez.
   Un encargo tiene los suyos (encargos-ciclo › terminarAceptar) y no pasa por aquí. Cada aviso va con su llave (notif_once, una por retención: si la otra tarjeta tampoco se deja, se dice de nuevo) y, cuando les quedó a los dos, se anota ord_sin_cobro_dicho:<operación>:<retención>;
   si algo falló, barrerSinCobro lo vuelve a mandar solo a quien le falta. Prueba: pruebas/e2e/pedido-cobro-dicho.cjs. */
const DICHO = "ord_sin_cobro_dicho:";
export async function decirSinCobro(opId: string): Promise<boolean> {
  try {
    const o = (await qAcceso<{ num: string; st: string; camino: boolean; uid: string; biz: string; negocio: string; pago: string; pi: string; codigo: string | null; monto: number; min: number }>({ sistema: "cobros" },
      `select o.number as num, o.status as st, coalesce(o.stage, '') = 'on_the_way' as camino, o.user_id::text as uid, b.id as biz, b.name as negocio, p.status as pago, p.stripe_payment_intent as pi, p.failure_code as codigo, p.amount_cents as monto, ${cfgSql("pedido_otra_tarjeta_min")} as min
         from operations o join businesses b on b.id = o.business_id join payments p on p.operation_id = o.id and p.kind = 'full'
        where o.id = $1::bigint and o.kind = 'order' and o.pay_mode = 'app' and not exists (select 1 from operation_encargos e where e.operation_id = o.id) order by p.id desc limit 1`, [opId])).rows[0];
    if (!o || pagoDicho(o.st, o.pago, o.codigo) !== "failed") return true;
    const min = Number(o.min), A = await import("./avisos"), v = { num: o.num, negocio: o.negocio, monto: usd(o.monto) }, ref: [string, string] = ["order", o.num];
    const cliente = await A.avisar(o.uid, "ord_sin_cobro", { ...v, sigue: o.st === "done" ? { es: `Ponte de acuerdo con ${o.negocio} para el pago.`, en: `Work out payment with ${o.negocio}.` }
      : o.camino ? { es: "Ya va en camino: págalo con otra tarjeta desde tu pedido.", en: "It is on its way: pay with another card from your order." }
      : { es: "Para que te lo entreguen, elige otra tarjeta en tu pedido.", en: "To get it, choose another card in your order." } }, { href: `/pedido/${o.num}`, ref, unaVez: `ord_sin_cobro:${opId}:${o.pi}` });
    const sigue = o.st === "done" ? { es: "Ya se entregó: ponte de acuerdo con el cliente para cobrarle.", en: "It was already delivered: work out payment with the customer." }
      : o.camino ? { es: "Va en camino: le pedimos otra tarjeta al cliente.", en: "It is on its way: we asked the customer for another card." }
      : { es: `No lo entregues todavía: le pedimos otra tarjeta al cliente. Si no la pone en ${min} min, tú decides.`, en: `Do not hand it over yet: we asked the customer for another card. If they do not add one in ${min} min, you decide.` };
    const negocio = await A.avisarNegocio(o.biz, "biz_ord_sin_cobro", { num: o.num, dice: { es: `la tarjeta no se dejó cobrar (${v.monto}). ${sigue.es}`, en: `the card could not be charged (${v.monto}). ${sigue.en}`, sin: o.st === "confirmed" && !o.camino ? NO_ENTREGUES : SIN_CONFIRMAR } }, { href: `/panel/${o.biz}/hoy?det=ped:${o.num}`, ref, unaVez: `biz_ord_sin_cobro:${opId}:${o.pi}` });
    if (cliente === false || !negocio) return false;
    await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`${DICHO}${opId}:${o.pi}`]);
    return true;
  } catch (e) { console.error(`[sin cobro] operación ${opId}: no se pudo avisar (el barrido lo reintenta): ${String((e as Error)?.message ?? e).slice(0, 200)}`); return false; }
}
/* El barrido (lib/barrido.ts): los de los últimos dos días a los que les falta un aviso. */
export async function barrerSinCobro(): Promise<number> {
  const L = (await qAcceso<{ op: string }>({ sistema: "cobros" },
    `select o.id::text as op from payments p join operations o on o.id = p.operation_id
      where p.status in ('held', 'released') and p.kind = 'full' and p.failure_code = any($1::text[]) and p.updated_at > now() - interval '2 days' and o.kind = 'order' and o.pay_mode = 'app' and o.status in ('confirmed', 'done')
        and not exists (select 1 from operation_encargos e where e.operation_id = o.id) and not exists (select 1 from notif_once n where n.key = $2 || o.id::text || ':' || p.stripe_payment_intent)
      order by p.updated_at, p.id limit 50`, [[...CAPTURA_TERMINAL], DICHO])).rows;
  let n = 0;
  for (const x of L) if (await decirSinCobro(x.op)) n++;
  await avisarPlazo();
  return n;
}

/* El plazo de la otra tarjeta: corre desde que el aviso le quedó al cliente (su llave en notif_once, que lleva a la persona; ahí mismo empieza de nuevo si la otra tampoco se deja). Pasado, el negocio decide:
   seguir esperando, cobrar en persona (otra-tarjeta › cobrarEnPersona) o cancelar sin que cuente en su tasa (motivo sin_pago). La tarjeta del cliente vale mientras el pedido siga en pie. */
const PLAZO_SQL = `(select n.at + make_interval(mins => ${cfgSql("pedido_otra_tarjeta_min")}) from notif_once n where n.key = 'ord_sin_cobro:' || o.id::text || ':' || p.stripe_payment_intent || ':' || o.user_id::text)`;
const MUERTO_SQL = `o.kind = 'order' and o.pay_mode = 'app' and o.status = 'confirmed' and coalesce(o.stage, '') <> 'on_the_way' and p.kind = 'full' and p.status in ('held', 'released') and p.failure_code = any($2::text[])
  and not exists (select 1 from operation_encargos e where e.operation_id = o.id)`;
/* ¿Ya decide el negocio? Con los candados de quien pregunta (otra-tarjeta, pedido-cancelar). */
export async function decideElNegocio(c: PoolClient, opId: string): Promise<boolean> {
  return !!(await c.query(`select 1 from operations o join payments p on p.operation_id = o.id where o.id = $1::bigint and ${MUERTO_SQL} and ${PLAZO_SQL} <= now()`, [opId, [...CAPTURA_TERMINAL]])).rowCount;
}
/* En persona se cobra lo que vio el cliente sin los cargos de la app (totalPagaSql), como un pedido en efectivo: el negocio no cobra lo de To'Latino. No se ofrece con DoorDash o un repartidor independiente (nadie del negocio recibe el dinero), con una app de fuera, ni con
   alcohol (se paga con tarjeta). */
export const EN_PERSONA_VALE_SQL = `(not coalesce(o.alcohol, false)
  and (o.mode <> 'delivery' or not exists (select 1 from drive_deliveries dd where dd.operation_id = o.id and dd.status not in ('cancelled', 'quote_rejected'))
    and not exists (select 1 from delivery_drivers dr where dr.id = o.driver_id and dr.kind <> 'fixed') and exists (select 1 from delivery_settings ds where ds.business_id = o.business_id and ds.who = 'team')))`;
/* Lo que lee el panel: hasta cuándo se espera (la hora de su ciudad), si ya decide y si puede cobrar en persona. null: su tarjeta está bien. */
export type SinCobroPed = { hasta: string | null; decide: boolean; persona: boolean; enPersona: number /* lo que se cobraría en persona: sin los cargos de la app */ };
export async function sinCobroDe(negocio: string, opId: string): Promise<SinCobroPed | null> {
  return (await qAcceso<SinCobroPed>({ negocio }, `select to_char(${PLAZO_SQL} at time zone (select z.timezone from cities z where z.id = o.city_id), 'HH24:MI') as hasta, coalesce(${PLAZO_SQL} <= now(), false) as decide, ${EN_PERSONA_VALE_SQL} as persona, o.total_cents - o.service_fee_cents - o.small_order_fee_cents - ${recogerQuitaSql("o")} as "enPersona"
      from operations o join payments p on p.operation_id = o.id where o.id = $1::bigint and ${MUERTO_SQL} and o.business_id = $3 limit 1`, [opId, [...CAPTURA_TERMINAL], negocio])).rows[0] ?? null;
}
/* Las del repartidor que siguen en el local con la tarjeta muerta: su pantalla le dice que espere, sin montos ni nada de la tarjeta. */
export const esperanPago = async (userId: string): Promise<Set<string>> => new Set((await qAcceso<{ n: string }>({ sistema: "cobros" }, `select o.number as n from operations o join payments p on p.operation_id = o.id join delivery_drivers d on d.id = o.driver_id
      where d.user_id = $1::uuid and d.status = 'active' and ${MUERTO_SQL}`, [userId, [...CAPTURA_TERMINAL]])).rows.map((x) => x.n));
/* Al pasar el plazo, un aviso al negocio: una vez por tarjeta. */
async function avisarPlazo(): Promise<void> {
  const L = (await qAcceso<{ op: string; num: string; biz: string; pi: string; persona: boolean }>({ sistema: "cobros" },
    `select o.id::text as op, o.number as num, o.business_id as biz, p.stripe_payment_intent as pi, ${EN_PERSONA_VALE_SQL} as persona from operations o join payments p on p.operation_id = o.id
      where p.updated_at > now() - $1::interval and ${MUERTO_SQL} and ${PLAZO_SQL} <= now() and not exists (select 1 from notif_once n where n.key = 'biz_sin_cobro_plazo_dicho:' || o.id::text || ':' || p.stripe_payment_intent)
      order by p.updated_at, p.id limit 50`, ["2 days", [...CAPTURA_TERMINAL]])).rows;
  const A = await import("./avisos"), decide = { es: "decide si sigues esperando, le cobras en persona o lo cancelas.", en: "decide whether to keep waiting, charge them in person or cancel it." }, sin = { es: "decide si sigues esperando o lo cancelas.", en: "decide whether to keep waiting or cancel it." };
  for (const x of L) { const d = x.persona ? decide : sin;
    const va = await A.avisarNegocio(x.biz, "biz_ord_sin_cobro", { num: x.num, dice: { es: `el cliente todavía no pone otra tarjeta: ${d.es}`, en: `the client has not added another card yet: ${d.en}`, sin: NO_ENTREGUES } }, { href: `/panel/${x.biz}/hoy?det=ped:${x.num}`, ref: ["order", x.num], unaVez: `biz_sin_cobro_plazo:${x.op}:${x.pi}` }).catch((e) => console.error(`[sin cobro] ${x.num}: el aviso del plazo no salió (el barrido lo repite): ${String((e as Error)?.message ?? e).slice(0, 200)}`));
    if (va) await db().query(`insert into notif_once (key) values ($1) on conflict do nothing`, [`biz_sin_cobro_plazo_dicho:${x.op}:${x.pi}`]); }
}

/* Las puertas por donde sale un pedido de comida pagado con tarjeta: el restaurante lo marca en camino o entregado, el repartidor lo recoge, se le pide a DoorDash. Con un «no» claro del
   banco no sale (null = puede); si solo no contesta, sí: el barrido lo cobra. Lo que ya va en camino se termina, y lo que un Dasher ya recogió es un hecho: solo se avisa. Se pregunta
   antes de tomar los candados. El mercado, cuando lo recoge un repartidor o DoorDash; lo que hace él mismo en su
   panel (mercado.ts › pasoMercado) y el apartado preguntan con retencionMuerta. Un encargo tiene las suyas (encargo-salida.ts).
   Prueba: pedido-cobro-dicho.cjs (O). */
type Quien = { op: string } | { negocio: string; numero: string } | { repartidor: string; numero: string };
export async function noSaleSinCobro(q: Quien): Promise<{ es: string; en: string } | null> {
  const rep = "repartidor" in q, quien = rep ? uuidONulo(q.repartidor) : null;
  if (rep && !quien) return null;
  const id = "op" in q ? q.op : rep
    ? (await qAcceso<{ id: string }>({ sistema: "cobros" }, `select o.id::text from operations o join delivery_drivers d on d.id = o.driver_id where o.number = $1 and d.user_id = $2::uuid and d.status = 'active'`, [q.numero, quien])).rows[0]?.id
    : (await qAcceso<{ id: string }>({ sistema: "cobros" }, `select o.id::text from operations o where o.number = $1 and o.business_id = $2`, [q.numero, q.negocio])).rows[0]?.id;
  if (!id) return null;
  // El mercado: lo marcaron «listo» con la retención viva y el banco la soltó después. Lo que ya va en camino se termina.
  const merc = !!(await qAcceso({ sistema: "cobros" }, `select 1 from operations where id = $1::bigint and kind = 'market_order' and status = 'confirmed' and pay_mode = 'app' and coalesce(stage, '') <> 'on_the_way' and coalesce(status_detail, '') <> 'camino'`, [id])).rowCount;
  const o = merc ? { id, suelto: false } : (await qAcceso<{ id: string; suelto: boolean }>({ sistema: "cobros" },
    `select o.id::text, p.status = 'released' as suelto from operations o join payments p on p.operation_id = o.id and p.kind = 'full'
      where o.id = $1::bigint and o.kind = 'order' and o.status = 'confirmed' and o.pay_mode = 'app' and coalesce(o.stage, '') <> 'on_the_way' and (p.status = 'held' or p.status = 'released' and p.failure_code = any($2::text[]))
        and not exists (select 1 from operation_encargos e where e.operation_id = o.id) order by p.id desc limit 1`, [id, [...CAPTURA_TERMINAL]])).rows[0];
  if (!o || !(o.suelto || (await retencionMuerta(o.id)).muerta)) return null;
  return rep ? { es: "Todavía no te lo puedes llevar: falta confirmar el pago. El negocio ya lo sabe y te dice si esperas.", en: "You cannot take it yet: the payment is not confirmed. The business already knows and will tell you whether to wait." }
    : { es: "El pago no está confirmado: no lo entregues ni lo envíes todavía. Ya le pedimos otra tarjeta al cliente; ábrelo para ver qué puedes hacer.", en: "The payment is not confirmed: do not hand it over or send it yet. We already asked the client for another card; open it to see what you can do." };
}
