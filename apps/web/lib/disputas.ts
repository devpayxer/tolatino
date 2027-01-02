import "server-only";
import { DISPUTA_DE_HOY } from "./de-quien-sql";
import { soloCobros } from "./aviso-dinero";
import { type Acceso, hayAcceso, ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import type { PoolClient } from "pg";
import { db, tx, type AlGuardar } from "./db";
import { pasarela } from "./pagos/pasarela";

/* Disputas con el banco (contracargos) · bloque 2r. Llegan por el webhook de Stripe (charge.dispute.created / updated /
   closed) o del simulador en el sandbox. Cada una abre un caso en la cola «Disputas con el banco» (plazo = el del banco)
   y avisa al dueño. To'Latino responde con la evidencia que ya tiene del pedido (línea de tiempo, lo que se pidió, la
   entrega, los mensajes) o acepta la devolución. Estados: needs_response → under_review → won | lost | accepted. */
type Bi = { es: string; en: string };
import { descuentoVisita } from "./cuenta-cita";
import { EN_SILLA } from "./dinero-silla";
import { OPERACION_DELICADA, SIN_SERVICIO } from "./operacion-delicada";
import { usd as money } from "./dinero-comun";
import { horaAdmin, SOLO_HORA } from "./hora-admin";
import type { ComoPago } from "./pago-local";
import { recogerQuitaSql } from "./reparto-comun";
export const MOTIVO: Record<string, Bi> = {
  fraudulent: { es: "Dice que no hizo la compra", en: "Says they did not make the purchase" },
  product_not_received: { es: "Dice que no recibió el pedido", en: "Says the order never arrived" },
  product_unacceptable: { es: "Dice que el pedido llegó mal", en: "Says the order was not as described" },
  duplicate: { es: "Dice que le cobraron dos veces", en: "Says they were charged twice" },
  credit_not_processed: { es: "Dice que no le devolvieron", en: "Says a refund was not processed" },
  subscription_canceled: { es: "Dice que canceló", en: "Says they cancelled" },
  general: { es: "Otro motivo del banco", en: "Other bank reason" },
};
/* 24 dic · warning_closed: el banco cerró la consulta sin contracargo, el dinero se queda como estaba (won); como «lost», lo que se debía devolver parecía ya devuelto por el banco. */
const ESTADO_STRIPE: Record<string, string> = { warning_needs_response: "needs_response", needs_response: "needs_response", warning_under_review: "under_review", under_review: "under_review", won: "won", lost: "lost", warning_closed: "won", charge_refunded: "accepted" };

/* KG + JP · Si la disputa es de la mensualidad de un plan del Hogar, el estado de su mes la sigue (plan-meses › mesSegunPago): abierta o perdida, en revisión; ganada, vuelve. En la
   transacción de quien la escribe. */
async function mesDeLaDisputa(c: PoolClient, disputa: string): Promise<void> {
  const p = (await c.query<{ id: string }>(`select p.id::text from disputes d join payments p on p.id = d.payment_id and p.kind = 'plan' where d.id = $1::bigint`, [disputa])).rows[0];
  if (p) await (await import("./plan-meses")).mesSegunPago(c, p.id);
}
async function abrirCaso(c: PoolClient, disputa: string, negocio: string | null, ciudad: string | null) {
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('disputa', 'dispute', $1, $2, $3, 'alta')
                 on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [disputa, negocio, ciudad]);
}

/* Registra (o pone al día) una disputa. Idempotente por el id de Stripe.
   3 dic (tercera revisión de Fable, B1) · En dos partes: registrarDisputaEn (en la transacción de quien llama: el webhook la corre en la suya, con la disputa
   tomada) y avisarDisputa (después del commit). registrarDisputa las une (el simulador). */
