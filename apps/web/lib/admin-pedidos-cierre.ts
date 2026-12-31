import "server-only";
import type { Staff } from "./admin";
import { qAcceso } from "./acceso-db";
import { cfgSql } from "./config";
import { db } from "./db";
import { ABIERTO, OPERACION_DELICADA, rotuloReservado } from "./delicado-equipo";
import { telefonoBonito } from "./panel";
import { motivoCxNegTexto } from "./pedido-cancelar-comun";
import { nombreOTel } from "./nombre-equipo";

/* A-1, pieza 8 · Lo que el Super Admin (Transacciones) ve de los pedidos con salida: los que siguen sin cerrar (alerta entrega_stuck: en camino, o todavía en el local) y, de uno cerrado,
   quién lo cerró, por qué, qué pasó con el dinero y las pruebas de «nadie abre». Solo lee, en las ciudades del rol de quien mira. */
type Bi = { es: string; en: string };
export type Atascado = { num: string; k: string; bname: string; detalle: Bi; monto: number; at: string; salio: boolean };
export async function pedidosSinCerrar(s: Staff): Promise<Atascado[]> {
  return (await db().query<Atascado>(
    `select o.number as num, o.kind as k, case when ${OPERACION_DELICADA("o")} then $2 else b.name end as bname, case when ${OPERACION_DELICADA("o")} then '{"es":"Sigue abierto y ya pasó su hora","en":"Still open and past its time"}'::jsonb else a.detail end as detalle, a.amount_cents::int as monto, to_char(a.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, (a.kind = 'entrega_stuck' and a.subject_id not like 'abierto:%') as salio
       from money_alerts a join operations o on o.id = entero_o_nulo(split_part(a.subject_id, ':', 2)) join businesses b on b.id = o.business_id
      where (a.kind = 'entrega_stuck' and (o.stage = 'on_the_way' or a.subject_id like 'abierto:%') or a.kind = 'listo_stuck' and coalesce(o.stage, '') <> 'on_the_way') and o.status = 'confirmed' and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[]))
        and coalesce((select n.action from money_alert_notes n where n.alert_id = a.id order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_sola', 'resuelta_a_mano')
      order by a.at, a.id limit 20`, [s.cities, await rotuloReservado()])).rows;
}

/* C-4a (K1, regla 12) · «Sin contestar ahora»: los pedidos de Comida y Mercados que llevan esperando más de lo que dice Configuración (3 min) y todavía no vencen, para
   llamar al negocio (como el equipo de DoorDash cuando nadie confirma). Solo lee, en las ciudades del rol; el del que espera más, primero; por cursor. Sin el cliente
   ni su dirección. Los encargos no: se contestan en horas. Con el local cerrado, el tiempo corre desde que abre (answer_from): los que esperan a que abra no salen, y se dice cuántos son. */
const DESDE = `coalesce(o.answer_from, o.sent_at)`;
export type SinContestar = { num: string | null; /* null: reservado (S-99) */ merc: boolean; biz: string; bname: string; tel: string | null; telTxt: string | null /* como se lee en el resto del admin */; ciudad: string; at: string; tz: string; espera: number; vence: number };
export const PAGINA_SC = 20;
export async function sinContestar(s: Staff, despues: string | null = null): Promise<{ filas: SinContestar[]; total: number; ciudades: { n: string; c: number }[]; mas: string | null; desde: boolean; min: number; cerrados: number /* esperan a que abra el local */ }> {
  if (!s.puede("tx", "ver")) return { filas: [], total: 0, ciudades: [], mas: null, desde: false, min: 3, cerrados: 0 };
  const cur = /^(\d{1,17})\.(\d{1,18})$/.exec(despues ?? "");
  const VIVO = `from operations o join businesses b on b.id = o.business_id join cities c on c.id = o.city_id
      where o.status = 'pending' and o.kind in ('order', 'market_order') and not o.mayoreo and o.respond_by > now()
        and (cardinality($1::text[]) = 0 or o.city_id = any($1::text[])) and not exists (select 1 from operation_encargos e where e.operation_id = o.id and e.clase = 'encargo')`;
  const DE = `${VIVO} and ${DESDE} <= now() - make_interval(mins => ${cfgSql("pedido_sin_contestar_min")})`;
  const [L, C, A] = await Promise.all([
    db().query<SinContestar & { k: string }>(
      `select case when not ${OPERACION_DELICADA("o")} then o.number end as num, o.kind = 'market_order' as merc, b.id as biz, b.name as bname, b.phone as tel, c.name as ciudad, c.timezone as tz, to_char(${DESDE} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
              floor(extract(epoch from now() - ${DESDE}) / 60)::int as espera, ceil(extract(epoch from o.respond_by - now()) / 60)::int as vence, ((extract(epoch from ${DESDE}) * 1000000)::bigint)::text || '.' || o.id::text as k
         ${DE} and ($2::bigint is null or (${DESDE}, o.id) > (timestamptz 'epoch' + $2::bigint * interval '1 microsecond', $3::bigint)) order by ${DESDE}, o.id limit ${PAGINA_SC + 1}`, [s.cities, cur?.[1] ?? null, cur?.[2] ?? null]),
    db().query<{ n: string; c: number; min: number }>(`select c.name as n, count(*)::int as c, ${cfgSql("pedido_sin_contestar_min")} as min ${DE} group by c.name order by count(*) desc, c.name`, [s.cities]),
    db().query<{ n: number }>(`select count(*)::int as n ${VIVO} and o.answer_from > now()`, [s.cities]),
  ]);
  const p = L.rows.slice(0, PAGINA_SC);
  return { filas: p.map(({ k: _k, ...x }) => ({ ...x, tel: x.tel, telTxt: telefonoBonito(x.tel) || null })), total: C.rows.reduce((a, x) => a + x.c, 0), ciudades: C.rows.map((x) => ({ n: x.n, c: x.c })), mas: L.rows.length > PAGINA_SC ? p[p.length - 1]!.k : null, desde: !!cur, min: C.rows[0]?.min ?? 3, cerrados: A.rows[0]?.n ?? 0 };
}

