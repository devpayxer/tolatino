import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso } from "./acceso-db";
import { siguienteVisita } from "./planes";

/* 24 dic (KG + JP, pieza 1; dinero) · Un registro por mes de cada plan mensual del Hogar (plan_months, 1270). El cobro sigue como hoy (lib/planes.ts) y nadie escribe filas todavía; pieza 2:
   «¿está pagada?» ya pregunta primero aquí (planes › pagadaSegun); pieza 3: el estado de la fila sigue a su pago (mesSegunPago).
   · Todas trabajan en la transacción ABIERTA de quien llama. Candados, en este orden: las citas del negocio → el plan → cobro-fuera → el pago → las filas.
   · Un plan de meses fijos no tiene filas: aquí la respuesta es «no sé» (null), nunca «no está pagada».
   · 'review' no se cobra ni pasa a 'open' desde aquí: lo decide el equipo.
   Guardián planUnMesUnPago. Prueba: pruebas/e2e/plan-meses-base.cjs. */
export type EstadoMes = "open" | "paid" | "skipped" | "moved" | "refunded" | "review";
export type FilaMes = { id: string; mes: string; visita: string | null; contada: string | null; estado: EstadoMes; pago: string | null; desde: string | null; motivo: string };

export async function filasDelPlan(c: PoolClient, planId: string): Promise<FilaMes[]> {
  return (await c.query<FilaMes>(`select id::text, month::text as mes, visit_op::text as visita, counted_on::text as contada, state as estado, payment_id::text as pago, charge_from::text as desde, motivo
                                    from plan_months where plan_id = $1::bigint order by month`, [planId])).rows;
}
/* El plan y el mes ('AAAA-MM-01') de una visita. La que repone a otra es del mes de la original. null: no es de un plan. */
export async function mesDeVisita(c: PoolClient, cita: string): Promise<{ plan: string; mes: string } | null> {
  return (await c.query<{ plan: string; mes: string }>(
    `select s.id::text as plan, plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone)::text as mes
       from operations v join operations o on o.number = v.details->>'plan' and o.kind = 'plan' join plan_subscriptions s on s.operation_id = o.id join cities ci on ci.id = s.city_id
      where v.number = $1 and v.kind = 'appointment'`, [cita])).rows[0] ?? null;
}
/* ¿El mes de esta visita está pagado? La respuesta la da la base (plan_mes_pagado, 1271), la misma que usan sus disparadores. null: ese mes no tiene fila (meses fijos, o un plan sin pasar al registro por mes). */
export async function estaPagada(c: PoolClient, cita: string): Promise<boolean | null> {
  const v = await mesDeVisita(c, cita);
  if (!v) return null;
  return (await c.query<{ pagado: boolean | null }>(`select plan_mes_pagado($1::bigint, $2::date) as pagado`, [v.plan, v.mes])).rows[0]!.pagado;
}
/* El día del próximo cobro: el primero entre TODAS las filas 'open'. El de cada una es el de su visita (o el día en que contó), y nunca antes de charge_from. Una fila sin
   visita viva, dada o contada no tiene día: no se cobra. */
export async function diaDeCobro(c: PoolClient, planId: string): Promise<{ mes: string; dia: string } | null> {
  return (await c.query<{ mes: string; dia: string }>(
    `select m.month::text as mes, greatest(coalesce(m.counted_on, d.dia), m.charge_from)::text as dia
       from plan_months m join cities ci on ci.id = m.city_id left join operations v on v.id = m.visit_op
       left join lateral (select (v.scheduled_at at time zone ci.timezone)::date as dia
                           where plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone ci.timezone)::date, (now() at time zone ci.timezone)::date) not in ('fuera', 'perdida')) d on true
      where m.plan_id = $1::bigint and m.state = 'open' and coalesce(m.counted_on, d.dia) is not null
      order by 2, 1 limit 1`, [planId])).rows[0] ?? null;
}

