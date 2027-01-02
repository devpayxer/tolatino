import "server-only";
import type { PoolClient } from "pg";
import { qAcceso } from "./acceso-db";
import { VOLVIO } from "./cobros";
import { efectivoDecidido, efectivoEntregado } from "./cobro-tardio";
import { uuidONulo } from "./llave-sql";
import { recogerQuitaSql, totalPagaSql } from "./reparto-comun";

/* C-4b y C-12 (docs/diseno/plan/comida-parte-4.md, D1, D2, I1; 1507) · El cierre del día y los informes de Comida. Todo sale de los pedidos y de sus cobros; nada se escribe a mano ni se guarda aparte.
   · El día empieza a la hora del negocio (de fábrica, 4 AM): lo de la 1 AM cuenta en la noche anterior.
   · Un día cerrado no cambia: una devolución cuenta el día en que se hizo, con la comisión que volvió ese día.
   · Los cargos de To'Latino al cliente no son del negocio y no salen en «vendido».
   · Quien compró el negocio no ve los días de la cuenta anterior.
   · Solo para quien lleva «Cobros y plan» (pay) en ese negocio: lo comprueban cierreDe e informeDe, con la persona que pide. Sin él, null.
   · El día y la hora son los de la ciudad del negocio (cities.timezone).
   Comparado (regla 4): Square (el cierre sigue el día del negocio y dice aparte lo abierto) y Toast (ventas por hora, día y canal). */
type Bi = { es: string; en: string };
export type Canal = "recoger" | "domicilio" | "encargo" | "otro_dia" | "fogon" | "semana" | "camion";
export type Cierre = {
  dia: string; empieza: number; hoy: boolean; // hoy: el día sigue abierto
  pedidos: number; platos: number; descuentos: number; impuesto: number; envios: number; propinas: number; vendido: number; // vendido = platos - descuentos + impuesto + envíos + propinas
  noRecogidos: { n: number; cents: number }; // nadie vino y lo cobrado se queda
  propinasDespues: number;
  tarjeta: { cobrado: number; comision: number; impuestoPorTi: number /* lo que recauda y entrega To'Latino */; devuelto: number; vuelve: number /* la comisión (y ese impuesto) de lo devuelto */; tuyo: number };
  alMomento: { n: number; cents: number }; // 1514 · de lo devuelto, lo que volvió al momento: ya está dentro de «devuelto», no se resta otra vez
  repuesto: { n: number; cents: number }; // 1515 · lo que To'Latino le repuso ese día por un reclamo que ganó: va aparte y no cambia «tuyo»
  efectivo: { local: number; repartidores: { nombre: string; cents: number }[] };
  perdidos: { cancelados: number; rechazados: number };
  abiertos: { n: number; cents: number };
};
const DIA = /^\d{4}-\d\d-\d\d$/;
const vale = (d: string | null | undefined): d is string => !!d && DIA.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
type Base = { on: boolean; pro: boolean; tz: string; empieza: number; hoy: string; desde: string | null };
/* null: el negocio no existe o esa persona no lleva hoy sus cobros. */
const base = async (negocio: string, persona: string, flag: "comida.cierre" | "comida.informes"): Promise<Base | null> => !uuidONulo(persona) ? null : (await qAcceso<Base>({ negocio },
  `select b.category_id = 'NEG-FOOD' and flag_en_ciudad($2, b.city_id) as on, coalesce(s.plan = 'pro', false) as pro, c.timezone as tz, coalesce(m.dia_empieza, 4)::int as empieza,
          to_char((now() at time zone c.timezone) - make_interval(hours => coalesce(m.dia_empieza, 4)), 'YYYY-MM-DD') as hoy,
          to_char((comida_dueno_desde(b.id) at time zone c.timezone) - make_interval(hours => coalesce(m.dia_empieza, 4)), 'YYYY-MM-DD') as desde
     from businesses b join cities c on c.id = b.city_id left join business_stats_cache s on s.business_id = b.id left join menu_settings m on m.business_id = b.id where b.id = $1 and equipo_hoy_puede(b.id, $3::uuid, array['pay'])`, [negocio, flag, persona])).rows[0] ?? null;

