import "server-only";
/* 24 dic · Lo que To'Latino todavía le debe a la persona en un cobro de boletos cuando su fecha ya no se hace (o pidió su dinero porque cambió), y nadie lo iba a mandar:
   · la disputa GANADA: mientras el banco la tuvo, cancelar no devolvió nada (o Stripe rechazó la devolución). Al ganarla, lo que quede de ese cobro vuelve a la persona, con llave
     fija por disputa (evtdsp-<disputa>): da igual si se canceló antes o después de ganarla, si el aviso del banco se repite o si el proceso se cae (el barrido la anota);
   · el SEGUNDO cobro de una orden en una fecha cancelada (evtsob-<cobro>): los boletos se devuelven con el primero; el otro vuelve entero.
   Aquí solo se ANOTA, con la orden y su cobro bloqueados; la manda el barrido (cobros › barrerDevolucionesPago). La cuenta es la de siempre (DEVUELTO_COBRO) y con DEVUELTO_EN_DUDA se
   espera. El organizador recibe $0 (evt_liq_calc). Guardián boletosDineroJusto; prueba pruebas/e2e/evt-equipo-dinero.cjs, sección 9. */
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { tx } from "./db";
import { usd } from "./dinero-comun";
import { DEVUELTO_EN_DUDA, POR_FUERA, QUEDA_COBRO } from "./boletos-ventana";
import type { Bi } from "./evt-comun";

type Q = { query: PoolClient["query"] };
const EN_EL_BANCO = `exists (select 1 from disputes w where w.payment_id = p.id and w.status in ('needs_response', 'under_review', 'lost', 'accepted'))`;
/* Otro cobro de la misma orden, anterior y también hecho: este sobra (el mismo criterio que evt_liq_calc). Espera p = payments. */
export const COBRO_DE_MAS = `bol_cobro_de_mas(p.id)`;
const COBRO = `payments p join operations o on o.id = p.operation_id and o.kind = 'tickets' and o.pay_mode = 'app'
               join event_dates d on d.id = (o.details->>'event_date_id')::bigint join events e on e.id = d.event_id`;
const SE_CANCELO = `(d.status = 'cancelled' or e.status = 'cancelled')`;
const VIVOS = `exists (select 1 from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status in ('valid', 'used'))`;
/* La devolución que Stripe no hizo mientras el banco tenía el cobro, y que nadie resolvió después. Espera p y x = disputes. */
const FALLIDA = `select r.id, r.amount_cents from refunds r where r.payment_id = p.id and r.status = 'failed' and r.initiated_by in ('event_cancelled', 'event_moved') and r.manual_at is null and r.outside_at is null
                    and r.chargeback_at is null and r.created_at <= x.closed_at and not exists (select 1 from refunds y where y.retry_of = r.id)
                    and exists (select 1 from ticket_refund_lines l where l.refund_id = coalesce(r.lines_of, r.id)) order by r.id desc limit 1`;
/* El cargo que se quedó To'Latino cuando la persona canceló un boleto antes no se le debe. */
const CARGOS = `coalesce((select sum(l.fee_kept_cents) from ticket_refund_lines l join refunds r on r.id = l.refund_id where r.payment_id = p.id and r.status in ('pending', 'done')), 0)`;
const YA_ANOTADA = (k: string) => `exists (select 1 from refunds r where r.payment_id = p.id and split_part(r.idem_key, '~fallida-', 1) = ${k})`;

