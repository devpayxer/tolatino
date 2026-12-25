import "server-only";
import type { PoolClient } from "pg";
import { auditar, type Staff } from "./admin";
import { avisarNegocio } from "./avisos";
import { ponerAcceso, qAcceso } from "./acceso-db";
import { db, tx } from "./db";
import { dosIdiomas } from "@/lib/dos-idiomas";
import { idioma } from "./idioma";
import { usd } from "./dinero-comun";
import { esSuNegocio } from "./su-persona";

/* S-46 (23 dic, decisiones IS e IY) · Lo que pasa cuando el equipo oculta algo por «Seguridad o posible estafa»:
   · lo pagado en la app y no recibido se devuelve completo y al momento, por la devolución de siempre de cada motor (la misma llave única);
   · lo que ya empezó o ya se entregó no se devuelve solo: queda en la cola del equipo, caso por caso;
   · los pagos al negocio se congelan en la MISMA transacción que oculta, y solo los suelta una decisión del equipo con su motivo;
   · «Otra cosa» no hace nada de esto.
   Este archivo tiene los eventos y la decisión sobre los pagos; el negocio entero, lib/frenar-negocio.ts. Guardián frenarPorSeguridad. */
type Q = Pick<PoolClient, "query">;
const ID = /^\d{1,18}$/, NEG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/* Una fecha sin empezar de un evento publicado. Un evento de varios días es un solo boleto: si ya empezó el primero, ya empezó entero. */
export const SIN_EMPEZAR = `e.status in ('live', 'paused') and d.status = 'scheduled' and d.starts_at > now()
  and not (e.kind = 'span' and exists (select 1 from event_dates y where y.event_id = e.id and y.status in ('scheduled', 'done') and y.starts_at <= now()))`;
export async function tieneSinEmpezar(id: string): Promise<boolean> {
  return !!(await db().query(`select 1 from event_dates d join events e on e.id = d.event_id where e.id = $1::bigint and ${SIN_EMPEZAR} limit 1`, [id])).rowCount;
}

/* Lo que se le enseña al equipo antes de confirmar: a cuántas personas se les devuelve y cuánto, y lo que queda para mirar a mano. La misma cuenta que la
   devolución total (lib/boletos-despues.ts › calcular con el negocio, recortada a lo que queda del cobro; un cobro en disputa no se devuelve aquí). */
export type PrevioEvt = { personas: number; centavos: number; empezadas: number };
export async function previoEvento(s: Staff, id: string): Promise<PrevioEvt | null> {
  if (!ID.test(id)) return null;
  const e = (await db().query<{ biz: string }>(`select business_id as biz from events where id = $1::bigint and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`, [id, s.cities])).rows[0];
  if (!e) return null;
  return (await qAcceso<PrevioEvt>({ sistema: "frenar" },
    `with o as (
       select o.id, o.user_id, p.amount_cents - coalesce((select sum(r.amount_cents) from refunds r where r.payment_id = p.id and r.status in ('pending', 'done')), 0) as resto
         from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded')
         join event_dates d on d.id = (o.details->>'event_date_id')::bigint join events e on e.id = d.event_id
        where o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed' and e.id = $1::bigint and ${SIN_EMPEZAR}
          and not exists (select 1 from disputes x where x.payment_id = p.id and x.status in ('needs_response', 'under_review', 'lost', 'accepted'))
     ), k as (
       select o.user_id, least(o.resto, (select coalesce(sum(t.price_cents), 0) from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status in ('valid', 'used'))
              + (select coalesce(sum(l.line_total_cents), 0) from operation_lines l where l.operation_id = o.id and l.options->0->>'k' = 'a' and not exists (select 1 from ticket_refund_lines z where z.line_id = l.id))) as c
         from o where exists (select 1 from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status in ('valid', 'used'))
     )
     select count(distinct user_id) filter (where c > 0)::int as personas, coalesce(sum(greatest(c, 0)), 0)::int as centavos,
            (select count(*)::int from operations o join event_dates d on d.id = (o.details->>'event_date_id')::bigint join events e on e.id = d.event_id
              where o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed' and e.id = $1::bigint and d.status in ('scheduled', 'done') and not (${SIN_EMPEZAR})
                and not exists (select 1 from event_settlements s where s.event_date_id = d.id and s.tramo = evt_tramo(o.business_id, o.sent_at) and s.status in ('paying', 'paid', 'reversed'))) as empezadas
       from k`, [id])).rows[0] ?? null;
}

