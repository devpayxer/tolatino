import "server-only";
import type { PoolClient } from "pg";
import { tx } from "./db";
import { hayAcceso, ponerAcceso } from "./acceso-db";
import { contexto, gente, huecos, ocupadas } from "./citas";
import { franjas, puedeVisita } from "./visitas";
import { ENTORNO } from "./entorno";
import { alCancelar, moverHora, propuestaAbierta, SALIDA_SQL, YA_HAY_PROPUESTA, type Salida } from "./citas-salidas";
import { REPONEN_SQL } from "./cita-razones";
import { usd as money } from "./dinero-comun";
import { conMeses, filasDelPlan, mesPagadoARevision, pasarPago, type FilaMes } from "./plan-meses";
import { diaLargo, mesesAlDia, reponerVisita, siguienteVisita, visitaYaPagada, devolverMes, mandarDevolucion, avisarReposicion, COBROS_DEL_PLAN, diasParaReponer, LO_REVISA, soltarRepuestas, type Reposicion } from "./planes";

/* 24 dic (KG + JP, pieza 5; dinero) · Lo que la persona hace con las visitas de su plan, sobre el registro por mes (plan_months). Sin filas (vendidos antes) nada de aquí corre; en meses fijos,
   ninguna visita se salta: se cambia de día, sin límite de veces, hasta 60 días después de su fecha original (cambiarFija). Los cobros siguen igual.
   · A tiempo, sin pagar: la visita se quita y su mes se cierra, sin cobro. Pagada: se cambia de día o su pago pasa al mes que viene (plan-meses › pasarPago). Nunca se quita y se queda el pago.
   · Tarde o en camino: como «No había nadie»: la primera del mes se repone y la siguiente cuenta como hecha y se cobra una vez. Se dice antes; si al tocar ya es otra cosa, se vuelve a preguntar.
   · Saltar y pausar: lo mismo, sobre la visita por venir más próxima. S-110: la que ya se dio, empezó o contó no se toca, su mes se cobra en su día, y vale para la siguiente.
   · Cancelar el plan: cada mes pagado sin dar vuelve entero, una devolución por pago; lo dado sin pagar se cobra; tarde o en camino sigue en pie. Un mes en revisión no se toca.
   Candados: las citas del negocio → la visita → el plan → cobro-fuera → el pago → las filas. Guardián planUnMesUnPago. Prueba: pruebas/e2e/plan-meses-botones.cjs. */
type Bi = { es: string; en: string };
type No = { ok: false; msg: Bi };
const no = (es: string, en: string): No => ({ ok: false, msg: { es, en } });
const junta = (...L: Bi[]): Bi => ({ es: L.map((x) => x.es).join(" "), en: L.map((x) => x.en).join(" ") });
export const nombreMes = (mes: string): Bi => { const d = new Date(`${mes.slice(0, 7)}-01T12:00:00Z`), F = { month: "long", timeZone: "UTC" } as const; return { es: d.toLocaleDateString("es-US", F), en: d.toLocaleDateString("en-US", F) }; };
const mesDe = (f: string) => `${f.slice(0, 7)}-01`;
const REVISA = no("Ese mes lo está revisando To'Latino. Mientras, no se cambia desde aquí: escríbenos en Soporte si necesitas algo.", "To'Latino is reviewing that month. Meanwhile it cannot be changed here: write to us in Support if you need anything.");
const EN_CAMINO = no("El cobro de esa visita ya va en camino. Prueba en unos minutos.", "The charge for that visit is already on its way. Try again in a few minutes.");
const YA = no("Esa visita ya cambió. Actualiza la pantalla.", "That visit already changed. Refresh the screen.");

type P = { id: string; num: string; op: string; biz: string; uid: string; negocio: string; st: string; razon: string | null; pausaMes: boolean; next: string | null; dow: number; nth: number; fijos: boolean; hoy: string; tz: string; precio: number; fallos: number; ido: boolean; filas: boolean; cobraDesde: string | null };
type V = { id: string; num: string; st: string; detail: string; futura: boolean; dia: string; m: number; win: number; mes: string; det: Record<string, unknown>; cxh: number; razon: Salida["razon"]; tarde: boolean; estado: FilaMes["estado"] | null; pago: string | null; monto: number; camino: boolean };
/* El plan, tomado; quien llama ya tiene las citas de su negocio. */
async function plan(c: PoolClient, numero: string, tomar = true): Promise<P | null> {
  return (await c.query<P>(`select s.id::text, o.number as num, s.operation_id::text as op, s.business_id as biz, s.user_id::text as uid, b.name as negocio, s.status as st, s.pause_reason as razon, s.status = 'paused' and s.paused_until is not null as "pausaMes", s.next_visit_on::text as next, s.dow, s.nth,
        s.visit_months is not null as fijos, (now() at time zone ci.timezone)::date::text as hoy, ci.timezone as tz, s.price_cents as precio, s.fail_count::int as fallos, negocio_se_fue(s.business_id) as ido, exists (select 1 from plan_months m where m.plan_id = s.id) as filas,
        case when s.charges_ok = 0 then s.next_charge_on::text end as "cobraDesde" -- el día de su primer cobro, mientras no se haya hecho ninguno
      from plan_subscriptions s join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id join businesses b on b.id = s.business_id where o.number = $1 and o.kind = 'plan' ${tomar ? "for update of s" : ""}`, [numero])).rows[0] ?? null;
}
/* Las visitas del plan sin cerrar, de la más próxima en adelante (o una, por su id), con la fila de su mes y qué pasa si se cancela AHORA: la misma cuenta que la cita (citas-salidas › alCancelar).
   camino: el cobro de ese mes ya salió y todavía no contesta (el que espera a su banco no cuenta: lo cierra quien llama, como siempre). */
async function vivas(c: PoolClient, p: P, id: string | null = null): Promise<V[]> {
  const L = (await c.query<V & { mins_to: number; conf_tarde: boolean; fin: number; nl_min: number; ido: boolean }>(
    `select o.id::text, o.number as num, o.status as st, coalesce(o.status_detail, '') as detail, o.scheduled_at > now() as futura, (o.scheduled_at at time zone c.timezone)::date::text as dia,
            (extract(hour from o.scheduled_at at time zone c.timezone) * 60 + extract(minute from o.scheduled_at at time zone c.timezone))::int as m, coalesce(o.duration_min, 120) as win, plan_mes_de_visita(o.details, o.scheduled_at, c.timezone)::text as mes, o.details as det,
            coalesce(bp.cancel_free_h, 2) as cxh, floor(extract(epoch from o.scheduled_at - now()) / 60)::int as mins_to, ${SALIDA_SQL}, f.state as estado, f.payment_id::text as pago, coalesce(y.amount_cents - y.refunded_cents, $2::int) as monto,
            exists (select 1 from offsession_charges q where q.kind = 'plan' and q.ref_id = $3::bigint::text and q.status = 'pending' and left(q.purpose, 16) = 'periodo-' || to_char(plan_mes_de_visita(o.details, o.scheduled_at, c.timezone), 'YYYY-MM') || '-'
                      and not exists (select 1 from payment_actions pa where pa.base_idem = q.idem_key || '-cobro' and pa.status = 'pendiente' and pa.expires_at > now())) as camino
       from operations o join cities c on c.id = o.city_id left join booking_policies bp on bp.business_id = o.business_id
       left join plan_months f on f.plan_id = $3::bigint and f.month = plan_mes_de_visita(o.details, o.scheduled_at, c.timezone) left join payments y on y.id = f.payment_id
      where o.kind = 'appointment' and o.details->>'plan' = $1 and o.status in ('pending', 'confirmed', 'change_proposed') and ($4::bigint is null or o.id = $4::bigint) order by o.scheduled_at, o.id`, [p.num, p.precio, p.id, id])).rows;
  return L.map((v) => { const razon = alCancelar({ status: v.st, detail: v.detail || null, det: v.det, mins_to: v.mins_to, cxh: v.cxh, conf_tarde: v.conf_tarde, fin: v.fin, nl_min: v.nl_min, ido: v.ido, dep: 0, pay: null, amount: null, refunded: null }).razon; return { ...v, razon, tarde: razon === "tarde" || razon === "camino" }; });
}
/* ¿Qué pasa si se cancela tarde esta visita? La misma cuenta que planes › reponerVisita. «repone»: la gratis del mes, una, si hay dónde ponerla. «cuenta»: ya se usó, o el plan está cancelado o en pausa
   por la persona. «revisa»: tocaba reponerla y no hay dónde (sin días, o el plan parado por su tarjeta): lo decide el equipo. */
