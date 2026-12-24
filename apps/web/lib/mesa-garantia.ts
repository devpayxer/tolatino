import "server-only";
import type { PoolClient } from "pg";
import type { Staff } from "./admin";
import type { AlGuardar } from "./db";
import type { Intencion } from "./cobro-fuera";
import type { Limite } from "./plazo-txt";
import { hayAcceso, ponerAcceso, qAcceso } from "./acceso-db";
import { usd as money } from "./dinero-comun";
import { db, tx, txAuditada } from "./db";
import { esSuNegocio, esSuPersona } from "./su-persona";
import { LIMITE_SQL } from "./plazo-negocio";

/* C-11a (24 dic, 1281; docs/diseno/plan/c11a-fila-y-garantia.md §2) · La tarjeta en garantía de una mesa. Comparado con OpenTable (el restaurante pone el monto y desde cuántas personas; al
   reservar no se cobra) y Resy (cargo por cancelar tarde, y el restaurante lo puede perdonar). Lo nuestro: hasta $25 por persona, 48 horas para contestar antes de cobrar y «Sí fuimos» frena
   el cobro.
   - Quién decide si se debe: la BASE, en la misma transacción que cambia la reservación (mesa_garantia_sigue, 1281). Aquí nadie calcula si toca: se lee su estado.
   - El cobro es uno por reservación, por la vía de todos los cobros fuera de sesión (lib/cobro-fuera.ts, kind «mesa»): la intención se anota con su llave en la transacción que lo decide, y la
     termina quien la empezó o el barrido, con la misma llave. Un «no» del banco (también el que pide verificar) es un «no»: no se intenta otra vez.
   - Cada aviso se debe desde el cambio de estado (notice_owed) y sale una vez, por aquí o por el barrido. Sin el aviso del cargo no se cobra: las 48 horas corren desde que salió. */
type Bi = { es: string; en: string };
type Msg = Bi;
type Q = { query: PoolClient["query"] } | ReturnType<typeof db>;
export type ResG = { ok: true } | { ok: false; msg: Msg };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const YA = () => no("Eso ya cambió. Actualiza la pantalla.", "That already changed. Refresh the screen.");
export const GARANTIA_TOPE = 2500;
export const RESPONDE_H = 48;
/* Lo que quedó a medias se suelta a favor del cliente: una mesa que nadie marcó, un cargo que no se pudo cobrar y una respuesta que el equipo no decidió. */
export const SUELTA = { sinMarcarH: 48, sinCobrarDias: 7, sinDecidirDias: 7, avisaEquipoDias: 5 } as const; // avisaEquipoDias: sin decidir, el equipo recibe la alerta antes de que se suelte sola

