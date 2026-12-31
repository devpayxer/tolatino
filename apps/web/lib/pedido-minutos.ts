import "server-only";
import type { PoolClient } from "pg";
import { cfgSql } from "./config";
import { db, txAuditada, type AlGuardar } from "./db";
import { verNumero, VIGENTE_SQL } from "./pedido-tarde-comun";
import { MENOS_MAX, MIN_ACEPTAR, TOQUES_MIN, type EnCuanto, type MasMin } from "./pedido-minutos-comun";

/* C-4a (K1, regla 1) · «Más minutos» en un pedido de Comida o Mercados ya aceptado, todavía no listo y antes de la hora prometida. Comparado con DoorDash Merchant (sumar minutos de cinco en
   cinco) y Uber Eats Manager (el cliente ve la hora nueva al momento). Lo decide el servidor:
   · +5, +10, +15 o +30 por toque y hasta 60 en total (Configuración). No vale para encargos, pedidos al por mayor ni nada ya listo.
   · Mueve la hora de estar listo (ready_at) y la de llegada (details.eta, y la franja del mercado). La PRIMERA promesa (promised_at) no se toca: la cuida la base.
   · El pedido se bloquea en su propia sentencia y se lee después: dos toques a la vez no pasan del tope y, si alguien canceló, gana lo que entró primero.
   · Un aviso por cambio, en la app y en el teléfono. A DoorDash no se le manda nada: no hay forma de cambiarle la hora a un viaje ya pedido. */
type Bi = { es: string; en: string };
export type ResMin = { ok: true; extra: number; hora: string } | { ok: false; msg: Bi };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const SIN_LISTO = `(o.kind = 'order' and coalesce(o.stage, 'preparing') in ('accepted', 'preparing') or o.kind = 'market_order' and coalesce(o.status_detail, 'preparando') in ('preparando', 'pesado'))`;
const NO_ENCARGO = `not exists (select 1 from operation_encargos e where e.operation_id = o.id and (e.clase = 'encargo' or e.prep_from > now()))`; // F-1 · un pedido para otro día, ya en preparación, pide minutos como cualquiera
/* Lo último que se le prometió (pedido-tarde-comun › VIGENTE_SQL): el mismo reloj que abre «Proponer otra hora», para que nunca salgan los dos botones. */
const PROMETE = VIGENTE_SQL;
/* Solo ANTES de la hora prometida vigente: pasada esa hora ya no se suman minutos (se propone otra hora). La misma en el servidor y en lo que enseña el panel. */
const A_TIEMPO = `coalesce(${PROMETE} > clock_timestamp(), false)`;
/* Lo que se adelantó al aceptar (listo_antes, abajo) se le quita solo a la hora que se DICE; las reglas de tardanza siguen contando desde la promesa. */
const ANTES = `coalesce(entero_o_nulo(o.details->>'listo_antes'), 0)::int`;
const DICHA = `(${PROMETE} - make_interval(mins => ${ANTES}))`;
const HORA = `to_char(${DICHA} at time zone c.timezone, 'FMHH12:MI AM')`;
/* Lo que hay que correr la hora DICHA para que el cliente tenga esos minutos: si la dicha ya pasó y la promesa todavía no (se prometió menos al aceptar), cuentan desde AHORA; nunca se le avisa una hora que
   ya pasó. Se compara con la dicha y no con ready_at: en una entrega, ready_at es la salida y puede haber pasado. Lo que se corre gasta primero lo adelantado (listo_antes); solo lo que sobra es de más. */
const PASADA = `greatest(0, ceil(extract(epoch from clock_timestamp() - ${DICHA}) / 60))::int`;
/* 31 dic · Cuántos minutos pidió el negocio DESPUÉS de aceptar: lo escogido al aceptar no es «pidió más». Un pedido aceptado sin escoger los lleva en extra_min, como siempre (la misma cuenta en pedir.ts › masMin). */
const PIDIO_SQL = "coalesce(entero_o_nulo(o.details->>'pidio_min')::int, o.extra_min::int)";
/* Cuántos minutos se pueden pedir todavía. */
const QUEDA = `(greatest(0, least(60, ${cfgSql("pedido_extra_max_min")}) - o.extra_min) + ${ANTES} - ${PASADA})`;

/* 31 dic (Panel nuevo; plan: docs/diseno/plan/panel-minutos-al-aceptar.md) · «¿En cuánto está listo?» al aceptar. Solo un pedido de Comida sin fecha ni hora pedida y sin petición de alergia por
   contestar: los demás ya tienen su hora. Corre dentro de cambiarPaso, con el pedido ya bloqueado y justo antes de aceptarlo (un rechazo que se agregue después de esto dejaría la hora cambiada sin aceptar: van antes).
   · La diferencia con la hora que ya se calculó es UNA, en minutos enteros y hacia arriba, y se suma a la hora de estar listo y a la de llegada.
   · Si es más tiempo, cuenta como minutos de más (extra_min), con el mismo tope que «Más minutos». Si es menos, extra_min se queda en 0 y se anota aparte: la primera promesa no cambia y nada de lo que
     se cuenta desde ella (ir tarde, cancelarse sola) llega antes por haber prometido menos. */