type DatosDisputa = { stripeId: string; pi: string; amount: number; reason: string; dueBy: string | null; status?: string; simulated?: boolean };
export async function registrarDisputa(x: DatosDisputa) {
  const r = await txAcceso({ sistema: "disputas" }, (c) => registrarDisputaEn(c, x));
  return { ...r, avisado: await avisarDisputa(r, x.amount) };
}
export async function registrarDisputaEn(c: PoolClient, x: DatosDisputa): Promise<{ id: string; nuevo: boolean; biz: string | null; op: string | null; escrito: boolean }> {
  {
    const p = (await c.query<{ id: string; op: string; biz: string; city: string | null }>(
      `select id::text, operation_id::text as op, business_id as biz, city_id as city from payments where stripe_payment_intent = $1`, [x.pi])).rows[0];
    const st = ESTADO_STRIPE[x.status ?? "needs_response"] ?? "needs_response";
    // E2 (revisión independiente, 1) · El orden es siempre «el candado del intento → la fila de la disputa», como payments_une_disputas (0380): si esto
    // bloqueaba primero la disputa y después el disparador de su insert tomaba el candado, un cobro del mismo intento a la vez (que tiene el candado y
    // espera la fila) cerraba un deadlock. Guardián disputaSinCobro.
    const piD = x.pi && x.pi.length >= 3 ? x.pi.slice(0, 200) : null;
    if (piD) await c.query(`select disputa_candado_pi($1)`, [piD]);
    // m1 · El estado de antes (para la auditoría del cierre, si este evento la deja ganada, perdida o devuelta).
    const antes = (await c.query<{ st: string }>(`select status as st from disputes where stripe_dispute_id = $1 for update`, [x.stripeId])).rows[0]?.st ?? null;
    // E2 (0380, LAUNCH 9t «una disputa sin cobro no frena "Devuelta por fuera"») · $12: el intento de la disputa (payment_intent). Sin cobro todavía (llegó
    // antes, o es de otra cuenta), la BASE la une a él: al insertarla (disputes_une_cobro, con el candado del intento) o cuando el cobro reciba ese intento
    // (payments_une_disputas). Lo que se usa después (el cobro, el negocio, la ciudad) es lo que la base dejó en la fila (returning), nunca solo lo leído
    // arriba sin candado. La que sigue sin cobro abre dispute_unlinked al equipo de dinero (dinero-alertas › barrerAlertasDinero). Guardián disputaSinCobro.
    const dq = await c.query<{ id: string; nuevo: boolean; st: string; city: string | null; pid: string | null; op: string | null; biz: string | null }>(
      `insert into disputes (stripe_dispute_id, payment_id, operation_id, business_id, city_id, amount_cents, reason, status, evidence_due_by, simulated, leg_charge_id, payment_intent)
       values ($1, $2, $3, $4, coalesce($5, (select l.city_id from leg_charges l where l.pi = $11::text)), $6, $7, $8, $9, $10, (select l.id from leg_charges l where l.pi = $11::text), $12)
       on conflict (stripe_dispute_id) do update set status = case when disputes.status in ('won', 'lost', 'accepted') then disputes.status else excluded.status end, updated_at = now()
       returning id::text, (xmax = 0) as nuevo, status as st, city_id as city, payment_id::text as pid, operation_id::text as op, business_id as biz`,
      // 9w-2 · $11: el intento; si es el cobro de un tramo (leg_charges), la disputa queda atada a él (al repartidor no le frena nada: S-114).
      [x.stripeId, p?.id ?? null, p?.op ?? null, p?.biz ?? null, p?.city ?? null, Math.max(0, Math.round(x.amount)), MOTIVO[x.reason] ? x.reason : "general", st, x.dueBy, !!x.simulated, x.pi,
        piD]);
    const d = dq.rows[0]!;
    if (d.nuevo) {
      if (d.pid) await c.query(`update payments set failure_code = 'dispute', updated_at = now() where id = $1::bigint`, [d.pid]);
      await abrirCaso(c, d.id, d.biz, d.city);
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, 'pago.disputa', 'dispute', $1, $2, $3::jsonb)`,
        [d.id, d.city, JSON.stringify({ monto: money(x.amount), motivo: (MOTIVO[x.reason] ?? MOTIVO.general!).es })]);
    }
    // m1 (revisión de Fable de c4a281c) · Un charge.dispute.updated que ya trae el estado final (o la disputa que nace así) deja los efectos del cierre
    // en la misma transacción: si no, el closed que llega después la encuentra «ya en ese estado» (o queda «superado») y nadie los escribía.
    await efectosCierreEn(c, { id: d.id, city: d.city, antes: antes ?? "needs_response" }, d.st);
    await mesDeLaDisputa(c, d.id); // KG + JP · el mes del plan que ese cobro pagaba (abierta o perdida: en revisión; ganada: vuelve)
    // m4 (quinta revisión de Fable) · escrito: la fila que la base dice que escribió (rowCount del insert / update), para el «aplicado» del webhook.
    return { id: d.id, nuevo: d.nuevo, biz: d.biz, op: d.op, escrito: (dq.rowCount ?? 0) > 0 };
  }
}
/* E2 (revisión independiente, 1) · Antes de bloquear una disputa que todavía espera su cobro: el candado de su intento (el orden de payments_une_disputas:
   candado → fila). Las unidas (o sin intento) no lo necesitan: el disparador del cobro no las toca. */
export async function candadoDeDisputa(c: Pick<PoolClient, "query">, stripeId: string): Promise<void> {
  await c.query(`select disputa_candado_pi(d.payment_intent) from disputes d where d.stripe_dispute_id = $1 and d.payment_intent is not null and d.payment_id is null and d.leg_charge_id is null`, [stripeId]);
}
// 3 dic (revisión de Fable de e59d2ad, M4) · El aviso al negocio sale después del commit: si se cortaba (o no quedaba), el reintento del webhook ya no
  // la veía nueva y el negocio no se enteraba nunca. Ahora va con su llave (unaVez: una vez por disputa y dueño) cada vez que llega un evento de la
// disputa, y dice si quedó: el webhook falla si no y el reintento lo manda. undefined si no hay a quién avisar.
/* S-105 · El cobro de una cita: el aviso habla de la cita, la abre, y le llega a quien tiene ese dinero: quien renta la silla (solo a esa persona) o, si es del negocio, a sus dueños. En lo
   delicado, el neutro. Dice si quedó, como avisarNegocio; undefined si nadie lo puede recibir. null: no es una cita, sigue el aviso de siempre. Quien renta y no tiene «Hoy y pedidos» no
   abre el panel: su enlace es el de su cuenta de cobro. */
/* 2 ene · La disputa de un cobro que recibió quien tenía antes el negocio no se le cuenta a quien lo tiene hoy: la lleva el equipo, que ya tiene su caso en Colas. Los boletos tienen su propio camino
   (deAntes, S-72) y la silla rentada, el suyo (S-105). */
const suya = async (id: string): Promise<boolean> => (await qAcceso<{ si: boolean }>({ sistema: "disputas" }, `select o.kind = 'tickets' or ${DISPUTA_DE_HOY("d", "o")} or coalesce((select ${EN_SILLA("o", "m")} from business_members m
    where m.id = coalesce(o.member_id, (select z.de_member from cita_relevos z where z.operation_id = o.id order by z.id desc limit 1))), false) as si from disputes d join operations o on o.id = d.operation_id where d.id = $1::bigint`, [id])).rows[0]?.si ?? false;
type TplCita = readonly [siempre: string, neutro: string];
async function avisarDeCita(d: { biz: string; op: string }, [siempre, neutro]: TplCita, v: import("./aviso-dinero").VarsNegocio, unaVez: string): Promise<boolean | undefined | null> {
  const x = (await db().query<{ num: string; neutro: boolean; silla: boolean; mid: string | null; uid: string | null; activa: boolean; panel: boolean }>(
    `select o.number as num, ${OPERACION_DELICADA("o")} as neutro, ${EN_SILLA("o", "m")} as silla, m.id::text as mid, m.user_id::text as uid, coalesce(m.status = 'active', false) as activa,
            coalesce(equipo_hoy_puede(o.business_id, m.user_id, '{ord}'), false) as panel
       from operations o left join business_members m on m.id = coalesce(o.member_id, (select z.de_member from cita_relevos z where z.operation_id = o.id order by z.id desc limit 1)) where o.id = $1::bigint and o.kind = 'appointment'`, [d.op])).rows[0];
  if (!x) return null;
  const tpl = x.neutro ? neutro : siempre, vars = { num: x.num, ...v }, cita = `/panel/${d.biz}/hoy?det=cita:${x.num}`, ref: [string, string] = ["appointment", x.num], A = await import("./avisos");
  if (!x.silla) return A.avisarNegocio(d.biz, tpl, vars, { href: cita, ref, unaVez });
  if (!x.uid) return undefined;
  const href = x.panel ? cita : x.activa ? `/cuenta/silla/${x.mid}` : undefined;
  return (await A.avisar(x.uid, tpl, vars, { ...(href ? { href } : {}), ref, unaVez })) !== false;
}
const EN_COBROS: Bi = { es: "lo ve quien lleva Cobros", en: "whoever handles Payments can see it" };
const CITA_ABRE: TplCita = ["biz_cita_disputa", "biz_sal_disputa"], CITA_FIN: TplCita = ["biz_cita_disputa_fin", "biz_sal_disputa_fin"];
/* S-72 (1247) · Boletos que vendió un dueño anterior: la disputa es de su dinero y se le dice a esa persona, no a quien lleva el negocio hoy. null: es del dueño de hoy (o no son boletos). */
async function deAntes(op: string): Promise<{ uid: string | null; n: string } | null> {
  return (await qAcceso<{ uid: string | null; n: string }>({ sistema: "disputas" }, `select v.uid::text, b.name as n from operations o join businesses b on b.id = o.business_id cross join lateral evt_venta_dueno(o.id) v where o.id = $1::bigint and not v.hoy`, [op])).rows[0] ?? null;
}
export async function avisarDisputa(r: { id: string; biz: string | null; op: string | null }, monto: number): Promise<boolean | undefined> {
  if (!r.biz || !r.op) return undefined;
  if (!(await suya(r.id))) return undefined;
  const cita = await avisarDeCita({ biz: r.biz, op: r.op }, CITA_ABRE, { monto: soloCobros(money(monto), EN_COBROS) }, `disputa-${r.id}`).catch(() => false);
  if (cita !== null) return cita;
  const num = (await db().query<{ n: string }>(`select number as n from operations where id = $1::bigint`, [r.op])).rows[0]?.n ?? "";
  const antes = await deAntes(r.op);
  if (antes) return antes.uid ? (await import("./avisos")).avisar(antes.uid, "biz_dispute_antes", { num, monto: money(monto), negocio: antes.n }, { href: "/soporte", unaVez: `disputa-${r.id}` }).catch(() => false) : undefined;
  return (await import("./avisos")).avisarNegocio(r.biz, "biz_dispute", { num, monto: soloCobros(money(monto), EN_COBROS) }, { href: `/panel/${r.biz}/cobros`, unaVez: `disputa-${r.id}` }).catch(() => false);
}

/* Resultado del banco (webhook charge.dispute.closed, o el simulador): ganada o perdida. Avisa al dueño.
   21 nov (9t2) · Si el banco la cierra (ganada, perdida o devuelta), su caso en Colas «Disputas con el banco» se cierra en la MISMA transacción (una vez:
   solo el abierto) con su auditoría de solo inserción, quién: «sistema». Antes quedaba abierto hasta que alguien lo decidiera a mano. */
const CERRADA: Record<string, { decision: string; es: string }> = { won: { decision: "ganada", es: "ganada" }, lost: { decision: "perdida", es: "perdida" }, accepted: { decision: "aceptada", es: "devuelta al cliente" } };
/* 3 dic (tercera revisión de Fable, B1 y m1) · En dos partes, como registrarDisputa: cerrarDisputaEn (en la transacción de quien llama) y
   avisarCierreDisputa (después del commit). Si la disputa todavía no está en el libro (el cierre llegó antes que ella), lanza: el webhook lo reintenta
   después del created (antes quedaba procesado sin hacer nada y, con M1, «superaba» al created: la disputa no entraba nunca).
   3 dic (menores de la tercera revisión, n1 y n2) · La existencia se mira ANTES que el estado: un cierre con un estado desconocido de una disputa que no
   está en el libro también lanza (antes devolvía null y quedaba «aplicado»). Con un estado desconocido devuelve null: no escribe nada y el webhook no lo
   marca aplicado (no «supera» a los más viejos). Si la disputa ya está en ese estado (o ya cerrada), no escribe nada pero devuelve su estado real
   (cambio: false): el reintento de una entrega que se cortó entre el commit y el aviso vuelve a pedir el aviso del cierre, con su llave (unaVez). */
type Cierre = { id: string; biz: string | null; op: string | null; antes: string; city: string | null; st: string; cambio: boolean; yaEstaba: boolean };
const FINAL = ["won", "lost", "accepted"];
export async function cerrarDisputa(stripeId: string, status: string) {
  const d = await tx((c) => cerrarDisputaEn(c, stripeId, status));
  if (d) await avisarCierreDisputa(d);
}
export async function cerrarDisputaEn(c: PoolClient, stripeId: string, status: string): Promise<Cierre | null> {
  if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "disputas" }); // Seguridad · S-02 (0471)
  {
    await candadoDeDisputa(c, stripeId);
    const x = (await c.query<{ id: string; biz: string | null; op: string | null; antes: string; city: string | null }>(
      `select id::text, business_id as biz, operation_id::text as op, status as antes, city_id as city from disputes where stripe_dispute_id = $1 for update`, [stripeId])).rows[0];
    if (!x) throw new Error("la disputa todavía no está en el libro (el cierre llegó antes)");
    const st = ESTADO_STRIPE[status] ?? status;
    if (!["won", "lost", "accepted", "under_review", "needs_response"].includes(st)) return null;
    // Ya en ese estado, o ya cerrada (un cierre no vuelve atrás: un «lost» sobre una ganada no la cambia): no cambia el estado; su estado real, para el
    // aviso con su llave. m1 · Y los efectos del cierre de su estado real, idempotentes (si un updated la dejó final sin ellos, quedan ahora).
    // m4 (quinta revisión de Fable) · yaEstaba (leído de la fila bloqueada) y cambio (el rowCount del update): lo que el webhook usa para «aplicado».
    const yaEstaba = x.antes === st || FINAL.includes(x.antes);
    if (yaEstaba) {
      await efectosCierreEn(c, x, x.antes);
      return { ...x, st: x.antes, cambio: false, yaEstaba };
    }
    const u = await c.query(
      `update disputes d set status = $2, updated_at = now()
        where d.id = $1::bigint and d.status = $3 returning d.id::text`, [x.id, st, x.antes]);
    if (!u.rowCount) throw new Error("la disputa cambió mientras se cerraba");
    await efectosCierreEn(c, x, st);
    return { ...x, st, cambio: (u.rowCount ?? 0) > 0, yaEstaba };
  }
}
/* m1 (revisión de Fable de c4a281c) · Los efectos del cierre de una disputa ganada, perdida o devuelta, en la transacción de quien la deja así (el closed,
   el updated que ya trae el estado final, el closed «superado»). Idempotentes: closed_at una vez (coalesce), el failure_code del cobro solo si cambia, el
   caso de Colas solo si sigue abierto y su auditoría solo con él (una vez). Nada si el estado no es final. */
export async function efectosCierreEn(c: PoolClient, x: { id: string; city: string | null; antes: string }, st: string) {
  if (!FINAL.includes(st)) return;
  await c.query(`update disputes set closed_at = now(), updated_at = now() where id = $1::bigint and closed_at is null`, [x.id]);
  if (st === "lost") await c.query(`update payments set failure_code = 'dispute_lost', updated_at = now() where id = (select payment_id from disputes where id = $1::bigint) and failure_code is distinct from 'dispute_lost'`, [x.id]);
  if (st === "won") await c.query(`update payments set failure_code = 'dispute_won', updated_at = now() where id = (select payment_id from disputes where id = $1::bigint) and failure_code is distinct from 'dispute_won'`, [x.id]);
  await mesDeLaDisputa(c, x.id); // KG + JP · el mes del plan
  // S-98 · Lo que se le debía y esperaba al banco se mira en la vuelta siguiente, no a las horas: su cita no se queda diciendo que el depósito sigue cobrado.
  await c.query(`update refund_dues set next_at = now() where status <> 'done' and next_at > now() and operation_id = (select operation_id from disputes where id = $1::bigint)`, [x.id]);
  const k = CERRADA[st];
  if (k) {
    const q = (await c.query<{ id: string }>(
        `update queue_items set status = 'decided', decision = $2, reason = $3, decided_by = null, decided_at = now() where queue = 'disputa' and subject_kind = 'dispute' and subject_id = $1 and status = 'open' returning id::text`,
      [x.id, k.decision, `El banco la cerró: ${k.es}.`])).rows[0];
    if (q) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('system', null, 'disputa.cerrada_banco', 'dispute', $1, $2, $3::jsonb, $4::jsonb)`,
      [x.id, x.city, JSON.stringify({ disputa: x.antes, caso: "abierto" }), JSON.stringify({ disputa: st, caso: "cerrado", quien: "sistema", cola: q.id })]);
  }
}
/* El aviso del resultado (ganada o perdida) a quien tiene ese dinero. 3 dic (n2) · Con su llave (unaVez: uno por disputa y dueño) y diciendo si quedó, como el de la
   disputa nueva: el webhook falla si no quedó y el reintento lo vuelve a pedir (antes: .catch(() => undefined) sin llave; si el proceso moría entre el
   commit y el aviso, el dueño no se enteraba nunca). undefined si no hay aviso que dar (no está ganada ni perdida, o no hay a quién). */