/* Los pedidos que se cerraron entre $2 y $3 (días del negocio, los dos incluidos): $1 negocio, $4 zona, $5 hora en que empieza. */
const INI = `(($2::date + make_interval(hours => $5::int)) at time zone $4)`;
const FIN = `(($3::date + 1 + make_interval(hours => $5::int)) at time zone $4)`;
const ENTRE = (x: string) => `${x} >= ${INI} and ${x} < ${FIN}`;
const CARGOS = "(o.service_fee_cents + o.small_order_fee_cents)";
const PAGADO = "pedido_cobrado(o.id)";
const MIO = `o.business_id = $1 and not o.mayoreo and (not (select negocio_tuvo_otro_dueno($1)) or not operacion_de_dueno_anterior($1, o.id))`;
/* Lo que valió para el negocio un pedido cerrado, antes de devoluciones. */
const VALOR = `case when o.status = 'done' then greatest(0, o.total_cents - ${CARGOS} - ${recogerQuitaSql("o")}) else greatest(0, ${PAGADO} - ${CARGOS}) end`;
const CERRADOS = `(o.status = 'done' and ${ENTRE("o.done_at")} or o.status = 'cancelled' and o.cancel_reason = 'no_recogido' and ${ENTRE("o.cancelled_at")} and ${PAGADO} > 0) and o.total_cents > 0`;
/* Lo que entró por la app cuenta el día en que el pedido se cerró, también si se canceló con el cobro ya hecho. Lo devuelto, el día en que volvió; si volvió antes de cerrarse, el día del cierre. Así lo que se resta siempre se sumó. */
const CON_TARJETA = `(o.status = 'done' and ${ENTRE("o.done_at")} or o.status = 'cancelled' and ${ENTRE("o.cancelled_at")})`;
const VUELVE_EL = `o.status in ('done', 'cancelled') and ${ENTRE("greatest(coalesce(r.done_at, r.created_at), case when o.status = 'done' then o.done_at else o.cancelled_at end)")}`;
/* Comisión e impuesto de origen de un cobro con tarjeta. */
const COM0 = `greatest(0, p.fee_cents - coalesce(p.service_cents, 0))`;
const SER0 = `coalesce(p.service_cents, 0)`;
const TAX0 = `case when p.transfer_group like 'fog-%' and p.kind = 'full' and impuesto_lo_paga(ci.state, p.created_at) = 'plataforma' then o.tax_cents else 0 end`;
const COBRADO = `p.status in ('captured', 'partially_refunded', 'refunded')`;