const ELIGE = `(o.kind = 'order' and not o.mayoreo and o.status = 'pending' and o.scheduled_at is null and o.ready_at is not null and o.promised_at is not null and alergia_espera(o.id) is null and not exists (select 1 from operation_encargos e where e.operation_id = o.id))`;
const TOPE = `least(60, ${cfgSql("pedido_extra_max_min")})`;
export async function listoEn(c: PoolClient, opId: string, min: number): Promise<{ es: string; en: string } | null> {
  if (!(MIN_ACEPTAR as readonly number[]).includes(min)) return { es: "Escoge 15, 25 o 40 minutos.", en: "Pick 15, 25 or 40 minutes." };
  const o = (await c.query<{ puede: boolean; d: number; tope: number }>(
    `select ${ELIGE} as puede, ceil(extract(epoch from clock_timestamp() + make_interval(mins => $2::int) - o.ready_at) / 60)::int as d, ${TOPE} as tope from operations o where o.id = $1::bigint`, [opId, min])).rows[0];
  if (!o?.puede) return { es: "Este pedido ya tiene su hora: acéptalo sin escoger los minutos.", en: "This order already has its time: accept it without picking the minutes." };
  if (o.d < -MENOS_MAX) return { es: `Son más de ${MENOS_MAX} minutos menos de lo que calcula tu cocina. Escoge más.`, en: `That is over ${MENOS_MAX} minutes less than your kitchen’s estimate. Pick more.` };
  if (o.d > o.tope) return { es: `Son más de ${o.tope} minutos de lo que se le dijo al cliente. Escoge menos.`, en: `That is over ${o.tope} minutes more than the client was told. Pick less.` };
  await c.query(
    `update operations o set ready_at = o.ready_at + make_interval(mins => $2::int), extra_min = greatest(0, $2::int), updated_at = now(),
            details = o.details || jsonb_build_object('pidio_min', 0) || case when $2::int < 0 then jsonb_build_object('listo_antes', -$2::int) else '{}'::jsonb end
              || case when jsonb_typeof(o.details->'eta'->'d1') = 'number' and jsonb_typeof(o.details->'eta'->'d2') = 'number'
                      then jsonb_build_object('eta', (o.details->'eta') || jsonb_build_object('d1', (((o.details->'eta'->>'d1')::int + $2::int) % 1440 + 1440) % 1440, 'd2', (((o.details->'eta'->>'d2')::int + $2::int) % 1440 + 1440) % 1440)) else '{}'::jsonb end
      where o.id = $1::bigint`, [opId, o.d]);
  return null;
}
/* Lo que el panel enseña (null: este pedido no los escoge). Solo los que caben en el tope, para no ofrecer uno que el servidor va a rechazar. */
export async function enCuantoDe(negocio: string, opId: string): Promise<EnCuanto | null> {
  const o = (await db().query<{ falta: number; tope: number }>(
    `select ceil(extract(epoch from o.ready_at - now()) / 60)::int as falta, ${TOPE} as tope from operations o where o.id = $1::bigint and o.business_id = $2 and ${ELIGE}`, [opId, negocio])).rows[0];
  const min = o ? MIN_ACEPTAR.filter((m) => m - o.falta < o.tope && m - o.falta >= -MENOS_MAX) : [];
  return o && min.length ? { falta: o.falta, min } : null;
}