export async function avisarCierreDisputa(d: { id: string; biz: string | null; op: string | null; st: string }): Promise<boolean | undefined> {
  const st = d.st;
  if (!FINAL.includes(st) || !d.biz || !d.op) return undefined;
  if (!(await suya(d.id))) return undefined;
  const o = (await db().query<{ n: string; k: string }>(`select number as n, kind as k from operations where id = $1::bigint`, [d.op])).rows[0], num = o?.n ?? "", boletos = o?.k === "tickets";
  // 24 dic · Cerrada (ganada o no: el banco pudo dar solo una parte, S-123) y la fecha se canceló (o la persona ya había pedido su dinero): lo que quede de ese cobro es suyo. Con el cierre ya guardado y en su propia transacción; si no se puede
  // anotar ahora (o el proceso se cae), la anota el barrido (evtDeudas), con la misma llave.
  if (boletos) await (await import("./boletos-deuda")).anotarVueltaDisputa(d.id).catch((e: unknown) => console.error(`[disputas] devolución de la disputa cerrada ${d.id}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
  // 24 dic · Ganada no siempre es «el dinero se queda»: el de un evento cancelado (o ya pedido por el cambio de fecha) es de la persona.
  const deQuien = boletos ? await (await import("./boletos-deuda")).dineroDeDisputaCerrada(d.id) : null, m = deQuien ? money(deQuien.banco) : "";
  if (st === "accepted") return undefined; // aceptada: sin aviso del resultado, como siempre
  const resultado = st === "won" ? { es: "el banco nos dio la razón, el dinero se queda", en: "the bank sided with us, the money stays" } : { es: "el banco le dio la razón al cliente", en: "the bank sided with the customer" };
  const cita = boletos ? null : await avisarDeCita({ biz: d.biz, op: d.op }, CITA_FIN, { resultado }, `disputa-fin-${d.id}`).catch(() => false);
  if (cita !== null) return cita;
  // S-72 · A quien vendió esos boletos: si fue un dueño anterior, a esa persona (nunca a quien lleva el negocio hoy).
  const antes = await deAntes(d.op), biz = d.biz;
  const decir = async (r: { es: string; en: string }): Promise<boolean | undefined> => {
    if (antes && !antes.uid) return undefined;
    if (antes) return (await import("./avisos")).avisar(antes.uid!, "biz_dispute_end_antes", { num, resultado: r, negocio: antes.n }, { href: "/soporte", unaVez: `disputa-fin-${d.id}` }).catch(() => false);
    return (await import("./avisos")).avisarNegocio(biz, "biz_dispute_end", { num, resultado: r }, { href: `/panel/${biz}/cobros`, unaVez: `disputa-fin-${d.id}` }).catch(() => false);
  };
  if (deQuien && deQuien.banco > 0) return decir(deQuien.todo ? { es: `el banco le devolvió ${m} a la persona. ${deQuien.que === "cancelado" ? "El evento se canceló" : "Ya había pedido su devolución por el cambio de fecha"}: de esa orden no se te paga nada`, en: `the bank returned ${m} to the person. ${deQuien.que === "cancelado" ? "The event was cancelled" : "They had already asked for a refund because of the date change"}: nothing is paid to you for that order` }
    : { es: `el banco le devolvió a la persona una parte, ${m}. ${deQuien.que === "cancelado" ? "El evento se canceló" : "Ya había pedido su devolución por el cambio de fecha"}: lo que falta también vuelve a ella y de esa orden no se te paga nada`, en: `the bank returned part of it to the person, ${m}. ${deQuien.que === "cancelado" ? "The event was cancelled" : "They had already asked for a refund because of the date change"}: what is left goes back to them too, and nothing is paid to you for that order` });
  if (deQuien) return decir(deQuien.que === "cancelado" ? { es: "el banco nos dio la razón, pero el evento se canceló: ese dinero vuelve a la persona y no se te paga ni se te descuenta nada", en: "the bank sided with us, but the event was cancelled: that money goes back to the person and nothing is paid to you or taken from you" }
    : { es: "el banco nos dio la razón, pero la persona ya había pedido su devolución por el cambio de fecha: ese dinero vuelve a ella", en: "the bank sided with us, but the person had already asked for a refund because of the date change: that money goes back to them" });
  return decir(resultado);
}

/* 24 dic · Hasta hoy, una consulta que el banco cerraba sin contracargo quedaba como «perdida» y se le dijo al negocio que ganó el cliente. A cada perdida se le pregunta su estado real una
   vez: si era una consulta, pasa a ganada (0611 solo lo deja en ese caso), la devolución fallida que se dio por pagada por el banco vuelve a quedar sin resolver y el negocio recibe la corrección. */
export async function revisarConsultas(n = 20): Promise<{ miradas: number; corregidas: number }> {
  const L = (await qAcceso<{ id: string; sid: string }>({ sistema: "disputas" }, `select id::text, stripe_dispute_id as sid from disputes where status = 'lost' and checked_at is null order by disputes.updated_at, disputes.id limit $1`, [n])).rows;
  let miradas = 0, corregidas = 0;
  for (const d of L) try {
    const st = await pasarela.disputaEstado(d.sid);
    if (st === null) { await alFinal(d.id); continue; } // no contestó: al final de la fila
    miradas++;
    const r = await txAcceso({ sistema: "disputas" }, async (c) => {
      await candadoDeDisputa(c, d.sid);
      const x = (await c.query<{ id: string; biz: string | null; op: string | null; city: string | null; pid: string | null }>(`select id::text, business_id as biz, operation_id::text as op, city_id as city, payment_id::text as pid from disputes where id = $1::bigint and status = 'lost' and checked_at is null for update`, [d.id])).rows[0];
      if (!x) return null;
      if (st !== "warning_closed") { await c.query(`update disputes set checked_at = now() where id = $1::bigint`, [x.id]); return null; }
      await c.query(`update disputes set status = 'won', inquiry_closed_at = now(), checked_at = now(), updated_at = now() where id = $1::bigint`, [x.id]);
      const dv = (await c.query<{ id: string }>(`update refunds set chargeback_at = null, chargeback_dispute_id = null where chargeback_dispute_id = $1::bigint returning id::text`, [x.id])).rows;
      // Otra disputa perdida de verdad en el mismo cobro sigue mandando en él, y cubre lo suyo.
      if (x.pid && !(await c.query(`select 1 from disputes where payment_id = $1::bigint and status in ('lost', 'accepted') limit 1`, [x.pid])).rowCount) await c.query(`update payments set failure_code = 'dispute_won', updated_at = now() where id = $1::bigint and failure_code = 'dispute_lost'`, [x.pid]);
      else if (x.pid) await c.query(`select refunds_al_banco($1::bigint)`, [x.pid]);
      await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after) values ('system', null, 'disputa.consulta_corregida', 'dispute', $1, $2, $3::jsonb, $4::jsonb)`,
        [x.id, x.city, JSON.stringify({ disputa: "lost" }), JSON.stringify({ disputa: "won", banco: st, devoluciones_sin_resolver: dv.map((z) => z.id) })]);
      // La alerta de cada devolución que vuelve a faltar se había cerrado sola con la disputa: se abre otra vez aquí mismo. La que resolvió una persona del equipo no se toca.
      const falta = !dv.length ? [] : (await c.query<{ id: string; amt: number }>(`select r.id::text, r.amount_cents as amt from refunds r where r.id = any($1::bigint[]) and r.status = 'failed' and r.chargeback_at is null
          and coalesce((select n.action from money_alert_notes n join money_alerts a on a.id = n.alert_id where a.kind = 'refund_failed' and a.subject_id = r.id::text order by n.at desc, n.id desc limit 1), '') not in ('resuelta', 'resuelta_a_mano')`, [dv.map((z) => z.id)])).rows;
      const avisa: Alerta[] = [];
      for (const z of falta) { const a = { monto: z.amt, negocio: x.biz, ciudad: x.city, detalle: DE_CONSULTA(z.amt) }; if (await (await import("./dinero-alertas")).alertarEnTx(c, "refund_failed", z.id, a)) avisa.push(a); }
      return { ...x, avisa };
    });
    if (!r) continue;
    corregidas++;
    for (const a of r.avisa) await (await import("./dinero-alertas")).avisarAlEquipo("refund_failed", a);
    await avisarCorreccion(r);
  } catch (e) { console.error("consulta del banco sin revisar", d.id, e); await alFinal(d.id).catch(() => undefined); } // una que falla no frena a las demás
  // El aviso que se cortó después de guardar: con su llave sale una sola vez.
  for (const r of (await qAcceso<{ id: string; biz: string | null; op: string | null }>({ sistema: "disputas" }, `select id::text, business_id as biz, operation_id::text as op from disputes where inquiry_closed_at > now() - interval '2 days' order by disputes.id limit 50`)).rows) await avisarCorreccion(r);
  return { miradas, corregidas };
}
const alFinal = (id: string) => txAcceso({ sistema: "disputas" }, (c) => c.query(`update disputes set updated_at = now() where id = $1::bigint`, [id]));
type Alerta = { monto: number; negocio: string | null; ciudad: string | null; detalle: Bi };
const DE_CONSULTA = (cents: number): Bi => ({ es: `El banco solo hizo una consulta y no le devolvió nada a la persona: su devolución de ${money(cents)} sigue sin llegar. Devuélvela otra vez.`, en: `The bank only made an inquiry and returned nothing to the person: their ${money(cents)} refund still has not arrived. Refund it again.` });
async function avisarCorreccion(d: { id: string; biz: string | null; op: string | null }) {
  if (!d.biz || !d.op) return;
  if (!(await suya(d.id))) return;
  const resultado = { es: "corrección, el banco solo hizo una consulta y la cerró sin quitarte dinero. Antes te dijimos que ganó el cliente y no fue así", en: "correction, the bank only made an inquiry and closed it without taking money. We told you before that the customer won, and that was wrong" };
  if ((await avisarDeCita({ biz: d.biz, op: d.op }, CITA_FIN, { resultado }, `disputa-consulta-${d.id}`).catch(() => false)) !== null) return;
  const num = (await db().query<{ n: string }>(`select number as n from operations where id = $1::bigint`, [d.op])).rows[0]?.n ?? "";
  const antes = await deAntes(d.op); // S-72 · la que vendió un dueño anterior, a esa persona
  if (antes) { if (antes.uid) await (await import("./avisos")).avisar(antes.uid, "biz_dispute_end_antes", { num, resultado, negocio: antes.n }, { href: "/soporte", unaVez: `disputa-consulta-${d.id}` }).catch(() => false); return; }
  await (await import("./avisos")).avisarNegocio(d.biz, "biz_dispute_end", { num, resultado }, { href: `/panel/${d.biz}/cobros`, unaVez: `disputa-consulta-${d.id}` }).catch(() => false);
}