type Vuelta = { pid: string; op: string; num: string; city: string | null; cx: boolean; duda: boolean; ya: boolean; monto: number; de: string | null };
/* Una fila por disputa ganada de unos boletos cuya fecha se canceló (o cuya persona pidió su dinero por el cambio): lo que se le debe. */
const VUELTA = `select p.id::text as pid, o.id::text as op, o.number as num, p.city_id as city, ${SE_CANCELO} as cx, ${DEVUELTO_EN_DUDA} as duda, ${YA_ANOTADA("'evtdsp-' || x.id")} as ya, f.id::text as de,
         greatest(0, case when f.id is not null then f.amount_cents
                          when ${SE_CANCELO} and ${COBRO_DE_MAS} then ${QUEDA_COBRO} - ${POR_FUERA}
                          when not ${VIVOS} and exists (select 1 from ticket_refund_lines l where l.operation_id = o.id and l.refund_id is null) then ${QUEDA_COBRO} - ${POR_FUERA} - ${CARGOS}
                          else 0 end)::int as monto
    from disputes x join ${COBRO.replace("payments p", "payments p on p.id = x.payment_id")} left join lateral (${FALLIDA}) f on f.amount_cents <= ${QUEDA_COBRO}
   where x.status = 'won' and p.kind = 'full' and p.status in ('captured', 'partially_refunded') and not ${EN_EL_BANCO}
     and (${SE_CANCELO} or exists (select 1 from ticket_choices z where z.operation_id = o.id and z.choice = 'refund'))`;

/* Anota lo que quede de ese cobro, una vez por disputa. null si no se debe nada (o si toca esperar: el barrido vuelve). */
export async function anotarVueltaDisputa(disputa: string): Promise<{ rf: string; monto: number } | null> {
  return tx(async (c) => {
    await ponerAcceso(c, { sistema: "disputa-ganada" });
    // La orden primero y su cobro después, como quien cancela.
    await c.query(`select 1 from operations o where o.kind = 'tickets' and o.id = (select p.operation_id from disputes x join payments p on p.id = x.payment_id where x.id = $1::bigint) for update`, [disputa]);
    await c.query(`select 1 from payments p where p.id = (select payment_id from disputes where id = $1::bigint) for update`, [disputa]);
    const v = (await c.query<Vuelta>(`${VUELTA} and x.id = $1::bigint`, [disputa])).rows[0];
    if (!v || v.ya || v.duda || !(v.monto > 0)) return null;
    const r = await (await import("./cobros")).anotarDevolucionPago(c, { paymentId: v.pid, centavos: v.monto, motivo: v.cx ? "Disputa ganada de un evento cancelado" : "Disputa ganada: había pedido su dinero por el cambio de fecha",
      por: "policy", actorId: null, idem: `evtdsp-${disputa}`, otraVezDe: v.de ?? undefined });
    if (!r.ok) return null; // otra de ese cobro va en camino: el barrido vuelve
    const rf = r.id;
    await dejarEscrito(c, v, rf, "disputa.devuelta", "dispute", disputa, {
      es: `El banco nos dio la razón y ${v.cx ? "el evento se canceló" : "la persona había pedido su dinero por el cambio de fecha"}: se le devuelven ${usd(v.monto)}. Al organizador no le toca nada`,
      en: `The bank sided with us and ${v.cx ? "the event was cancelled" : "the person had asked for a refund because of the date change"}: ${usd(v.monto)} goes back to them. The organizer gets nothing` });
    return { rf, monto: v.monto };
  });
}
async function dejarEscrito(c: Q, v: { op: string; num: string; city: string | null; monto: number }, rf: string, accion: string, tipo: string, id: string, que: Bi) {
  await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'tickets_refunded', 'system', $2::jsonb)`, [v.op, JSON.stringify(que)]);
  await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('system', null, $1, $2, $3, $4, $5::jsonb)`,
    [accion, tipo, id, v.city, JSON.stringify({ orden: v.num, monto: usd(v.monto), devolucion: rf, que: que.es, quien: "sistema" })]);
}