type Plan = { id: string; op: string; ciudad: string; st: string; dow: number; nth: number; fijos: boolean; hoy: string; tz: string; numero: string; proxima: string | null; vendido: boolean };
/* El plan, tomado (y antes, las citas de su negocio). */
async function tomarPlan(c: PoolClient, planId: string): Promise<Plan | null> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || business_id)) from plan_subscriptions where id = $1::bigint`, [planId]);
  return (await c.query<Plan>(
    `select s.id::text, s.operation_id::text as op, s.city_id as ciudad, s.status as st, s.dow, s.nth, s.visit_months is not null as fijos, (now() at time zone ci.timezone)::date::text as hoy, ci.timezone as tz, o.number as numero,
            s.next_visit_on::text as proxima, s.charges_ok > 0 or exists (select 1 from offsession_charges q where q.kind = 'plan' and q.ref_id = s.id::text) as vendido
       from plan_subscriptions s join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id where s.id = $1::bigint for update of s`, [planId])).rows[0] ?? null;
}
const mesMas = (mes: string) => { const d = new Date(`${mes}T12:00:00Z`); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1, 12)).toISOString().slice(0, 10); };
const vispera = (mes: string) => { const d = new Date(`${mes}T12:00:00Z`); d.setUTCDate(0); return d.toISOString().slice(0, 10); };
/* El día en que toca la visita de un mes, según el plan (el N-ésimo día de la semana), aunque esa visita se haya movido o caído. */
const diaNominal = (p: Plan, mes: string) => siguienteVisita(vispera(mes), p.dow, p.nth, null);
/* ¿Ese mes tiene un cobro en camino o ya hecho? Por mes: vale para «periodo-AAAA-MM-DD» (el día del cobro, como hoy) y «periodo-AAAA-MM-01». */
async function conCobro(c: PoolClient, planId: string, mes: string): Promise<"pending" | "done" | null> {
  return (await c.query<{ st: "pending" | "done" }>(`select status as st from offsession_charges where kind = 'plan' and ref_id = $1 and status in ('pending', 'done') and left(purpose, 16) = $2 order by status desc limit 1`,
    [planId, `periodo-${mes.slice(0, 7)}-`])).rows[0]?.st ?? null;
}
const evento = (c: PoolClient, op: string, es: string, en: string) => c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'plan_months', 'system', $2::jsonb)`, [op, JSON.stringify({ es, en })]);

/* Abre los meses que ya tocan: el siguiente nace pasado el día nominal del anterior, sea cual sea el estado del anterior. El que ya pasó entero sin su visita nace 'skipped' (lo parado
   no se cobra), y con una duda, 'review'. Solo planes activos de cada mes. Devuelve los que abrió; llamarla otra vez no abre nada más. */