/* La evidencia que ya tenemos del pedido (diseño «EVIDENCIA QUE TENEMOS»). */
export type Evidencia = { comprado?: string; /* P-2 · el día de la compra, si no es el del servicio (un encargo) */ lineas: string[]; resumen: string; producto: string; cliente: string; fecha: string; envio: string | null; /* HGR-46 · una cita: las mismas líneas en inglés */ lineasEn?: string[]; cita?: true; sinChat?: boolean /* a domicilio o delicada: la conversación no se manda */ };
/* Seguridad · S-02 (revisión de 0470, B1) · Quién lee los mensajes del chat de la evidencia: la persona del equipo que mira o responde la disputa
   (equipo); el sistema solo en el barrido (sin persona del equipo). */
const quienDisp = (staffId: string | null | undefined): Acceso => (staffId ? { equipo: staffId } : { sistema: "disputas" });
type FilaEvidencia = { op: string; num: string; mode: string; total: number; cliente: string; negocio: string; enviado: string; dir: string | null; tz: string; tarjeta: string | null; devuelto: number; con: string | null; para: string | null; clase: string | null; cita: boolean; app: number; neutro: boolean; dom: boolean; auto: boolean; ini: string | null; dia: string | null; fin: string | null };
export async function evidenciaDe(disputa: string, staffId?: string | null): Promise<Evidencia | null> {
  const o = (await qAcceso<FilaEvidencia>(quienDisp(staffId), 
    `select /* pantalla */ o.kind = 'appointment' as cita, ${OPERACION_DELICADA("o")} as neutro, coalesce(o.details->>'rubro' = 'hogar' or o.details->>'dom' = 'true', false) as dom, coalesce(o.details->>'rubro' = 'auto', false) as auto,
            to_char(o.scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as ini, (o.scheduled_at at time zone c.timezone)::date::text as dia,
            case when o.details->>'rubro' = 'hogar' or o.details->>'dom' = 'true' then to_char((o.scheduled_at + interval '2 hours') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end as fin, coalesce((select sum(q.amount_cents) from payments q where q.operation_id = o.id and q.status in ('captured', 'partially_refunded', 'refunded')), 0)::int as app, (select e.fecha::text || ' ' || to_char(o.scheduled_at at time zone c.timezone, 'HH24:MI') from operation_encargos e where e.operation_id = o.id) as para, (select e.clase from operation_encargos e where e.operation_id = o.id) as clase, o.details->>'recogido_con' as con, o.id::text as op, o.number as num, case when o.kind = 'tickets' then 'tickets_evt' else o.mode end as mode, o.total_cents as total, b.name as negocio,
            coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Cliente') as cliente,
            to_char(coalesce(o.sent_at, o.confirmed_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as enviado, c.timezone as tz,
            case when o.mode = 'delivery' then concat_ws(', ', o.details #>> '{to,street}', o.details #>> '{to,zip}') end as dir,
            case when p.card_last4 is null then null else upper(p.card_brand) || ' ·· ' || p.card_last4 end as tarjeta, coalesce(p.refunded_cents, 0) as devuelto
       from disputes d join operations o on o.id = d.operation_id join businesses b on b.id = o.business_id join users u on u.id = o.user_id
       join cities c on c.id = o.city_id left join payments p on p.id = d.payment_id where d.id = $1::bigint`, [disputa])).rows[0];
  if (!o) return null;
  const hora = (iso: string) => horaAdmin(iso, false, { timeZone: o.tz });
  // 9n · La prueba de la entrega (foto privada o el código del cliente), con su hora: va en la constancia.
  const PE = (await db().query<{ kind: string; at: string }>(`select kind, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from delivery_proofs where operation_id = (select operation_id from disputes where id = $1::bigint) order by at`, [disputa]).catch(() => ({ rows: [] as { kind: string; at: string }[] }))).rows;
  const [L, E, M] = await Promise.all([
    db().query<{ q: number; n: string; en: string }>(`select qty as q, coalesce(linea_nombre(item_id, name, operation_id) ->> 'es', name::text, '') as n, coalesce(nullif(linea_nombre(item_id, name, operation_id) ->> 'en', ''), linea_nombre(item_id, name, operation_id) ->> 'es', name::text, '') as en from operation_lines where operation_id = $1::bigint order by id`, [o.op]).catch(() => ({ rows: [] as { q: number; n: string; en: string }[] })),
    db().query<{ kind: string; at: string }>(`select kind, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from operation_events where operation_id = $1::bigint order by id`, [o.op]).catch(() => ({ rows: [] as { kind: string; at: string }[] })),
    qAcceso<{ n: number }>(quienDisp(staffId), `select count(*)::int as n from chat_messages m join chat_threads t on t.id = m.thread_id where t.operation_id = $1::bigint`, [o.op]).catch(() => ({ rows: [{ n: 0 }] })),
  ]);
  const EV: Record<string, string> = { sent: "El cliente hizo el pedido", accepted: "El negocio lo aceptó", preparing: "Empezó la preparación", ready: "Listo para recoger", on_the_way: "Salió en camino", driver_picked: "El repartidor lo recogió",
    driver_arrived: "El repartidor llegó", delivered: "Entregado", picked_up: "El cliente lo recogió", cancelled: "Cancelado", declined: "Rechazado" };
  // 6e · Boletos (DP-121): la evidencia sale del boleto: para qué evento y fecha, cada boleto con su estado y si entró por la puerta (la hora
  // y la puerta del escaneo llegan con 6g; hoy, «usado»), transferencias y lo ya devuelto. Nunca el teléfono de nadie.
  if (o.mode === "tickets_evt") {
    const T = (await db().query<{ code: string; st: string; at: string | null }>(
      `select t.code, t.status as st, (select to_char(l.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from ticket_log l where l.ticket_id = t.id and l.kind in ('transferido', 'devuelto', 'cancelado', 'anulado') order by l.at desc limit 1) as at
         from tickets t where t.operation_id = $1::bigint order by t.id`, [o.op])).rows;
    const ev = (await db().query<{ t: string; dia: string; venue: string }>(
      `select e.title->>'es' as t, d.local_date::text as dia, case when e.venue_mode = 'other' then e.venue_name else b.name end as venue from operations x join event_dates d on d.id = (x.details->>'event_date_id')::bigint
         join events e on e.id = d.event_id join businesses b on b.id = e.business_id where x.id = $1::bigint`, [o.op])).rows[0];
    const ST: Record<string, string> = { valid: "válido, sin usar", used: "usado en la puerta (entró)", refunded: "devuelto", void: "anulado", replaced: "transferido a otra persona" };
    const lineasB = [
      `Orden de boletos ${o.num} · ${money(o.total)}${o.tarjeta ? ` · ${o.tarjeta}` : ""}${ev ? ` · ${ev.t} · ${ev.dia} · ${ev.venue}` : ""}`,
      `Comprada por ${o.cliente} desde su cuenta (teléfono verificado) el ${hora(o.enviado)}`,
      ...T.map((t) => `Boleto ${t.code}: ${ST[t.st] ?? t.st}${t.at ? ` · ${hora(t.at)}` : ""}`),
      ...(o.devuelto ? [`Ya se devolvió ${money(o.devuelto)}`] : []),
      "Los boletos se entregan en la app (QR firmado); la política de devoluciones se muestra antes de pagar.",
    ];
    return { lineas: lineasB, resumen: lineasB.join("\n"), producto: `Boletos ${o.num}${ev ? ` · ${ev.t}` : ""}`, cliente: o.cliente, fecha: (ev?.dia ?? o.enviado.slice(0, 10)), envio: null };
  }
  if (o.cita) return evidenciaCita(o, L.rows, M.rows[0]?.n ?? 0, staffId);
  const lineas = [
    `Pedido #${o.num} en ${o.negocio} · ${money(o.total)}${o.tarjeta ? ` · ${o.tarjeta}` : ""}`,
    ...(L.rows.length ? [`Lo que pidió: ${L.rows.map((x) => `${x.q} × ${x.n}`).join(", ")}`] : []),
    `Hecho por ${o.cliente} desde su cuenta (teléfono verificado) el ${hora(o.enviado)}`,
    // P-2 · Un encargo se cobra al aceptar y se entrega otro día: la fecha prometida, que la persona eligió antes de pagar.
    ...(o.para ? [`${o.clase === "apertura" || o.clase === "fogon" || o.clase === "semana" || o.clase === "parada" ? "Pedido para otro día, con fecha prometida" : "Encargo con fecha prometida"}: ${(await import("./encargos-comun")).momentoTexto(o.para).es} (la eligió el cliente antes de pagar)`] : []),
    ...E.rows.filter((x) => EV[x.kind]).map((x) => `${x.kind === "picked_up" && (o.con === "negocio" || o.con === "equipo") ? `Entregado, según ${o.con === "equipo" ? "To'Latino" : "el negocio"}: se marcó después de su día, sin el código del cliente` : EV[x.kind]} · ${hora(x.at)}`),
    // P-1 · Pagado en línea y recogido en la tienda: cómo se comprobó quién lo recogió.
    ...(o.con === "codigo" ? ["Prueba de entrega: el cliente dio en la tienda el código de 4 cifras de su cuenta"] : o.con === "identificacion" ? ["Prueba de entrega: la tienda revisó la identificación de quien lo recogió"] : []),
    ...(o.dir ? [`Entrega en ${o.dir}`] : []),
    ...PE.map((p) => `${p.kind === "foto" ? "Prueba de entrega: foto tomada por el repartidor en la entrega (adjunta)" : p.kind === "codigo" ? "Prueba de entrega: el cliente le dio su código de 4 cifras al repartidor" : "Entrega marcada por el negocio"} · ${hora(p.at)}`),
    ...(M.rows[0]?.n ? [`${M.rows[0].n} mensajes entre el cliente y el negocio`] : []),
    ...(o.devuelto ? [`Ya se devolvió ${money(o.devuelto)}`] : []),
  ];
  return { lineas, resumen: lineas.join("\n"), producto: L.rows.map((x) => `${x.q} x ${x.n}`).join(", ") || `Pedido #${o.num}`, cliente: o.cliente, fecha: o.para?.slice(0, 10) ?? o.enviado.slice(0, 10), comprado: o.enviado.slice(0, 10), envio: o.dir };
}