/* Congelar los pagos de eventos de un negocio y dejar el caso en la cola. Va DENTRO de la transacción que oculta: la base no deja pagar desde que se guarda. */
export async function congelarPagosEvt(c: Q, x: { negocio: string; ciudad: string; staff: string; motivo: string }): Promise<void> {
  // El candado de las liquidaciones del negocio (el mismo de event_settlements_antes): un pago que esté saliendo termina o ve el congelado, también la
  // primera vez, cuando el organizador aún no tiene su fila.
  await c.query(`select pg_advisory_xact_lock(hashtext('evt-liq:' || $1))`, [x.negocio]);
  await c.query(`insert into event_organizers (business_id, city_id, pay_frozen_at, pay_frozen_by, pay_frozen_reason) values ($1, $2, now(), $3, $4)
                 on conflict (business_id) do update set pay_frozen_at = coalesce(event_organizers.pay_frozen_at, now()), pay_frozen_by = $3, pay_frozen_reason = $4, updated_at = now()`,
    [x.negocio, x.ciudad, x.staff, x.motivo.slice(0, 500)]);
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('evtpago', 'business', $1, $1, $2, 'alta')
                 on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [x.negocio, x.ciudad]);
}
/* Con pagos congelados por seguridad no se fusiona ni cambia de dueño: con otro dueño, ese dinero cambiaría de manos sin que nadie lo decidiera. */
export async function frenaElCambio(c: Q, ids: (string | null | undefined)[]): Promise<string | null> {
  const x = (await c.query<{ x: boolean }>(`select coalesce(bool_or(pagos_congelados(z)), false) as x from unnest($1::text[]) z`, [ids.filter(Boolean)])).rows[0]?.x;
  if (!x) return null;
  return dosIdiomas((await idioma()) !== "en", "Los pagos de este negocio están congelados por seguridad: primero se decide su caso en Colas.", "This business’s payouts are frozen for safety: decide its case in Queues first.");
}
/* Soltarlos: una persona del equipo de dinero, con su motivo; nunca en lo suyo. Las liquidaciones retenidas por esto vuelven a su día de pago.
   Seguridad · S-96 · Con una devolución a un cliente en camino o que no salió, no se sueltan. Solo un Admin puede decidirlo igual, en dos pasos: lee cuántas y cuánto (`confirma`), y
   confirma esas mismas (su clave) con un motivo escrito; si algo cambió entre los dos pasos, se le enseña otra vez. Queda en la auditoría con sus cifras. */
export type Confirma = import("./frenar-negocio").PorDevolver;
const MOTIVO_IGUAL = 10;
/* Seguridad · S-96 · El único sitio de la app que quita una causa de pausa de los pagos de un negocio, sea cual sea ('seguridad' o la que puso el equipo a mano), y siempre con el mismo control. La
   llama quien ya bloqueó el negocio y comprobó que no es suyo. Con causa null, solo el control: lo que se suelta es de una persona de su equipo. La de 'suspension' la abre y la cierra la base con el
   estado del negocio: al restaurarlo pasa antes por pausaAlRestaurar. Guardián frenarPorSeguridad. */
