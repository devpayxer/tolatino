import "server-only";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { db, tx } from "./db";
import { usd, pideConfirmar, type CambioPrecio } from "./dinero-comun";

/* Encargo «paga» (decisión BI, 9 dic; migración 0312) · Quién paga el viaje del repartidor independiente en un pedido de un negocio (comida o mercado).
   - La regla es por ciudad y versionada (delivery_payer_rules, solo inserción): «customer» lo paga el cliente (de fábrica: una ciudad sin regla),
     «business» lo paga el negocio entero, «split» el negocio cubre hasta un monto y el resto el cliente. La cambia el equipo con «Planes › aprobar»
     (como las tarifas) en una ciudad suya, con motivo y auditoría (nuevaReglaPaga; guardianes adminDineroConMotivo y pagaViajeCongelado).
   - El reparto lo calcula LA BASE al cotizar (delivery_quotes_paga, con paga_viaje_negocio) y se CONGELA dos veces: en la cotización (solo inserción) y en
     la operación (operation_trip_splits, copiado de la cotización). Una regla nueva no toca pedidos ya hechos. Nada de esto se calcula aquí ni en la
     pantalla: aquí solo se lee lo congelado.
   - Al repartidor se le paga lo mismo (driver_pay_cents de la cotización) y lo de To'Latino no cambia: solo cambia quién pone el cargo del viaje.
   - Lo que cubre el negocio va a SU libro (business_trip_ledger, solo inserción; el monto lo pone la base): «cover» cuando el pedido sigue, «return» si se
     cancela o nadie lo tomó. Cobros › la semana lo resta de lo que le llega el martes, como línea propia (viajesDeLaSemana). Al cliente se le cobra y se le
     devuelve SOLO su parte (customer_cents) por su camino de siempre (cobros.ts › devolverOperacion): devolverViaje dice cuánto. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const ID = /^\d{1,18}$/;

export type ModoPaga = "customer" | "business" | "split";
export const MODOS_PAGA: readonly ModoPaga[] = ["customer", "business", "split"];
/* El tope de lo que cubre el negocio (centavos enteros): el mismo que impone la base (delivery_payer_rules.cap_cents between 0 and 5000). */
export const TOPE_PAGA_CENTS = 5000;

export type ReglaPaga = { id: string | null; modo: ModoPaga; topeCents: number; cuando: string | null; quien: string | null; motivo: string | null };
const DE_FABRICA: ReglaPaga = { id: null, modo: "customer", topeCents: 0, cuando: null, quien: null, motivo: null };
const COLS_REGLA = `r.id::text, r.mode as modo, r.cap_cents as "topeCents",
  to_char(r.created_at at time zone coalesce(ci.timezone, 'America/New_York'), 'YYYY-MM-DD HH24:MI') as cuando,
  coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), ''), '—') as quien, r.reason as motivo`;

/* La regla vigente de una ciudad (la última); sin ninguna, la de fábrica (lo paga el cliente). */
export async function reglaPaga(ciudad: string): Promise<ReglaPaga> {
  const r = (await db().query<ReglaPaga>(
    `select ${COLS_REGLA} from delivery_payer_rules r join cities ci on ci.id = r.city_id left join users u on u.id = r.created_by where r.city_id = $1 order by r.id desc limit 1`, [ciudad])).rows[0];
  return r ?? DE_FABRICA;
}

/* Lo que lee Super Admin › Repartidores › Tarifas: la vigente y las últimas 10 con quién y por qué. Ver: «Planes › ver» y la ciudad del rol. */
export type VistaPaga = { vigente: ReglaPaga; historial: ReglaPaga[]; puedeCambiar: boolean };
export async function pagaParaEditar(s: Staff, ciudad: string): Promise<VistaPaga | null> {
  if (!s.puede("plan", "ver")) return null;
  if (s.cities.length && !s.cities.includes(ciudad)) return null;
  const c = (await db().query<{ abierta: boolean }>(`select status in ('on', 'beta') as abierta from cities where id = $1`, [ciudad])).rows[0];
  if (!c) return null;
  const h = (await db().query<ReglaPaga>(
    `select ${COLS_REGLA} from delivery_payer_rules r join cities ci on ci.id = r.city_id left join users u on u.id = r.created_by where r.city_id = $1 order by r.id desc limit 10`, [ciudad])).rows;
  return { vigente: h[0] ?? DE_FABRICA, historial: h, puedeCambiar: s.puede("plan", "aprobar") && c.abierta };
}