/* HGR-46 (25 dic) · La disputa de una cita se cuenta como un servicio dado, no como un pedido: qué y cuándo, en camino, llegada, el precio que aprobó el cliente (cuándo y cuánto), terminado,
   su «todo bien» y la Ayuda. Comparado (regla 4): Stripe pide, de un servicio, la fecha en que se dio (service_date), la prueba de que se dio (service_documentation) y la comunicación con el
   cliente; Square pide lo mismo de una cita. En los dos idiomas: el banco lee inglés; el equipo, el suyo.
   Nunca van: la dirección, cómo entrar, los teléfonos, la nota interna de un evento, qué motivo dio en la Ayuda, ni el servicio si es delicado (OPERACION_DELICADA). */
type OpCita = { op: string; num: string; negocio: string; cliente: string; total: number; app: number; tarjeta: string | null; devuelto: number; enviado: string; tz: string; neutro: boolean; dom: boolean; auto: boolean; ini: string | null; dia: string | null; fin: string | null };
async function evidenciaCita(o: OpCita, L: { q: number; n: string; en: string }[], mensajes: number, staffId: string | null | undefined): Promise<Evidencia> {
  // «tarde»: el negocio dijo después que la cita se hizo; esa hora no es la de la llegada ni la del trabajo.
  const E = (await qAcceso<{ k: string; actor: string | null; at: string; monto: number | null }>(quienDisp(staffId),
    `select x.k, x.actor, to_char(x.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, x.monto from (
       select case when e.kind in ('arrived', 'ready') and e.note->>'en' = 'You said it happened' then 'tarde' else e.kind end as k, e.actor, e.at, null::int as monto, 1 as n, e.id
         from operation_events e where e.operation_id = $1::bigint and e.kind not in ('sent', 'lines_approved', 'extra_ok')
       union all select 'precio', null, s.answered_at, coalesce((select sum(l.line_total_cents) from estimate_lines l where l.estimate_id = s.id and not l.is_extra and l.decision = 'ok'), 0)::int, 0, s.id
         from estimates s where s.operation_id = $1::bigint and s.answered_at is not null
       union all select 'mas', null, l.decided_at, l.line_total_cents, 0, l.id from estimate_lines l where l.operation_id = $1::bigint and l.is_extra and l.decision = 'ok'
       union all select 'ayuda', null, h.created_at, null, 2, h.id from help_requests h where h.operation_id = $1::bigint
       union all select 'ayuda_neg', null, h.reply_at, null, 2, h.id from help_requests h where h.operation_id = $1::bigint and h.reply_at is not null
       union all select 'ayuda_fin', null, h.resolved_at, null, 3, h.id from help_requests h where h.operation_id = $1::bigint and h.resolved_at is not null) x
      order by x.at, x.n, x.id`, [o.op])).rows;
  const b = (es: string, en: string): Bi => ({ es, en });
  const dice = (x: { k: string; actor: string | null; monto: number | null }): Bi | null => {
    const m = money(x.monto ?? 0);
    switch (x.k) {
      case "accepted": return x.actor === "system" ? b("Confirmada al instante", "Confirmed instantly") : b("Cita confirmada", "Appointment confirmed");
      case "changed": case "alt_accepted": case "change_accepted": return b("Se cambió la fecha o la hora, de acuerdo los dos", "The date or time was changed, agreed by both");
      case "on_the_way": return b("El negocio salió en camino", "The business was on the way");
      case "arrived": return o.dom ? b("El negocio llegó a donde el cliente", "The business arrived at the customer's place") : b("El cliente llegó y lo atendieron", "The customer arrived and was served");
      case "received": return b("El negocio recibió el carro del cliente", "The business received the customer's car");
      case "consulted": return b("Se hizo la consulta", "The consultation took place");
      case "estimate_sent": return b("El negocio mandó el precio por escrito", "The business sent the price in writing");
      case "precio": return x.monto ? b(`El cliente aprobó el precio en la app: ${m}`, `The customer approved the price in the app: ${m}`) : b("No se aprobó ningún trabajo", "No work was approved");
      case "mas": return b(`El cliente aprobó un trabajo más en la app: ${m}`, `The customer approved additional work in the app: ${m}`);
      case "started": return b("Empezó el trabajo", "Work started");
      case "ready": return b("El negocio terminó el trabajo", "The business finished the work");
      case "tarde": return b("El negocio dijo después que la cita se hizo", "The business later stated that the appointment took place");
      case "done": return x.actor === "user" ? (o.auto && !o.dom ? b("El cliente confirmó que recogió su carro", "The customer confirmed they picked up their car") : b("El cliente revisó el trabajo y dijo «Todo bien»", "The customer checked the work and answered “All good”"))
        : x.actor === "member" || x.actor === "business" ? b("El negocio cerró la cita como terminada", "The business closed the appointment as completed") : b("La cita se cerró sola", "The appointment closed automatically");
      case "client_done": return b("El cliente dijo que la cita sí se hizo", "The customer said the appointment took place");
      case "noshow": return o.dom ? b("El negocio marcó que fue y no pudo hacer la visita", "The business reported it went and could not do the visit") : b("El negocio marcó que el cliente no llegó", "The business reported the customer did not come");
      case "noshow_undone": return b("El negocio corrigió: la cita sigue", "The business corrected it: the appointment stands");
      case "noshow_reply": return b("Quedó que el cliente sí fue", "It stands that the customer came");
      case "cancelled": return x.actor === "user" || x.actor === "compa" ? b("La canceló el cliente", "Cancelled by the customer") : x.actor === "member" || x.actor === "business" ? b("La canceló el negocio", "Cancelled by the business") : b("Se canceló", "Cancelled");
      case "declined": return b("El negocio no pudo tomarla", "The business could not take it");
      case "ayuda": return b("El cliente pidió ayuda en la app", "The customer asked for help in the app");
      case "ayuda_neg": return b("El negocio contestó la ayuda", "The business answered the help request");
      case "ayuda_fin": return b("La ayuda quedó resuelta", "The help request was resolved");
      default: return null; // lo demás (retenciones, notas del negocio, horas propuestas) no va al banco
    }
  };
  const hace = (en: boolean) => {
    const cual = (x: Bi) => (en ? x.en : x.es), hora = (iso: string) => horaAdmin(iso, en, { timeZone: o.tz, year: "numeric" }), solo = (iso: string) => horaAdmin(iso, en, { ...SOLO_HORA, timeZone: o.tz });
    const svc = o.neutro || !L.length ? cual(SIN_SERVICIO) : L.map((x) => `${x.q} × ${en ? x.en : x.n}`).join(", ");
    return [
      // 22 dic (D4) · El total de una cita incluye lo que se paga en persona: se dice aparte lo que pasó por la tarjeta.
      `${cual(b(`Cita #${o.num} en ${o.negocio} · total ${money(o.total)} · en la tarjeta ${money(o.app)}`, `Appointment #${o.num} with ${o.negocio} · total ${money(o.total)} · on the card ${money(o.app)}`))}${o.tarjeta ? ` · ${o.tarjeta}` : ""}`,
      `${cual(b("Servicio", "Service"))}: ${svc}`,
      ...(o.ini ? [`${cual(o.fin ? b("Fecha y franja de llegada", "Date and arrival window") : b("Fecha y hora", "Date and time"))}: ${hora(o.ini)}${o.fin ? `–${solo(o.fin)}` : ""}`] : []),
      cual(b(`Reservada por ${o.cliente} desde su cuenta (teléfono verificado) el ${hora(o.enviado)}`, `Booked by ${o.cliente} from their account (verified phone) on ${hora(o.enviado)}`)),
      ...E.flatMap((x) => { const t = dice(x); return t ? [`${cual(t)} · ${hora(x.at)}`] : []; }),
      ...(E.some((x) => x.k === "ayuda") ? [] : [cual(b("El cliente no pidió ayuda en la app por esta cita", "The customer did not ask for help in the app about this appointment"))]),
      ...(mensajes ? [cual(b(`${mensajes} mensajes entre el cliente y el negocio`, `${mensajes} messages between the customer and the business`))] : []),
      ...(o.devuelto ? [cual(b(`Ya se devolvió ${money(o.devuelto)}`, `${money(o.devuelto)} was already refunded`))] : []),
    ];
  };
  const lineas = hace(false), lineasEn = hace(true);
  return { cita: true, sinChat: o.dom || o.neutro, lineas, lineasEn, resumen: [...lineasEn, "", ...lineas].join("\n"), producto: `Appointment / Cita${o.neutro || !L.length ? ` #${o.num}` : `: ${L.map((x) => `${x.q} x ${x.en}${x.en === x.n ? "" : ` / ${x.n}`}`).join(", ")}`}`,
    cliente: o.cliente, fecha: o.dia ?? o.enviado.slice(0, 10), comprado: o.enviado.slice(0, 10), envio: null };
}