export type CausaQuitable = "seguridad" | "equipo" | "traspaso";
/* 24 dic · La del cambio de dueño la quita el equipo o el dueño nuevo al confirmar su cuenta de cobro (lib/traspaso.ts): con el mismo control, y a él nunca se le ofrece soltarla igual. */
export type DuenoQueConfirma = { id: string; role: "dueno" };
type Quitada = { err: string; confirma?: Confirma } | { err: null; quitadas: number; debe: Confirma };
export async function quitarPausa(c: PoolClient, s: Staff | DuenoQueConfirma, negocio: string, causa: CausaQuitable | null, m: string, igual: string | null, E2: (es: string, en: string) => string): Promise<Quitada> {
  // Con algo de sus clientes por cancelar o por devolver, el dinero no se suelta: primero vuelve lo suyo. Se cuenta aquí, con todo bloqueado.
  const FN = await import("./frenar-negocio");
  const faltan = await FN.sinTerminar(c, negocio);
  if (faltan) return { err: E2(`Todavía ${faltan === 1 ? "falta 1 cancelación o devolución" : `faltan ${faltan} cancelaciones o devoluciones`} de sus clientes. Salen solas: suelta los pagos cuando terminen.`, `${faltan === 1 ? "1 customer cancellation or refund is" : `${faltan} customer cancellations or refunds are`} still going out. They finish on their own: release the payouts after that.`) };
  const debe = await FN.porDevolver(c, negocio);
  if (debe.n && !(s.role === "admin" && igual === debe.clave)) {
    const cual = cuantasFaltan(debe, E2);
    return s.role === "admin" ? { err: `${cual} ${E2("Decídelo desde su caso en Colas o en su 360° › Dinero.", "Decide it from the case in Queues or in its 360° › Money.")}`, confirma: debe }
      : { err: `${cual} ${E2("Los pagos se sueltan cuando terminen. Antes, solo lo decide un Admin.", "The payouts are released once they finish. Before that, only an Admin decides.")}` };
  }
  if (debe.n && (m.match(/\p{L}/gu) ?? []).length < MOTIVO_IGUAL) return { err: E2("Escribe con tus palabras por qué se sueltan antes de que terminen esas devoluciones.", "Write in your own words why they are released before those refunds finish.") };
  await ponerAcceso(c, s.role === "dueno" ? { sistema: "traspaso" } : { equipo: s.id });
  const h = await c.query(`update payout_holds set released_at = greatest(now(), held_at), released_by = $2::uuid where business_id = $1 and cause = $3 and released_at is null`, [negocio, s.id, causa]);
  return { err: null, quitadas: h.rowCount ?? 0, debe };
}
const cuantasFaltan = (d: Confirma, E2: (es: string, en: string) => string) => E2(`${d.n === 1 ? "Hay 1 devolución" : `Hay ${d.n} devoluciones`} a sus clientes sin terminar: ${usd(d.centavos)}${d.fallidas ? `, ${d.fallidas} que no ${d.fallidas === 1 ? "salió" : "salieron"} (Planes › Ingresos › Alertas)` : ""}.`,
  `${d.n === 1 ? "1 refund to its customers is" : `${d.n} refunds to its customers are`} not finished: ${usd(d.centavos)}${d.fallidas ? `, ${d.fallidas} that failed (Plans › Revenue › Alerts)` : ""}.`);
/* Lo que dice la auditoría cuando un Admin lo decidió con devoluciones sin terminar. */
export const loQueFaltaba = (d: Confirma) => (d.n ? { con_devoluciones_sin_terminar: d.n, por_devolver: d.centavos, no_salieron: d.fallidas, clave: d.clave, confirmado_dos_veces: "sí" } : {});
/* Al restaurar un negocio suspendido, su causa la cierra la base. Si le quedan cancelaciones o devoluciones a clientes sin terminar, antes queda una del equipo, con el texto neutro que lee el dueño: los pagos siguen en
   pausa y se reanudan como cualquier otra. Con otra causa ya abierta no hace falta. Dentro de la transacción que restaura; devuelve la frase para el equipo, o null. */