export type TardeQue = "repone" | "cuenta" | "revisa";
async function seRepone(c: PoolClient, p: P, v: V): Promise<TardeQue> {
  if (p.st === "cancelled" || p.pausaMes || v.det.reponePor === "nadie") return "cuenta";
  const usada = !!(await c.query(`select 1 from operations x where x.kind = 'appointment' and x.details->>'plan' = $1 and x.id <> $2::bigint and x.details->>'repuestaPor' = 'nadie' and plan_mes_de_visita(x.details, x.scheduled_at, $3) = $4::date limit 1`, [p.num, v.id, p.tz, v.mes])).rowCount;
  if (usada) return "cuenta";
  if (p.st !== "active" || !(v.estado === "paid" || (v.estado === "open" && (await c.query<{ si: boolean }>(`select persona_recibe($1::uuid) and not negocio_se_fue($2) as si`, [p.uid, p.biz])).rows[0]!.si))) return "revisa";
  const dias = await diasParaReponer(c, p, v.dia);
  // Un día con otra visita del plan no sirve (la misma regla que planes › crearVisita).
  return (await c.query(`select 1 from unnest($3::text[]) d where not exists (select 1 from operations x where x.kind = 'appointment' and x.details->>'plan' = $1 and x.id <> $4::bigint and (x.scheduled_at at time zone $2)::date = d::date and (x.status <> 'cancelled' or x.cancel_reason in ${REPONEN_SQL})) limit 1`, [p.num, p.tz, dias, v.id])).rowCount ? "repone" : "revisa";
}
export async function quitar(c: PoolClient, id: string, razon: "a_tiempo" | "tarde" | "plan" | "equipo", nota: Bi, uid: string, por: "user" | "admin" = "user"): Promise<void> {
  await c.query(`update operations set status = 'cancelled', cancelled_by = $3, cancelled_at = now(), cancel_reason = $2, details = details || '{"perdio": false}'::jsonb, updated_at = now() where id = $1::bigint and kind = 'appointment'`, [id, razon, por]);
  await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [id]);
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'cancelled', $4, $2, $3::jsonb)`, [id, uid, JSON.stringify(nota), por]);
}
const alDiaDe = (c: PoolClient, p: P) => mesesAlDia(c, { id: p.id, numero: p.num }, ENTORNO);
/* Dónde cae la visita de un mes: la que ya está puesta o, si todavía no, su día en el plan. */
async function diaDelMes(c: PoolClient, p: P, mes: string): Promise<string> {
  const v = (await c.query<{ dia: string }>(`select (scheduled_at at time zone $3)::date::text as dia from operations where kind = 'appointment' and details->>'plan' = $1 and plan_mes_de_visita(details, scheduled_at, $3) = $2::date and status in ('pending', 'confirmed', 'change_proposed', 'done') and not (details ? 'repuestaPor') order by id desc limit 1`, [p.num, mes, p.tz])).rows[0]?.dia;
  if (v) return v;
  const d = new Date(`${mes}T12:00:00Z`); d.setUTCDate(0);
  return siguienteVisita(d.toISOString().slice(0, 10), p.dow, p.nth, null);
}
/* El primer día del plan, después de `desde`, cuyo mes todavía puede tener su visita: ni cerrado, ni en revisión, ni con una dada, empezada o por marcar. conViva: tampoco el que ya la tiene puesta. */
async function libre(c: PoolClient, p: P, desde: string, conViva: boolean): Promise<string> {
  const X = new Set((await filasDelPlan(c, p.id)).filter((f) => !["open", "paid"].includes(f.estado)).map((f) => f.mes));
  for (const v of (await c.query<{ mes: string }>(`select distinct plan_mes_de_visita(v.details, v.scheduled_at, $2)::text as mes from operations v where v.kind = 'appointment' and v.details->>'plan' = $1
      and (plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone $2)::date, $3::date) in ('dada', 'sin_marcar', 'perdida') or ($4::boolean and v.status in ('pending', 'confirmed', 'change_proposed')))`, [p.num, p.tz, p.hoy, conViva])).rows) X.add(v.mes);
  let f = siguienteVisita(desde, p.dow, p.nth, null);
  while (X.has(mesDe(f))) f = siguienteVisita(f, p.dow, p.nth, null);
  return f;
}
const PORQUE: Record<string, No> = { disputa: REVISA, devolucion_en_camino: REVISA, devolucion_fallida: REVISA, cobro_en_camino: EN_CAMINO };
/* La visita que se quita a tiempo. Sin pagar: su mes se cierra. Pagada: en la misma transacción su pago pasa a otro mes; si no puede pasar, la visita se queda como estaba. */
async function quitarATiempo(c: PoolClient, p: P, v: V, uid: string, razon: "a_tiempo" | "plan"): Promise<{ ok: true; a: string | null } | No> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  if (v.estado === "review") return REVISA;
  if (v.camino) return EN_CAMINO;
  await c.query("savepoint quitar_visita");
  await quitar(c, v.id, razon, v.estado === "paid" ? { es: "Lo pagado pasa a otro mes", en: "The payment moves to another month" } : { es: "Quitó la visita a tiempo: ese mes no se cobra", en: "Removed the visit in time: that month is not charged" }, uid);
  if (v.estado !== "paid") { await c.query("release savepoint quitar_visita"); return { ok: true, a: null }; }
  const r = await pasarPago(c, p.id, v.mes);
  if (r.ok) { await c.query("release savepoint quitar_visita"); return { ok: true, a: r.a }; }
  await c.query("rollback to savepoint quitar_visita");
  return PORQUE[r.porque] ?? YA;
}
const pasa = (mes: string, dia: string, monto: number): Bi => ({ es: `Lo que ya pagaste de ${nombreMes(mes).es} (${money(monto)}) pasa a tu visita del ${diaLargo(dia).es}. Esa no se cobra otra vez.`, en: `What you already paid for ${nombreMes(mes).en} (${money(monto)}) moves to your visit on ${diaLargo(dia).en}. That one is not charged again.` });

/* ── Lo que dicen las pantallas antes de tocar ── */
export type VisitaPlan = {
  plan: string; mes: string; fijos: boolean; conFilas: boolean;
  pagada: boolean; monto: number;                         // lo cobrado que sigue en pie de su mes; sin pagar, lo que cuesta el mes
  estado: FilaMes["estado"] | null; tarde: Salida["razon"] | null; cxh: number;
  repone: TardeQue | null; puede: boolean; cancelado: boolean; // tarde: se repone, cuenta o lo revisa el equipo · puede: hay algo que hacer con ella desde aquí · cancelado: su plan ya no sigue
  pasoA: string | null;                                   // su pago pasó a la visita de este día
  fijo: { cobrado: number; devuelto: number; camino: number } | null; // meses fijos: lo cobrado para esta visita, y lo que ya volvió o va en camino
};
/* La visita de un plan, para «Cancelar» y para decir qué pasó con su dinero. null: no es de un plan. Solo lee; respeta a quien ya se declaró. */
export async function visitaDelPlan(c: PoolClient, cita: string): Promise<VisitaPlan | null> {
  const o = (await c.query<{ id: string; plan: string | null; tz: string; mes: string; viva: boolean }>(`select o.id::text, o.details->>'plan' as plan, c.timezone as tz, plan_mes_de_visita(o.details, o.scheduled_at, c.timezone)::text as mes, o.status in ('pending', 'confirmed', 'change_proposed') as viva
      from operations o join cities c on c.id = o.city_id where o.number = $1 and o.kind = 'appointment'`, [cita])).rows[0], p = o?.plan ? await plan(c, o.plan, false) : null;
  if (!o || !p) return null;
  const v = o.viva ? (await vivas(c, p, o.id))[0] : undefined;
  const f = (await c.query<{ estado: FilaMes["estado"]; monto: number; movido: string | null }>(`select f.state as estado, coalesce(case when f.state = 'refunded' then y.amount_cents else y.amount_cents - y.refunded_cents end, $3::int) as monto,
      (select z.month::text from plan_months z where f.state = 'moved' and z.plan_id = f.plan_id and z.payment_id = f.payment_id and z.month > f.month and z.state <> 'moved' limit 1) as movido
      from plan_months f left join payments y on y.id = f.payment_id where f.plan_id = $1::bigint and f.month = $2::date`, [p.id, o.mes, p.precio])).rows[0] ?? null;
  const pagada = await visitaYaPagada(c, cita);
  return { plan: p.num, mes: o.mes, fijos: p.fijos, conFilas: p.filas, pagada, monto: f?.monto ?? p.precio, estado: f?.estado ?? null, tarde: v?.razon ?? null, cxh: v?.cxh ?? 2, repone: v?.tarde && p.filas ? await seRepone(c, p, v) : null, fijo: p.fijos ? await cobradoFijo(c, p, o.id) : null,
    puede: !!v && (!v.detail || v.detail === "road") && (p.filas || (p.fijos && !v.detail && !v.tarde && v.futura)), cancelado: p.st === "cancelled", pasoA: f?.movido ? await diaDelMes(c, p, f.movido) : null };
}
/* Meses fijos · Los cobros de esta visita: los de después de la anterior (dada o en pie) y hasta su día original. null: ninguno. */
async function cobradoFijo(c: PoolClient, p: P, id: string): Promise<VisitaPlan["fijo"]> {
  const r = (await c.query<{ cobrado: number; devuelto: number; camino: number }>(
    `with s as (select s.id, s.operation_id as op, $3::text as tz from plan_subscriptions s where s.id = $1::bigint),
     v as (select o.id, coalesce(o.details->>'reponeDe', o.details->>'dia0', (o.scheduled_at at time zone $3)::date::text)::date as dia, plan_visita_clase(o.status, o.status_detail, o.details, (o.scheduled_at at time zone $3)::date, $4::date) as clase
             from operations o where o.kind = 'appointment' and o.details->>'plan' = $2),
     yo as (select v.dia, (select max(a.dia) from v a where a.id <> v.id and a.dia < v.dia and a.clase <> 'fuera') as antes from v where v.id = $5::bigint)
     select coalesce(sum(z.amount_cents), 0)::int as cobrado, coalesce(sum(z.refunded_cents), 0)::int as devuelto, coalesce(sum(cobro_devuelto(z.id) - z.refunded_cents), 0)::int as camino
       from s cross join yo cross join lateral ${COBROS_DEL_PLAN} z where z.desde <= yo.dia and (yo.antes is null or z.desde > yo.antes)`, [p.id, p.num, p.tz, p.hoy, id])).rows[0];
  return r && r.cobrado > 0 ? r : null;
}
/* La visita por venir más próxima de un plan, para «Saltar» y «Pausar»; y qué pasa si el plan se cancela ahora, sacado de sus filas. null: el plan no lleva registro por mes. */
export type PlanBotones = { cita: string | null; dia: string | null; mes: string | null; pagada: boolean; monto: number; tarde: boolean; revisa: boolean; alCancelar: Bi };
export async function botonesDelPlan(c: PoolClient, numero: string): Promise<PlanBotones | null> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const p = await plan(c, numero, false);
  if (!p?.filas) return null;
  const L = await vivas(c, p), v = L.find((x) => !x.detail && x.futura), F = await filasDelPlan(c, p.id), T: Bi[] = [];
  const D = p.st === "cancelled" ? [] : await porDevolver(c, p, L, F), total = D.reduce((n, d) => n + d.monto, 0);
  if (total) T.push({ es: `Te devolvemos ${money(total)}: ${D.length > 1 ? "lo pagado de las visitas que no se dan" : `lo que pagaste de ${nombreMes(D[0]!.mes).es}, que no se da`}.`, en: `We refund ${money(total)}: ${D.length > 1 ? "what you paid for the visits that will not happen" : `what you paid for ${nombreMes(D[0]!.mes).en}, which will not happen`}.` });
  for (const x of L) if (x.detail || (x.tarde && x.futura && !p.ido)) T.push(junta({ es: `La visita del ${diaLargo(x.dia).es} sigue en pie: ${x.detail ? "ya empezó" : `faltan menos de ${x.cxh} h`}.`, en: `The visit on ${diaLargo(x.dia).en} still stands: ${x.detail ? "it already started" : `less than ${x.cxh} h to go`}.` },
    x.estado === "open" ? { es: `Se cobran ${money(x.monto)}.`, en: `${money(x.monto)} is charged.` } : { es: "Ya está pagada.", en: "It is already paid for." }));
  for (const f of F) if (f.estado === "open" && f.visita && !L.some((x) => x.id === f.visita)) T.push({ es: `La visita de ${nombreMes(f.mes).es} ya se dio: se cobran ${money(p.precio)}.`, en: `The ${nombreMes(f.mes).en} visit already happened: ${money(p.precio)} is charged.` });
  if (F.some((f) => f.estado === "review")) T.push({ es: "Hay un mes en revisión: lo resuelve To'Latino.", en: "One month is in review: To'Latino resolves it." });
  T.push({ es: "Lo demás no se cobra y no hay más visitas.", en: "Nothing else is charged and there are no more visits." });
  return { cita: v?.num ?? null, dia: v?.dia ?? null, mes: v?.mes ?? null, pagada: v?.estado === "paid", monto: v?.monto ?? p.precio, tarde: !!v?.tarde, revisa: v?.estado === "review", alCancelar: junta(...T) };
}

/* ── Desde la cita ── */
/* «Cancelar» de una visita de un plan, antes de tocar nada (citas-flujo › citaCliente, con la cita tomada). null: sigue el camino de siempre. Sin pagar y a tiempo, sí; pagada o tarde, se dice qué hay. */
export async function antesDeCancelar(c: PoolClient, id: string, cita: string): Promise<No | null> {
  const o = (await c.query<{ plan: string | null }>(`select details->>'plan' as plan from operations where id = $1::bigint and kind = 'appointment'`, [id])).rows[0], p = o?.plan ? await plan(c, o.plan) : null;
  if (!p) return null;
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  if (p.fijos && (p.st !== "cancelled" || (await visitaYaPagada(c, cita)))) return { ok: false, msg: FIJA_NO_SALTA };
  if (!p.filas) return (await visitaYaPagada(c, cita)) ? no("Ya la pagaste: no la canceles. Escríbele al negocio o pide ayuda para cambiarla.", "You already paid for it: do not cancel it. Message the business or ask for help to change it.") : null;
  const v = (await vivas(c, p, id))[0];
  if (!v) return YA;
  if (v.estado === "review") return REVISA;
  if (v.camino) return EN_CAMINO;
  if (v.tarde) return no("Ya es tarde para cancelarla sin que cuente. Abre la visita: ahí ves qué pasa antes de confirmar.", "It is too late to cancel it without it counting. Open the visit: you see what happens before you confirm.");
  return v.estado === "paid" ? no("Ya pagaste este mes. Abre la visita para cambiarla de día o usarla el mes que viene.", "You already paid for this month. Open the visit to change its day or use it next month.") : null;
}
/* La visita se acaba de cerrar: su mes, su cobro y la próxima, en la misma transacción. */
export async function trasCerrar(c: PoolClient, id: string): Promise<void> {
  const n = (await c.query<{ plan: string | null }>(`select details->>'plan' as plan from operations where id = $1::bigint`, [id])).rows[0]?.plan, p = n ? await plan(c, n) : null;
  if (p?.filas) await alDiaDe(c, p);
}
export type QueVisita = "mes" | "tarde" | "cambiar" | "devolver";
/* «mes»: usarla el mes que viene · «tarde»: cancelarla sabiendo que se repone o cuenta (visto: lo que dijo la pantalla) · «cambiar»: ¿se puede ir a cambiar el día? · «devolver»: la pagada de un plan ya cancelado. */
export async function visitaPlanCliente(userId: string, cita: string, que: QueVisita, visto?: TardeQue): Promise<{ ok: true; dicho: Bi | null } | No> {
  if (!/^C-\d{1,10}$/.test(cita)) return no("Esa visita no existe.", "That visit does not exist.");
  let rep: Reposicion | null = null, dev: string | null = null, num = "", tpl: { tpl: string; v: Record<string, Bi | string> } | null = null, alNegocio: Bi | null = null;
  const r = await tx(async (c): Promise<{ ok: true; dicho: Bi | null } | No> => {
    await ponerAcceso(c, { sistema: "planes" });
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || business_id)) from operations where number = $1 and user_id = $2`, [cita, userId]);
    const o = (await c.query<{ id: string; plan: string | null; svc: string; svc_en: string }>(`select id::text, details->>'plan' as plan, details#>>'{svc,es}' as svc, coalesce(nullif(details#>>'{svc,en}', ''), details#>>'{svc,es}') as svc_en from operations where number = $1 and user_id = $2 and kind = 'appointment' for update`, [cita, userId])).rows[0];
    const p = o?.plan ? await plan(c, o.plan) : null;
    if (!o || !p) return no("Esa visita no existe.", "That visit does not exist.");
    num = p.num;
    const svc: Bi = { es: o.svc, en: o.svc_en }, v = (await vivas(c, p, o.id))[0];
    if (!v || (v.detail && v.detail !== "road")) return YA;
    if (p.fijos) return { ok: false, msg: FIJA_NO_SALTA };
    if (!p.filas) return YA;
    if (v.estado === "review") return REVISA;
    if (que === "tarde") {
      if (!v.tarde) return no("Todavía estás a tiempo. Actualiza la pantalla.", "You are still in time. Refresh the screen.");
      const si = await seRepone(c, p, v), cobro: Bi = v.estado === "paid" ? { es: "Ya está pagada.", en: "It is already paid for." } : { es: `Se cobran ${money(v.monto)} el ${diaLargo(v.dia).es}.`, en: `${money(v.monto)} is charged on ${diaLargo(v.dia).en}.` };
      if (visto !== si) return { ok: false, msg: si === "revisa" ? { es: "Esta no se puede poner otro día: la revisa To'Latino. Actualiza la pantalla y decide otra vez.", en: "This one cannot be set on another day: To'Latino reviews it. Refresh the screen and decide again." } : si === "repone" ? { es: "Esta sí se repone: actualiza la pantalla y decide otra vez.", en: "This one is made up: refresh the screen and decide again." } : { es: "Esta ya no se repone: cuenta como hecha. Actualiza la pantalla y decide otra vez.", en: "This one is no longer made up: it counts as done. Refresh the screen and decide again." } };
      await c.query("savepoint cancelar_tarde");
      await quitar(c, v.id, "tarde", si === "revisa" ? { es: "Canceló tarde: lo revisa To'Latino", en: "Cancelled late: To'Latino reviews it" } : si === "repone" ? { es: "Canceló tarde: se repone", en: "Cancelled late: it is made up" } : { es: "Canceló tarde: cuenta como hecha", en: "Cancelled late: it counts as done" }, userId);
      rep = await reponerVisita(c, v.id, "nadie");
      // Lo que se leyó es lo que pasa: si al hacerlo salió otra cosa, no se cancela y se vuelve a preguntar.
      if ((rep.repone ? "repone" : rep.cuenta ? "cuenta" : rep.dev || rep.sinCobro ? null : "revisa") !== si) { rep = null; await c.query("rollback to savepoint cancelar_tarde"); return YA; }
      await c.query("release savepoint cancelar_tarde");
      await alDiaDe(c, p);
      const sigue: Bi = rep.repone && rep.dia ? { es: `Tu plan la repone una vez al mes: la nueva es el ${diaLargo(rep.dia).es}. Si vuelve a pasar este mes, cuenta como hecha.`, en: `Your plan makes it up once a month: the new one is on ${diaLargo(rep.dia).en}. If it happens again this month, it counts as done.` }
        : rep.cuenta ? junta({ es: "Esta cuenta como hecha.", en: "This one counts as done." }, cobro) : junta({ es: "No se pudo poner otra fecha.", en: "No other date could be set." }, LO_REVISA);
      if (!rep.perdida) tpl = { tpl: "plan_tarde", v: { negocio: p.negocio, dia: diaLargo(v.dia), sigue } };
      alNegocio = { es: `canceló tarde su visita del ${diaLargo(v.dia).es}; ${rep.repone && rep.dia ? `se repone el ${diaLargo(rep.dia).es}` : rep.cuenta ? "cuenta como hecha" : "no se pudo reponer y lo revisa To'Latino"}`, en: `cancelled the visit on ${diaLargo(v.dia).en} late; ${rep.repone && rep.dia ? `it is made up on ${diaLargo(rep.dia).en}` : rep.cuenta ? "it counts as done" : "it could not be made up and To'Latino reviews it"}` };
      return { ok: true, dicho: sigue };
    }
    if (v.camino) return EN_CAMINO;
    if (que === "cambiar") return { ok: true, dicho: null };
    if (v.tarde || !v.futura) return no(`Faltan menos de ${v.cxh} h: ya no se puede pasar al mes que viene.`, `Less than ${v.cxh} h to go: it can no longer move to next month.`);
    if (v.estado !== "paid") return no("Esta visita no está pagada: puedes cancelarla y no se cobra.", "This visit is not paid for: you can cancel it and nothing is charged.");
    if (p.st === "cancelled") {
      if (que !== "devolver") return no("Tu plan ya está cancelado: si no la quieres, te devolvemos lo que pagaste.", "Your plan is already cancelled: if you do not want it, we refund what you paid.");
      await c.query("savepoint devolver_visita");
      await quitar(c, v.id, "plan", { es: "Quitó la visita pagada de un plan cancelado: se devuelve", en: "Removed the paid visit of a cancelled plan: it is refunded" }, userId);
      dev = await devolverMes(c, { id: p.id, numero: p.num }, v.pago!, `Plan ${p.num} cancelado: la visita pagada no se dio`);
      if (!dev) { await c.query("rollback to savepoint devolver_visita"); return REVISA; }
      await c.query("release savepoint devolver_visita");
      alNegocio = { es: `quitó su visita del ${diaLargo(v.dia).es}`, en: `removed the visit on ${diaLargo(v.dia).en}` };
      return { ok: true, dicho: { es: `Listo: te devolvemos ${money(v.monto)} a tu tarjeta.`, en: `Done: we refund ${money(v.monto)} to your card.` } };
    }
    if (que !== "mes") return YA;
    const q = await quitarATiempo(c, p, v, userId, "plan");
    if (!q.ok) return q;
    await alDiaDe(c, p);
    const dia = await diaDelMes(c, p, q.a!);
    tpl = { tpl: "plan_pago_pasa", v: { plan: svc, dia: diaLargo(dia) } };
    alNegocio = { es: `quitó la visita del ${diaLargo(v.dia).es}; lo pagado pasa a la del ${diaLargo(dia).es}`, en: `removed the visit on ${diaLargo(v.dia).en}; the payment moves to the one on ${diaLargo(dia).en}` };
    return { ok: true, dicho: pasa(v.mes, dia, v.monto) };
  });
  if (!r.ok) return r;
  const av = await import("./avisos"), x = tpl as { tpl: string; v: Record<string, Bi | string> } | null, dv = dev as string | null, rp = rep as Reposicion | null, an = alNegocio as Bi | null;
  if (dv) await mandarDevolucion(dv, { id: "", numero: num });
  if (x) await av.avisar(userId, x.tpl, x.v, { href: `/plan/${num}`, ref: ["plan", num] });
  else if (rp) await avisarReposicion(cita, rp, "otro");
  if (an) await (await import("./citas-flujo")).AVISOS.negocio(cita, "biz_plan_cambio", { que: an, plan: num }, { unaVez: `plan_visita:${que}:${cita}:${r.dicho?.es.length ?? 0}` });
  return r;
}
/* ── Meses fijos: no se salta ninguna visita, se cambia de día ── */
export const DIAS_FIJA = 60;
export const FIJA_NO_SALTA: Bi = { es: `En este plan no se salta la visita, porque la vas pagando cada mes: cámbiala de día, hasta ${DIAS_FIJA} días después.`, en: `On this plan a visit is not skipped, because you pay for it every month: change its day, up to ${DIAS_FIJA} days later.` };
const masDias = (f: string, n: number) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
/* Los días que tiene una visita de meses fijos: desde hoy (si está lejos, desde 60 antes: HGR-59) hasta 60 después de su fecha ORIGINAL (details.dia0, que pone la base la primera vez que se mueve), con las franjas libres de su misma persona del equipo. */
async function agendaFija(c: PoolClient, p: P, v: V): Promise<{ ok: true; original: string; hasta: string; dias: { ymd: string; sl: { m: number; free: boolean }[] }[] } | No> {
  if (v.tarde || !v.futura) return no(`Faltan menos de ${v.cxh} h: ya no se puede cambiar de día.`, `Less than ${v.cxh} h to go: its day can no longer be changed.`);
  const abierta = await propuestaAbierta(c, v.id);
  if (abierta) return { ok: false, msg: YA_HAY_PROPUESTA[abierta] };
  const o = (await c.query<{ mid: string | null; dur: number; buf: number }>(`select member_id::text as mid, coalesce(duration_min, 120)::int as dur, buffer_min::int as buf from operations where id = $1::bigint`, [v.id])).rows[0]!;
  const original = typeof v.det.dia0 === "string" ? v.det.dia0 : v.dia, hasta = masDias(original, DIAS_FIJA), plazo = Math.max(DIAS_FIJA, diasEntre(p.hoy, hasta)); // días cerrados y otras visitas se miran hasta el último que se ofrece
  const x = await contexto(c, p.biz, ["NEG-HOGAR"], { loAceptado: true }, plazo), per = x && (await puedeVisita(c, x)) !== "pausa" ? (await gente(c, x)).find((z) => z.id === o.mid) : undefined; // el plan pone sus visitas sin pedir el módulo de citas ni que esa persona reciba en línea: cambiarlas, tampoco
  if (!x || !per) return no("Este negocio no cambia citas en línea por ahora. Llama o escríbele.", "This business is not changing bookings online right now. Call or message them.");
  const occ = await ocupadas(c, x, v.id, false, plazo);
  // Un día, una visita del plan: ni la de otra ya puesta, ni el día en que toca la siguiente.
  const otras = new Set((await c.query<{ d: string }>(`select (scheduled_at at time zone $3)::date::text as d from operations where kind = 'appointment' and details->>'plan' = $1 and id <> $2::bigint and status in ('pending', 'confirmed', 'change_proposed', 'done')`, [p.num, v.id, p.tz])).rows.map((z) => z.d));
  if (p.next && p.next !== original) otras.add(p.next);
  // La primera visita no se adelanta a su primer cobro: ese día no se mueve (los meses fijos se cobran siempre el mismo día).
  const dias = [], desde = Math.max(0, diasEntre(x.hoy, original) - DIAS_FIJA, p.cobraDesde ? diasEntre(x.hoy, p.cobraDesde) : 0);
  for (let k = desde, ymd = masDias(x.hoy, k); ymd <= hasta; k++, ymd = masDias(x.hoy, k)) dias.push({ ymd, sl: otras.has(ymd) ? [] : franjas(huecos(x, [per], k, o.dur, o.buf, occ)).map((h) => ({ m: h.m, free: h.free && !(ymd === v.dia && h.m === v.m) })) });
  // El negocio no tiene horario puesto: la hora de siempre de la visita, el día que esté libre.
  if (!dias.some((d) => d.sl.length)) for (const d of dias) if (d.ymd > x.hoy && d.ymd !== v.dia && !(x.cerradoHasta && d.ymd <= x.cerradoHasta) && !x.especiales.some((z) => z.closed && z.desde <= d.ymd && d.ymd <= z.hasta) && !otras.has(d.ymd)) d.sl.push({ m: v.m, free: !occ.some((z) => z.m === per.id && z.ymd === d.ymd && v.m < z.e && z.s < v.m + o.dur + o.buf) });
  return { ok: true, original, hasta, dias };
}
export type DiasFija = { ok: true; hasta: string; dias: { ymd: string; sl: { m: number; free: boolean }[] }[] } | No;
/* Lo que se puede escoger, para la hoja (solo lee). */
export async function diasFija(userId: string, cita: string): Promise<DiasFija> {
  return tx(async (c): Promise<DiasFija> => {
    await ponerAcceso(c, { sistema: "planes" });
    const o = (await c.query<{ id: string; plan: string | null }>(`select id::text, details->>'plan' as plan from operations where number = $1 and user_id = $2 and kind = 'appointment'`, [cita, userId])).rows[0], p = o?.plan ? await plan(c, o.plan, false) : null;
    if (!o || !p?.fijos) return no("Esa visita no existe.", "That visit does not exist.");
    const v = (await vivas(c, p, o.id))[0];
    if (!v || v.detail) return YA;
    const A = await agendaFija(c, p, v);
    return A.ok ? { ok: true, hasta: A.hasta, dias: A.dias } : A;
  });
}
/* Cambiar de día una visita de meses fijos, sin límite de veces. El servidor vuelve a mirar el tope y la franja con las citas del negocio tomadas. Sigue siendo la de su mes (reponeDe) y los cobros no cambian. */
export async function cambiarFija(userId: string, cita: string, ymd: string, m: number): Promise<{ ok: true; dicho: Bi } | No> {
  if (!/^C-\d{1,10}$/.test(cita) || !/^\d{4}-\d{2}-\d{2}$/.test(ymd) || !Number.isInteger(m)) return no("Elige día y hora.", "Choose day and time.");
  let que: Bi | null = null, num = "";
  const r = await tx(async (c): Promise<{ ok: true; dicho: Bi } | No> => {
    await ponerAcceso(c, { sistema: "planes" });
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || business_id)) from operations where number = $1 and user_id = $2`, [cita, userId]);
    const o = (await c.query<{ id: string; plan: string | null }>(`select id::text, details->>'plan' as plan from operations where number = $1 and user_id = $2 and kind = 'appointment' for update`, [cita, userId])).rows[0], p = o?.plan ? await plan(c, o.plan) : null;
    if (!o || !p?.fijos) return no("Esa visita no existe.", "That visit does not exist.");
    const v = (await vivas(c, p, o.id))[0];
    if (!v || v.detail) return YA;
    if (ymd === v.dia && m === v.m) return no("Esa es la hora que ya tienes. Elige otra.", "That is the time you already have. Pick another.");
    const A = await agendaFija(c, p, v);
    if (!A.ok) return A;
    if (ymd > A.hasta) return no(`Puede ser hasta el ${diaLargo(A.hasta).es}: ${DIAS_FIJA} días después de su fecha.`, `It can be up to ${diaLargo(A.hasta).en}: ${DIAS_FIJA} days after its date.`);
    if (!A.dias.find((d) => d.ymd === ymd)?.sl.some((h) => h.m === m && h.free)) return no("Esa franja ya no está libre. Elige otra.", "That window is no longer open. Pick another.");
    if (!(await moverHora(c, { id: v.id, ymd, m, tz: p.tz, por: { evento: "changed", actor: "user", id: userId, nota: { es: "Cambió de día la visita del plan", en: "Changed the day of the plan visit" } } }))) return YA;
    await c.query(`update operations set details = details || jsonb_build_object('otroDia', true, 'reponeDe', coalesce(details->>'reponeDe', $2::text)) where id = $1::bigint and kind = 'appointment'`, [v.id, A.original]);
    // La próxima del plan deja de ser la que se movió: si no, el barrido pondría otra en su día. La que repone a otra no es la próxima.
    if (p.next && p.next <= A.original && !v.det.repone) await c.query(`update plan_subscriptions s set next_visit_on = $2::date, updated_at = now() where s.id = $1::bigint and s.status <> 'cancelled'`, [p.id, siguienteVisita(A.original, p.dow, p.nth, (await c.query<{ m: number[] }>(`select visit_months as m from plan_subscriptions where id = $1::bigint`, [p.id])).rows[0]!.m)]);
    num = p.num; que = { es: `cambió su visita del ${diaLargo(v.dia).es} al ${diaLargo(ymd).es}`, en: `moved the visit from ${diaLargo(v.dia).en} to ${diaLargo(ymd).en}` };
    return { ok: true, dicho: { es: `Listo: tu visita es el ${diaLargo(ymd).es}. Tus cobros no cambian.`, en: `Done: your visit is on ${diaLargo(ymd).en}. Your charges do not change.` } };
  });
  if (r.ok && que) await (await import("./citas-flujo")).AVISOS.negocio(cita, "biz_plan_cambio", { que, plan: num }, { unaVez: `plan_dia:${cita}:${ymd}:${m}:${Date.now()}` });
  return r;
}

/* ── Desde el plan ── */
export type ResPlan = { ok: true; dicho: Bi; que: Bi; vuelve: string | null; pasoA: string | null } | No;
/* Saltar o pausar un mes, con el plan tomado (planes › planCliente). */
export async function saltarOPausar(c: PoolClient, uid: string, numero: string, que: "saltar" | "pausar"): Promise<ResPlan> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const p = (await plan(c, numero))!, v = (await vivas(c, p)).find((x) => !x.detail && x.futura);
  if (p.st !== "active" || !p.next) return no("Este plan no está activo.", "This plan is not active.");
  let hecho: Bi, a: string | null = null, sig: string | null = null;
  const cierra = (mes: string): Bi => ({ es: `${nombreMes(mes).es.replace(/^./, (x) => x.toUpperCase())} no se cobra.`, en: `${nombreMes(mes).en} is not charged.` });
  if (v) {
    if (v.tarde) return no(`Faltan menos de ${v.cxh} h para tu visita del ${diaLargo(v.dia).es}: ya no se ${que === "saltar" ? "salta" : "pausa"} desde aquí. Ábrela para ver qué pasa si la cancelas.`, `Less than ${v.cxh} h to go for your visit on ${diaLargo(v.dia).en}: it can no longer be ${que === "saltar" ? "skipped" : "paused"} here. Open it to see what happens if you cancel it.`);
    const q = await quitarATiempo(c, p, v, uid, "plan");
    if (!q.ok) return q;
    a = q.a;
    hecho = junta({ es: `Listo: la visita del ${diaLargo(v.dia).es} no va.`, en: `Done: the visit on ${diaLargo(v.dia).en} is off.` }, a ? pasa(v.mes, await diaDelMes(c, p, a), v.monto) : cierra(v.mes));
  } else {
    // S-110 · La de este mes ya se dio, empezó o contó: se salta la siguiente, que todavía no está puesta.
    const ayer = new Date(`${p.next < p.hoy ? p.hoy : p.next}T12:00:00Z`); ayer.setUTCDate(ayer.getUTCDate() - 1);
    sig = await libre(c, p, ayer.toISOString().slice(0, 10), true);
    const f = (await filasDelPlan(c, p.id)).find((x) => x.mes === mesDe(sig!));
    if (f?.estado === "paid") { const r = await pasarPago(c, p.id, f.mes); if (!r.ok) return PORQUE[r.porque] ?? YA; a = r.a; }
    hecho = junta({ es: `Listo: la visita del ${diaLargo(sig).es} no va.`, en: `Done: the visit on ${diaLargo(sig).en} is off.` }, a ? pasa(mesDe(sig), await diaDelMes(c, p, a), p.precio) : cierra(mesDe(sig)));
  }
  let vuelve: string | null = null;
  if (que === "pausar") {
    // El mes que se quita queda cerrado antes de mirar cuándo vuelve: con su próxima visita puesta o, si no hay, con el primer mes que todavía puede tenerla.
    const de = v && v.mes === mesDe(p.next) ? p.next : v ? null : sig, desde = de ?? (() => { const d = new Date(`${p.hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })();
    let nx = await libre(c, p, desde, false);
    if (v && !a) while (mesDe(nx) === v.mes) nx = await libre(c, p, nx, false);
    const puesta = (await vivas(c, p)).find((x) => !x.detail && x.futura)?.dia ?? null;
    vuelve = puesta && puesta < nx ? puesta : nx;
    await c.query(`update plan_subscriptions set status = 'paused', paused_until = $2::date, next_visit_on = $3::date, updated_at = now() where id = $1::bigint`, [p.id, vuelve, nx]);
  } else if (sig) await c.query(`update plan_subscriptions set next_visit_on = $2::date, updated_at = now() where id = $1::bigint`, [p.id, siguienteVisita(sig, p.dow, p.nth, null)]);
  await alDiaDe(c, p);
  const quien = v?.dia ?? sig!;
  return { ok: true, vuelve, pasoA: a ? await diaDelMes(c, p, a) : null, dicho: vuelve ? junta(hecho, { es: `Tu plan vuelve el ${diaLargo(vuelve).es}.`, en: `Your plan resumes on ${diaLargo(vuelve).en}.` }) : hecho,
    que: que === "pausar" ? { es: `pausó un mes: no va la visita del ${diaLargo(quien).es}`, en: `paused for a month: the visit on ${diaLargo(quien).en} is off` } : { es: `saltó la visita del ${diaLargo(quien).es}`, en: `skipped the visit on ${diaLargo(quien).en}` } };
}
/* Volver de una pausa: la próxima visita es la primera de un mes que todavía puede tenerla; ninguno de atrás vuelve. */
export async function proximaAlVolver(c: PoolClient, numero: string): Promise<string> { const p = (await plan(c, numero))!; return libre(c, p, p.hoy, true); }