export type CierreTx = { num: string; k: string; bname: string; por: string; quien: string | null; cuando: string; tz: string; motivo: Bi; relato: Bi | null;
  cobros: { st: string; monto: number; devuelto: number }[]; efectivo: boolean;
  pruebas: { llego: string | null; llamadas: number; foto: string | null; rep: string | null } | null };
export async function cierreDeTx(s: Staff, numero: string): Promise<CierreTx | null> {
  if (!/^(?:[AM]-)?\d{1,12}$/.test(numero)) return null;
  const o = (await db().query<{ id: string; num: string; k: string; bname: string; por: string; m: string; det: { cxNeg?: { m: string; t: string | null }; cxEq?: { m: string; t: string | null } }; cuando: string; tz: string; pago: boolean }>(
    `select o.id::text, o.number as num, o.kind as k, b.name as bname, o.cancelled_by as por, o.cancel_reason as m, o.details as det, zona_ciudad(o.city_id) as tz, to_char(o.cancelled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as cuando, o.pay_mode = 'app' as pago
       from operations o join businesses b on b.id = o.business_id
      where o.number = $1 and o.status = 'cancelled' and o.kind in ('order', 'market_order', 'hold') and (cardinality($2::text[]) = 0 or o.city_id = any($2::text[]))
        and (not ${OPERACION_DELICADA("o")} or ${ABIERTO("operation", "$3", "o.id::text")})`, [numero, s.cities, s.id])).rows[0]; // S-99 · lo reservado, con el caso abierto
  if (!o) return null;
  const ev = (await db().query<{ nota: Bi | null; quien: string | null }>(
    `select e.note as nota, (select ${nombreOTel("u")} from users u where u.id = uuid_o_nulo(e.actor_id)) as quien
       from operation_events e where e.operation_id = $1::bigint and e.kind in ('not_delivered', 'cancelled', 'not_collected') order by e.at desc, e.id desc limit 1`, [o.id])).rows[0] ?? null;
  const a = (await db().query<{ x: { pruebas?: { llego: string | null; llamadas: number; foto: string | null }; repartidor?: { rep: string } | null } }>(
    `select after as x from audit_entries where action = 'pedido.no_entregado' and target_kind = 'operation' and target_id = $1 order by id desc limit 1`, [o.id])).rows[0]?.x;
  const cobros = (await qAcceso<{ st: string; monto: number; devuelto: number }>({ equipo: s.id },
    `select case when p.status = 'released' and p.failure_code is not distinct from 'soltar' then 'held' else p.status end as st, case when p.status in ('held', 'released') then coalesce(p.held_cents, p.amount_cents) else p.amount_cents end as monto, p.refunded_cents as devuelto
       from payments p where p.operation_id = $1::bigint and (p.kind in ('full', 'extra') or p.kind in ('deposit', 'balance') and exists (select 1 from layaway_plans lp where lp.operation_id = p.operation_id)) order by p.id`, [o.id])).rows;
  const cx = o.por === "admin" ? o.det?.cxEq : o.por === "business" ? o.det?.cxNeg : null; // S-89 · si lo cerró el reloj o quien pidió, el motivo es cancel_reason
  return { num: o.num, k: o.k, bname: o.bname, por: o.por, quien: ev?.quien ?? null, cuando: o.cuando, tz: o.tz, motivo: motivoCxNegTexto(cx?.m ?? o.m, cx?.t ?? null), relato: ev?.nota ?? null, cobros, efectivo: !o.pago,
    pruebas: a?.pruebas ? { ...a.pruebas, rep: a.repartidor?.rep ?? null } : null };
}