/* Cambiar quién paga en una ciudad: una regla NUEVA (nada se edita), con motivo (de 3 a 200 letras) y su AuditEntry. `vista` = la regla que la pantalla
   tenía a la vista (null = la de fábrica): si alguien la cambió en medio, no se pisa. Aplica a lo que se cotice desde ahora; lo ya cotizado y los pedidos
   ya hechos siguen como estaban (la base lo congela). */
export async function nuevaReglaPaga(s: Staff, ciudad: string, modo: ModoPaga, topeCents: number, motivo: string, vista: string | null, confirmado?: unknown): Promise<{ ok: true; id: string } | { ok: false; msg: Bi; confirma?: CambioPrecio[] }> {
  if (!s.puede("plan", "aprobar")) return no("No tienes permiso para cambiar quién paga el viaje.", "You don't have permission to change who pays for the trip.");
  if (s.cities.length && !s.cities.includes(ciudad)) return no("Esa ciudad no es tuya.", "That city isn't yours.");
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim();
  if (m.length < 3 || m.length > 200) return no("Escribe por qué cambia quién paga (de 3 a 200 letras).", "Write why who pays changes (3 to 200 characters).");
  if (!MODOS_PAGA.includes(modo)) return no("Elige quién paga el viaje.", "Choose who pays for the trip.");
  const tope = modo === "split" ? topeCents : 0;
  if (!Number.isInteger(tope) || tope < 0 || tope > TOPE_PAGA_CENTS)
    return no(`Lo que cubre el negocio va de ${usd(0)} a ${usd(TOPE_PAGA_CENTS)}, en centavos enteros.`, `What the business covers goes from ${usd(0)} to ${usd(TOPE_PAGA_CENTS)}, in whole cents.`);
  if (vista !== null && !ID.test(String(vista))) return no("Vuelve a abrir la pantalla.", "Open the screen again.");
  return tx(async (c) => {
    const ci = (await c.query<{ status: string }>(`select status from cities where id = $1`, [ciudad])).rows[0];
    if (!ci) return no("Esa ciudad no existe.", "That city doesn't exist.");
    if (ci.status !== "on" && ci.status !== "beta") return no("Esa ciudad todavía no está abierta: no se cambia.", "That city isn't open yet: it can't be changed.");
    await c.query(`select pg_advisory_xact_lock(hashtext('paga:' || $1))`, [ciudad]);
    const antes = (await c.query<{ id: string; modo: ModoPaga; tope: number }>(`select r.id::text, r.mode as modo, r.cap_cents as tope from delivery_payer_rules r where r.city_id = $1 order by r.id desc limit 1`, [ciudad])).rows[0] ?? null;
    if ((antes?.id ?? null) !== (vista ?? null)) return no("Alguien cambió quién paga mientras lo editabas. Vuelve a abrirlo para ver lo nuevo.", "Someone changed who pays while you were editing it. Open it again to see the new one.");
    if ((antes?.modo ?? "customer") === modo && (antes?.tope ?? 0) === tope) return no("Eso es lo que ya vale: no cambia nada.", "That is what already applies: nothing changes.");
    // Lo que cubre el negocio, ya guardado, que cambia diez veces o más se confirma (la pantalla manda `confirmado`, aunque sea null).
    const pide = confirmado === undefined || modo !== "split" || antes?.modo !== "split" ? null : pideConfirmar([{ campo: "tope", nombre: { es: "Cubre el negocio", en: "Business covers" }, antes: antes.tope, ahora: tope }], confirmado);
    if (pide) return { ok: false as const, msg: pide.mensaje, confirma: pide.confirma };
    const id = (await c.query<{ id: string }>(`insert into delivery_payer_rules (city_id, mode, cap_cents, created_by, reason) values ($1, $2, $3, $4::uuid, $5) returning id::text`, [ciudad, modo, tope, s.id, m])).rows[0]!.id;
    await auditar(c, { actor: s.id, action: "reparto.paga.nueva", targetKind: "delivery_payer_rule", targetId: id, city: ciudad,
      before: antes ? { regla: antes.id, modo: antes.modo, tope: antes.tope } : { modo: "customer", tope: 0 }, after: { regla: id, modo, tope }, reason: m });
    return { ok: true as const, id };
  });
}

/* ── Lo congelado ── */
export type RepartoViaje = { modo: ModoPaga; viajeCents: number; negocioCents: number; clienteCents: number };