type Debe = { mes: string; pago: string; monto: number; visita: V | null };
/* Lo pagado que no se va a dar si el plan se cancela ahora: su visita se quita a tiempo (o el negocio ya no está), o no tiene ninguna. Nunca un mes en revisión, ni una dada, empezada, tarde o por marcar. */
async function porDevolver(c: PoolClient, p: P, L: V[], F: FilaMes[]): Promise<Debe[]> {
  const D: Debe[] = [];
  for (const f of F) {
    if (f.estado !== "paid") continue;
    if (f.motivo === "equipo") continue; // ya lo decidió el equipo: se dio, o su devolución va en camino
    const v = L.find((x) => x.mes === f.mes), monto = (await c.query<{ n: number }>(`select amount_cents - refunded_cents as n from payments where id = $1::bigint`, [f.pago])).rows[0]?.n ?? 0;
    if (v) { if (!v.detail && v.futura && (!v.tarde || p.ido)) D.push({ mes: f.mes, pago: f.pago!, monto, visita: v }); continue; }
    const q = (await c.query<{ dada: boolean; vencida: boolean }>(`select coalesce(bool_or(plan_visita_clase(v.status, v.status_detail, v.details, (v.scheduled_at at time zone $3)::date, $4::date) in ('dada', 'sin_marcar')), false) as dada, coalesce(bool_or(v.status = 'expired' and not v.details ? 'repuestaPor'), false) as vencida
        from operations v where v.kind = 'appointment' and v.details->>'plan' = $1 and plan_mes_de_visita(v.details, v.scheduled_at, $3) = $2::date`, [p.num, f.mes, p.tz, p.hoy])).rows[0]!;
    if (!q.dada && !q.vencida) D.push({ mes: f.mes, pago: f.pago!, monto, visita: null });
  }
  return D;
}
/* Cancelar el plan (caso 7), con el plan tomado y antes de cerrarlo: quita lo que no se da y deja anotada una devolución entera por pago. trabados: los pagos que no se pudieron anotar (su visita se queda). */
export async function vaciarPlan(c: PoolClient, uid: string, numero: string): Promise<{ devs: string[]; total: number; trabados: { mes: string; pago: string; monto: number }[]; dudas: string[] }> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const p = (await plan(c, numero))!, L = await vivas(c, p), F = await filasDelPlan(c, p.id), devs: string[] = [], trabados: { mes: string; pago: string; monto: number }[] = [], nota: Bi = { es: "Canceló el plan", en: "Cancelled the plan" };
  let total = 0;
  for (const d of await porDevolver(c, p, L, F)) {
    await c.query("savepoint devolver_mes");
    if (d.visita) await quitar(c, d.visita.id, "plan", nota, uid);
    const dev = await devolverMes(c, { id: p.id, numero: p.num }, d.pago, `Plan ${p.num} cancelado: la visita pagada de ${d.mes.slice(0, 7)} no se dio`);
    if (dev) { devs.push(dev); total += d.monto; await c.query("release savepoint devolver_mes"); }
    else { trabados.push(d); await c.query("rollback to savepoint devolver_mes"); }
  }
  for (const v of L) if (!v.detail && v.futura && (!v.tarde || p.ido) && v.estado !== "paid" && v.estado !== "review") await quitar(c, v.id, "plan", nota, uid);
  // Pagada, vencida sin marcar y sin reponer: nadie sabe si se dio. La mira el equipo.
  for (const f of F) if (f.estado === "paid" && !L.some((x) => x.mes === f.mes)) await vencidaARevision(c, p.id, p.num, p.tz, f.mes);
  // Con el negocio ido, lo pagado de un mes en revisión no se devuelve solo: lo decide el equipo, y tiene que saber que el plan ya no sigue.
  return { devs, total, trabados, dudas: p.ido ? F.filter((f) => f.estado === "review" && f.pago).map((f) => f.mes) : [] };
}
/* ── Meses fijos: cancelar el plan ── */
/* Un cobro de meses fijos paga la primera visita cuyo día (el original, se haya movido o repuesto) es igual o posterior al suyo. Al cancelar vuelve, entero, lo que queda de cada cobro cuya visita no
   se dio ni contó. No vuelve el de una visita que sigue en pie (empezó, o faltan pocas horas) ni el de una dada. Lo que no se sabe (pasó y nadie la marcó, «No había nadie» sin reponer ni contar, el
   cobro en disputa o con otra devolución en camino) lo decide el equipo. La misma cuenta dice lo que se lee antes y lo que pasa. */