/* duenoNuevo: el primer día (del negocio) de su dueño de hoy; null si no cambió de dueño. */
export async function cierreDe(negocio: string, persona: string, dia: string | null): Promise<{ on: false } | { on: true; hoy: string /* el día de hoy del negocio */; empieza: number; dia: string; antes: string | null; despues: string | null; duenoNuevo: string | null; cierre: Cierre } | null> {
  const b = await base(negocio, persona, "comida.cierre");
  if (!b) return null;
  if (!b.on) return { on: false };
  const d = vale(dia) && dia <= b.hoy && (!b.desde || dia >= b.desde) ? dia : b.hoy, v = [negocio, d, d, b.tz, b.empieza];
  const [ped, tar, dev, tips, efe, per, abi, tarde, rep1] = await Promise.all([
    qAcceso<{ n: number; platos: number; des: number; imp: number; env: number; pro: number; nn: number; nc: number; local: number }>({ negocio }, 
      `select count(*) filter (where o.status = 'done')::int as n, coalesce(sum(o.subtotal_cents) filter (where o.status = 'done'), 0)::int as platos, coalesce(sum(o.discount_cents) filter (where o.status = 'done'), 0)::int as des,
              coalesce(sum(o.tax_cents) filter (where o.status = 'done'), 0)::int as imp, coalesce(sum(o.delivery_cents - ${recogerQuitaSql("o", "envio")}) filter (where o.status = 'done'), 0)::int as env, coalesce(sum(o.tip_cents - ${recogerQuitaSql("o", "propina")}) filter (where o.status = 'done'), 0)::int as pro,
              count(*) filter (where o.status = 'cancelled')::int as nn, coalesce(sum(${VALOR}) filter (where o.status = 'cancelled'), 0)::int as nc,
              coalesce(sum(${totalPagaSql("o")}) filter (where o.status = 'done' and o.pay_mode <> 'app' and o.mode is distinct from 'delivery'), 0)::int as local
         from operations o where o.kind = 'order' and ${MIO} and (${CERRADOS})`, v),
    qAcceso<{ cob: number; com: number; tax: number }>({ negocio }, 
      `select coalesce(sum(p.amount_cents - ${SER0}), 0)::int as cob, coalesce(sum(${COM0}), 0)::int as com, coalesce(sum(${TAX0}), 0)::int as tax
         from payments p join operations o on o.id = p.operation_id join cities ci on ci.id = o.city_id where o.kind = 'order' and ${MIO} and p.kind = 'full' and ${COBRADO} and ${CON_TARJETA}`, v),
    // Lo que volvió con cada devolución lo dice cobros › VOLVIO: al centavo, y las de varios días suman lo que dice Cobros.
    qAcceso<{ dev: number; vuelve: number; mn: number; mc: number }>({ negocio }, 
      `select coalesce(sum(w.dev), 0)::int as dev, coalesce(sum(w.com), 0)::int as vuelve, count(*) filter (where r.idem_key like 'aym-%')::int as mn, coalesce(sum(w.dev) filter (where r.idem_key like 'aym-%'), 0)::int as mc from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id cross join ${VOLVIO("r", "p")} w
        where o.kind = 'order' and ${MIO} and p.kind in ('full', 'tip') and r.status = 'done' and ${VUELVE_EL}`, v),
    qAcceso<{ c: number }>({ negocio }, `select coalesce(sum(p.amount_cents), 0)::int as c from payments p join operations o on o.id = p.operation_id where o.kind = 'order' and ${MIO} and p.kind = 'tip' and ${COBRADO} and ${ENTRE("p.captured_at")}`, v),
    efectivoEntregado(negocio, { desde: d, hasta: d, tz: b.tz, empieza: b.empieza }),
    qAcceso<{ can: number; rec: number }>({ negocio }, `select count(*) filter (where o.status = 'cancelled' and o.cancel_reason is distinct from 'no_recogido' and ${ENTRE("o.cancelled_at")})::int as can,
              count(*) filter (where o.status = 'declined' and ${ENTRE("o.answered_at")} or o.status = 'expired' and ${ENTRE("o.respond_by")})::int as rec
         from operations o where o.kind = 'order' and ${MIO} and o.status in ('cancelled', 'declined', 'expired') and o.sent_at >= ${INI} - interval '120 days' and o.sent_at < ${FIN}`, v),
    qAcceso<{ n: number; c: number }>({ negocio }, `select count(*)::int as n, coalesce(sum(greatest(0, o.total_cents - ${CARGOS} - ${recogerQuitaSql("o")})), 0)::int as c from operations o
        where o.kind = 'order' and ${MIO} and (o.status = 'confirmed' or o.status = 'pending' and o.respond_by > now()) and ${ENTRE("coalesce(o.scheduled_at, o.ready_at, o.sent_at)")}`, v),
    efectivoDecidido(negocio, d, true),
    // Lo repuesto cuenta el día en que salió la transferencia. Solo el equipo y el sistema leen esas tablas: de aquí salen dos números, y solo de lo suyo de hoy.
    qAcceso<{ n: number; c: number }>({ sistema: "cierre-dia" }, `select count(*)::int as n, coalesce(sum(p.amount_cents), 0)::int as c from refund_claim_payouts p join operations o on o.id = p.operation_id
        join lateral (select z.at from refund_claim_payout_sends z where z.payout_id = p.id and z.outcome = 'done' order by z.id limit 1) x on true where o.kind = 'order' and ${MIO} and p.business_id = $1 and ${ENTRE("x.at")}`, v),
  ]);
  const p = ped.rows[0]!, t = tar.rows[0]!, r = dev.rows[0]!, tip = tips.rows[0]!.c, x = per.rows[0]!, a = abi.rows[0]!;
  const rep = new Map(efe.map((y) => [y.id, { nombre: y.nombre, cents: y.c }]));
  for (const m of tarde) if (m.enEsteCorte && m.efectivo) { const y = rep.get(m.repartidor); if (y) y.cents += m.efectivo; else rep.set(m.repartidor, { nombre: "", cents: m.efectivo }); }
  const sinNombre = [...rep].filter(([, y]) => !y.nombre).map(([id]) => id);
  if (sinNombre.length) for (const y of (await qAcceso<{ id: string; n: string }>({ negocio }, `select id::text, display_name as n from delivery_drivers where business_id = $1 and id = any($2::bigint[])`, [negocio, sinNombre])).rows) rep.get(y.id)!.nombre = y.n;
  const dias = (n: number) => { const y = new Date(`${d}T12:00:00Z`); y.setUTCDate(y.getUTCDate() + n); return y.toISOString().slice(0, 10); };
  return { on: true, hoy: b.hoy, empieza: b.empieza, dia: d, antes: b.desde && dias(-1) < b.desde ? null : dias(-1), despues: d < b.hoy ? dias(1) : null, duenoNuevo: b.desde, cierre: {
    dia: d, empieza: b.empieza, hoy: d === b.hoy, pedidos: p.n, platos: p.platos, descuentos: p.des, impuesto: p.imp, envios: p.env, propinas: p.pro, vendido: p.platos - p.des + p.imp + p.env + p.pro, noRecogidos: { n: p.nn, cents: p.nc }, propinasDespues: tip,
    tarjeta: { cobrado: t.cob + tip, comision: t.com, impuestoPorTi: t.tax, devuelto: r.dev, vuelve: r.vuelve, tuyo: t.cob + tip - t.com - t.tax - r.dev + r.vuelve },
    efectivo: { local: p.local, repartidores: [...rep.values()].filter((y) => y.cents).sort((m, n) => m.nombre.localeCompare(n.nombre, "es")) },
    perdidos: { cancelados: x.can, rechazados: x.rec }, abiertos: { n: a.n, cents: a.c }, alMomento: { n: r.mn, cents: r.mc }, repuesto: { n: rep1.rows[0]!.n, cents: rep1.rows[0]!.c } } };
}
/* A qué hora empieza su día. En la transacción de quien ya comprobó el permiso. */
export async function guardarDiaEmpieza(c: PoolClient, negocio: string, hora: unknown): Promise<{ ok: true; antes: number; v: number } | { ok: false; msg: Bi }> {
  if (!Number.isInteger(hora) || (hora as number) < 0 || (hora as number) > 10) return { ok: false, msg: { es: "Elige una hora entre las 12 AM y las 10 AM.", en: "Pick a time between 12 AM and 10 AM." } };
  const b = (await c.query<{ on: boolean; antes: number }>(`select b.category_id = 'NEG-FOOD' and (flag_en_ciudad('comida.cierre', b.city_id) or flag_en_ciudad('comida.informes', b.city_id)) as on, coalesce(m.dia_empieza, 4)::int as antes from businesses b left join menu_settings m on m.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  if (!b?.on) return { ok: false, msg: { es: "El cierre del día todavía no está en tu ciudad.", en: "End-of-day closing isn’t available in your city yet." } };
  await c.query(`insert into menu_settings (business_id, dia_empieza) values ($1, $2) on conflict (business_id) do update set dia_empieza = excluded.dia_empieza, updated_at = now()`, [negocio, hora]);
  return { ok: true, antes: b.antes, v: hora as number };
}

/* ── Informes (Pro) ── */
export type Tramo = { pedidos: number; cents: number };
export type Informe = { desde: string; hasta: string; total: Tramo; anterior: Tramo; promedio: number; devuelto: number; porHora: (Tramo & { hora: number })[] /* la hora en que se pidió */; porDiaSemana: (Tramo & { dia: number /* 0 = domingo */ })[]; porDia: (Tramo & { dia: string })[]; porCanal: (Tramo & { canal: Canal })[] };
export const DIAS_INFORME = 92;
const CANAL = `coalesce((select case e.clase when 'apertura' then 'otro_dia' when 'parada' then 'camion' else e.clase end from operation_encargos e where e.operation_id = o.id), case when o.mode = 'delivery' then 'domicilio' else 'recoger' end)`;
export async function informeDe(negocio: string, persona: string, x: { desde?: string | null; hasta?: string | null; dias?: number /* sin «desde»: los últimos N días */ }): Promise<{ on: boolean; pro: boolean; informe: Informe | null } | null> {
  const b = await base(negocio, persona, "comida.informes");
  if (!b) return null;
  if (!b.on || !b.pro) return { on: b.on, pro: b.pro, informe: null };
  const mas = (d: string, n: number) => { const y = new Date(`${d}T12:00:00Z`); y.setUTCDate(y.getUTCDate() + n); return y.toISOString().slice(0, 10); };
  const hasta = vale(x.hasta) && x.hasta <= b.hoy ? x.hasta : b.hoy; let desde = vale(x.desde) && x.desde <= hasta ? x.desde : mas(hasta, 1 - (x.dias ?? 7));
  if (desde < mas(hasta, 1 - DIAS_INFORME)) desde = mas(hasta, 1 - DIAS_INFORME);
  if (b.desde && desde < b.desde) desde = b.desde > hasta ? hasta : b.desde;
  const largo = Math.round((Date.parse(hasta) - Date.parse(desde)) / 864e5) + 1;
  const r = await qAcceso<{ d: string; h: number; canal: Canal; n: number; c: number }>({ negocio },
    `select to_char((coalesce(o.done_at, o.cancelled_at) at time zone $4) - make_interval(hours => $5::int), 'YYYY-MM-DD') as d, extract(hour from o.sent_at at time zone $4)::int as h, ${CANAL} as canal, count(*)::int as n, sum(${VALOR})::int as c
       from operations o where o.kind = 'order' and ${MIO} and (${CERRADOS}) group by 1, 2, 3`, [negocio, desde, hasta, b.tz, b.empieza]);
  const ant = b.desde && mas(desde, -largo) < b.desde ? { n: 0, c: 0 } : (await qAcceso<{ n: number; c: number }>({ negocio }, `select count(*)::int as n, coalesce(sum(${VALOR}), 0)::int as c from operations o where o.kind = 'order' and ${MIO} and (${CERRADOS})`, [negocio, mas(desde, -largo), mas(desde, -1), b.tz, b.empieza])).rows[0]!;
  const dev = (await qAcceso<{ c: number }>({ negocio }, `select coalesce(sum(w.dev), 0)::int as c from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id cross join ${VOLVIO("r", "p")} w where o.kind = 'order' and ${MIO} and p.kind = 'full' and r.status = 'done' and (o.status = 'done' or o.cancel_reason = 'no_recogido') and ${VUELVE_EL}`, [negocio, desde, hasta, b.tz, b.empieza])).rows[0]!.c;
  const junta = <K extends string | number>(k: (y: (typeof r.rows)[number]) => K) => { const m = new Map<K, Tramo>(); for (const y of r.rows) { const z = m.get(k(y)) ?? { pedidos: 0, cents: 0 }; z.pedidos += y.n; z.cents += y.c; m.set(k(y), z); } return m; };
  const H = junta((y) => y.h), D = junta((y) => y.d), W = junta((y) => new Date(`${y.d}T12:00:00Z`).getUTCDay()), C = junta((y) => y.canal), cero = { pedidos: 0, cents: 0 };
  const total = r.rows.reduce((a, y) => ({ pedidos: a.pedidos + y.n, cents: a.cents + y.c }), cero);
  return { on: true, pro: true, informe: { desde, hasta, total, anterior: { pedidos: ant.n, cents: ant.c }, promedio: total.pedidos ? Math.round(total.cents / total.pedidos) : 0, devuelto: dev,
    porHora: Array.from({ length: 24 }, (_, hora) => ({ hora, ...(H.get(hora) ?? cero) })), porDiaSemana: Array.from({ length: 7 }, (_, dia) => ({ dia, ...(W.get(dia) ?? cero) })),
    porDia: Array.from({ length: largo }, (_, i) => mas(desde, i)).map((dia) => ({ dia, ...(D.get(dia) ?? cero) })), porCanal: [...C].map(([canal, y]) => ({ canal, ...y })).sort((a, y) => y.cents - a.cents) } };
}