export async function abrirMes(c: PoolClient, planId: string): Promise<{ mes: string; estado: EstadoMes }[]> {
  const p = await tomarPlan(c, planId), L: { mes: string; estado: EstadoMes }[] = [];
  if (!p || p.fijos || p.st !== "active") return L;
  let mes = (await c.query<{ m: string | null }>(`select max(month)::text as m from plan_months where plan_id = $1::bigint`, [planId])).rows[0]?.m ?? null;
  // Sin filas: un plan recién empezado abre el de su primera visita. Uno con historia espera su conversión: aquí parecería sin pagar.
  if (!mes && (p.vendido || !p.proxima)) return L;
  let nuevo = mes ? (diaNominal(p, mes) < p.hoy ? mesMas(mes) : null) : `${p.proxima!.slice(0, 7)}-01`;
  while (nuevo) {
    mes = nuevo;
    const V = (await c.query<{ id: string; clase: string; contada: string | null }>(
      `select v.id::text, x.clase, case when v.details ? 'cuenta' then x.dia::text end as contada from operations v
         cross join lateral (select (v.scheduled_at at time zone $3)::date as dia, plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone $3)::date, $4::date) as clase) x
        where v.kind = 'appointment' and v.details->>'plan' = $1 and x.clase <> 'fuera' and plan_mes_de_visita(v.details, v.scheduled_at, $3) = $2::date order by v.id`, [p.numero, mes, p.tz, p.hoy])).rows;
    const v = V[0], duda = (await conCobro(c, planId, mes)) === "done" ? "cobro_sin_aplicar" : V.length > 1 ? "dos_visitas" : v?.clase === "perdida" ? "nadie_sin_reponer" : v?.clase === "sin_marcar" ? "visita_sin_marcar" : null;
    const estado: EstadoMes = duda ? "review" : v || diaNominal(p, mes) >= p.hoy ? "open" : "skipped";
    await c.query(`insert into plan_months (plan_id, city_id, month, visit_op, counted_on, state, motivo) values ($1::bigint, $2, $3::date, $4::bigint, $5::date, $6, $7)`,
      [planId, p.ciudad, mes, v?.id ?? null, v?.contada ?? null, estado, duda ?? (estado === "skipped" ? "sin_visita" : v?.clase === "dada" ? "dada_por_cobrar" : "por_venir")]);
    await evento(c, p.op, `Mes ${mes.slice(0, 7)} del plan: ${estado === "open" ? "abierto" : estado === "skipped" ? "sin visita ni cobro" : "lo revisa To'Latino"}`, `Plan month ${mes.slice(0, 7)}: ${estado === "open" ? "open" : estado === "skipped" ? "no visit and no charge" : "To'Latino reviews it"}`);
    L.push({ mes, estado });
    nuevo = diaNominal(p, mes) < p.hoy ? mesMas(mes) : null;
  }
  return L;
}

/* «Usarla el mes que viene»: el pago de un mes cuya visita ya se quitó pasa a la primera fila posterior sin pagar y sin ningún cobro de ese mes, en camino ni hecho (si no hay, se crea la
   siguiente). La de origen queda 'moved' con su pago anotado. No si la visita sigue en pie o se dio, ni con una devolución o una disputa del pago. Dos a la vez = una. */
export type PorqueNo = "sin_plan" | "no_pagado" | "con_visita" | "disputa" | "devolucion_en_camino" | "devolucion_fallida" | "cobro_en_camino";
export async function pasarPago(c: PoolClient, planId: string, mes: string): Promise<{ ok: true; a: string } | { ok: false; porque: PorqueNo }> {
  const p = await tomarPlan(c, planId);
  if (!p || p.st === "cancelled") return { ok: false, porque: "sin_plan" };
  await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [planId]); // el de cobro-fuera › anotarCobro: ningún cobro nuevo se anota en medio
  const pago = (await c.query<{ pago: string }>(`select payment_id::text as pago from plan_months where plan_id = $1::bigint and month = $2::date and state = 'paid'`, [planId, mes])).rows[0]?.pago;
  if (!pago) return { ok: false, porque: "no_pagado" };
  // El pago, tomado: quien anota una devolución toma el mismo. Lo que se mira va en otra consulta, después de esperar.
  if (!(await c.query(`select 1 from payments where id = $1::bigint and status in ('captured', 'partially_refunded') for update`, [pago])).rowCount) return { ok: false, porque: "no_pagado" };
  const duda = (await c.query<{ d: PorqueNo | null }>(`select plan_pago_en_duda($1::bigint) as d`, [pago])).rows[0]!.d;
  if (duda) return { ok: false, porque: duda };
  if ((await c.query(`select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = $1 and plan_mes_de_visita(v.details, v.scheduled_at, $3) = $2::date
                         and plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone $3)::date, $4::date) not in ('fuera', 'perdida') limit 1`, [p.numero, mes, p.tz, p.hoy])).rowCount) return { ok: false, porque: "con_visita" };
  const F = (await c.query<{ id: string; mes: string; estado: EstadoMes }>(`select id::text, month::text as mes, state as estado from plan_months where plan_id = $1::bigint and month >= $2::date order by month for update`, [planId, mes])).rows;
  let id: string | null = null, a = "";
  for (const f of F) if (f.mes > mes && f.estado === "open" && !(await conCobro(c, planId, f.mes))) { id = f.id; a = f.mes; break; }
  if (!id) { a = mesMas(F[F.length - 1]!.mes); if (await conCobro(c, planId, a)) return { ok: false, porque: "cobro_en_camino" }; }
  await c.query(`update plan_months set state = 'moved', motivo = 'credito_movido' where plan_id = $1::bigint and month = $2::date and state = 'paid'`, [planId, mes]);
  if (id) await c.query(`update plan_months set state = 'paid', payment_id = $2::bigint, motivo = 'credito' where id = $1::bigint and state = 'open'`, [id, pago]);
  else await c.query(`insert into plan_months (plan_id, city_id, month, state, payment_id, motivo) values ($1::bigint, $2, $3::date, 'paid', $4::bigint, 'credito')`, [planId, p.ciudad, a, pago]);
  await evento(c, p.op, `Lo pagado de ${mes.slice(0, 7)} pasa a ${a.slice(0, 7)}: ese mes no se cobra`, `The ${mes.slice(0, 7)} payment moves to ${a.slice(0, 7)}: that month is not charged`);
  return { ok: true, a };
}