type CobroFijo = { pago: string; monto: number };
type CuentaFija = { vuelve: CobroFijo[]; equipo: CobroFijo[]; quita: V[]; enPie: V[] };
async function cuentaFija(c: PoolClient, p: P): Promise<CuentaFija> {
  const VS = (await c.query<{ id: string; dia: string; clase: string; duda: boolean }>(
    `with recursive k as (select v.id, v.status, v.status_detail, v.details, v.scheduled_at, v.duration_min, v.details->>'repone' as de, coalesce(v.details->>'reponeDe', v.details->>'dia0', (v.scheduled_at at time zone $2)::date::text) as dia, 0 as n
                            from operations v where v.kind = 'appointment' and v.details->>'plan' = $1
       union all select k.id, k.status, k.status_detail, k.details, k.scheduled_at, k.duration_min, a.details->>'repone', coalesce(a.details->>'reponeDe', a.details->>'dia0', (a.scheduled_at at time zone $2)::date::text), k.n + 1
                   from k join operations a on a.number = k.de and a.kind = 'appointment' and a.details->>'plan' = $1 where k.n < 20),
     u as (select distinct on (id) * from k order by id, n desc),
     w as (select u.id, u.dia, u.status, u.scheduled_at, plan_visita_clase(u.status, u.status_detail, u.details, (u.scheduled_at at time zone $2)::date, $3::date) as clase, u.scheduled_at + make_interval(mins => coalesce(u.duration_min, 120)) < now() as fin, u.details ? 'repuestaPor' as repuesta from u)
     select id::text, dia, clase, clase = 'perdida' or (status = 'expired' and not repuesta) or (clase in ('viva', 'sin_marcar') and (fin or ($4::boolean and scheduled_at <= now()))) as duda
       from w where clase <> 'fuera' or (status = 'expired' and not repuesta) order by dia, id`, [p.num, p.tz, p.hoy, p.ido])).rows;
  const CB = (await c.query<{ pago: string; desde: string; monto: number; duda: string | null; en_ruta: boolean }>(
    `with s as (select s.id, s.operation_id as op, $2::text as tz from plan_subscriptions s where s.id = $1::bigint)
     select z.id::text as pago, z.desde::text as desde, cobro_queda(z.id) as monto, plan_pago_en_duda(z.id) as duda,
            exists (select 1 from refunds r where r.payment_id = z.id and r.status = 'pending' and r.idem_key = 'plan-cx-' || s.id || '-' || z.id) as en_ruta
       from s cross join lateral ${COBROS_DEL_PLAN} z where z.amount_cents > z.refunded_cents order by z.id`, [p.id, p.tz])).rows;
  const L = await vivas(c, p), ultima = VS.filter((v) => v.clase === "dada" && !v.duda).reduce((d, v) => (v.dia > d ? v.dia : d), "");
  const R: CuentaFija = { vuelve: [], equipo: [], quita: [], enPie: [] }, conCobro = new Set<string>();
  for (const x of CB) {
    if (x.en_ruta) continue; // ya vuelve, con su misma llave
    const v = VS.find((y) => y.dia >= x.desde), w = v && L.find((y) => y.id === v.id), cobro = { pago: x.pago, monto: x.monto };
    if (v) conCobro.add(v.id);
    if (v?.clase === "dada") continue;
    if (!x.monto) continue; // lo que queda ya va en camino por otra devolución
    if (v?.duda) { if (x.desde > ultima) R.equipo.push(cobro); continue; }
    if (w && (w.detail || !w.futura || (w.tarde && !p.ido))) continue;
    if (!w && x.desde <= ultima) continue;
    (x.duda ? R.equipo : R.vuelve).push(cobro);
  }
  const dudosas = new Set(VS.filter((v) => v.duda).map((v) => v.id));
  for (const w of L) {
    if (dudosas.has(w.id)) continue;
    if (w.detail || !w.futura || (w.tarde && !p.ido && conCobro.has(w.id))) R.enPie.push(w);
    else R.quita.push(w);
  }
  return R;
}
const suma = (L: CobroFijo[]) => L.reduce((n, x) => n + x.monto, 0);
const siguenEnPie = (L: V[]): Bi[] => L.map((x) => ({ es: `Tu visita del ${diaLargo(x.dia).es} sigue en pie: ${x.detail || !x.futura ? "ya empezó" : `faltan menos de ${x.cxh} h`}.`, en: `Your visit on ${diaLargo(x.dia).en} still stands: ${x.detail || !x.futura ? "it already started" : `less than ${x.cxh} h to go`}.` }));
export const loRevisa = (n: number): Bi => ({ es: `El equipo de To'Latino revisa si te toca la devolución de ${money(n)}.`, en: `The To'Latino team is reviewing whether you are due a ${money(n)} refund.` });
/* Lo que se lee antes de cancelar un plan de meses fijos. null: nada vuelve, nada se revisa y ninguna visita sigue en pie. Solo lee. */
export async function alCancelarFijo(c: PoolClient, numero: string): Promise<Bi | null> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const p = await plan(c, numero, false);
  if (!p?.fijos || p.st === "cancelled") return null;
  const x = await cuentaFija(c, p), total = suma(x.vuelve), T: Bi[] = [];
  if (total) T.push({ es: `Te devolvemos ${money(total)} a tu tarjeta: lo que pagaste y todavía no se ha dado.`, en: `We refund ${money(total)} to your card: what you paid for and has not been given yet.` });
  if (x.equipo.length) T.push(loRevisa(suma(x.equipo)));
  T.push(...siguenEnPie(x.enPie));
  return T.length ? junta(...T, { es: "No se cobra más y no hay más visitas.", en: "Nothing else is charged and there are no more visits." }) : null;
}
/* Cancelar un plan de meses fijos, con el plan y sus visitas tomados y antes de cerrarlo: quita la visita que no ha empezado y deja anotada una devolución por cobro. equipo: lo que no vuelve solo. */
export async function vaciarFijo(c: PoolClient, uid: string, numero: string): Promise<{ devs: string[]; equipo: number; dinero: Bi | null; sigue: Bi | null }> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const p = (await plan(c, numero))!, devs: string[] = [];
  await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [p.id]);
  await c.query(`select p.id from payments p where p.operation_id = $1::bigint and p.kind = 'plan' order by p.id for update`, [p.op]);
  const x = await cuentaFija(c, p);
  let total = 0, equipo = suma(x.equipo);
  for (const w of x.quita) await quitar(c, w.id, "plan", { es: "Canceló el plan", en: "Cancelled the plan" }, uid);
  await soltarRepuestas(c, p.num, false); // la primera ya no promete la que se acaba de quitar
  for (const y of x.vuelve) {
    const dev = await devolverMes(c, { id: p.id, numero: p.num }, y.pago, `Plan ${p.num} cancelado: la visita pagada no se dio`);
    if (dev) { devs.push(dev); total += y.monto; } else equipo += y.monto;
  }
  const T: Bi[] = [];
  if (total) T.push({ es: `Te devolvemos ${money(total)} a tu tarjeta.`, en: `We refund ${money(total)} to your card.` });
  if (equipo) T.push(loRevisa(equipo));
  const S = siguenEnPie(x.enPie);
  return { devs, equipo, dinero: T.length ? junta(...T, ...S) : null, sigue: S.length ? junta(...S) : null };
}
/* A7 · El equipo frena el negocio por seguridad: la misma cuenta y la misma llave que vaciarFijo, con el negocio ido. Las visitas las quita quien llama (cierre_equipo).
   previo: el total que vuelve, antes de frenar (el negocio todavía está en marcha). Solo lee. */