/* 9k · Los archivos de la evidencia (L357, L393): el recibo en PDF, la conversación con el cliente (sin teléfonos) y la constancia de entrega (la línea
   de tiempo y la dirección). La foto de la entrega se suma cuando el Repartidor la tome (no existe todavía: LAUNCH). Cada archivo queda en
   dispute_evidence (sha256, bytes) y, si el almacén está, en el privado (privado/disputas/…; nunca por /medios). Idempotente por su sha256. */
/* 22 dic (D4) · Las líneas del recibo de una cita: lo reservado (si el estimado no lo reemplazó), cada línea aprobada en lo final y sin su impuesto, y el descuento del
   diagnóstico o la visita. Subtotal = total − impuesto, siempre; si algo no se explica con las líneas (el precio final de un «desde»), va dicho como ajuste. */
async function reciboCita(op: string, L: { q: number; n: string; t: number }[], staffId: string | null | undefined, neutro: boolean): Promise<{ lineas: string[]; sub: number; pie: string[] } | null> {
  const o = (await qAcceso<{ total: number; tax: number; base: number | null; credit: number; minimo: boolean; cierra: boolean; app: number; falta: number | null; ya: number | null; como: ComoPago | null; dep: number }>(quienDisp(staffId),
    `select o.total_cents as total, o.tax_cents as tax, e.base_cents as base, coalesce(e.credit_cents, 0) as credit, coalesce(e.visit_min, false) as minimo, o.status = 'done' and o.status_detail = 'done' as cierra, cita_por_pagar(o.id) as falta, cita_en_persona(o.id) - cita_por_pagar(o.id) as ya, o.local_paid as como,
            case when o.details->>'rubro' in ('auto', 'hogar') then cita_deposito(o.id) else 0 end as dep,
            coalesce((select sum(p.amount_cents) from payments p where p.operation_id = o.id and p.status in ('captured', 'partially_refunded', 'refunded')), 0)::int as app
       from operations o left join lateral (select x.base_cents, x.credit_cents, x.visit_min from estimates x where x.operation_id = o.id and x.status <> 'superseded' order by x.version desc limit 1) e on true
      where o.id = $1::bigint and o.kind = 'appointment'`, [op])).rows[0];
  if (!o) return null;
  const E = o.cierra ? (await db().query<{ n: string; t: number; fin: number; extra: boolean }>(
    `select l.title->>'es' as n, l.is_extra as extra, coalesce(l.final_cents, l.line_total_cents) as fin, (coalesce(l.final_cents, l.line_total_cents) - case when l.line_total_cents > 0 then round(l.tax_cents::numeric * coalesce(l.final_cents, l.line_total_cents) / l.line_total_cents) else 0 end)::int as t
       from estimate_lines l where l.operation_id = $1::bigint and l.decision = 'ok' and (l.is_extra or l.estimate_id = (select x.id from estimates x where x.operation_id = $1::bigint and x.status <> 'superseded' order by x.version desc limit 1)) order by l.is_extra, l.sort, l.id`, [op])).rows : [];
  const reemplaza = o.cierra && o.base === 0, F: [string, number][] = [...(reemplaza ? [] : L.map((x): [string, number] => [`${x.q} x ${x.n}`, x.t])), ...E.map((x): [string, number] => [`1 x ${neutro ? `${SIN_SERVICIO.en} / ${SIN_SERVICIO.es}` : x.n} (${x.extra ? "approved extra / extra aprobado" : "approved / aprobado"})`, x.t])];
  const desc = descuentoVisita(o.credit, E.reduce((n, x) => n + x.fin, 0), E.some((x) => !x.extra), o.minimo); // la misma cuenta que el total
  if (desc) F.push(["Visit or diagnosis credited / Se descuenta la visita o el diagnóstico", -desc]);
  const sub = o.total - o.tax, dif = sub - F.reduce((n, [, t]) => n + t, 0);
  if (dif && !L.length && !reemplaza) F.unshift(["Booked service / Servicio reservado", dif]);
  else if (dif) F.push([dif > 0 && o.cierra && o.dep === o.total ? "Deposit kept by the business / Depósito que se queda el negocio" : "Adjustment to the final price / Ajuste al precio final", dif]);
  const m = (n: number) => (n < 0 ? `-${money(-n)}` : money(n));
  return { lineas: F.map(([n, t]) => `${n}  ${m(t)}`), sub, pie: [`Card payments in the app / Tarjeta en la app: ${money(o.app)}`, ...(o.ya ? [`Paid to the business in person, according to the business / Pagado al negocio en persona, según el negocio: ${money(o.ya)}`] : []), ...(o.falta ? [`${!o.como ? "Payable to the business in person / Se le paga al negocio en persona" : o.como === "unpaid" ? "Not paid yet, according to the business / Sin pagar todavía, según el negocio" : "Paid to the business in person, according to the business / Pagado al negocio en persona, según el negocio"}: ${money(o.falta)}`] : [])] };
}
type Archivo = { kind: "recibo" | "conversacion" | "entrega" | "foto_entrega"; cuerpo: Buffer; nombre: string; mime?: "application/pdf" | "image/jpeg" };
const TEL = /\+?1?\s*\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}/g;
export async function archivosEvidencia(disputa: string, staffId?: string | null): Promise<Archivo[]> {
  const e = await evidenciaDe(disputa, staffId);
  if (!e) return [];
  const { pdfTexto } = await import("./pdf-simple");
  const o = (await db().query<{ op: string; num: string; total: number; sub: number; tax: number; env: number; tip: number; negocio: string; dir: string | null; neutro: boolean }>(
    `select ${OPERACION_DELICADA("o")} as neutro, o.id::text as op, o.number as num, case when o.mayoreo then mayoreo_debe(o.id) else o.total_cents end - ${recogerQuitaSql("o")} as total, coalesce(case when o.mayoreo then k.sub else o.subtotal_cents end, 0) as sub, coalesce(case when o.mayoreo then k.tax else o.tax_cents end, 0) as tax, coalesce(case when o.mayoreo then k.envio else o.delivery_cents - ${recogerQuitaSql("o", "envio")} end, 0) as env, coalesce(o.tip_cents, 0) - ${recogerQuitaSql("o", "propina")} as tip,
            b.name as negocio, b.address as dir
       from disputes d join operations o on o.id = d.operation_id join businesses b on b.id = o.business_id left join lateral mayoreo_cuenta(o.id) k on o.mayoreo where d.id = $1::bigint`, [disputa])).rows[0];
  if (!o) return [];
  // Al por mayor: las cajas que de verdad quedaron (con «Tengo menos» o «Faltó algo» son menos que las pedidas).
  const L = (await db().query<{ q: number; n: string; t: number }>(`select l.qty - coalesce(m.q_falta, 0) as q, coalesce(linea_nombre(l.item_id, l.name, l.operation_id) ->> 'es', l.name::text, '') as n, l.line_total_cents - coalesce(m.q_falta, 0) * coalesce(l.unit_price_cents, 0) as t from operation_lines l left join operation_line_mayoreo m on m.line_id = l.id where l.operation_id = $1::bigint and (m.line_id is null or l.status = 'ok' and l.qty > m.q_falta) order by l.id`, [o.op]).catch(() => ({ rows: [] as { q: number; n: string; t: number }[] }))).rows;
  // 22 dic (D4) · Una cita cobra lo reservado, lo aprobado del estimado y de «algo más», menos el descuento: el recibo lleva esas líneas y cuadra con su total final.
  // HGR-46 · Lo delicado tampoco se nombra en el recibo.
  const cita = await reciboCita(o.op, e.cita && o.neutro ? L.map((x) => ({ ...x, n: `${SIN_SERVICIO.en} / ${SIN_SERVICIO.es}` })) : L, staffId, o.neutro);
  const M = (await qAcceso<{ quien: string; t: string; at: string }>(quienDisp(staffId), 
    `select case when m.sender = 'user' then 'Cliente' when m.compa then 'Asistente del negocio' else 'Negocio' end as quien, coalesce(m.body, '') as t,
            to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI "UTC"') as at
       from chat_messages m join chat_threads t on t.id = m.thread_id where t.operation_id = $1::bigint and m.hidden_at is null order by m.id limit 400`, [o.op]).catch(() => ({ rows: [] as { quien: string; t: string; at: string }[] }))).rows;
  const usd = money;
  const recibo = pdfTexto(`Receipt / Recibo · ${o.negocio} · #${o.num}`, [
    `Customer / Cliente: ${e.cliente}`, `Date / Fecha: ${e.comprado ?? e.fecha}`, "",
    ...(cita ? cita.lineas : L.length ? L.map((x) => `${x.q} x ${x.n}  ${usd(x.t)}`) : [e.producto]), "",
    `Subtotal: ${usd(cita ? cita.sub : o.sub)}`, ...(o.tax ? [`Tax / Impuesto: ${usd(o.tax)}`] : []), ...(o.env ? [`Delivery / Envío: ${usd(o.env)}`] : []), ...(o.tip ? [`Tip / Propina: ${usd(o.tip)}`] : []),
    `Total: ${usd(o.total)}`, ...(cita ? cita.pie : []), "", `${o.negocio}${o.dir && !e.sinChat ? ` · ${o.dir}` : ""}`, cita ? "Card payments processed by Stripe through To'Latino." : "Paid through To'Latino (card processed by Stripe).",
  ]);
  const conversacion = pdfTexto(`Customer communication / Conversación · #${o.num}`, M.length ? M.map((m) => `[${m.at}] ${m.quien}: ${m.t.replace(TEL, "[teléfono]")}`)
    : [e.cita ? "No messages between the customer and the business for this appointment. / Sin mensajes entre el cliente y el negocio en esta cita." : "No messages between the customer and the business for this order. / Sin mensajes entre el cliente y el negocio en este pedido."]);
  const entrega = e.cita ? pdfTexto(`Service provided and timeline / Servicio dado y línea de tiempo · #${o.num}`, [...(e.lineasEn ?? []), "", ...e.lineas]) : pdfTexto(`Delivery and timeline / Entrega y línea de tiempo · #${o.num}`, [...e.lineas, ...(e.envio ? ["", `Delivered to / Entregado en: ${e.envio}`] : [])]);
  // 9n · La foto de la entrega (L1690): la misma imagen privada que tomó el repartidor (sin metadatos), si todavía está en el almacén.
  const foto: Archivo[] = [];
  const fm = (await db().query<{ url: string }>(`select m.url from delivery_proofs p join media m on m.id = p.media_id where p.operation_id = $1::bigint and p.kind = 'foto' and m.purged_at is null and not retencion_viva(m.id)`, [o.op]).catch(() => ({ rows: [] as { url: string }[] }))).rows[0];
  if (fm) { try { foto.push({ kind: "foto_entrega", cuerpo: await (await import("./medios")).leerObjeto(fm.url), nombre: `foto-entrega-${o.num}.jpg`, mime: "image/jpeg" }); } catch { /* sin almacén: va la constancia */ } }
  // HGR-46 · En una cita a domicilio o delicada la conversación no va: ahí se escribe la dirección, cómo entrar o qué servicio era, y ningún filtro lo tapa con certeza.
  return [{ kind: "recibo", cuerpo: recibo, nombre: `recibo-${o.num}.pdf` }, ...(e.sinChat ? [] : [{ kind: "conversacion" as const, cuerpo: conversacion, nombre: `conversacion-${o.num}.pdf` }]), { kind: "entrega", cuerpo: entrega, nombre: `entrega-${o.num}.pdf` }, ...foto];
}
/* Arma (o reusa) la evidencia de una disputa: una fila por archivo; el archivo al almacén privado si está configurado. */
export async function armarEvidencia(disputa: string, staffId: string | null): Promise<{ id: string; kind: string; cuerpo: Buffer; nombre: string; fileId: string | null; mime?: string }[]> {

  const { createHash, randomBytes } = await import("node:crypto");
  const { guardarObjeto, mediosListos } = await import("./medios");
  const out: { id: string; kind: string; cuerpo: Buffer; nombre: string; fileId: string | null; mime?: string }[] = [];
  for (const a of await archivosEvidencia(disputa, staffId)) {
    const sha = createHash("sha256").update(a.cuerpo).digest("hex");
    const ya = (await db().query<{ id: string; f: string | null }>(`select id::text, stripe_file_id as f from dispute_evidence where dispute_id = $1::bigint and kind = $2::text and sha256 = $3::text`, [disputa, a.kind, sha])).rows[0];
    if (ya) { out.push({ id: ya.id, kind: a.kind, cuerpo: a.cuerpo, nombre: a.nombre, fileId: ya.f, mime: a.mime ?? "application/pdf" }); continue; }
    let clave: string | null = null;
    if (mediosListos()) {
      clave = `privado/disputas/${disputa}/${a.kind}-${randomBytes(4).toString("hex")}.${a.mime === "image/jpeg" ? "jpg" : "pdf"}`;
      try { await guardarObjeto(clave, a.cuerpo, a.mime ?? "application/pdf"); } catch { clave = null; }
    }
    const r = (await db().query<{ id: string; f: string | null }>(
      `insert into dispute_evidence (dispute_id, kind, media_key, mime, bytes, sha256, created_by) values ($1::bigint, $2::text, $3::text, $7::text, $4::int, $5::text, $6::uuid)
       on conflict (dispute_id, kind, sha256) do update set dispute_id = excluded.dispute_id returning id::text, stripe_file_id as f`, [disputa, a.kind, clave, a.cuerpo.length, sha, staffId, a.mime ?? "application/pdf"])).rows[0]!;
    out.push({ id: r.id, kind: a.kind, cuerpo: a.cuerpo, nombre: a.nombre, fileId: r.f, mime: a.mime ?? "application/pdf" });
  }
  return out;
}
/* Lo que el equipo ve de la evidencia en la cola (sin el contenido). */
export async function evidenciaArchivos(disputa: string) {
  return (await db().query<{ kind: string; bytes: number; enviado: boolean; at: string }>(
    `select kind, bytes, sent_at is not null as enviado, to_char(created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from dispute_evidence where dispute_id = $1::bigint order by kind, id desc`, [disputa])).rows;
}