/* El segundo cobro de una orden en una fecha cancelada. fechas null: todas (el barrido; un cobro que entró después de terminar la cancelación). */
const DE_MAS = `from ${COBRO} where p.kind = 'full' and p.status in ('captured', 'partially_refunded') and ${SE_CANCELO} and ($1::bigint[] is null or d.id = any($1::bigint[])) and ${COBRO_DE_MAS}
                  and not ${EN_EL_BANCO} and not ${YA_ANOTADA("'evtsob-' || p.id")} and not exists (select 1 from refunds r join disputes x on r.idem_key like 'evtdsp-' || x.id || '%' where r.payment_id = p.id and x.payment_id = p.id)
                  and ${QUEDA_COBRO} - ${POR_FUERA} > 0`;
export async function cobrosDeMas(fechas: string[] | null): Promise<{ pid: string; op: string }[]> {
  return (await qAcceso<{ pid: string; op: string }>({ sistema: "cancelar-evento" }, `select p.id::text as pid, o.id::text as op ${DE_MAS} order by p.id limit 200`, [fechas])).rows;
}
export async function anotarCobroDeMas(x: { pid: string; op: string }): Promise<string | null> {
  return tx(async (c) => {
    await ponerAcceso(c, { sistema: "cancelar-evento" });
    await c.query(`select 1 from operations where id = $1::bigint for update`, [x.op]);
    await c.query(`select 1 from payments where id = $1::bigint for update`, [x.pid]);
    const v = (await c.query<{ op: string; num: string; city: string | null; monto: number; duda: boolean }>(
      `select o.id::text as op, o.number as num, p.city_id as city, (${QUEDA_COBRO} - ${POR_FUERA})::int as monto, ${DEVUELTO_EN_DUDA} as duda ${DE_MAS} and p.id = $2::bigint`, [null, x.pid])).rows[0];
    if (!v || v.duda) return null;
    const r = await (await import("./cobros")).anotarDevolucionPago(c, { paymentId: x.pid, centavos: v.monto, motivo: "Evento cancelado: segundo cobro de la misma orden", por: "policy", actorId: null, idem: `evtsob-${x.pid}` });
    if (!r.ok) return null;
    const rf = r.id;
    await dejarEscrito(c, v, rf, "boletos.segundo_cobro_devuelto", "operation", v.op, { es: `El evento se canceló y esta orden tenía dos cobros: vuelve también el segundo (${usd(v.monto)})`, en: `The event was cancelled and this order had two charges: the second one goes back too (${usd(v.monto)})` });
    return rf;
  });
}

/* Barrido: lo que un proceso caído, un aviso que no llegó o una duda dejaron sin anotar. */
export async function barrerDeudas(): Promise<number> {
  const U = await import("./barrido-uno"), B = new U.Fallos("evtDeudas");
  let n = 0;
  const D = (await qAcceso<{ id: string }>({ sistema: "disputa-ganada" }, `select z.id::text from disputes z cross join lateral (${VUELTA} and x.id = z.id) v where z.status = 'won' and not v.ya and not v.duda and v.monto > 0 order by z.id limit 100`)).rows;
  await B.cada(D, (x) => `disputa ganada ${x.id}`, async (x) => { if (await anotarVueltaDisputa(x.id)) n++; });
  await B.cada(await cobrosDeMas(null), (x) => `segundo cobro ${x.pid}`, async (x) => { if (await anotarCobroDeMas(x)) n++; });
  B.fin();
  return n;
}

/* Para el aviso del resultado al organizador: ese dinero no se queda si la fecha se canceló (o la persona pidió su devolución antes). */
export async function dineroDeDisputaGanada(disputa: string): Promise<"cancelado" | "movido" | null> {
  const r = (await qAcceso<{ cx: boolean; mv: boolean }>({ sistema: "disputa-ganada" }, `select ${SE_CANCELO} as cx, exists (select 1 from ticket_choices z where z.operation_id = o.id and z.choice = 'refund') as mv
     from disputes x join ${COBRO.replace("payments p", "payments p on p.id = x.payment_id")} where x.id = $1::bigint`, [disputa])).rows[0];
  return r?.cx ? "cancelado" : r?.mv ? "movido" : null;
}