export async function previoFijoSeguridad(c: PoolClient, numero: string): Promise<number> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const p = (await plan(c, numero, false))!;
  return suma((await cuentaFija(c, { ...p, ido: true })).vuelve);
}
export async function vaciarFijoSeguridad(c: PoolClient, numero: string): Promise<{ cobros: CobroFijo[]; equipo: number }> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { sistema: "planes" });
  const p = (await plan(c, numero))!, cobros: CobroFijo[] = [];
  await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [p.id]);
  await c.query(`select p.id from payments p where p.operation_id = $1::bigint and p.kind = 'plan' order by p.id for update`, [p.op]);
  const x = await cuentaFija(c, { ...p, ido: true });
  let equipo = suma(x.equipo);
  for (const y of x.vuelve) {
    if (await devolverMes(c, { id: p.id, numero: p.num }, y.pago, `Plan ${p.num} cancelado por To'Latino: la visita pagada no se dio`)) cobros.push(y);
    else equipo += y.monto;
  }
  return { cobros, equipo };
}
async function vencidaARevision(c: PoolClient, planId: string, num: string, tz: string, mes: string): Promise<void> {
  if ((await c.query(`select 1 from operations v where v.kind = 'appointment' and v.details->>'plan' = $1 and plan_mes_de_visita(v.details, v.scheduled_at, $3) = $2::date and v.status = 'expired' and not v.details ? 'repuestaPor'
      and not exists (select 1 from operations y where y.kind = 'appointment' and y.details->>'plan' = $1 and plan_mes_de_visita(y.details, y.scheduled_at, $3) = $2::date and y.status = 'done') limit 1`, [num, mes, tz])).rowCount) await mesPagadoARevision(c, planId, mes);
}
/* Silencio: la visita de un mes pagado venció y nadie dijo si se dio. Se repone, como si el negocio no hubiera llegado; con el plan ya cancelado no hay dónde: la mira el equipo. La llama la puesta al día
   de los meses; los avisos quedan anotados con lo demás que el plan debe. La de un mes sin pagar no: va a revisión (plan-meses › alDia). */
