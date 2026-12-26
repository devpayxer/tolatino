import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso } from "./acceso-db";
import { PARADA_SQL } from "./plan-parada";
import { siguienteVisita } from "./planes";

/* 24 dic (KG + JP, pieza 1; dinero) · Un registro por mes de cada plan mensual del Hogar (plan_months, 1270). El cobro lo lleva lib/planes.ts y pieza 4: desde el 24 dic los planes nuevos nacen con sus filas (los vendidos antes, no); pieza 2:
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
/* El día del próximo cobro: el primero entre TODAS las filas 'open'. La cuenta es de la base (plan_dia_de_cobro, 1273), la misma con la que escribe la copia de plan_subscriptions. Una fila
   sin visita por venir, dada o contada no tiene día: no se cobra. */
export async function diaDeCobro(c: PoolClient, planId: string): Promise<{ mes: string; dia: string } | null> {
  return (await c.query<{ mes: string; dia: string }>(`select mes::text, dia::text from plan_dia_de_cobro($1::bigint)`, [planId])).rows[0] ?? null;
}
/* ¿Este plan lleva su registro por mes? Sin él (vendido antes, o de meses fijos) sigue con el cobro de siempre. */
export async function conMeses(c: Pick<PoolClient, "query">, planId: string): Promise<boolean> {
  return !!(await c.query(`select 1 from plan_months where plan_id = $1::bigint limit 1`, [planId])).rowCount;
}
/* La ÚNICA que pone al día la copia (next_charge_on), con el plan tomado por quien llama. El valor lo pone la base (plan_subs_copia_cobro, 1273): nadie puede escribir otro. */
export async function recalcular(c: PoolClient, planId: string): Promise<void> {
  await c.query(`update plan_subscriptions s set updated_at = now() where s.id = $1::bigint and exists (select 1 from plan_months m where m.plan_id = s.id)
                    and s.next_charge_on is distinct from (select d.dia from plan_dia_de_cobro(s.id) d)`, [planId]);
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
   no se cobra), y con una duda, 'review'. hasta: abre también hasta ese mes (el de la próxima visita); los de en medio que nadie visita (la persona los saltó) nacen 'skipped'. Solo planes activos de cada mes. Devuelve los que abrió; llamarla otra vez no abre nada más. */
export async function abrirMes(c: PoolClient, planId: string, hasta: string | null = null): Promise<{ mes: string; estado: EstadoMes }[]> {
  const p = await tomarPlan(c, planId), L: { mes: string; estado: EstadoMes }[] = [];
  if (!p || p.fijos || p.st !== "active") return L;
  let mes = (await c.query<{ m: string | null }>(`select max(month)::text as m from plan_months where plan_id = $1::bigint`, [planId])).rows[0]?.m ?? null;
  // Sin filas: un plan recién empezado abre el de su primera visita. Uno con historia espera su conversión: aquí parecería sin pagar.
  if (!mes && (p.vendido || !p.proxima)) return L;
  const sigue = (m: string) => (diaNominal(p, m) < p.hoy || (hasta !== null && m < hasta) ? mesMas(m) : null), porVenir = (m: string) => diaNominal(p, m) >= p.hoy && (hasta === null || m >= hasta);
  let nuevo = mes ? sigue(mes) : `${p.proxima!.slice(0, 7)}-01`;
  while (nuevo) {
    mes = nuevo;
    const V = (await c.query<{ id: string | null; clase: string; contada: string | null }>(
      `select case when ${PARADA_SQL("v")} then null else v.id::text end as id, x.clase, case when v.details ? 'cuenta' then x.dia::text end as contada from operations v
         cross join lateral (select (v.scheduled_at at time zone $3)::date as dia, plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone $3)::date, $4::date) as clase) x
        where v.kind = 'appointment' and v.details->>'plan' = $1 and x.clase <> 'fuera' and plan_mes_de_visita(v.details, v.scheduled_at, $3) = $2::date order by v.id`, [p.numero, mes, p.tz, p.hoy])).rows;
    const v = V[0], duda = (await conCobro(c, planId, mes)) === "done" ? "cobro_sin_aplicar" : V.length > 1 ? "dos_visitas" : v?.clase === "perdida" ? "nadie_sin_reponer" : v?.clase === "sin_marcar" ? "visita_sin_marcar" : null;
    const estado: EstadoMes = duda ? "review" : v || porVenir(mes) ? "open" : "skipped";
    await c.query(`insert into plan_months (plan_id, city_id, month, visit_op, counted_on, state, motivo) values ($1::bigint, $2, $3::date, $4::bigint, $5::date, $6, $7)`,
      [planId, p.ciudad, mes, v?.id ?? null, v?.contada ?? null, estado, duda ?? (estado === "skipped" ? "sin_visita" : v?.clase === "dada" ? "dada_por_cobrar" : "por_venir")]);
    await evento(c, p.op, `Mes ${mes.slice(0, 7)} del plan: ${estado === "open" ? "abierto" : estado === "skipped" ? "sin visita ni cobro" : "lo revisa To'Latino"}`, `Plan month ${mes.slice(0, 7)}: ${estado === "open" ? "open" : estado === "skipped" ? "no visit and no charge" : "To'Latino reviews it"}`);
    L.push({ mes, estado });
    nuevo = sigue(mes);
  }
  return L;
}