/* ── Pieza 3 · El estado del mes sigue a su pago ── */
/* ¿El mes de esta visita está en revisión? No es «pagada» y no se cobra, pero nada automático quita ni devuelve su visita: la decide el equipo. Sin fila, no. */
export async function enRevision(c: PoolClient, cita: string): Promise<boolean> {
  const v = await mesDeVisita(c, cita);
  return !!v && !!(await c.query(`select 1 from plan_months where plan_id = $1::bigint and month = $2::date and state = 'review'`, [v.plan, v.mes])).rowCount;
}
/* Las dudas que pone el pago (plan_pago_en_duda, 1270). Una fila en revisión por otra cosa (la conversión, el equipo) no la vuelve a «pagada» nadie de aquí. */
const DUDAS_DEL_PAGO = ["disputa", "devolucion_en_camino", "devolucion_fallida"];
const DICE: Record<string, [string, string]> = {
  disputa: ["en revisión: su cobro tiene una disputa con el banco", "in review: its charge has a bank dispute"],
  devolucion_en_camino: ["en revisión: se está devolviendo su cobro y su visita sigue en pie", "in review: its charge is being refunded and its visit still stands"],
  devolucion_fallida: ["en revisión: la devolución de su cobro falló", "in review: the refund of its charge failed"],
  devuelto: ["devuelto", "refunded"], devuelto_con_visita: ["devuelto, y su visita sigue en pie: lo revisa To'Latino", "refunded, and its visit still stands: To'Latino reviews it"],
  pagado: ["pagado", "paid"],
};
/* La ÚNICA que cambia el estado de una fila porque cambió su pago. La llama quien anota, confirma o ve fallar una devolución, o quien abre, mueve o cierra una disputa, DENTRO de
   su transacción y después de escribirlo. Mira cómo está el pago ahora, no qué pasó: dos llamadas, o en otro orden, dejan lo mismo.
   · Devuelto entero → 'refunded'. En disputa (abierta, perdida o aceptada) o con una devolución fallida sin resolver → 'review'. Con una devolución en camino → 'review' si su
     visita sigue en pie; si ya se dio o ya no está, la fila no cambia hasta que se confirme.
   · Sin dudas (se ganó la disputa, la devolución fue parcial) → vuelve a 'paid' solo si la revisión la puso el pago y nadie resolvió a mano ninguna devolución.
   · El caso del equipo (Colas «plan») se abre con la revisión, o si se devolvió entero con la visita en pie: nunca sale gratis sin que alguien lo decida. Se cierra solo al irse la duda.
   Un pago sin fila (el plan sin registro por mes, el de meses fijos, un cobro que llegó sin aplicarse) no toca nada. sinVisita: quien pide la devolución quita la visita en la misma
   transacción (cancelar el plan). Candados: el pago → su fila; nunca el plan. */
