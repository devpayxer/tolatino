import "server-only";
import type { PoolClient } from "pg";
import { hayAcceso, ponerAcceso, txAcceso } from "./acceso-db";
import { cerrarCita } from "./cita-cierre";
import type { anotarDevolucionPago } from "./cobros";
import { quedaDe } from "./cobro-queda";
import { db } from "./db";
import { usd } from "./dinero-comun";
import { ENTORNO } from "./entorno";
import { nombreMes, quitar } from "./plan-botones";
import { mesDelEquipo, pagoAplicado, pasarPago, recalcular } from "./plan-meses";
import { barrerPlanes, mandarDevolucion, mesesAlDia } from "./planes";
import { esSuPersona } from "./su-persona";

/* 24 dic (KG + JP, pieza 6a; dinero) · La cola «plan»: un mes de un plan del Hogar que nada automático puede decidir. Una persona del equipo dice si la visita se dio, y con eso:
   · «Se dio»: pagado, el mes queda pagado; sin pagar, se cobra una vez, por el cobro de siempre. Si el banco ya devolvió ese pago, no se cobra otra vez.
   · «No se dio»: pagado, vuelve entero lo que queda; sin pagar, el mes se cierra sin cobro. La visita que siga en pie se quita.
   · «Pasar al mes que viene»: solo si está pagado, el plan sigue y la visita no se dio (plan-meses › pasarPago).
   mirarMes dice qué hace cada una y cuánto dinero mueve; decidirMes lo vuelve a mirar con todo tomado y, si ya es otra cosa de la que se vio, no decide. Con un banco, una devolución o un cobro
   sin terminar no se decide aquí (traba). Las filas las escribe solo plan-meses › mesDelEquipo (motivo 'equipo').
   Candados: las citas del negocio → las visitas → el plan → cobro-fuera → el pago → la fila → el caso. Guardián planUnMesUnPago. Prueba: pruebas/e2e/plan-meses-colas.cjs. */
type Bi = { es: string; en: string };
export type Decision = "dio" | "no_dio" | "mes";
export type Efecto = "queda" | "devuelve" | "pasa" | "cobra" | "cobra_luego" | "cierra" | "ya_volvio";
export type Opcion = { efecto: Efecto; cents: number; dice: Bi; visto: string };
export type VisitaCola = { id: string; numero: string; dia: string; clase: string; st: string; detalle: string; paso: boolean; repuesta: boolean; tarde: boolean /* la persona la canceló tarde */ };
type Pago = { id: string; st: string; monto: number; queda: number; suyo: boolean };
export type MesCola = {
  id: string; plan: string; numero: string; negocio: string; persona: string; cliente: string | null; servicio: Bi; mes: string; estado: string; motivo: string; planSt: string; precio: number;
  visitas: VisitaCola[]; pago: Pago | null; abierto: boolean; traba: Bi | null; dada: string | null; opciones: Record<Decision, Opcion | null>;
};
const b = (es: string, en: string): Bi => ({ es, en });
const DISPUTA = b("El banco todavía no decide la disputa de este cobro. Contéstala en «Disputas con el banco»; al cerrarse, este mes se decide aquí.", "The bank has not decided this charge's dispute yet. Answer it in “Bank disputes”; once it closes, this month is decided here.");
const VUELVE = b("Hay una devolución de este cobro en camino. Cuando termine, el mes se cierra solo o se decide aquí.", "A refund for this charge is on its way. When it finishes, the month closes by itself or is decided here.");
const FALLO = b("La devolución de este cobro falló. Mándala otra vez, o anota cómo volvió, en Planes › Ingresos › Alertas; después se decide aquí.", "This charge's refund failed. Send it again, or note how it was returned, in Plans › Revenue › Alerts; then decide here.");
const A_MANO = b("Una devolución de este cobro se resolvió a mano y falta confirmar cuánto volvió: Planes › Ingresos › Alertas.", "A refund for this charge was settled by hand and the amount returned is not confirmed: Plans › Revenue › Alerts.");
const COBRANDO = b("El cobro de este mes va en camino. Prueba en unos minutos.", "This month's charge is on its way. Try again in a few minutes.");
const SIN_LIBRO = b("Este mes tiene un cobro hecho que ya cuenta para otro mes o no está en el libro. Míralo en Transacciones antes de decidir.", "This month has a completed charge that already counts for another month or is not in the ledger. Check it in Transactions before deciding.");
const DOS_PAGOS = b("Este mes tiene dos cobros. Devuelve uno en Transacciones y después decide aquí.", "This month has two charges. Refund one in Transactions, then decide here.");
export const ES_SUYO = b("Ese plan es tuyo (de tu cuenta o de una que se juntó con la tuya): lo decide otra persona del equipo.", "That plan is yours (from your account or one merged with yours): another team member decides it.");
export const YA_NO = b("Ese mes ya no espera una decisión. Actualiza la pantalla.", "That month is no longer waiting for a decision. Refresh the screen.");