/* ── Pieza 4 · El motor: los meses del plan al día ── */
/* La fila abierta que se cierra sola: 'skipped' (ni visita ni cobro de ese mes) o 'review' (una duda: caso en Colas «plan»). Nunca a 'open', nunca desde otro estado. */
async function cerrarFila(c: PoolClient, id: string, estado: "skipped" | "review", motivo: string): Promise<boolean> {
  const f = (await c.query<{ mes: string; op: string; negocio: string; ciudad: string }>(`update plan_months m set state = $2, motivo = $3 from plan_subscriptions s where m.id = $1::bigint and m.state = 'open' and s.id = m.plan_id
      returning m.month::text as mes, s.operation_id::text as op, s.business_id as negocio, m.city_id as ciudad`, [id, estado, motivo])).rows[0];
  if (!f) return false;
  await evento(c, f.op, `Mes ${f.mes.slice(0, 7)} del plan: ${estado === "skipped" ? "sin visita ni cobro" : "lo revisa To'Latino"}`, `Plan month ${f.mes.slice(0, 7)}: ${estado === "skipped" ? "no visit and no charge" : "To'Latino reviews it"}`);
  if (estado === "review") await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('plan', 'plan_month', $1, $2, $3, 'alta')
                                          on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [id, f.negocio, f.ciudad]);
  return true;
}
/* Un mes que se debe y no se va a poder cobrar solo: a revisión. true si lo cambió esta llamada. */
export async function mesARevision(c: PoolClient, planId: string, mes: string, motivo: "sin_cobrar" | "cobro_sin_aplicar" | "nadie_sin_reponer"): Promise<boolean> {
  const id = (await c.query<{ id: string }>(`select id::text from plan_months where plan_id = $1::bigint and month = $2::date and state = 'open'`, [planId, mes])).rows[0]?.id;
  if (!id || !(await cerrarFila(c, id, "review", motivo))) return false;
  await recalcular(c, planId);
  return true;
}
/* Un mes pagado cuya visita no se puede reponer: venció sin que nadie dijera si se dio, o no había nadie (o se canceló tarde). A revisión, con su caso. true si lo cambió esta llamada. */
export async function mesPagadoARevision(c: PoolClient, planId: string, mes: string, motivo: "visita_sin_marcar" | "nadie_sin_reponer" = "visita_sin_marcar"): Promise<boolean> {
  const f = (await c.query<{ id: string; op: string; negocio: string; ciudad: string }>(`update plan_months m set state = 'review', motivo = $3 from plan_subscriptions s where m.plan_id = $1::bigint and m.month = $2::date and m.state = 'paid' and m.motivo <> 'equipo' and s.id = m.plan_id
      returning m.id::text, s.operation_id::text as op, s.business_id as negocio, m.city_id as ciudad`, [planId, mes, motivo])).rows[0];
  if (!f) return false;
  await evento(c, f.op, `Mes ${mes.slice(0, 7)} del plan: lo revisa To'Latino`, `Plan month ${mes.slice(0, 7)}: To'Latino reviews it`);
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('plan', 'plan_month', $1, $2, $3, 'alta') on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [f.id, f.negocio, f.ciudad]);
  return true;
}
type VisitaMes = { id: string; mes: string; clase: string; dia: string; contada: string | null; st: string; razon: string | null; repuesta: boolean; vuelve: boolean; parada: boolean; dijo: boolean };
/* Las que quitó el sistema al parar el plan: ese mes no se saltó. Las demás que se quitan (la persona, o el negocio sin poder reponer) cierran su mes. */
const DEL_SISTEMA = ["plan_pausa", "plan_sin_cuenta"];
async function visitasPorMes(c: PoolClient, p: Plan): Promise<VisitaMes[]> {
  return (await c.query<VisitaMes>(
    `select v.id::text, plan_mes_de_visita(v.details, v.scheduled_at, $2)::text as mes, x.clase, x.dia::text as dia, case when v.details ? 'cuenta' then x.dia::text end as contada, v.status as st, v.cancel_reason as razon, v.details ? 'repuestaPor' as repuesta, coalesce(v.details->>'repuestaVuelve', '') = 'true' as vuelve, ${PARADA_SQL("v")} as parada, v.details #>> '{sm,si}' is not null as dijo
       from operations v cross join lateral (select (v.scheduled_at at time zone $2)::date as dia, plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone $2)::date, $3::date) as clase) x
      where v.kind = 'appointment' and v.details->>'plan' = $1 order by v.id`, [p.numero, p.tz, p.hoy])).rows;
}
/* Pone los meses del plan al día: cada fila abierta con su visita, el mes que avanza, la visita que falta y el próximo cobro. La llama el barrido y cada cambio del plan, en su transacción
   (toma las citas del negocio y el plan). false: este plan no lleva registro por mes. Llamarla otra vez no cambia nada.
   · Cada fila 'open' sigue a la visita de su mes. Sin ninguna en pie, dada o contada: si se quitó (la persona, o el negocio y no se repuso) o el mes ya quedó atrás, 'skipped'; si pasó y nadie
     dijo si se dio, 'review'. La parada sin marcar (plan-parada) deja el mes abierto y sin día de cobro hasta que se sepa, y si vence, 'skipped'. La que quitó el sistema al parar el plan deja el mes abierto y sin día de cobro: al volver, sigue la próxima visita y lo de atrás no se cobra.
   · El plan activo: su próxima visita nunca queda en el pasado ni en un mes cerrado; se abren los meses que tocan y la visita que falta nace con su fila.
   · poner(fecha): crea la visita de ese día; false si la base todavía no la deja nacer. */