const DE_LA_ORDEN = `from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id where`;
/* Lo que ve la hoja del equipo de una orden sin salidas: esa devolución ya está anotada (y en qué quedó), para que nadie la repita. */
export async function avisoDeDeuda(c: Q, op: string): Promise<Bi | null> {
  const L = (await c.query<{ monto: number; st: string; dsp: boolean; cx: boolean }>(
    `select r.amount_cents as monto, r.status as st, r.idem_key like 'evtdsp-%' as dsp, r.reason not like '%por el cambio de fecha' as cx ${DE_LA_ORDEN} o.id = $1::bigint and (r.idem_key like 'evtdsp-%' or r.idem_key like 'evtsob-%') and r.status in ('pending', 'done') order by r.id`, [op])).rows;
  if (!L.length) return null;
  const uno = (x: (typeof L)[number]): Bi => {
    const m = usd(x.monto), va: Bi = x.st === "done" ? { es: "Ya salió a su tarjeta", en: "It already went out to their card" } : { es: "Va en camino y se manda sola", en: "It is on its way and is sent automatically" };
    return x.dsp ? { es: `Nos dieron la razón en la disputa y ${x.cx ? "el evento se canceló" : "la persona ya había pedido su dinero por el cambio de fecha"}: se le devuelven ${m}. ${va.es}. Al organizador no le toca nada.`, en: `The bank sided with us in the dispute and ${x.cx ? "the event was cancelled" : "the person had already asked for a refund because of the date change"}: ${m} goes back to them. ${va.en}. The organizer gets nothing.` }
      : { es: `El evento se canceló y esta orden tenía dos cobros: también vuelve el segundo, ${m}. ${va.es}.`, en: `The event was cancelled and this order had two charges: the second one goes back too, ${m}. ${va.en}.` };
  };
  const T = L.map(uno);
  return { es: `${T.map((x) => x.es).join(" ")} No la repitas.`, en: `${T.map((x) => x.en).join(" ")} Do not repeat it.` };
}

/* El dinero SALIÓ (la llama cobros › cerrarDevolucionPago, una vez): la persona lee por qué le vuelve. Sustituye al aviso genérico de una devolución. */
export async function avisarDeuda(rf: string): Promise<void> {
  const d = (await qAcceso<{ uid: string; num: string; title: Bi; monto: number; dsp: boolean; cx: boolean }>({ sistema: "disputa-ganada" },
    `select o.user_id::text as uid, o.number as num, o.details->'title' as title, r.amount_cents as monto, r.idem_key like 'evtdsp-%' as dsp, r.reason not like '%por el cambio de fecha' as cx
       from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id where r.id = $1::bigint and r.status = 'done'`, [rf])).rows[0];
  if (!d) return;
  const porque: Bi = !d.dsp ? { es: "El evento se canceló y tu orden tenía dos cobros: te devolvemos también el segundo.", en: "The event was cancelled and your order had two charges: we refund the second one too." }
    : d.cx ? { es: "Tu banco cerró la disputa de esta compra sin devolverte el dinero. Como el evento se canceló, te lo devolvemos nosotros.", en: "Your bank closed the dispute on this purchase without refunding you. Because the event was cancelled, we refund it ourselves." }
    : { es: "Tu banco cerró la disputa de esta compra sin devolverte el dinero. Como habías pedido la devolución por el cambio de fecha, te lo devolvemos nosotros.", en: "Your bank closed the dispute on this purchase without refunding you. Because you had asked for a refund after the date change, we refund it ourselves." };
  const { dineroDevolucion } = await import("./boletos-despues"), dinero = dineroDevolucion("hecha", d.monto);
  await (await import("./avisos")).avisar(d.uid, "bol_vuelve", { evento: d.title, porque, dinero }, { href: `/eventos/orden/${d.num}`, ref: ["tickets", d.num], unaVez: `vuelve-${rf}` });
}