export async function pausaAlRestaurar(c: PoolClient, s: Staff, negocio: string, E2: (es: string, en: string) => string): Promise<{ frase: string; debe: Confirma } | null> {
  const h = (await c.query<{ causa: string }>(`select cause as causa from payout_holds where business_id = $1 and released_at is null`, [negocio])).rows.map((x) => x.causa);
  if (h.length !== 1 || h[0] !== "suspension") return null;
  const FN = await import("./frenar-negocio"), faltan = await FN.sinTerminar(c, negocio), debe = await FN.porDevolver(c, negocio);
  await ponerAcceso(c, { equipo: s.id });
  if (!faltan && !debe.n) return null;
  await c.query(`insert into payout_holds (business_id, cause, reason, held_by) values ($1, 'equipo', $2, $3::uuid) on conflict (business_id, cause) where released_at is null do nothing`, [negocio, FN.MOTIVO_NEUTRO, s.id]);
  // Que alguien se acuerde de reanudarlos: queda en las alertas de dinero hasta que el equipo la cierre.
  await (await import("./dinero-alertas")).alertarEnTx(c, "refund_stuck", `restaurado:${negocio}:${(await c.query<{ t: string }>(`select extract(epoch from now())::bigint::text as t`)).rows[0]!.t}`, { monto: debe.centavos, negocio, detalle: {
    es: "Volvió de una suspensión con devoluciones a clientes sin terminar: sus pagos al banco siguen en pausa. Cuando terminen, reanúdalos en su 360° › Dinero.", en: "It came back from a suspension with customer refunds not finished: its bank payouts stay paused. Once they finish, resume them in its 360° › Money." } });
  return { frase: debe.n ? cuantasFaltan(debe, E2) : E2(`${faltan === 1 ? "Falta 1 cancelación o devolución" : `Faltan ${faltan} cancelaciones o devoluciones`} de sus clientes.`, `${faltan === 1 ? "1 customer cancellation or refund is" : `${faltan} customer cancellations or refunds are`} still going out.`), debe };
}
export type QueSuelta = "negocio" | "equipo"; // los del negocio y sus eventos, o los de las personas de su equipo: cada decisión suelta lo suyo
export async function soltarPagosEvt(s: Staff, negocio: string, motivo: string, que: QueSuelta = "negocio", igual: string | null = null): Promise<{ err: string | null; confirma?: Confirma }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const m = String(motivo ?? "").trim().slice(0, 300);
  if (!NEG.test(negocio)) return { err: E2("Ese negocio no existe.", "That business does not exist.") };
  if (m.length < 4) return { err: E2("Escribe el motivo.", "Write the reason.") };
  const r = await tx(async (c): Promise<{ err: string | null; confirma?: Confirma; nombre?: string; banco?: boolean; soloGente?: boolean; otra?: boolean; sueltos?: Awaited<ReturnType<typeof import("./pago-en-revision").cerrarAlSoltar>> }> => {
    const b = (await c.query<{ name: string; city: string }>(`select name, city_id as city from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[])) for update`, [negocio, s.cities])).rows[0];
    if (!b) return { err: E2("Ese negocio no existe.", "That business does not exist.") };
    if (await esSuNegocio(c, s.id, negocio)) return { err: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") };
    const N = que === "negocio";
    // Primero las liquidaciones y después el organizador: el mismo orden que el pago. Con el candado, quien esté ocultando algo suyo termina antes o congela después.
    await c.query(`select 1 from event_settlements where business_id = $1 and status = 'held' and hold_kind = 'seguridad' order by id for update`, [negocio]);
    await c.query(`select pg_advisory_xact_lock(hashtext('evt-liq:' || $1))`, [negocio]);
    const p = await quitarPausa(c, s, negocio, N ? "seguridad" : null, m, igual, E2);
    if (p.err !== null) return p;
    const debe = p.debe;
    await ponerAcceso(c, { equipo: s.id });
    const u = await c.query(`update event_organizers set pay_frozen_at = null, pay_frozen_by = null, pay_frozen_reason = null, updated_at = now() where business_id = $1 and pay_frozen_at is not null and $2::boolean`, [negocio, N]);
    const g = await c.query(`update business_members set pay_frozen_at = null, pay_frozen_by = null where business_id = $1 and pay_frozen_at is not null and $2::boolean returning id::text as id`, [negocio, !N]);
    if (!u.rowCount && !p.quitadas && !g.rowCount) return { err: E2("Los pagos de este negocio no están congelados.", "This business’s payouts are not frozen.") };
    const otra = !!(await c.query(`select 1 from payout_holds where business_id = $1 and released_at is null limit 1`, [negocio])).rowCount;
    await c.query(`update event_settlements set status = 'pending', hold_kind = null, hold_note = null, released_at = now(), released_by = $2, release_note = $3 where business_id = $1 and status = 'held' and hold_kind = 'seguridad' and $4::boolean`, [negocio, s.id, m, N]);
    await c.query(`update queue_items set status = 'decided', decision = 'soltar', reason = $3, decided_by = $2, decided_at = now() where queue = 'evtpago' and subject_kind = 'business' and subject_id = $1 and status = 'open' and not pagos_congelados($1)`, [negocio, s.id, m]);
    await auditar(c, { actor: s.id, action: "evento.pagos.soltar", targetKind: "business", targetId: negocio, city: b.city, before: { ...(u.rowCount ? { pagos_de_eventos: "congelados por seguridad" } : {}), ...(g.rowCount ? { cuentas_de_su_equipo: g.rows.map((x: { id: string }) => x.id) } : {}), ...(p.quitadas ? { pagos_al_banco: "en pausa por seguridad" } : {}) },
      after: { ...(u.rowCount ? { pagos_de_eventos: "salen en su día" } : {}), ...(p.quitadas ? { pagos_al_banco: otra ? "siguen en pausa por otra causa" : "salen en su día" } : {}), ...loQueFaltaba(debe) }, reason: m });
    const sueltos = await (await import("./pago-en-revision")).cerrarAlSoltar(c, negocio, s.id, m);
    return { err: null, nombre: b.name, banco: !!p.quitadas || !!g.rowCount, soloGente: !p.quitadas && !u.rowCount, otra, sueltos };
  });
  if (r.err) return { err: r.err, confirma: r.confirma };
  if (r.sueltos?.length) await (await import("./pago-en-revision")).contestarSueltos(r.sueltos);
  if (r.banco) await (await import("./pagos-banco")).aplicarPausaEnStripe(negocio).catch((e) => console.error(`[frenar] los pagos de ${negocio}: los retoma el barrido`, e));
  if (r.otra) return { err: null }; // para el negocio siguen en pausa
  if (r.soloGente) { await avisarNegocio(negocio, "biz_seg_persona_sueltos", { negocio: r.nombre! }, { href: `/panel/${negocio}/pagina/equipo`, ref: ["business", negocio] }).catch(() => undefined); return { err: null }; }
  await avisarNegocio(negocio, r.banco ? "biz_seg_sueltos" : "evt_pagos_sueltos", { negocio: r.nombre! }, { href: `/panel/${negocio}/cobros`, ref: ["business", negocio] }).catch(() => undefined);
  return { err: null };
}
/* «Mantener congelados»: el caso se cierra con su motivo y los pagos siguen congelados (se sueltan después desde Liquidaciones o desde la ficha de un evento suyo). */
export async function mantenerPagosEvt(s: Staff, negocio: string, motivo: string): Promise<{ err: string | null }> {
  const es = (await idioma()) !== "en", E2 = (a: string, b: string) => dosIdiomas(es, a, b);
  const m = String(motivo ?? "").trim().slice(0, 300);
  if (!NEG.test(negocio)) return { err: E2("Ese negocio no existe.", "That business does not exist.") };
  if (m.length < 4) return { err: E2("Escribe el motivo.", "Write the reason.") };
  return tx(async (c): Promise<{ err: string | null }> => {
    const b = (await c.query<{ city: string }>(`select city_id as city from businesses where id = $1 and (cardinality($2::text[]) = 0 or city_id = any($2::text[]))`, [negocio, s.cities])).rows[0];
    if (!b) return { err: E2("Ese negocio no existe.", "That business does not exist.") };
    if (await esSuNegocio(c, s.id, negocio)) return { err: E2("Este negocio es tuyo (eres su dueño o de su equipo, o lo es una cuenta que se juntó con la tuya): lo hace otra persona del equipo.", "This business is yours (you’re its owner or on its team, or an account merged with yours is): another team member does it.") };
    // Con pagos por contestarle a alguien, el caso sigue abierto: primero se decide cada uno.
    await ponerAcceso(c, { equipo: s.id });
    const faltan = (await c.query<{ n: number }>(`select count(*)::int as n from payment_reviews where business_id = $1 and decided_at is null`, [negocio])).rows[0]!.n;
    if (faltan) return { err: E2(`${faltan === 1 ? "Falta 1 pago" : `Faltan ${faltan} pagos`} por decidir. Devuélvelos o déjalos como están, y después cierra el caso.`, `${faltan === 1 ? "1 payment is" : `${faltan} payments are`} still undecided. Refund them or leave them as they are, then close the case.`) };
    const u = await c.query(`update queue_items set status = 'decided', decision = 'retener', reason = $3, decided_by = $2, decided_at = now() where queue = 'evtpago' and subject_kind = 'business' and subject_id = $1 and status = 'open'`, [negocio, s.id, m]);
    if (!u.rowCount) return { err: E2("Este caso ya se decidió.", "This case has already been decided.") };
    await auditar(c, { actor: s.id, action: "evento.pagos.mantener", targetKind: "business", targetId: negocio, city: b.city, after: { pagos: "siguen congelados por seguridad" }, reason: m });
    return { err: null };
  });
}