/* Responder con evidencia (texto del equipo + lo que tenemos + los archivos) o aceptar la devolución. Lo llama la cola (con permiso). Los archivos se suben
   por la API de archivos de Stripe (en el sandbox, al simulador) y van en el mismo envío (submit); si una subida falla, no se envía nada. */
export async function responderDisputa(disputa: string, staffId: string, texto: string, alGuardar?: AlGuardar<{ cambio: string | null }>): Promise<{ ok: true } | { ok: false; msg: string; cambio?: string }> {
  const d = (await db().query<{ sid: string; st: string; sim: boolean }>(`select stripe_dispute_id as sid, status as st, simulated as sim from disputes where id = $1::bigint`, [disputa])).rows[0];
  if (!d) return { ok: false, msg: "Esa disputa no existe." };
  if (d.st !== "needs_response") return { ok: false, msg: "Esta disputa ya se respondió o se cerró." };
  const e = await evidenciaDe(disputa, staffId);
  if (!e) return { ok: false, msg: "No encontramos el pedido de esta disputa." };
  const A = await armarEvidencia(disputa, staffId);
  const archivos: Record<string, string> = {};
  for (const a of A) {
    let f = a.fileId;
    if (!f) {
      const up = await pasarela.subirEvidencia({ cuerpo: a.cuerpo, nombre: a.nombre, tipo: a.mime === "image/jpeg" ? "image/jpeg" : "application/pdf", idem: `dpf-${disputa}-${a.id}`, sim: d.sim });
      if (!up.ok) return { ok: false, msg: "Stripe no aceptó un archivo de la evidencia. No se envió nada; inténtalo otra vez." };
      f = up.id;
      await db().query(`update dispute_evidence set stripe_file_id = $2::text where id = $1::bigint and stripe_file_id is null`, [a.id, f]);
    }
    archivos[a.kind] = f;
  }
  const ok = await pasarela.disputaResponder(d.sid, { texto: `${texto.trim()}\n\n${e.resumen}`, producto: e.producto, cliente: e.cliente, fecha: e.fecha, envio: e.envio, cita: !!e.cita,
    archivos: { recibo: archivos.recibo, conversacion: archivos.conversacion, entrega: archivos.entrega, otro: archivos.foto_entrega } });
  if (!ok) return { ok: false, msg: "Stripe no aceptó la respuesta. No cambió nada; inténtalo otra vez." };
  // 20 nov · Lo que anota la respuesta y la auditoría de quien decide (alGuardar) van juntos en una transacción (antes: dos escrituras sueltas y la
  // auditoría aparte, después, en la cola). La llamada a Stripe va antes y fuera.
  // 21 nov (9t) · Con el estado leído en el `where`: un webhook (u otra persona) que la cambió entre la lectura y esta escritura no queda pisado. Si
  // Stripe ya la pasó a «en revisión» por ESTA respuesta (charge.dispute.updated llegó antes), se anota la respuesta sin tocar el estado. Si cambió a
  // otra cosa, no se escribe nada de la disputa y se dice; la auditoría entra igual (la respuesta sí llegó a Stripe) con el estado que encontró.
  return tx(async (c) => {
    const u = await c.query(`update disputes set status = 'under_review', response_text = $2, responded_by = $3, responded_at = now(), evidence_submitted_at = now(), updated_at = now()
                              where id = $1::bigint and status = 'needs_response'`, [disputa, texto.trim().slice(0, 2000), staffId]);
    const v = u.rowCount ? 1 : (await c.query(`update disputes set response_text = $2, responded_by = $3, responded_at = now(), evidence_submitted_at = now(), updated_at = now()
                                                 where id = $1::bigint and status = 'under_review' and responded_at is null`, [disputa, texto.trim().slice(0, 2000), staffId])).rowCount;
    if (v) {
      await c.query(`update dispute_evidence set sent_at = now() where dispute_id = $1::bigint and stripe_file_id is not null and sent_at is null`, [disputa]);
      await alGuardar?.(c, { cambio: null });
      return { ok: true } as const;
    }
    const ahora = (await c.query<{ st: string }>(`select status as st from disputes where id = $1::bigint`, [disputa])).rows[0]?.st ?? "";
    await alGuardar?.(c, { cambio: ahora });
    return { ok: false, cambio: ahora, msg: `La disputa cambió mientras tanto (ahora: ${ESTADO_ES[ahora] ?? ahora}). La respuesta llegó a Stripe, pero aquí no se pisó nada: actualiza y mira el caso.` } as const;
  });
}
/* Cómo se dice cada estado de la disputa en los mensajes del equipo. */
const ESTADO_ES: Record<string, string> = { needs_response: "sin responder", under_review: "respondida, en revisión", won: "ganada", lost: "perdida", accepted: "aceptada" };
export async function aceptarDisputa(disputa: string, alGuardar?: AlGuardar<{ cambio: string | null }>): Promise<{ ok: true } | { ok: false; msg: string; cambio?: string }> {
  const d = (await db().query<{ sid: string; st: string }>(`select stripe_dispute_id as sid, status as st from disputes where id = $1::bigint`, [disputa])).rows[0];
  if (!d) return { ok: false, msg: "Esa disputa no existe." };
  if (!["needs_response", "under_review"].includes(d.st)) return { ok: false, msg: "Esta disputa ya se cerró." };
  if (!(await pasarela.disputaAceptar(d.sid))) return { ok: false, msg: "Stripe no la cerró. No cambió nada; inténtalo otra vez." };
  // 21 nov (9t) · Con el estado leído en el `where` (ver responderDisputa). Si el webhook ya la cerró como perdida por ESTA aceptación (Stripe la
  // cierra así: charge.dispute.closed llegó antes), el resultado es el mismo (el dinero vuelve al cliente) y no se pisa. Si cambió a otra cosa, no
  // se escribe nada de la disputa y se dice; la auditoría entra igual con el estado que encontró.
  return tx(async (c) => {
    if (!(await hayAcceso(c as PoolClient))) await ponerAcceso(c as PoolClient, { sistema: "disputas" }); // Seguridad · S-02 (0471)
    const u = await c.query(`update disputes set status = 'accepted', closed_at = now(), updated_at = now() where id = $1::bigint and status in ('needs_response', 'under_review')`, [disputa]);
    const ahora = u.rowCount ? "accepted" : (await c.query<{ st: string }>(`select status as st from disputes where id = $1::bigint`, [disputa])).rows[0]?.st ?? "";
    if (u.rowCount || ahora === "lost") {
      await c.query(`update payments set failure_code = 'dispute_lost', updated_at = now() where id = (select payment_id from disputes where id = $1::bigint)`, [disputa]);
      await alGuardar?.(c, { cambio: null });
      await mesDeLaDisputa(c, disputa); // KG + JP · el mes del plan
      return { ok: true } as const;
    }
    await alGuardar?.(c, { cambio: ahora });
    return { ok: false, cambio: ahora, msg: `La disputa cambió mientras tanto (ahora: ${ESTADO_ES[ahora] ?? ahora}). Stripe recibió la aceptación, pero aquí no se pisó nada: actualiza y mira el caso.` } as const;
  });
}