/* El reparto que congeló una cotización (lo que el cliente ve antes de pagar): el cargo del viaje, lo del negocio y lo del cliente. Solo de un pedido. */
export async function repartoDeCotizacion(id: string): Promise<RepartoViaje | null> {
  if (!ID.test(String(id))) return null;
  const r = (await db().query<RepartoViaje>(
    `select q.payer_mode as modo, q.customer_fee_cents as "viajeCents", q.business_cents as "negocioCents", q.customer_fee_cents - q.business_cents as "clienteCents"
       from delivery_quotes q where q.id = $1::bigint and q.kind = 'pedido'`, [id])).rows[0];
  return r ?? null;
}

/* Congelar el reparto en el pedido (al crearlo, con la cotización que vio el cliente). La base copia todo de la cotización: aquí solo se dice cuál. La
   misma cotización para el mismo pedido es el mismo reparto (no hay dos). Lo llama la creación del pedido con independiente, en SU transacción: lo que no
   se puede LANZA (la transacción de quien llama se deshace entera) y viajeEnPalabras lo dice con palabras. */
export async function congelarViaje(c: PoolClient, operacion: string, cotizacion: string): Promise<RepartoViaje> {
  if (!ID.test(String(operacion)) || !ID.test(String(cotizacion))) throw new Error("viaje: falta el precio del viaje");
  const ya = (await c.query<{ q: string }>(`select s.quote_id::text as q from operation_trip_splits s where s.operation_id = $1::bigint`, [operacion])).rows[0];
  if (ya && ya.q !== String(cotizacion)) throw new Error("viaje: el pedido ya tiene su precio del viaje");
  if (!ya) await c.query(`insert into operation_trip_splits (operation_id, quote_id) values ($1::bigint, $2::bigint)`, [operacion, cotizacion]);
  const r = (await c.query<RepartoViaje & { q: string }>(
    `select s.quote_id::text as q, s.payer_mode as modo, s.trip_cents as "viajeCents", s.business_cents as "negocioCents", s.customer_cents as "clienteCents" from operation_trip_splits s where s.operation_id = $1::bigint`, [operacion])).rows[0]!;
  if (r.q !== String(cotizacion)) throw new Error("viaje: el pedido ya tiene su precio del viaje");
  return { modo: r.modo, viajeCents: r.viajeCents, negocioCents: r.negocioCents, clienteCents: r.clienteCents };
}
/* Lo que lanza congelarViaje (y la base), dicho con palabras para quien pide. */
export function viajeEnPalabras(e: unknown): Bi {
  const t = String((e as { message?: string })?.message ?? "");
  if (/viaje: la cotización venció/.test(t)) return { es: "El precio del viaje cambió. Vuelve a verlo antes de pedir.", en: "The trip price changed. Check it again before ordering." };
  if (/viaje: el pedido ya tiene/.test(t)) return { es: "Este pedido ya tiene su precio del viaje.", en: "This order already has its trip price." };
  if (/viaje: el pedido ya no está por aceptar/.test(t)) return { es: "Ese pedido ya no está por aceptar.", en: "That order is no longer waiting to be accepted." };
  return { es: "Ese precio del viaje no es de este pedido.", en: "That trip price isn't for this order." };
}

/* Lo que cada uno ve de un pedido: el negocio, ANTES de aceptarlo, cuánto le toca del viaje (negocioCents); el cliente, su cargo (clienteCents). Solo el
   negocio del pedido o quien lo pidió; los demás, null. Lo pintan el panel (Pedidos y Cobros) y el pedido del cliente. */
export async function viajeDelPedido(quien: { negocio: string } | { userId: string }, operacion: string): Promise<RepartoViaje | null> {
  if (!ID.test(String(operacion))) return null;
  const r = "negocio" in quien
    ? (await db().query<RepartoViaje>(
      `select s.payer_mode as modo, s.trip_cents as "viajeCents", s.business_cents as "negocioCents", s.customer_cents as "clienteCents"
         from operation_trip_splits s where s.operation_id = $1::bigint and s.business_id = $2`, [operacion, quien.negocio])).rows[0]
    : (await db().query<RepartoViaje>(
      `select s.payer_mode as modo, s.trip_cents as "viajeCents", s.business_cents as "negocioCents", s.customer_cents as "clienteCents"
         from operation_trip_splits s join operations o on o.id = s.operation_id where s.operation_id = $1::bigint and o.user_id = $2::uuid`, [operacion, quien.userId])).rows[0];
  return r ?? null;
}

/* El asiento del negocio: lo que cubre de ese pedido, una vez (la llave es el pedido). El monto lo pone la base (lo congelado). Sin reparto o sin nada que
   cubrir, no escribe nada (0). Lo llama el pedido cuando sigue adelante (el cobro al cliente capturado). */