/* Qué hace cada decisión, en palabras: lo que se lee antes de confirmar es lo que se comprueba al decidir. */
function dice(que: Decision, efecto: Efecto, cents: number, mes: string, quita: boolean): Bi {
  const m = nombreMes(mes), $ = usd(cents), q = quita ? b(" La visita que sigue en pie se quita.", " The visit still standing is removed.") : b("", "");
  const x: Record<Efecto, Bi> = {
    queda: b(`El mes de ${m.es} queda pagado (${$}). No se cobra ni se devuelve nada.`, `${m.en} stays paid (${$}). Nothing is charged or refunded.`),
    devuelve: b(`Se devuelven ${$} a la tarjeta de la persona, todo lo que queda de ese cobro.`, `${$} goes back to the customer's card, everything left on that charge.`),
    pasa: b(`Los ${$} pagados pasan al próximo mes sin pagar. Ese no se cobra otra vez.`, `The ${$} already paid moves to the next unpaid month. That one is not charged again.`),
    cobra: b(`Se cobran ${$} ahora a la tarjeta del plan, una sola vez.`, `${$} is charged now to the plan's card, once.`),
    cobra_luego: b(`Se cobran ${$} cuando el plan vuelva a cobrar: está en pausa por su tarjeta o por el servicio.`, `${$} is charged when the plan can charge again: it is paused because of its card or its service.`),
    cierra: b(`El mes de ${m.es} se cierra sin cobro.`, `${m.en} closes with no charge.`),
    ya_volvio: b(`Ese cobro ya se devolvió: el mes se cierra${que === "dio" ? " y no se cobra otra vez" : " sin mover dinero"}.`, `That charge was already returned: the month closes${que === "dio" ? " and is not charged again" : " and no money moves"}.`),
  };
  return b(x[efecto].es + q.es, x[efecto].en + q.en);
}
const EN_PIE = ["pending", "confirmed", "change_proposed"];
/* El mes, como está ahora. No escribe nada. */
export async function mirarMes(c: PoolClient, fila: string): Promise<MesCola | null> {
  if (!/^\d{1,18}$/.test(fila)) return null;
  const f = (await c.query<{ id: string; plan: string; numero: string; op: string; negocio: string; persona: string; cliente: string | null; es: string; en: string; mes: string; estado: string; motivo: string; st: string; luego: boolean; precio: number; pago: string | null; tz: string; hoy: string }>(
    `select m.id::text, s.id::text as plan, o.number as numero, s.operation_id::text as op, s.business_id as negocio, s.user_id::text as persona, nullif(u.first_name, '') as cliente, o.details#>>'{svc,es}' as es, coalesce(nullif(o.details#>>'{svc,en}', ''), o.details#>>'{svc,es}') as en,
            m.month::text as mes, m.state as estado, m.motivo, s.status as st, s.status = 'paused' and s.paused_until is null as luego, s.price_cents as precio, m.payment_id::text as pago, ci.timezone as tz, (now() at time zone ci.timezone)::date::text as hoy
       from plan_months m join plan_subscriptions s on s.id = m.plan_id join operations o on o.id = s.operation_id join users u on u.id = s.user_id join cities ci on ci.id = m.city_id where m.id = $1::bigint`, [fila])).rows[0];
  if (!f) return null;
  const visitas = (await c.query<VisitaCola>(
    `select v.id::text, v.number as numero, x.dia::text as dia, plan_visita_clase(v.status, v.status_detail, v.details, x.dia, $4::date) as clase, v.status as st, coalesce(v.status_detail, '') as detalle, v.scheduled_at < now() as paso, v.details ? 'repuestaPor' as repuesta, v.status = 'cancelled' and coalesce(v.cancel_reason, '') = 'tarde' as tarde
       from operations v cross join lateral (select (v.scheduled_at at time zone $3)::date as dia) x
      where v.kind = 'appointment' and v.details->>'plan' = $1 and plan_mes_de_visita(v.details, v.scheduled_at, $3) = $2::date order by v.scheduled_at, v.id`, [f.numero, f.mes, f.tz, f.hoy])).rows;
  // Los cobros de ese mes: el de la fila y el que llegó sin aplicarse. Uno que ya paga otro mes no es de este.
  const P = (await c.query<{ id: string; st: string; monto: number; suyo: boolean; abierta: boolean; perdida: boolean; camino: boolean; fallo: boolean }>(
    `select p.id::text, p.status as st, p.amount_cents as monto, p.id is not distinct from $2::bigint as suyo,
            exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('needs_response', 'under_review')) as abierta, exists (select 1 from disputes d where d.payment_id = p.id and d.status in ('lost', 'accepted')) as perdida,
            exists (select 1 from refunds r where r.payment_id = p.id and r.status = 'pending' and r.manual_at is null) as camino, plan_pago_en_duda(p.id) is not distinct from 'devolucion_fallida' as fallo
       from payments p where p.operation_id = $1::bigint and p.kind = 'plan'
        and (p.id = $2::bigint or (exists (select 1 from offsession_charges q where q.kind = 'plan' and q.ref_id = $3 and q.status = 'done' and q.stripe_pi = p.stripe_payment_intent and left(q.purpose, 16) = $4)
                                   and not exists (select 1 from plan_months x where x.payment_id = p.id and x.id <> $5::bigint)))
      order by p.status = 'refunded', suyo desc, p.id`, [f.op, f.pago, f.plan, `periodo-${f.mes.slice(0, 7)}-`, f.id])).rows;
  const cobros = (await c.query<{ camino: boolean; hecho: boolean }>(`select coalesce(bool_or(status = 'pending'), false) as camino, coalesce(bool_or(status = 'done'), false) as hecho from offsession_charges where kind = 'plan' and ref_id = $1 and left(purpose, 16) = $2`,
    [f.plan, `periodo-${f.mes.slice(0, 7)}-`])).rows[0]!;
  const p = P[0] ?? null, q = p ? await quedaDe(c, p.id) : null;
  const volvio = !!p && (p.perdida || p.st === "refunded" || q!.queda === 0), vivo = !!p && !volvio && ["captured", "partially_refunded"].includes(p.st);
  const traba = P.some((x) => x.abierta) ? DISPUTA : P.some((x) => x.camino) ? VUELVE : p?.fallo && !p.perdida ? FALLO : cobros.camino ? COBRANDO : P.filter((x) => x.st !== "refunded" && !x.perdida).length > 1 ? DOS_PAGOS
    : vivo && q!.duda ? A_MANO : (p && !volvio && !vivo) || (!p && cobros.hecho) ? SIN_LIBRO : null;
  const abierto = f.estado === "review" || (f.estado === "refunded" && f.motivo === "devuelto_con_visita");
  // La que se dio: la ya marcada o, si no, la última que pasó sin que nadie dijera nada, la de «No había nadie» o la que se canceló tarde (esas dos, si el equipo lo dice, cuentan como hechas).
  const suyas = visitas.filter((v) => !v.repuesta), cual = [...suyas.filter((v) => v.clase === "dada"), ...suyas.filter((v) => v.clase !== "dada" && (v.clase === "perdida" || v.tarde || (v.paso && (v.clase !== "fuera" || v.st === "expired")))).reverse()][0] ?? null;
  const op = (que: Decision, efecto: Efecto, cents: number): Opcion => {
    const quita = visitas.some((v) => EN_PIE.includes(v.st) && (que === "dio" ? v.clase !== "dada" && v.id !== cual?.id : true));
    return { efecto, cents, dice: dice(que, efecto, cents, f.mes, quita), visto: `${efecto}:${cents}:${que === "dio" ? cual?.id : ""}:${quita ? 1 : 0}` };
  };
  const listo = abierto && !traba, queda = q?.queda ?? 0;
  return {
    id: f.id, plan: f.plan, numero: f.numero, negocio: f.negocio, persona: f.persona, cliente: f.cliente, servicio: b(f.es, f.en), mes: f.mes, estado: f.estado, motivo: f.motivo, planSt: f.st, precio: f.precio,
    visitas, pago: p ? { id: p.id, st: p.st, monto: p.monto, queda: volvio ? 0 : queda, suyo: p.suyo } : null, abierto, traba: abierto ? traba : null, dada: cual?.id ?? null,
    opciones: {
      dio: !listo || !cual ? null : volvio ? op("dio", "ya_volvio", 0) : vivo ? op("dio", "queda", queda) : op("dio", f.luego ? "cobra_luego" : "cobra", f.precio),
      no_dio: !listo ? null : volvio ? op("no_dio", "ya_volvio", 0) : vivo ? op("no_dio", "devuelve", queda) : op("no_dio", "cierra", 0),
      mes: !listo || !vivo || f.st === "cancelled" || suyas.some((v) => v.clase === "dada") ? null : op("mes", "pasa", queda),
    },
  };
}
/* Para la ficha del caso: una lectura, con la persona del equipo declarada. */
export const mesDeLaCola = (staffId: string, fila: string): Promise<MesCola | null> => txAcceso({ equipo: staffId }, (c) => mirarMes(c, fila));