/* ── Antes de reservar ── */
export type AjustesGarantia = { on: boolean; monto: number; desde: number };
export type PideGarantia = { porPersona: number; monto: number; cxH: number };
/* La ÚNICA función que dice si esta mesa pide tarjeta y por cuánto. Encendida por To'Latino en su ciudad, activada por el restaurante, para ese tamaño de grupo y con su cuenta de cobro lista. */
export async function pideGarantia(c: Q, negocio: string, g: AjustesGarantia, cxH: number, personas: number): Promise<PideGarantia | null> {
  const o = await ofreceGarantia(c, negocio, g);
  return o && personas >= o.desde ? { porPersona: o.porPersona, monto: o.porPersona * personas, cxH } : null;
}
/* Lo mismo sin saber todavía cuántos son: desde qué grupo y cuánto por persona (la pestaña de Reservaciones lo dice antes de elegir). */
export async function ofreceGarantia(c: Q, negocio: string, g: AjustesGarantia): Promise<{ porPersona: number; desde: number } | null> {
  if (!g.on || !(await garantiaEncendida(c, negocio))) return null;
  const { tarjetaDe } = await import("./cobros");
  return (await tarjetaDe(negocio)).on ? { porPersona: Math.max(100, Math.min(GARANTIA_TOPE, Math.round(g.monto))), desde: g.desde } : null;
}
export async function garantiaEncendida(c: Q, negocio: string): Promise<boolean> {
  return (await c.query<{ on: boolean }>(`select flag_en_ciudad('mesa_garantia', city_id) as on from businesses where id = $1`, [negocio])).rows[0]?.on === true;
}
export type AceptaGarantia = { pm?: string; visto?: number; cxH?: number };
/* Dentro de la transacción que guarda la reservación. El cliente manda su tarjeta, el monto y el plazo que LEYÓ: si ya no son esos, no se guarda nada y lo vuelve a leer. No se cobra ni se retiene. */
export async function tarjetaParaGarantia(c: PoolClient, userId: string, p: PideGarantia, a: AceptaGarantia | undefined): Promise<{ ok: true; pm: string } | { ok: false; msg: Msg; garantia: true }> {
  const falta = (es: string, en: string) => ({ ...no(es, en), garantia: true as const });
  if (!a || a.visto !== p.monto || a.cxH !== p.cxH) return falta(`Para esta mesa el restaurante pide tu tarjeta en garantía: ${money(p.monto)}. Léelo y vuelve a enviar.`, `For this table the restaurant asks for your card as a guarantee: ${money(p.monto)}. Read it and send again.`);
  if (typeof a.pm !== "string" || !/^pm_[A-Za-z0-9_]{3,200}$/.test(a.pm)) return falta("Elige la tarjeta que dejas en garantía.", "Choose the card you leave as a guarantee.");
  if (!(await hayAcceso(c))) await ponerAcceso(c, { usuario: userId });
  const t = (await c.query(`select 1 from payment_methods where user_id = $1::uuid and stripe_pm_id = $2 and status = 'active'`, [userId, a.pm])).rowCount;
  if (!t) return falta("Esa tarjeta ya no está guardada. Elige otra.", "That card is no longer saved. Choose another.");
  return { ok: true, pm: a.pm };
}
export async function guardarGarantia(c: PoolClient, op: string, p: PideGarantia, t: { pm: string }): Promise<void> {
  const terms = terminos(p);
  await c.query(
    `insert into reservation_guarantees (operation_id, city_id, business_id, user_id, per_person_cents, party_size, amount_cents, cancel_free_h, free_until, pm, terms)
     select o.id, o.city_id, o.business_id, o.user_id, $2::int, o.party_size, $2::int * o.party_size, $3::int, greatest(o.scheduled_at - make_interval(hours => $3::int), now() + interval '30 minutes'), $4, $5::jsonb
       from operations o where o.id = $1::bigint`, [op, p.porPersona, p.cxH, t.pm, JSON.stringify(terms)]);
  await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'guarantee', 'system', $2::jsonb)`, [op, JSON.stringify({ es: `Tarjeta en garantía: ${money(p.monto)}. No se cobró nada`, en: `Card as a guarantee: ${money(p.monto)}. Nothing was charged` })]);
}
/* Lo que el cliente lee y acepta; se guarda tal cual con su reservación. */
export const terminos = (p: PideGarantia): Bi => ({
  es: `Hoy no se cobra nada. Si no llegas, o cancelas cuando faltan menos de ${p.cxH} ${p.cxH === 1 ? "hora" : "horas"}, el restaurante puede cobrarte ${money(p.monto)} (${money(p.porPersona)} por persona). Antes te avisamos y tienes ${RESPONDE_H} horas para contestar.`,
  en: `Nothing is charged today. If you do not show up, or cancel with less than ${p.cxH} ${p.cxH === 1 ? "hour" : "hours"} left, the restaurant can charge you ${money(p.monto)} (${money(p.porPersona)} per person). We tell you first and you have ${RESPONDE_H} hours to reply.` });

/* ── Lo que ven el cliente, el restaurante y el equipo ── */
export type EstadoG = "active" | "due" | "disputed" | "charging" | "charged" | "failed" | "owed_back" | "refunded" | "released";
export type VistaGarantia = { st: EstadoG; causa: "noshow" | "late" | null; razon: string | null; monto: number; porPersona: number; devuelto: number; tarjeta: string; gratisHasta: Limite; gratis: boolean; cobraDesde: Limite | null };
/* El restaurante lee el estado y el monto; la tarjeta (marca y últimos 4) y por qué quedó así, solo su dueño. `devuelto`: lo que el equipo ya devolvió de lo cobrado. */
export async function vistaGarantia(opId: string, deQuien: "cliente" | "negocio"): Promise<VistaGarantia | null> {
  const g = (await qAcceso<{ st: EstadoG; causa: "noshow" | "late" | null; razon: string | null; monto: number; pp: number; dev: number; marca: string | null; l4: string | null; hasta: Limite; gratis: boolean; desde: Limite | null }>({ sistema: "mesa-garantia" },
    `select g.status as st, g.cause as causa, g.reason as razon, g.amount_cents as monto, g.per_person_cents as pp, coalesce((select p.refunded_cents from payments p where p.id = g.payment_id), 0)::int as dev, t.marca, t.l4, ${LIMITE_SQL("g.free_until", "c.timezone")} as hasta,
            now() <= g.free_until as gratis, case when g.due_at is not null then ${LIMITE_SQL("g.due_at", "c.timezone")} end as desde
       from reservation_guarantees g join operations o on o.id = g.operation_id join cities c on c.id = o.city_id left join tarjeta_resumen(g.pm) t on true where g.operation_id = $1::bigint`, [opId])).rows[0];
  if (!g) return null;
  return { st: g.st, causa: g.causa, razon: deQuien === "cliente" ? g.razon : null, monto: g.monto, porPersona: g.pp, devuelto: g.dev, tarjeta: deQuien === "cliente" ? (g.l4 ? `${MARCA[g.marca ?? ""] ?? g.marca} ·· ${g.l4}` : "···") : "", gratisHasta: g.hasta, gratis: g.gratis, cobraDesde: g.desde };
}
const MARCA: Record<string, string> = { visa: "Visa", mc: "Mastercard", mastercard: "Mastercard", amex: "Amex", disc: "Discover", discover: "Discover" };
/* ¿Cancelar AHORA deja un cargo? El monto, o null. Lo lee la pantalla antes de cancelar y lo exige rsvCliente dentro de su transacción (la misma regla que aplica la base). */
export async function cargoSiCancela(c: Q, opId: string): Promise<number | null> {
  return (await c.query<{ m: number }>(
    `select g.amount_cents as m from reservation_guarantees g join operations o on o.id = g.operation_id where g.operation_id = $1::bigint and g.status = 'active' and o.status = 'confirmed' and o.status_detail is null
        and now() > g.free_until and flag_en_ciudad('mesa_garantia', o.city_id) and not exists (select 1 from change_proposals p where p.operation_id = o.id and p.side = 'business' and p.status = 'open')`, [opId])).rows[0]?.m ?? null;
}
/* ¿Esta tarjeta guarda alguna mesa? (No se quita de la cuenta mientras tanto.) */
export async function tarjetaEnGarantia(userId: string, pm: string): Promise<string | null> {
  return (await db().query<{ n: string }>(`select b.name as n from reservation_guarantees g join businesses b on b.id = g.business_id where cuenta_que_queda(g.user_id) = cuenta_que_queda($1::uuid) and g.pm = $2 and g.status in ('active', 'due', 'disputed', 'charging') limit 1`, [userId, pm])).rows[0]?.n ?? null;
}

/* ── El cliente no está de acuerdo ── Dentro de la transacción que ya tiene su reservación (rsvCliente). Frena el cobro: lo decide el equipo. */
export async function disputarGarantia(c: PoolClient, op: string): Promise<boolean> {
  return !!(await c.query(`update reservation_guarantees set status = 'disputed', reason = 'contesto' where operation_id = $1::bigint and status = 'due'`, [op])).rowCount;
}
/* ── El restaurante la perdona ── Devolver lo cobrado pide la parte de Cobros (deCobros), como en todo el panel. Antes de cobrarse queda sin cargo; en camino, si sale se devuelve; cobrada, se devuelve entera. */
export async function perdonarGarantia(negocio: string, numero: string, actorId: string, deCobros: boolean, alGuardar?: AlGuardar): Promise<ResG> {
  const r = await txAuditada(alGuardar, async (c): Promise<ResG & { op?: string }> => {
    const g = await tomar(c, "negocio", [negocio, numero]);
    if (!g) return YA();
    if (!deCobros && g.st === "charged") return SOLO_COBROS;
    const u = g.st === "due" || g.st === "disputed" ? await c.query(`update reservation_guarantees set status = 'released', reason = 'perdonada', decided_by = $2::uuid where operation_id = $1::bigint and status in ('due', 'disputed')`, [g.op, actorId])
      : g.st === "charging" ? await c.query(`update reservation_guarantees set forgiven_at = now(), reason = 'perdonada', decided_by = $2::uuid where operation_id = $1::bigint and status = 'charging' and forgiven_at is null`, [g.op, actorId])
        : g.st === "charged" ? await c.query(`update reservation_guarantees set status = 'owed_back', reason = 'perdonada', decided_by = $2::uuid where operation_id = $1::bigint and status = 'charged'`, [g.op, actorId]) : null;
    if (!u?.rowCount) return YA();
    await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'guarantee', 'member', $2, $3::jsonb)`, [g.op, actorId, JSON.stringify({ es: `El restaurante quitó el cargo de ${money(g.monto)}`, en: `The restaurant removed the ${money(g.monto)} charge` })]);
    return { ok: true, op: g.op };
  });
  if (r.ok && r.op) await seguir(r.op);
  return r.ok ? { ok: true } : r;
}
export const SOLO_COBROS = no("Solo quien maneja Cobros puede devolver dinero.", "Only someone who manages Payouts can refund money.");
export const garantiaCobrada = async (negocio: string, numero: string) => !!(await db().query(`select 1 from reservation_guarantees g join operations o on o.id = g.operation_id where g.business_id = $1 and o.number = $2 and g.status = 'charged'`, [negocio, numero])).rowCount;
/* La garantía con su reservación tomada: primero la reservación y después la garantía, el mismo orden que la base (mesa_garantia_sigue). */
const DE_QUIEN = {
  negocio: `select o.id::text as op from operations o where o.business_id = $1 and o.number = $2 and o.kind = 'table' for update`,
  equipo: `select o.id::text as op from operations o where o.number = $1 and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[])) and o.kind = 'table' for update`,
  sistema: `select o.id::text as op from operations o where o.id = $1::bigint and o.kind = 'table' for update` };