export async function asentarViajeNegocio(operacion: string, c?: PoolClient): Promise<number> {
  if (!ID.test(String(operacion))) return 0;
  const q = c ?? db();
  const s = (await q.query<{ n: number }>(`select business_cents as n from operation_trip_splits where operation_id = $1::bigint`, [operacion])).rows[0];
  if (!s || s.n <= 0) return 0;
  await q.query(`insert into business_trip_ledger (operation_id, business_id, city_id, kind, amount_cents, idem_key) values ($1::bigint, '', '', 'cover', 1, $2) on conflict do nothing`,
    [operacion, `viaje:cover:${operacion}`]);
  return (await q.query<{ n: number }>(`select amount_cents as n from business_trip_ledger where operation_id = $1::bigint and kind = 'cover'`, [operacion])).rows[0]?.n ?? 0;
}

/* Cancelar (o «Nadie lo tomó»): a cada uno lo suyo por el mismo camino. Al negocio, lo que cubrió vuelve a su libro (un asiento «return», una vez; si no
   llegó a cubrir nada, nada). Al cliente, SOLO su parte: devuelve clienteCents para que quien cancela la devuelva por cobros.ts › devolverOperacion (el
   camino de siempre de lo que pagó). Repetirlo no devuelve dos veces. */
export async function devolverViaje(operacion: string, motivo: string, c?: PoolClient): Promise<{ negocioCents: number; clienteCents: number } | null> {
  if (!ID.test(String(operacion))) return null;
  const m = String(motivo ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  // 0313 · Primero el candado del reparto (for update) y DESPUÉS se mira si hubo «cover»: un «cover» que entra a la vez espera o ya se ve; nunca se lee
  // «sin cubrir» de un pedido que se está cubriendo. Sin la transacción de quien llama, una propia (el candado dura hasta el final de la devolución).
  const hacer = async (q: PoolClient) => {
    const s = (await q.query<{ cli: number }>(`select s.customer_cents as cli from operation_trip_splits s where s.operation_id = $1::bigint for update`, [operacion])).rows[0];
    if (!s) return null;
    const cubierto = (await q.query<{ n: number }>(`select count(*)::int as n from business_trip_ledger x where x.operation_id = $1::bigint and x.kind = 'cover'`, [operacion])).rows[0]!.n > 0;
    if (cubierto) await q.query(`insert into business_trip_ledger (operation_id, business_id, city_id, kind, amount_cents, idem_key, reason) values ($1::bigint, '', '', 'return', 1, $2, $3) on conflict do nothing`,
      [operacion, `viaje:return:${operacion}`, m.length >= 3 ? m : null]);
    const n = (await q.query<{ n: number }>(`select amount_cents as n from business_trip_ledger where operation_id = $1::bigint and kind = 'return'`, [operacion])).rows[0]?.n ?? 0;
    return { negocioCents: n, clienteCents: s.cli };
  };
  return c ? hacer(c) : tx(hacer);
}

/* La línea propia de Cobros: lo que el negocio cubrió de viajes esta semana (lunes a domingo, en la hora de su ciudad, la misma semana de Cobros), lo que
   se le devolvió y lo que se resta de lo que le llega el martes (neto; negativo = una devolución de un viaje de otra semana que se le SUMA). Sale del
   libro (nunca de un saldo guardado). */
export type ViajesSemana = { n: number; cubierto: number; devuelto: number; neto: number };
export async function viajesDeLaSemana(negocio: string): Promise<ViajesSemana> {
  const r = (await db().query<{ n: number; cubierto: number; devuelto: number }>(
    `with c as (select timezone as tz from cities where id = (select city_id from businesses where id = $1)),
          w as (select date_trunc('week', now() at time zone c.tz) as ini from c)
     select count(*) filter (where l.kind = 'cover')::int as n, coalesce(sum(l.amount_cents) filter (where l.kind = 'cover'), 0)::int as cubierto,
            coalesce(sum(l.amount_cents) filter (where l.kind = 'return'), 0)::int as devuelto
       from business_trip_ledger l, c, w where l.business_id = $1 and (not (select negocio_tuvo_otro_dueno($1)) or not operacion_de_dueno_anterior($1, l.operation_id)) and l.created_at at time zone c.tz >= w.ini`, [negocio])).rows[0];
  const x = r ?? { n: 0, cubierto: 0, devuelto: 0 };
  return { n: x.n, cubierto: x.cubierto, devuelto: x.devuelto, neto: x.cubierto - x.devuelto };
}