/* Lo que se devuelve al deshacer: la transacción entera se cae y nada queda a medias. */
export class NoSeDecide extends Error { constructor(readonly msg: Bi) { super(msg.es); } }
export type Decidido = { m: MesCola; que: Decision; efecto: Efecto; cents: number; dev: string | null; a: string | null };
/* Anota la devolución en esta transacción, por la vía común (anotarDevolucionPago): la pasa la acción, que es quien sabe qué persona del equipo decide. */
export type Devuelve = (d: { paymentId: string; centavos: number; motivo: string; idem: string }) => ReturnType<typeof anotarDevolucionPago>;
/* La decisión, en la transacción de quien llama. abre: toma el caso (abierto, de su cola, de su ciudad y de nadie suyo) y lanza si no; va al final de los candados, y quien llega segundo
   lo encuentra decidido. quien llama cierra el caso y audita en esta misma transacción; trasDecidir, después del commit. */
export async function decidirMes(c: PoolClient, x: { fila: string; que: Decision; visto: string; quien: string }, abre: () => Promise<void>, devuelve: Devuelve, motivo: string): Promise<Decidido | { no: Bi }> {
  await ponerAcceso(c, { equipo: x.quien });
  const m0 = await mirarMes(c, x.fila);
  if (!m0) return { no: YA_NO };
  if (await esSuPersona(c, x.quien, m0.persona)) return { no: ES_SUYO }; // antes de tomar ni de escribir nada
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [m0.negocio]);
  await c.query(`select 1 from operations where kind = 'appointment' and details->>'plan' = $1 order by id for update`, [m0.numero]);
  await c.query(`select 1 from plan_subscriptions where id = $1::bigint for update`, [m0.plan]);
  await c.query(`select pg_advisory_xact_lock(hashtext('cobro-fuera:plan:' || $1))`, [m0.plan]);
  await c.query(`select p.id from payments p join plan_subscriptions s on s.operation_id = p.operation_id where s.id = $1::bigint and p.kind = 'plan' order by p.id for update of p`, [m0.plan]);
  await c.query(`select 1 from plan_months where id = $1::bigint for update`, [x.fila]);
  await abre();
  const m = (await mirarMes(c, x.fila))!, o = m.opciones[x.que];
  if (!m.abierto) throw new NoSeDecide(YA_NO);
  if (m.traba) throw new NoSeDecide(m.traba);
  if (!o) throw new NoSeDecide(x.que === "dio" ? b("Ninguna visita de ese mes ha pasado todavía: no se puede decir que se dio.", "No visit from that month has happened yet: it cannot be marked as done.") : b("Lo pagado de ese mes no se puede pasar a otro.", "That month's payment cannot be moved to another."));
  if (o.visto !== x.visto) throw new NoSeDecide(b(`Esto cambió mientras lo mirabas. Ahora: ${o.dice.es} Actualiza la pantalla y decide otra vez.`, `This changed while you were looking. Now: ${o.dice.en} Refresh the screen and decide again.`));
  // Las visitas primero: ninguna queda en pie ni sin marcar.
  const dada = x.que === "dio" ? m.visitas.find((v) => v.id === m.dada)! : null;
  for (const v of m.visitas) if (EN_PIE.includes(v.st) && v.id !== dada?.id && !(dada && v.clase === "dada")) await quitar(c, v.id, "equipo", b("La quitó To'Latino al revisar el mes", "Removed by To'Latino when reviewing the month"), x.quien, "admin");
  if (dada && dada.clase !== "dada") await seDio(c, dada, x.quien);
  const pago = m.pago?.id ?? null, escribe = async (e: Parameters<typeof mesDelEquipo>[2]) => { if (!(await mesDelEquipo(c, m.id, e))) throw new NoSeDecide(YA_NO); };
  let dev: string | null = null, a: string | null = null;
  if (o.efecto === "cobra" || o.efecto === "cobra_luego") {
    await escribe({ estado: "open", visita: dada!.id, contada: dada!.dia });
    // El equipo decidió cobrarlo: los «no» del banco de antes no lo detienen. En pausa, los quita quien cambie la tarjeta.
    if (o.efecto === "cobra") await c.query(`update plan_subscriptions set fail_count = 0, retry_on = null, updated_at = now() where id = $1::bigint`, [m.plan]);
    await recalcular(c, m.plan);
  } else if (o.efecto === "cierra") await escribe({ estado: "skipped" });
  else if (o.efecto === "ya_volvio") await escribe({ estado: "refunded", pago, visita: dada?.id });
  else {
    await escribe({ estado: "paid", pago, visita: dada?.id });
    if (!m.pago!.suyo && o.efecto !== "devuelve") await pagoAplicado(c, m.plan);
    if (o.efecto === "devuelve") {
      const otra = (await c.query<{ n: number }>(`select count(*)::int as n from refunds where payment_id = $1::bigint and status = 'failed'`, [pago])).rows[0]!.n; // una que falló y ya se aclaró no gasta la llave
      const r = await devuelve({ paymentId: pago!, centavos: o.cents, motivo: `Plan ${m.numero}: la visita de ${m.mes.slice(0, 7)} no se dio`, idem: `plan-eq-${m.id}-${pago}-${otra}` });
      if (!r.ok) throw new NoSeDecide(r.msg);
      dev = r.id;
    }
    if (o.efecto === "pasa") {
      const r = await pasarPago(c, m.plan, m.mes);
      if (!r.ok) throw new NoSeDecide(b("Ese pago no se puede pasar al mes que viene ahora mismo. Actualiza la pantalla.", "That payment cannot be moved to next month right now. Refresh the screen."));
      a = r.a; await escribe({ estado: "moved" });
    }
  }
  await mesesAlDia(c, { id: m.plan, numero: m.numero }, ENTORNO);
  // La alerta de dinero de este mismo mes se cierra con la decisión; la de «no se pudo cobrar» sigue si se manda a cobrar otra vez.
  if (o.efecto !== "cobra" && o.efecto !== "cobra_luego") for (const al of (await c.query<{ id: string }>(
    `select a.id::text from money_alerts a where (a.kind = 'served_unbilled' and a.subject_id = $1) or (a.kind = 'offsession_unapplied' and a.subject_id in (select q.idem_key from offsession_charges q join payments p on p.stripe_payment_intent = q.stripe_pi where p.id = $2::bigint))`,
    [`plan:${m.plan}:${m.mes}`, pago])).rows) await (await import("./dinero-alertas")).notaEnTx(c, al.id, x.quien, motivo);
  return { m, que: x.que, efecto: o.efecto, cents: o.cents, dev, a };
}
/* El equipo dice que se dio: la confirmada se cierra como cualquier cita; la que venció sin marcar queda hecha; la de «No había nadie» y la que se canceló tarde cuentan. */
const cuentaSolo = (v: VisitaCola) => v.clase === "perdida" || (v.tarde && v.clase !== "dada");
async function seDio(c: PoolClient, v: VisitaCola, quien: string): Promise<void> {
  if (!(await hayAcceso(c))) await ponerAcceso(c, { equipo: quien });
  if (cuentaSolo(v)) await c.query(`update operations set details = details || '{"cuenta": true}'::jsonb, updated_at = now() where id = $1::bigint and kind = 'appointment'`, [v.id]);
  else {
    // La que venció o quedó sin confirmar se confirma antes: así cerrarCita, la única que cierra una cita, guarda su total final.
    if (v.st !== "confirmed") await c.query(`update operations set status = 'confirmed', updated_at = now() where id = $1::bigint and kind = 'appointment' and status in ('pending', 'change_proposed', 'expired')`, [v.id]);
    if (!(await cerrarCita(c, v.id))) throw new NoSeDecide(YA_NO);
  }
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, 'done', 'admin', $2, $3::jsonb)`, [v.id, quien, JSON.stringify(cuentaSolo(v) ? b("To'Latino decidió que la visita cuenta como hecha", "To'Latino decided the visit counts as done") : b("To'Latino confirmó que la visita se dio", "To'Latino confirmed the visit happened"))]);
}
/* Después del commit: el dinero sale por la vía de siempre y los dos reciben el resultado, sin el motivo del equipo. Devuelve cómo quedó. */
export async function trasDecidir(d: Decidido): Promise<Bi> {
  const { m } = d, x = { id: m.plan, numero: m.numero }, mes = nombreMes(m.mes), $ = usd(d.cents);
  if (d.dev) await mandarDevolucion(d.dev, x, false);
  if (d.efecto === "cobra") await barrerPlanes({ numero: m.numero }).catch((e) => console.error(`[planes] el mes que decidió el equipo del plan ${m.numero}: lo cobra el barrido`, e));
  const st = d.efecto === "cobra" ? (await db().query<{ st: string }>(`select state as st from plan_months where id = $1::bigint`, [m.id])).rows[0]?.st : null;
  const dada = m.visitas.find((v) => v.id === m.dada), dio = dada && cuentaSolo(dada) ? b("la visita cuenta como hecha", "the visit counts as done") : b("la visita se dio", "the visit happened");
  const suyo: Record<Efecto, Bi> = {
    queda: b(`${dio.es} y su pago (${$}) queda como está.`, `${dio.en} and its payment (${$}) stays as it is.`),
    devuelve: b(`la visita no se dio. Los ${$} vuelven a la tarjeta con que se pagó.`, `the visit did not happen. The ${$} goes back to the card used.`),
    pasa: b(`la visita no se dio. Lo pagado (${$}) pasa a ${nombreMes(d.a ?? m.mes).es}: ese mes no se cobra otra vez.`, `the visit did not happen. The payment (${$}) moves to ${nombreMes(d.a ?? m.mes).en}: that month is not charged again.`),
    cobra: b(`${dio.es} y se cobra una vez (${$}).`, `${dio.en} and is charged once (${$}).`),
    cobra_luego: b(`${dio.es}. Se cobra (${$}) cuando el plan vuelva.`, `${dio.en}. It is charged (${$}) when the plan resumes.`),
    cierra: b("la visita no se dio y ese mes no se cobra.", "the visit did not happen and that month is not charged."),
    ya_volvio: b("ese cobro ya se devolvió y el mes queda cerrado.", "that charge was already returned and the month is closed."),
  };
  const v = { plan: m.servicio, mes, sigue: suyo[d.efecto] }, A = await import("./avisos"), una = `plan_mes_decidido:${m.id}:${d.que}:${d.efecto}`;
  await A.avisar(m.persona, "plan_mes_decidido", v, { href: `/plan/${m.numero}`, ref: ["plan", m.numero], unaVez: una }).catch(() => undefined);
  await A.avisarNegocio(m.negocio, "biz_plan_mes_decidido", { ...v, cliente: m.cliente ?? { es: "un cliente", en: "a customer" } }, { href: `/panel/${m.negocio}/hoy`, ref: ["plan", m.numero], unaVez: una }).catch(() => undefined);
  if (d.efecto === "cobra") return st === "paid" ? b(`Se cobraron ${$}. El mes queda pagado.`, `${$} was charged. The month is paid.`)
    : st === "review" ? b("No se pudo cobrar: el mes vuelve a esta cola con su motivo.", "It could not be charged: the month is back in this queue with its reason.")
      : b(`Queda por cobrar (${$}): el banco todavía no contesta o dijo que no. Se intenta otra vez solo.`, `Still to be charged (${$}): the bank has not answered yet or said no. It is tried again automatically.`);
  return b(`Listo. ${suyo[d.efecto].es.charAt(0).toUpperCase()}${suyo[d.efecto].es.slice(1)}`, `Done. ${suyo[d.efecto].en.charAt(0).toUpperCase()}${suyo[d.efecto].en.slice(1)}`);
}