async function tomar(c: PoolClient, de: keyof typeof DE_QUIEN, v: unknown[]) {
  const o = (await c.query<{ op: string }>(DE_QUIEN[de], v)).rows[0];
  if (!o) return null;
  return (await c.query<{ op: string; st: EstadoG; monto: number; perdonada: boolean; toca: boolean; pago: string | null; negocio: string; uid: string; ciudad: string | null; pm: string }>(
    `select g.operation_id::text as op, g.status as st, g.amount_cents as monto, g.forgiven_at is not null as perdonada, (g.status = 'due' and g.due_at <= now() and g.notice_owed is null) as toca, g.payment_id::text as pago, g.business_id as negocio,
            g.user_id::text as uid, g.city_id as ciudad, g.pm from reservation_guarantees g where g.operation_id = $1::bigint for update`, [o.op])).rows[0] ?? null;
}

/* ── El equipo decide (Super Admin › Transacciones) ── En las ciudades de su rol, con su motivo en la auditoría. */
export type GarantiaPorDecidir = { num: string; negocio: string; cliente: string; monto: number; causa: "noshow" | "late"; cuando: string; mesa: string; tz: string; nota: string | null; suya: boolean; suNeg: boolean };
export async function garantiasPorDecidir(s: Staff): Promise<GarantiaPorDecidir[]> {
  return (await db().query<GarantiaPorDecidir>(
    `select o.number as num, b.name as negocio, coalesce(nullif(u.first_name, ''), 'Cliente') /* pantalla */ as cliente, g.amount_cents as monto, g.cause as causa, to_char(g.status_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as cuando,
            to_char(o.scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as mesa, zona_ciudad(o.city_id) as tz, o.details->>'garantiaNota' as nota, (cuenta_que_queda($2::uuid) = cuenta_que_queda(g.user_id)) as suya, es_su_negocio($2::uuid, array[g.business_id]) as "suNeg"
       from reservation_guarantees g join operations o on o.id = g.operation_id join businesses b on b.id = g.business_id join users u on u.id = g.user_id
      where g.status = 'disputed' and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[])) order by g.status_at, g.operation_id limit 30`, [s.cities, s.id])).rows;
}
/* Cuántas esperan en las ciudades del rol (Colas › «Garantías de mesa»); null: el rol no ve Transacciones, que es donde se deciden. */
export async function garantiasPorDecidirN(s: Staff): Promise<number | null> {
  if (!s.puede("tx", "ver")) return null;
  return (await db().query<{ n: number }>(`select count(*)::int as n from reservation_guarantees g join operations o on o.id = g.operation_id where g.status = 'disputed' and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[]))`, [s.cities])).rows[0]!.n;
}
export async function decidirGarantia(s: Staff, numero: string, que: "cobrar" | "soltar", alGuardar: AlGuardar<{ op: string; ciudad: string | null }>): Promise<{ ok: true; st: EstadoG } | { ok: false; msg: Msg }> {
  if (!/^R-\d{1,10}$/.test(numero)) return YA();
  const de = { op: "", ciudad: null as string | null };
  const r = await txAuditada((c) => alGuardar(c, de), async (c): Promise<ResG> => {
    const g = await tomar(c, "equipo", [numero, s.cities]);
    if (!g || g.st !== "disputed") return YA();
    Object.assign(de, { op: g.op, ciudad: g.ciudad });
    if (await esSuPersona(c, s.id, g.uid)) return no("No decides sobre una reservación tuya.", "You do not decide on your own reservation.");
    if (await esSuNegocio(c, s.id, g.negocio)) return no("No decides sobre un negocio tuyo.", "You do not decide on a business of yours.");
    const u = que === "cobrar" ? await c.query(`update reservation_guarantees set status = 'due', reason = 'equipo_cobra', due_at = now(), decided_by = $2::uuid where operation_id = $1::bigint and status = 'disputed'`, [g.op, s.id])
      : await c.query(`update reservation_guarantees set status = 'released', reason = 'equipo_suelta', decided_by = $2::uuid where operation_id = $1::bigint and status = 'disputed'`, [g.op, s.id]);
    if (!u.rowCount) return YA();
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'guarantee', 'system', $2::jsonb)`, [g.op, JSON.stringify(que === "cobrar" ? { es: "To’Latino miró el caso: el cargo sigue", en: "To’Latino reviewed the case: the charge stands" }
      : { es: "To’Latino miró el caso: sin cargo", en: "To’Latino reviewed the case: no charge" })]);
    return { ok: true };
  });
  if (!r.ok) return r;
  await seguir(de.op);
  return { ok: true, st: (await db().query<{ st: EstadoG }>(`select status as st from reservation_guarantees where operation_id = $1::bigint`, [de.op])).rows[0]!.st };
}

/* ── El cobro ── */
/* Paso 1: con la reservación y la garantía tomadas, se decide y se anota la intención en la MISMA transacción. Si una de las partes ya no está, si To'Latino apagó la garantía o si el restaurante
   ya no puede cobrar, se suelta (nunca se cobra más tarde). */
async function empezarCobro(op: string): Promise<Intencion | null> {
  const { puedeCobrarNuevo } = await import("./partes-vivas"), { tarjetaDe, comision } = await import("./cobros"), CF = await import("./cobro-fuera");
  const b = (await db().query<{ negocio: string }>(`select business_id as negocio from reservation_guarantees where operation_id = $1::bigint and status = 'due'`, [op])).rows[0];
  if (!b) return null;
  const cobro = await tarjetaDe(b.negocio);
  return tx(async (c) => {
    const g = await tomar(c, "sistema", [op]);
    if (!g?.toca) return null;
    // Pedir borrar la cuenta no quita lo que ya aceptó (en esos 30 días puede volver): solo se suelta cuando la cuenta o la tarjeta ya no están.
    const viva = (await qAcceso<{ v: boolean }>({ sistema: "mesa-garantia" }, `select exists (select 1 from payment_methods m join users u on u.id = m.user_id where m.user_id = $1::uuid and m.stripe_pm_id = $2 and m.status = 'active' and u.status not in ('deleted_pending', 'deleted')) as v`, [g.uid, g.pm])).rows[0]!.v;
    const porque = !(await garantiaEncendida(c, g.negocio)) ? "apagada" : !(await puedeCobrarNuevo({ negocio: g.negocio }, c)).ok ? "sin_parte" : !cobro.cuenta || !cobro.on ? "sin_cuenta" : !viva ? "sin_tarjeta" : null;
    if (porque) { await c.query(`update reservation_guarantees set status = 'released', reason = $2 where operation_id = $1::bigint and status = 'due'`, [op, porque]); return null; }
    await c.query(`update reservation_guarantees set status = 'charging' where operation_id = $1::bigint and status = 'due'`, [op]);
    return CF.anotarCobro({ kind: "mesa", ref: op, para: "garantia", op, negocio: g.negocio, ciudad: g.ciudad, payer: g.uid, monto: g.monto, fee: await comision(c, "rsv", g.monto), destino: cobro.cuenta, pm: g.pm, idem: (n) => `mesa-garantia-${op}-${n}`, detalle: {} }, c);
  });
}
/* Pasos 2 y 3 (también desde el barrido de los cobros fuera de sesión). true = quedó cobrado. */
export async function terminarCobroMesa(a: Intencion): Promise<boolean> {
  const CF = await import("./cobro-fuera");
  const g = (await db().query<{ st: EstadoG; perdonada: boolean }>(`select status as st, forgiven_at is not null as perdonada from reservation_guarantees where operation_id = $1::bigint`, [a.ref])).rows[0];
  if (!g) return false;
  // Se perdonó y el cobro nunca salió hacia el banco: no sale.
  if (g.perdonada && !a.enviada && (await CF.soltarSinMandar(a.id, "perdonada"))) { await cerrarSinCobro(a.ref); return false; }
  const r = await CF.terminarCobro(a, async (c, h) => {
    if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "mesa-garantia" });
    const pago = (await c.query<{ id: string }>(
      `insert into payments (operation_id, user_id, business_id, city_id, kind, method, stripe_payment_intent, amount_cents, held_cents, fee_cents, status, card_brand, card_last4, captured_at, simulated, payment_method)
       select $1::bigint, $2, $3, $4, 'full', 'card', $5, $6, $6, $7, 'captured', coalesce($8, t.marca), coalesce($9, t.l4), now(), $10, $11 from reservation_guarantees g left join tarjeta_resumen(g.pm) t on true where g.operation_id = $1::bigint returning id::text`,
      [a.op, a.payer, a.negocio, a.ciudad, h.pi, a.monto, a.fee, h.marca, h.l4, h.pi.startsWith("pi_sim_"), a.pm])).rows[0]!.id;
    // Si mientras tanto se perdonó o el restaurante dijo que sí vinieron, lo cobrado se debe entero al cliente.
    await c.query(`update reservation_guarantees set status = case when forgiven_at is null then 'charged' else 'owed_back' end, payment_id = $2::bigint where operation_id = $1::bigint and status = 'charging'`, [a.op, pago]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'payment_captured', 'system', $2::jsonb)`, [a.op, JSON.stringify({ es: `Se cobró la garantía: ${money(a.monto)}`, en: `Guarantee charged: ${money(a.monto)}` })]);
  });
  if (r.ok) { await seguir(a.ref); return true; }
  if (r.enCamino && !r.noLlego) return false;
  await cerrarSinCobro(a.ref);
  return false;
}
/* Lo que deja una intención que no cobró, UNA vez: lo dice el estado de la propia intención, así que si el proceso se corta aquí lo repite el barrido. Nunca llegó a Stripe (o se devolvió de más):
   vuelve a deberse y sale con otra llave. El banco dijo que no: ahí termina. Perdonada: sin cargo. */