export async function reponerCalladas(c: PoolClient, planId: string): Promise<{ id: string; num: string; dia: string; rep: Reposicion }[]> {
  if (!(await conMeses(c, planId))) return [];
  const R: { id: string; num: string; dia: string; rep: Reposicion }[] = [];
  for (const v of (await c.query<{ id: string; num: string; dia: string; mes: string; st: string; plan: string; tz: string }>(`select v.id::text, v.number as num, (v.scheduled_at at time zone ci.timezone)::date::text as dia, m.month::text as mes, s.status as st, o.number as plan, ci.timezone as tz
      from plan_months m join plan_subscriptions s on s.id = m.plan_id join operations o on o.id = s.operation_id join cities ci on ci.id = s.city_id
      join operations v on v.kind = 'appointment' and v.details->>'plan' = o.number and plan_mes_de_visita(v.details, v.scheduled_at, ci.timezone) = m.month and v.status = 'expired' and not v.details ? 'repuestaPor' and v.details ? 'mes'
     where m.plan_id = $1::bigint and m.state = 'paid' and m.motivo <> 'equipo' order by v.id`, [planId])).rows) {
    if (v.st === "cancelled") { await vencidaARevision(c, planId, v.plan, v.tz, v.mes); continue; }
    R.push({ id: v.id, num: v.num, dia: v.dia, rep: await reponerVisita(c, v.id, "silencio") });
  }
  return R;
}