/* Simulador (solo sandbox): abrir una disputa sobre un cobro y decidir el resultado del «banco». */
export async function simularDisputa(paymentId: string, motivo: string) {
  if (!pasarela.haySimulador()) return { ok: false as const, msg: "Solo en el sandbox." };
  const p = (await qAcceso<{ pi: string; amount: number }>({ sistema: "disputas" }, `select stripe_payment_intent as pi, amount_cents - refunded_cents as amount from payments where id = $1::bigint and status in ('captured', 'partially_refunded')`, [paymentId])).rows[0];
  if (!p) return { ok: false as const, msg: "Ese cobro no se puede disputar." };
  // 9 dic (modo por cuenta) · Solo sobre un cobro del simulador (con la clave de prueba de Stripe en el sandbox, uno real se disputa en Stripe).
  if (pasarela.modoDe(p.pi) !== "simulador") return { ok: false as const, msg: "Ese cobro no es del simulador: la disputa se ensaya en Stripe." };
  const ya = (await db().query(`select 1 from disputes where payment_id = $1::bigint`, [paymentId])).rowCount;
  if (ya) return { ok: false as const, msg: "Ese cobro ya tiene una disputa." };
  const sid = `dp_sim_${paymentId}_${Date.now().toString(36)}`;
  // 9k · El «banco» del sandbox también la tiene (el simulador de la pasarela): la conciliación la compara con el libro.
  await pasarela.simDisputa(sid, p.pi, p.amount, "needs_response");
  await registrarDisputa({ stripeId: sid, pi: p.pi, amount: p.amount, reason: MOTIVO[motivo] ? motivo : "product_not_received", dueBy: new Date(Date.now() + 7 * 86_400_000).toISOString(), simulated: true });
  return { ok: true as const };
}
export async function simularResultado(paymentId: string, gana: boolean) {
  if (!pasarela.haySimulador()) return { ok: false as const, msg: "Solo en el sandbox." };
  const d = (await db().query<{ sid: string }>(`select stripe_dispute_id as sid from disputes where payment_id = $1::bigint and simulated and status = 'under_review' order by id desc limit 1`, [paymentId])).rows[0];
  if (!d) return { ok: false as const, msg: "No hay una disputa respondida esperando al banco." };
  await pasarela.simDisputa(d.sid, "", 0, gana ? "won" : "lost");
  await cerrarDisputa(d.sid, gana ? "won" : "lost");
  return { ok: true as const };
}