export async function pedirMinutos(x: { negocio: string; numero: string; min: number; actorId: string }, alGuardar?: AlGuardar): Promise<ResMin> {
  if (!/^(?:M-)?\d{1,12}$/.test(x.numero)) return no("Ese pedido no existe.", "That order does not exist.");
  if (!(TOQUES_MIN as readonly number[]).includes(x.min)) return no("Elige 5, 10, 15 o 30 minutos.", "Pick 5, 10, 15 or 30 minutes.");
  const r = await txAuditada(alGuardar, async (c: PoolClient) => {
    // El candado, en su propia sentencia; el estado se lee después, ya con lo que dejó quien lo tenía.
    const k = (await c.query<{ id: string }>(`select o.id::text from operations o where o.business_id = $1 and o.number = $2 and o.kind in ('order', 'market_order') and not o.mayoreo for update`, [x.negocio, x.numero])).rows[0];
    if (!k) return no("Ese pedido no existe.", "That order does not exist.");
    const o = (await c.query<{ status: string; puede: boolean; hoy: boolean; extra: number; tope: number; antes: number; pasada: number; aTiempo: boolean }>(
      `select o.status, ${SIN_LISTO} as puede, ${NO_ENCARGO} as hoy, ${PIDIO_SQL} as extra, ${PIDIO_SQL} + ${QUEDA} as tope, ${ANTES} as antes, ${PASADA} as pasada,
              ${A_TIEMPO} as "aTiempo" from operations o where o.id = $1::bigint`, [k.id])).rows[0]!;
    if (!o.hoy) return no("Es un encargo con fecha: no se le suman minutos.", "This is a special order with a date: minutes can’t be added.");
    if (o.status === "pending") return no("Primero acepta el pedido.", "Accept the order first.");
    if (o.status !== "confirmed") return no("Este pedido ya no está activo.", "This order is no longer active.");
    if (!o.puede) return no("Este pedido ya está listo: no se le suman minutos.", "This order is already ready: minutes can’t be added.");
    if (!o.aTiempo) return no(x.numero.startsWith("M-") ? "Ya pasó la hora que le prometiste: no se le suman minutos. Llama al cliente." : "Ya pasó la hora que le prometiste: no se le suman minutos. Propón otra hora o llama al cliente.",
      x.numero.startsWith("M-") ? "The time you promised has already passed: minutes can’t be added. Call the client." : "The time you promised has already passed: minutes can’t be added. Suggest another time or call the client.");
    if (o.extra + x.min > o.tope) return o.tope - o.extra >= TOQUES_MIN[0] ? no(`Solo puedes pedir ${o.tope - o.extra} minutos más en este pedido.`, `You can only ask for ${o.tope - o.extra} more minutes on this order.`)
      : o.extra ? no(`Ya pediste ${o.extra} minutos más, el máximo. Llama al cliente.`, `You already asked for ${o.extra} more minutes, the most allowed. Call the client.`)
      : no("A este pedido no le caben más minutos. Llama al cliente.", "This order can’t take more minutes. Call the client.");
    const corre = x.min + o.pasada, gasta = Math.min(o.antes, corre);
    const d = (await c.query<{ extra: number; hora: string }>(
      `update operations o set extra_min = o.extra_min + $2::int, ready_at = o.ready_at + make_interval(mins => $3::int), updated_at = now(),
              details = o.details || case when jsonb_typeof(o.details->'eta'->'d2') = 'number'
                                          then jsonb_build_object('eta', (o.details->'eta') || jsonb_build_object('d1', (o.details->'eta'->>'d1')::int + $3::int, 'd2', (o.details->'eta'->>'d2')::int + $3::int)) else '{}'::jsonb end
                || case when o.details ? 'pidio_min' then jsonb_build_object('pidio_min', ${PIDIO_SQL} + $5::int, 'listo_antes', ${ANTES} - $4::int) else '{}'::jsonb end
                || case when o.details->>'window_end' ~ '^\\d{2}:\\d{2}$' and o.scheduled_at is not null
                        then jsonb_build_object('window_end', to_char((o.scheduled_at + make_interval(mins => 60 + o.extra_min + $2::int)) at time zone c.timezone, 'HH24:MI')) else '{}'::jsonb end
         from cities c where c.id = o.city_id and o.id = $1::bigint returning ${PIDIO_SQL} as extra, ${HORA} as hora`, [k.id, corre - gasta, corre, gasta, x.min])).rows[0]!;
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'more_time', 'member', $2, $3::jsonb)`,
      [k.id, x.actorId, JSON.stringify({ es: `Pidió ${x.min} minutos más · ahora ${d.hora}`, en: `Asked for ${x.min} more minutes · now ${d.hora}` })]);
    return { ok: true as const, extra: d.extra, hora: d.hora };
  });
  if (r.ok) await avisarMinutos(x.numero, x.min, r.hora).catch(() => undefined);
  return r;
}

async function avisarMinutos(numero: string, min: number, h: string) {
  const o = (await db().query<{ uid: string; negocio: string; merc: boolean; entrega: boolean }>(
    `select o.user_id::text as uid, b.name as negocio, o.kind = 'market_order' as merc, o.mode = 'delivery' as entrega from operations o join businesses b on b.id = o.business_id where o.number = $1 and o.kind in ('order', 'market_order')`, [numero])).rows[0];
  if (!o) return;
  const hora = o.entrega ? { es: `Llega antes de las ${h}.`, en: `It arrives before ${h}.` } : { es: `Estará listo a las ${h}.`, en: `It will be ready at ${h}.` };
  await (await import("./avisos")).avisar(o.uid, "ord_mas_min", { negocio: o.negocio, num: verNumero(numero), min, hora }, { href: o.merc ? `/mercado/${numero}` : `/pedido/${numero}`, ref: ["order", numero] });
}

/* Lo que el panel enseña para pedir minutos (null = a este pedido no se le pueden pedir). */
export async function masMinDe(negocio: string, opId: string): Promise<MasMin | null> {
  return (await db().query<MasMin>(
    `select ${PIDIO_SQL} as extra, ${PIDIO_SQL} + ${QUEDA} as tope, ${HORA} as hora, o.mode = 'delivery' as entrega,
            (select case when d.status in ('requesting', 'quote') then 'pidiendo' else 'pedido' end from drive_deliveries d
              where d.operation_id = o.id and d.status not in ('delivered', 'returned', 'cancelled', 'quote_rejected') order by d.id desc limit 1) as drive
       from operations o join cities c on c.id = o.city_id
      where o.id = $1::bigint and o.business_id = $2 and o.kind in ('order', 'market_order') and not o.mayoreo and o.status = 'confirmed' and ${SIN_LISTO} and ${NO_ENCARGO} and ${A_TIEMPO}`, [opId, negocio])).rows[0] ?? null;
}