/* El caso de la cola: qué se ocultó, cómo van las devoluciones (con las que faltan y las que no salieron) y lo que toca mirar a mano. Sin datos de compradores. */
export type EvtFrenado = { eid: string; t: string; ordenes: number; devuelto: number; faltan: number; fallidas: number; empezadas: { dia: string; ordenes: number; bruto: number }[] };
export type CasoCongelado = { negocio: string; nombre: string; desde: string | null; organizador: boolean; quien: string | null; motivo: string | null; retenido: { fechas: number; centavos: number; camino: number }; eventos: EvtFrenado[];
  negocioFrenado: import("./frenar-negocio").CasoNegocio | null };
export async function casoCongelado(negocio: string): Promise<CasoCongelado | null> {
  const b = (await db().query<{ nombre: string; desde: string | null; organizador: boolean; quien: string | null; motivo: string | null }>(
    `select b.name as nombre, o.pay_frozen_at is not null as organizador, to_char(coalesce(o.pay_frozen_at, m.at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as desde, nullif(trim(coalesce(u.first_name, '') || ' ' || left(coalesce(u.last_name, ''), 1)), '') as quien, coalesce(o.pay_frozen_reason, m.motivo) as motivo
       from businesses b left join event_organizers o on o.business_id = b.id left join lateral (select x.pay_frozen_at as at, x.pay_frozen_by as por, x.hidden_reason as motivo from business_members x where x.business_id = b.id and x.pay_frozen_at is not null order by x.pay_frozen_at limit 1) m on true
       left join users u on u.id = coalesce(o.pay_frozen_by, m.por) where b.id = $1`, [negocio])).rows[0];
  if (!b) return null;
  const E = (await qAcceso<EvtFrenado>({ sistema: "frenar" },
    `select e.id::text as eid, e.title->>'es' as t, coalesce(x.orders_n, 0)::int as ordenes, coalesce(x.refunded_cents, 0)::int as devuelto,
            (select count(*)::int from operations o join event_dates d on d.id = (o.details->>'event_date_id')::bigint
              where d.event_id = e.id and d.status = 'cancelled' and o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed'
                and exists (select 1 from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status in ('valid', 'used'))) as faltan,
            coalesce((select sum(evt_liq_fallidas(d.id)) from event_dates d where d.event_id = e.id), 0)::int as fallidas,
            coalesce((select jsonb_agg(jsonb_build_object('dia', z.dia, 'ordenes', z.n, 'bruto', z.bruto) order by z.dia) from (
               select w.dia, sum(w.n)::int as n, sum((evt_tramo_calc(w.id, w.tramo)).gross)::int as bruto from (
               select d.id, d.local_date::text as dia, evt_tramo(o.business_id, o.sent_at) as tramo, count(*)::int as n from event_dates d join operations o on o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed' and (o.details->>'event_date_id')::bigint = d.id
                where d.event_id = e.id and d.status in ('scheduled', 'done') and d.starts_at <= now() and not exists (select 1 from event_settlements s where s.event_date_id = d.id and s.tramo = evt_tramo(o.business_id, o.sent_at) and s.status in ('paid', 'reversed'))
                group by 1, 2, 3) w group by w.id, w.dia order by w.dia desc limit 12) z), '[]'::jsonb) as empezadas
       from events e left join lateral (select sum(y.orders_n) as orders_n, sum(y.refunded_cents) as refunded_cents from event_cancellations y where y.event_id = e.id and y.by_kind = 'admin') x on true
      where e.business_id = $1 and (e.hidden_cause = 'seguridad' or exists (select 1 from audit_entries a join event_organizers g on g.business_id = $1
              where a.target_kind = 'event' and a.target_id = e.id::text and a.action = 'evt.ocultar' and a.after->>'causa' = 'seguridad' and a.at >= g.pay_frozen_at))
      order by e.hidden_at desc nulls last, e.id desc limit 20`, [negocio])).rows;
  // Una fecha tiene una liquidación por dueño que vendió (1247): cada una suma lo suyo, y pagarle a uno no esconde lo del otro.
  // Lo que ya tocaba pagarle, de cualquiera de sus eventos, y lo que ya se había mandado al congelar (no se manda otra vez: se mira en Stripe).
  const H = (await qAcceso<{ fechas: number; centavos: number; camino: number }>({ sistema: "frenar" },
    `select count(distinct s.event_date_id) filter (where s.status = 'held')::int as fechas, coalesce(sum((evt_tramo_calc(s.event_date_id, s.tramo)).base) filter (where s.status = 'held'), 0)::int as centavos,
            count(*) filter (where s.status = 'paying')::int as camino from event_settlements s where s.business_id = $1 and (s.status = 'paying' or (s.status = 'held' and s.hold_kind = 'seguridad'))`, [negocio])).rows[0]!;
  return { negocio, ...b, retenido: H, eventos: E, negocioFrenado: await (await import("./frenar-negocio")).casoNegocio(negocio) };
}