export async function alDia(c: PoolClient, planId: string, poner: (fecha: string) => Promise<boolean>): Promise<boolean> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const p = await tomarPlan(c, planId);
  if (!p || p.fijos || !(await conMeses(c, planId))) return false;
  const activo = p.st === "active", mesDe = (f: string) => `${f.slice(0, 7)}-01`;
  let next = p.proxima;
  if (activo && next) while (next < p.hoy) next = siguienteVisita(next, p.dow, p.nth, null);
  let V = await visitasPorMes(c, p);
  for (const f of await filasDelPlan(c, planId)) {
    if (f.estado !== "open" || (f.motivo === "equipo" && f.contada)) continue; // el equipo decidió cobrarlo: no se vuelve a dudar
    const M = V.filter((v) => v.mes === f.mes), en = M.filter((v) => v.clase !== "fuera"), v = en[0];
    if (en.length > 1) await cerrarFila(c, f.id, "review", "dos_visitas");
    else if (v?.clase === "perdida") await cerrarFila(c, f.id, "skipped", "sin_visita");
    else if (v) { const suya = v.parada ? null : v.id; if (suya !== f.visita || v.contada !== f.contada) await c.query(`update plan_months set visit_op = $2::bigint, counted_on = $3::date where id = $1::bigint`, [f.id, suya, v.contada]); }
    else {
      const ult = M.filter((x) => !x.repuesta).pop();
      if (ult?.st === "expired" && ult.parada && !ult.dijo) await cerrarFila(c, f.id, "skipped", "sin_visita");
      else if (ult?.st === "expired") await cerrarFila(c, f.id, "review", "visita_sin_marcar");
      else if ((ult && !DEL_SISTEMA.includes(ult.razon ?? "")) || p.st === "cancelled" || (next && f.mes < mesDe(next))) await cerrarFila(c, f.id, "skipped", "sin_visita");
    }
  }
  // Pagado y ya atrás, sin ninguna visita en pie, dada ni por marcar (el plan estuvo parado, o se quitó sin pasar por los botones) y sin una de repuesto que esté por volver: lo pagado sigue adelante, nunca se queda sin visita.
  if (activo && next) for (const f of await filasDelPlan(c, planId))
    if (f.estado === "paid" && f.mes < mesDe(next) && f.motivo !== "equipo" && !V.some((v) => v.mes === f.mes && (v.vuelve || v.clase !== "fuera" || (v.st === "expired" && !v.repuesta)))) await pasarPago(c, planId, f.mes);
  if (activo && next) {
    const cerrado = new Set((await filasDelPlan(c, planId)).filter((f) => ["skipped", "moved", "refunded"].includes(f.estado)).map((f) => f.mes));
    while (cerrado.has(mesDe(next))) next = siguienteVisita(next, p.dow, p.nth, null);
    if (next !== p.proxima) await c.query(`update plan_subscriptions set next_visit_on = $2::date, updated_at = now() where id = $1::bigint`, [planId, next]);
    await abrirMes(c, planId, mesDe(next));
    // La visita que falta: la del mes abierto (o ya pagado, y sin ninguna) de la próxima fecha. La que alguien quitó no vuelve; la que quitó el sistema al parar, sí.
    const f = (await filasDelPlan(c, planId)).find((x) => x.mes === mesDe(next!)), suyas = V.filter((v) => v.mes === f?.mes);
    if (f && (f.estado === "open" ? suyas.every((v) => v.st === "cancelled" && !v.repuesta && DEL_SISTEMA.includes(v.razon ?? "")) : f.estado === "paid" && !suyas.length) && (await poner(next))) {
      V = await visitasPorMes(c, p);
      const v = V.filter((x) => x.mes === f.mes && x.clase !== "fuera").pop();
      if (v) await c.query(`update plan_months set visit_op = $2::bigint where id = $1::bigint`, [f.id, v.id]);
    }
  }
  // Los «no» del banco son de un mes: si ese mes ya no se cobra, el siguiente empieza sin ellos.
  if (activo) await c.query(`update plan_subscriptions s set fail_count = 0, retry_on = null, updated_at = now() where s.id = $1::bigint and (s.fail_count > 0 or s.retry_on is not null)
      and exists (select 1 from (select substring(q.purpose from 9 for 7) as mes from offsession_charges q where q.kind = 'plan' and q.ref_id = s.id::text and q.status = 'failed' order by q.id desc limit 1) u
                   where not exists (select 1 from plan_months m where m.plan_id = s.id and m.state = 'open' and to_char(m.month, 'YYYY-MM') = u.mes))`, [planId]);
  await c.query(`update plan_subscriptions set month_check_at = null where id = $1::bigint and month_check_at is not null`, [planId]);
  await recalcular(c, planId);
  return true;
}
/* El plan se para (o vuelve de estar parado) porque una de sus partes no está (plan-parada): sus visitas con la hora ya pasada que nadie marcó, de un mes abierto y sin ningún cobro en camino ni hecho, quedan «paradas» (plan-parada).
   En la transacción de quien llama, con las citas del negocio y el plan tomados; después van los meses al día. Llamarla otra vez no cambia nada. */