export async function mesSegunPago(c: PoolClient, pago: string | null, x: { sinVisita?: boolean } = {}): Promise<EstadoMes | null> {
  if (!pago) return null;
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const p = (await c.query<{ st: string }>(`select status as st from payments where id = $1::bigint and kind = 'plan' for update`, [pago])).rows[0];
  if (!p) return null;
  // En 'moved' el pago ya se fue a otro mes: esa fila no se toca. Uno en 'paid' o 'refunded' (la llave deja uno solo) va antes que uno en revisión.
  const m = (await c.query<{ id: string; mes: string; estado: EstadoMes; motivo: string; op: string; ciudad: string; negocio: string }>(
    `select m.id::text, m.month::text as mes, m.state as estado, m.motivo, s.operation_id::text as op, m.city_id as ciudad, s.business_id as negocio
       from plan_months m join plan_subscriptions s on s.id = m.plan_id where m.payment_id = $1::bigint and m.state in ('paid', 'refunded', 'review') order by m.state = 'review', m.id limit 1 for update of m`, [pago])).rows[0];
  if (!m) return null;
  // En pie: por venir, pasada sin que nadie dijera si se dio, o la próxima del plan que todavía no tiene su cita.
  const pie = !x.sinVisita && (await c.query<{ si: boolean }>(
    `select exists (select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number and plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone) = m.month
                       and plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone ci.timezone)::date, (now() at time zone ci.timezone)::date) in ('viva', 'sin_marcar'))
         or (s.status in ('active', 'paused') and s.next_visit_on >= (now() at time zone ci.timezone)::date and date_trunc('month', s.next_visit_on::timestamp)::date = m.month
             and not exists (select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number and (v.scheduled_at at time zone ci.timezone)::date = s.next_visit_on)) as si
       from plan_months m join plan_subscriptions s on s.id = m.plan_id join operations o on o.id = s.operation_id join cities ci on ci.id = m.city_id where m.id = $1::bigint`, [m.id])).rows[0]!.si;
  const q = (await c.query<{ duda: string | null; amano: boolean }>(`select plan_pago_en_duda($1::bigint) as duda,
      exists (select 1 from refunds r where r.payment_id = $1::bigint and (r.manual_at is not null or r.outside_at is not null or r.chargeback_at is not null)) as amano`, [pago])).rows[0]!;
  let a: { estado: "paid" | "refunded" | "review"; motivo: string } | null = null; // nunca 'open'
  if (p.st === "refunded") { if (m.motivo !== "dos_pagos" && m.estado !== "refunded") a = { estado: "refunded", motivo: pie ? "devuelto_con_visita" : "devuelto" }; } // con dos pagos en el mes, el otro sigue ahí
  else if (m.estado === "review" && !DUDAS_DEL_PAGO.includes(m.motivo)) a = null;
  else if (q.duda === "devolucion_en_camino") { if (pie) a = { estado: "review", motivo: q.duda }; }
  else if (q.duda) a = { estado: "review", motivo: q.duda };
  else if (m.estado === "review" && !q.amano) a = { estado: "paid", motivo: "pagado" };
  if (!a || (a.estado === m.estado && a.motivo === m.motivo)) return m.estado;
  await c.query(`update plan_months set state = $2, motivo = $3 where id = $1::bigint`, [m.id, a.estado, a.motivo]);
  const [es, en] = DICE[a.motivo]!;
  await evento(c, m.op, `Mes ${m.mes.slice(0, 7)} del plan: ${es}`, `Plan month ${m.mes.slice(0, 7)}: ${en}`);
  if (a.estado === "review" || a.motivo === "devuelto_con_visita")
    await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('plan', 'plan_month', $1, $2, $3, 'alta')
                   on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [m.id, m.negocio, m.ciudad]);
  else await c.query(`update queue_items set status = 'decided', decision = 'sola', reason = $2, decided_by = null, decided_at = now() where queue = 'plan' and subject_kind = 'plan_month' and subject_id = $1 and status = 'open'`,
    [m.id, `Se cerró sola: el mes quedó ${es}.`]);
  return a.estado;
}