async function cerrarSinCobro(op: string): Promise<void> {
  await tx(async (c) => {
    const g = await tomar(c, "sistema", [op]);
    if (g?.st !== "charging") return;
    const i = (await c.query<{ st: string; err: string | null }>(`select status as st, last_error as err from offsession_charges where kind = 'mesa' and ref_id = $1 order by id desc limit 1`, [op])).rows[0];
    if (!i || i.st !== "failed") return;
    const que = g.perdonada ? "released" : ["nunca_llego", "devuelto", "patrocinio_termino"].includes(i.err ?? "") ? "due" : "failed";
    await c.query(`update reservation_guarantees set status = $2, reason = case when $2 = 'failed' then 'banco_no' else reason end where operation_id = $1::bigint and status = 'charging'`, [op, que]);
    if (que === "failed") await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'guarantee', 'system', $2::jsonb)`, [op, JSON.stringify({ es: `No se pudo cobrar la garantía (${money(g.monto)}): el banco dijo que no`, en: `The guarantee (${money(g.monto)}) could not be charged: the bank declined` })]);
  });
  await avisarGarantia(op);
}
/* Lo cobrado que se debe: entero, una vez (su llave), por el motor de devoluciones de todos (con su barrido y su alerta). */
async function devolverGarantia(op: string): Promise<void> {
  const CB = await import("./cobros");
  const x = (await qAcceso<{ pago: string; st: string; resta: number; quien: string | null; fallo: boolean }>({ sistema: "mesa-garantia" },
    `select p.id::text as pago, p.status as st, p.amount_cents - p.refunded_cents as resta, g.decided_by::text as quien, exists (select 1 from refunds r where r.payment_id = p.id and r.status = 'failed' and split_part(r.idem_key, '~fallida-', 1) = 'mesa-garantia-dev-' || $1) as fallo from reservation_guarantees g join payments p on p.id = g.payment_id where g.operation_id = $1::bigint and g.status = 'owed_back'`, [op])).rows[0];
  if (!x) return;
  if (x.resta > 0) {
    if (x.fallo) return; // Stripe dijo que no: ya hay una alerta con «Devolver otra vez» para el equipo; no se repite sola
    const d = await tx(async (c) => (await ponerAcceso(c, { sistema: "mesa-garantia" }), CB.anotarDevolucionPago(c, { paymentId: x.pago, centavos: x.resta, por: "business", actorId: x.quien, motivo: "Garantía de la mesa: se devuelve completa", idem: `mesa-garantia-dev-${op}`, nadieMira: true })));
    if (!d.ok) return;
    if (d.estado === "pending" && !(await CB.ejecutarDevolucionPago(d.id, { nadieMira: true })).ok) return;
  }
  await db().query(`update reservation_guarantees g set status = 'refunded' where g.operation_id = $1::bigint and g.status = 'owed_back'`, [op]);
}
/* El equipo devolvió desde Transacciones: si ya volvió entero, la garantía lo dice (sin un segundo aviso). */
export async function garantiaDevuelta(op: string): Promise<void> {
  const u = await qAcceso({ sistema: "mesa-garantia" }, `update reservation_guarantees g set status = 'owed_back', reason = 'devuelta_aparte' from payments p where g.operation_id = $1::bigint and p.id = g.payment_id and g.status = 'charged' and p.status = 'refunded' and p.refunded_cents >= p.amount_cents`, [op]);
  if (u.rowCount) await seguir(op);
}
/* Lo que sigue después de un cambio, sin esperar al barrido: la devolución que se debe, el cobro que ya toca y el aviso. */
export async function seguir(op: string): Promise<void> {
  const st = (await db().query<{ st: EstadoG; toca: boolean }>(`select status as st, (status = 'due' and due_at <= now() and notice_owed is null) as toca from reservation_guarantees where operation_id = $1::bigint`, [op])).rows[0];
  if (!st) return;
  if (st.st === "owed_back") await devolverGarantia(op);
  if (st.toca) { const a = await empezarCobro(op); if (a) { await terminarCobroMesa(a); return; } }
  await avisarGarantia(op);
}
/* «No llegaron» dejó un cargo pendiente: su aviso ya lo dice todo. */
export const debeGarantia = async (numero: string) => !!(await db().query(`select 1 from reservation_guarantees g join operations o on o.id = g.operation_id where o.number = $1 and g.status = 'due'`, [numero])).rowCount;
export const seguirNumero = async (numero: string) => {
  const op = (await db().query<{ op: string }>(`select g.operation_id::text as op from reservation_guarantees g join operations o on o.id = g.operation_id where o.number = $1`, [numero])).rows[0]?.op;
  if (op) await seguir(op).catch((e) => console.error("[garantia]", numero, e instanceof Error ? e.message : e)); // lo termina el barrido
};

/* ── Los avisos ── Salen con su llave (unaVez) y solo entonces se dan por dichos. El del cargo abre las 48 horas: due_at se cuenta desde que salió. */
export async function avisarGarantia(op: string): Promise<boolean> {
  const g = (await db().query<{ num: string; uid: string; vez: string; biz: string; negocio: string; cliente: string | null; monto: number; que: string; de: string; causa: string | null; razon: string | null; dia: string; dia_en: string; hasta: string; hasta_en: string; h: string }>(
    `select o.number as num, cuenta_que_queda(g.user_id)::text as uid, extract(epoch from g.status_at)::bigint::text as vez, g.business_id as biz, b.name as negocio, nullif(u.first_name, '') as cliente, g.amount_cents as monto, g.notice_owed as que, g.notice_from as de, g.cause as causa, g.reason as razon,
            to_char(o.scheduled_at at time zone c.timezone, 'FMDD/FMMM') as dia, to_char(o.scheduled_at at time zone c.timezone, 'FMMM/FMDD') as dia_en, to_char(z.t at time zone c.timezone, 'FMDD/FMMM') as hasta, to_char(z.t at time zone c.timezone, 'FMMM/FMDD') as hasta_en,
            to_char(z.t at time zone c.timezone, 'FMHH12:MI AM') as h
       from reservation_guarantees g join operations o on o.id = g.operation_id join cities c on c.id = o.city_id join businesses b on b.id = g.business_id join users u on u.id = cuenta_que_queda(g.user_id)
       cross join lateral (select now() + make_interval(hours => $2::int) as t) z where g.operation_id = $1::bigint and g.notice_owed is not null`, [op, RESPONDE_H])).rows[0];
  if (!g) return false;
  const av = await import("./avisos"), dia = { es: g.dia, en: g.dia_en }, monto = money(g.monto), cliente = g.cliente ?? { es: "Un cliente", en: "A customer" };
  const suya = { href: `/reserva/${g.num}`, ref: ["table", g.num] as [string, string], unaVez: `mesa-garantia:${op}:${g.que}` }, del = { href: `/panel/${g.biz}/hoy?det=rsv:${g.num}`, ref: ["table", g.num] as [string, string], unaVez: `mesa-garantia:${op}:${g.que}:n${g.que === "disputed" ? g.vez : ""}` }; // puede contestar dos veces: cada una se le dice al restaurante
  const porque = g.causa === "late" ? { es: `cancelaste tu mesa del ${g.dia} después de la hora para hacerlo gratis.`, en: `you cancelled your table on ${g.dia_en} after the free cancellation time.` } : { es: `marcaron que no llegaste a tu mesa del ${g.dia}.`, en: `they marked you as a no-show for your table on ${g.dia_en}.` };
  const equipo = { es: "Lo miró To’Latino.", en: "To’Latino reviewed it." }, nada = { es: "", en: "" };
  let ok = true;
  const u = async (tpl: string, v: Parameters<typeof av.avisar>[2]) => { if ((await av.avisar(g.uid, tpl, v, suya)) === false) ok = false; };
  const n = async (tpl: string, v: Parameters<typeof av.avisar>[2]) => { if ((await av.avisarNegocio(g.biz, tpl, v, del)) === false) ok = false; };
  if (g.que === "due" && !(await garantiaEncendida(db(), g.biz))) { await db().query(`update reservation_guarantees set status = 'released', reason = 'apagada' where operation_id = $1::bigint and status = 'due' and notice_owed = 'due'`, [op]); return false; }
  if (g.que === "due") await u("mesa_gar_debe", { negocio: g.negocio, porque, monto, hasta: { es: `${g.hasta} a las ${g.h}`, en: `${g.hasta_en} at ${g.h}` } });
  if (g.que === "disputed") await n("biz_mesa_gar_disputa", { cliente, monto, num: g.num });
  if (g.que === "charged") { await u("mesa_gar_cobrada", { negocio: g.negocio, monto, dia, porque: g.razon === "equipo_cobra" ? equipo : nada }); await n("biz_mesa_gar_cobrada", { cliente, monto, num: g.num, dia }); }
  if (g.que === "failed") await n("biz_mesa_gar_nopaso", { cliente, monto, num: g.num, dia });
  if (g.que === "refunded") await u("mesa_gar_devuelta", { negocio: g.negocio, monto, dia });
  if (g.que === "released") { await u("mesa_gar_libre", { negocio: g.negocio, dia }); if (!["perdonada", "si_vino"].includes(g.razon ?? "")) await n("biz_mesa_gar_libre", { cliente, num: g.num, dia, porque: g.razon === "equipo_suelta" ? equipo : nada }); }
  if (!ok) return false;
  await db().query(`update reservation_guarantees set notice_owed = null, due_at = case when $2 = 'due' then greatest(due_at, now() + make_interval(hours => $3::int)) else due_at end where operation_id = $1::bigint and notice_owed = $2`, [op, g.que, RESPONDE_H]);
  return true;
}

const PENDIENTES = {
  avisos: `select g.operation_id::text as op from reservation_guarantees g where g.notice_owed is not null and g.status_at < now() - interval '2 minutes' and not (g.operation_id = any($1::bigint[])) order by g.status_at, g.operation_id limit 50`,
  cobros: `select g.operation_id::text as op from reservation_guarantees g where g.status = 'due' and g.due_at <= now() and g.notice_owed is null and not (g.operation_id = any($1::bigint[])) order by g.status_at, g.operation_id limit 50`,
  devoluciones: `select g.operation_id::text as op from reservation_guarantees g where g.status = 'owed_back' and not (g.operation_id = any($1::bigint[])) order by g.status_at, g.operation_id limit 50`,
  cortados: `select g.operation_id::text as op from reservation_guarantees g where g.status = 'charging' and g.status_at < now() - interval '2 minutes' and not (g.operation_id = any($1::bigint[])) order by g.status_at, g.operation_id limit 50` };
/* Una disputa que nadie decide: a los 5 días, UNA alerta al equipo de dinero; decidida o soltada, se cierra sola. */
async function alertasDeDisputa(B: import("./barrido-uno").Fallos): Promise<number> {
  const U = await import("./barrido-uno"), D = await import("./dinero-alertas");
  let n = 0;
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ op: string; num: string; biz: string; negocio: string; ciudad: string; monto: number; dias: number }>(
    `select g.operation_id::text as op, o.number as num, g.business_id as biz, b.name as negocio, o.city_id as ciudad, g.amount_cents as monto, greatest(1, ceil(extract(epoch from g.status_at + make_interval(days => $2::int) - now()) / 86400))::int as dias
       from reservation_guarantees g join operations o on o.id = g.operation_id join businesses b on b.id = g.business_id
      where g.status = 'disputed' and g.status_at <= now() - make_interval(days => $3::int) and not (g.operation_id = any($1::bigint[]))
        and not exists (select 1 from money_alerts a where a.kind = 'mesa_disputa' and a.subject_id = 'mesa:' || g.operation_id)
      order by g.status_at, g.operation_id limit 50`, [vistos, SUELTA.sinDecidirDias, SUELTA.avisaEquipoDias])).rows, (x) => `disputa ${x.op}`, async (x) => {
    if (await D.alertar("mesa_disputa", `mesa:${x.op}`, { monto: x.monto, negocio: x.biz, ciudad: x.ciudad, detalle: {
      es: `Reservación ${x.num} de ${x.negocio}: el cliente no está de acuerdo con la garantía de ${money(x.monto)}. Decide en Transacciones; si nadie decide, en ${x.dias === 1 ? "1 día" : `${x.dias} días`} se suelta sin cargo.`,
      en: `Reservation ${x.num} at ${x.negocio}: the customer disagrees with the ${money(x.monto)} guarantee. Decide in Transactions; if no one decides, it is released with no charge in ${x.dias === 1 ? "1 day" : `${x.dias} days`}.` } })) n++;
  }, { clave: (x) => x.op });
  await U.porTandas(B, 50, async (vistos) => (await db().query<{ s: string }>(
    `select a.subject_id as s from money_alerts a where a.kind = 'mesa_disputa' and not (a.subject_id = any($1::text[]))
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano')
        and exists (select 1 from reservation_guarantees g where g.operation_id = entero_o_nulo(substr(a.subject_id, 6)) and g.status <> 'disputed') order by a.id limit 50`, [vistos])).rows, (x) => `alerta ${x.s}`,
  async (x) => { await D.cerrarAlertaSola("mesa_disputa", x.s, { es: "Cerrada sola: la garantía ya se decidió o se soltó.", en: "Closed by itself: the guarantee was decided or released." }); }, { clave: (x) => x.s });
  return n;
}
/* ── El barrido ── Cada una por su cuenta: una que falla no para a las demás. */
export async function barrerGarantias(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("garantiasMesa");
  let n = 0;
  // Lo que el equipo o el banco ya devolvió entero por fuera de aquí queda como devuelto.
  n += (await qAcceso({ sistema: "mesa-garantia" }, `update reservation_guarantees g set status = 'owed_back', reason = 'devuelta_aparte' from payments p where p.id = g.payment_id and g.status = 'charged' and p.status = 'refunded' and p.refunded_cents >= p.amount_cents`)).rowCount ?? 0;
  // To'Latino la apagó en su ciudad: lo que estaba abierto se suelta.
  n += (await db().query(
    `update reservation_guarantees g set status = 'released', reason = 'apagada' where g.operation_id in (select x.operation_id from reservation_guarantees x where x.status in ('active', 'due', 'disputed') and not flag_en_ciudad('mesa_garantia', x.city_id)
        order by x.status_at limit 200 for update of x skip locked)`)).rowCount ?? 0;
  // Lo que quedó a medias se suelta a favor del cliente.
  n += (await db().query(
    `update reservation_guarantees g set status = 'released', reason = case g.status when 'active' then 'sin_marcar' when 'due' then 'vencida' else 'sin_decidir' end
      where g.operation_id in (select x.operation_id from reservation_guarantees x join operations o on o.id = x.operation_id
        where (x.status = 'active' and o.scheduled_at < now() - make_interval(hours => $1::int)) or (x.status = 'due' and x.status_at < now() - make_interval(days => $2::int)) or (x.status = 'disputed' and x.status_at < now() - make_interval(days => $3::int))
        order by x.status_at limit 200 for update of x skip locked)`, [SUELTA.sinMarcarH, SUELTA.sinCobrarDias, SUELTA.sinDecidirDias])).rowCount ?? 0;
  const lista = (cual: keyof typeof PENDIENTES) => async (vistos: string[]) => (await db().query<{ op: string }>(PENDIENTES[cual], [vistos])).rows;
  await U.porTandas(B, 50, lista("avisos"), (x) => `aviso ${x.op}`, async (x) => { if (await avisarGarantia(x.op)) n++; }, { clave: (x) => x.op });
  await U.porTandas(B, 50, lista("cobros"), (x) => `cobro ${x.op}`, async (x) => { await seguir(x.op); n++; }, { clave: (x) => x.op });
  await U.porTandas(B, 50, lista("devoluciones"), (x) => `devolucion ${x.op}`, async (x) => { await seguir(x.op); n++; }, { clave: (x) => x.op });
  // Una intención que ya terminó en «no» y cuyo paso se cortó; las que siguen en camino las termina barrerCobrosFuera.
  await U.porTandas(B, 50, lista("cortados"), (x) => `cierre ${x.op}`, async (x) => { await cerrarSinCobro(x.op); }, { clave: (x) => x.op });
  n += await alertasDeDisputa(B);
  B.fin();
  return n;
}