export async function pararSinMarcar(c: PoolClient, planId: string): Promise<void> {
  await c.query(`update operations v set details = v.details || jsonb_build_object('parada', extract(epoch from v.scheduled_at)::bigint::text), updated_at = now()
      from plan_subscriptions s join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id
     where s.id = $1::bigint and v.kind = 'appointment' and v.details->>'plan' = o.number and v.status in ('pending', 'confirmed', 'change_proposed') and coalesce(v.status_detail, '') in ('', 'road') and v.scheduled_at <= now()
       and v.details->>'parada' is distinct from extract(epoch from v.scheduled_at)::bigint::text
       and exists (select 1 from plan_months m where m.plan_id = s.id and m.state = 'open' and m.month = plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone))
       and not exists (select 1 from offsession_charges q where q.kind = 'plan' and q.ref_id = s.id::text and q.status in ('pending', 'done')
                          and left(q.purpose, 16) = 'periodo-' || to_char(plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone), 'YYYY-MM') || '-')`, [planId]);
}
/* La visita nueva de un mes (la que repone a otra): su fila abierta la sigue desde ya, y el cobro va con ella. */
export async function visitaDelMes(c: PoolClient, planId: string, cita: string): Promise<void> {
  const v = await mesDeVisita(c, cita);
  if (!v || v.plan !== planId) return;
  await c.query(`update plan_months set visit_op = (select id from operations where number = $3 and kind = 'appointment'), counted_on = null where plan_id = $1::bigint and month = $2::date and state in ('open', 'paid')`, [planId, v.mes, cita]);
  await recalcular(c, planId);
}
/* ¿El mes que se quiere cobrar sigue libre? Se mira dentro del candado de anotarCobro: con un cobro en camino o hecho de ese mes (en los dos formatos de propósito) no se anota otro. */
export async function mesLibre(c: PoolClient, planId: string, mes: string): Promise<"pending" | "done" | null> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [planId]);
  return conCobro(c, planId, mes);
}
/* Cómo está el mes de un cobro (AAAA-MM). cobra: abierto y con su visita por venir, dada o contada (o de hoy para atrás sin marcar: su cobro ya había salido). sale: lo mismo sin la que nadie marcó, para uno que todavía no se mandó. */
export type MesDelCobro = { id: string; mes: string; estado: EstadoMes; cobra: boolean; sale: boolean; dada: boolean };
export async function mesDelCobro(c: Pick<PoolClient, "query">, planId: string, ym: string): Promise<MesDelCobro | null> {
  return (await c.query<MesDelCobro>(
    `select m.id::text, m.month::text as mes, m.state as estado, m.state = 'open' and (m.counted_on is not null or coalesce(x.clase in ('viva', 'dada', 'sin_marcar'), false)) as cobra,
            m.state = 'open' and (m.counted_on is not null or coalesce(x.clase in ('viva', 'dada'), false)) as sale, m.counted_on is not null or coalesce(x.clase = 'dada', false) as dada
       from plan_months m join cities ci on ci.id = m.city_id left join operations v on v.id = m.visit_op
       left join lateral (select plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone ci.timezone)::date, (now() at time zone ci.timezone)::date) as clase where v.id is not null) x on true
      where m.plan_id = $1::bigint and m.month = ($2 || '-01')::date`, [planId, ym])).rows[0] ?? null;
}
/* El cierre de un cobro sobre su mes, con el plan tomado, sus meses al día y el pago ya en el libro. 'pagado': la fila abierta queda con su pago (una disputa pudo llegar antes: mesSegunPago).
   'devolver': la visita de ese mes ya no está; la fila queda (o ya estaba) 'skipped' y quien llama anota la devolución entera en esta misma transacción. 'suelto': cualquier otra cosa (otro pago
   ya lo cubre, está en revisión, no hay fila): no se toca ninguna fila y decide el equipo. */
export async function cerrarMesCobrado(c: PoolClient, planId: string, ym: string, pago: string): Promise<"pagado" | "devolver" | "suelto"> {
  const m = await mesDelCobro(c, planId, ym);
  if (m?.cobra && (await c.query(`update plan_months set state = 'paid', payment_id = $2::bigint, motivo = 'pagado' where id = $1::bigint and state = 'open'`, [m.id, pago])).rowCount) {
    await c.query(`update plan_subscriptions set charges_ok = charges_ok + 1, fail_count = 0, retry_on = null, updated_at = now() where id = $1::bigint`, [planId]);
    await mesSegunPago(c, pago);
    await recalcular(c, planId);
    return "pagado";
  }
  if (m?.estado === "open") await cerrarFila(c, m.id, "skipped", "cobro_tarde");
  return m && (m.estado === "open" || m.estado === "skipped") ? "devolver" : "suelto";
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

/* ── Pieza 6a · Lo que decide el equipo ── */
/* La ÚNICA que escribe lo que una persona del equipo decidió sobre un mes (motivo 'equipo'): lib/plan-cola.ts, con todo tomado y el caso abierto. Solo sobre uno en revisión, o para dejar su
   motivo en uno ya devuelto o ya pasado a otro mes. 'open' se cobra en el día de la visita que se dio (contada): lo exige aquí, y la base solo lo deja con este motivo. */
export async function mesDelEquipo(c: PoolClient, id: string, x: { estado: "open"; visita: string; contada: string } | { estado: "paid" | "skipped" | "moved" | "refunded"; pago?: string | null; visita?: string | null }): Promise<boolean> {
  const f = (x.estado === "open"
    ? await c.query<{ mes: string; op: string }>(`update plan_months m set state = 'open', motivo = 'equipo', visit_op = $2::bigint, counted_on = $3::date from plan_subscriptions s where m.id = $1::bigint and m.state = 'review' and $3::date is not null and s.id = m.plan_id
        returning m.month::text as mes, s.operation_id::text as op`, [id, x.visita, x.contada])
    : await c.query<{ mes: string; op: string }>(`update plan_months m set state = $2, motivo = 'equipo', payment_id = coalesce($3::bigint, m.payment_id), visit_op = coalesce($4::bigint, m.visit_op) from plan_subscriptions s where m.id = $1::bigint
        and (m.state = 'review' or (m.state = $2 and m.state in ('refunded', 'moved'))) and s.id = m.plan_id returning m.month::text as mes, s.operation_id::text as op`, [id, x.estado, x.pago ?? null, x.visita ?? null])).rows[0];
  if (!f) return false;
  await evento(c, f.op, `Mes ${f.mes.slice(0, 7)} del plan: lo decidió To'Latino`, `Plan month ${f.mes.slice(0, 7)}: decided by To'Latino`);
  return true;
}
/* Un pago cobrado que no se había aplicado a su mes: cuenta como cualquier cobro hecho. */
export const pagoAplicado = (c: PoolClient, planId: string) => c.query(`update plan_subscriptions set charges_ok = charges_ok + 1, updated_at = now() where id = $1::bigint`, [planId]);

/* ── Pieza 3 · El estado del mes sigue a su pago ── */
/* ¿El mes de esta visita está en revisión? No es «pagada» y no se cobra, pero nada automático quita ni devuelve su visita: la decide el equipo. Sin fila, no. */
export async function enRevision(c: PoolClient, cita: string): Promise<boolean> {
  const v = await mesDeVisita(c, cita);
  return !!v && !!(await c.query(`select 1 from plan_months where plan_id = $1::bigint and month = $2::date and state = 'review'`, [v.plan, v.mes])).rowCount;
}
/* Las dudas que pone el pago (plan_pago_en_duda, 1270). Una fila en revisión por otra cosa (la conversión, el equipo) no la vuelve a «pagada» nadie de aquí. */
export const DUDAS_DEL_PAGO = ["disputa", "devolucion_en_camino", "devolucion_fallida"];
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
  // En pie: por venir, pasada sin que nadie dijera si se dio, o la próxima del plan que todavía no tiene su cita (nunca si la de ese mes ya se dio o contó).
  const pie = !x.sinVisita && (await c.query<{ si: boolean }>(
    `select exists (select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number and plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone) = m.month
                       and plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone ci.timezone)::date, (now() at time zone ci.timezone)::date) in ('viva', 'sin_marcar'))
         or (s.status in ('active', 'paused') and s.next_visit_on >= (now() at time zone ci.timezone)::date and date_trunc('month', s.next_visit_on::timestamp)::date = m.month
             and not exists (select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number and (v.scheduled_at at time zone ci.timezone)::date = s.next_visit_on)
             and not exists (select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = o.number and plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone) = m.month
                                and plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone ci.timezone)::date, (now() at time zone ci.timezone)::date) = 'dada')) as si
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
