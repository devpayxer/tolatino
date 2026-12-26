import "server-only";
import { pasesPronto } from "./pases/pronto";
import { FOTO_EVENTO } from "./foto-se-ve";
import type { PoolClient, QueryResultRow } from "pg";
import { ponerAcceso, qAcceso, txAcceso, type Acceso } from "./acceso-db";
import { EN_DUDA, anotarDevolucionTotal, dineroDevolucion, ejecutarDevolucion, estadoDevolucion, mandarDevolucion, mensajeDe, type DevTotal, type EstadoDev } from "./boletos-despues";
import { COBRO_DE_MAS, anotarCobroDeMas, anotarVueltaDisputa, cobrosDeMas, restoTrasElBanco } from "./boletos-deuda";
import { DEL_BANCO, DEVUELTO_EN_DUDA, EN_EL_BANCO, QUEDA_COBRO } from "./boletos-ventana";
import { cfgSql, valores } from "./config";
import { db, tx, type AlGuardar } from "./db";
import { costoSim } from "./pagos/pasarela";
import { YA_CANCELADO, bi, cuandoBi, diaCorto, dinero, hora, type Bi } from "./evt-comun";

/* 6e · Cambios del evento (fase6-eventos.md §3 «Devoluciones», §4 6e, §6 #7, #21, #24). El servidor decide TODO:
   - Pausar / reanudar la venta (el organizador o To'Latino; congelada por To'Latino, el organizador no la reabre). «Los que compraron
     entran igual»: pausar no toca boletos.
   - Mover la fecha o la hora (una fecha que no empezó): event_changes guarda antes → después; avisa por SMS (crítico) a quien tiene
     boletos y a quien va con RSVP; quien compró antes del cambio elige hasta el nuevo inicio «Me quedo» o «Devolución total» (100 %, la
     comisión no se cobra); sin respuesta, se queda (§6 #21).
   - Cancelar una fecha o todo el evento (el organizador o To'Latino) con su motivo: la fecha deja de venderse y de salir, lo apartado se
     suelta, la lista de espera se cierra, las cortesías se anulan y CADA orden se devuelve al 100 % (boletos, mesa y extras; la comisión
     no se cobra y el costo de la tarjeta lo absorbe To'Latino, §6 #24) en lote: idempotente por orden (`evtcx-<cancelación>-<orden>`) y por
     boleto (la base), reanudable (el barrido sigue donde quedó si algo se corta), con la devolución en dos pasos de 6d (la pasarela que
     falla queda pendiente y el barrido la reintenta con la MISMA llave). Avisa una vez a cada persona (SMS crítico). Dos cancelaciones del
     mismo organizador en 90 días (Configuración) → caso en Colas «Organizadores que cancelan».
   - AVISOS A LOS QUE VAN: hasta evt_aviso_max por fecha (la base los cuenta), push y en la app; nunca SMS (§6 #7).
   Quien llama ya pasó el acceso (panel: parte «evt» de SU negocio; admin: permiso y ciudades); aquí se vuelve a filtrar por el dueño del
   evento en cada consulta (IDOR): un evento de otro negocio «no existe». */
type Q = Pick<PoolClient, "query">;
export type Quien = { tipo: "business"; negocio: string; userId: string } | { tipo: "admin"; userId: string; cities: string[] };
type Res<T = object> = ({ ok: true } & T) | { ok: false; msg: Bi };
class NoC extends Error { constructor(public msg: Bi) { super(msg.es); } }
const no = (es: string, en: string) => new NoC({ es, en });
const falla = (es: string, en: string): { ok: false; msg: Bi } => ({ ok: false, msg: { es, en } });
// Lo que el motor de las devoluciones dice que no (boletos-despues › NoD) también llega con sus palabras.
const atrapa = <T>(e: unknown): Res<T> => { const msg = e instanceof NoC ? e.msg : mensajeDe(e); if (msg) return { ok: false, msg }; throw e; };
const ID = /^\d{1,18}$/, NUM_B = /^B-\d{1,10}$/, DIA = /^\d{4}-\d{2}-\d{2}$/;
export type MotivoCx = "clima" | "artista" | "local" | "planes";
export const MOTIVOS_CX: Record<MotivoCx | "admin", Bi> = {
  clima: { es: "Mal tiempo", en: "Bad weather" }, artista: { es: "El artista no puede venir", en: "The artist cannot come" },
  local: { es: "Problema en el local", en: "Problem at the venue" }, planes: { es: "Cambio de planes", en: "Change of plans" }, admin: { es: "Decisión de To'Latino", en: "To'Latino's decision" },
};
/* El dueño del evento en SQL: el negocio (panel) o las ciudades del equipo (admin). $1 = el evento; $2 = negocio o ciudades. */
const DUENO = (q: Quien) => (q.tipo === "business" ? "e.business_id = $2" : "(cardinality($2::text[]) = 0 or e.city_id = any($2::text[]))");
const arg = (q: Quien) => (q.tipo === "business" ? q.negocio : q.cities);
const byKind = (q: Quien) => (q.tipo === "business" ? "business" : "admin");
const limpiar = (x: unknown, n: number) => String(x ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
async function base() { return (await import("./correo")).BASE_URL(); }

/* ── Pausar / reanudar la venta ── */
export async function pausarVenta(q: Quien, eventoId: string, pausar: boolean, alGuardar?: AlGuardar): Promise<Res> {
  if (!ID.test(String(eventoId))) return falla("Ese evento no existe.", "That event does not exist.");
  try {
    await tx(async (c) => {
      const e = (await c.query<{ id: string; st: string; city: string; frozen: string | null }>(
        // nosemgrep: tolatino-sql-con-texto-interpolado — DUENO(q) devuelve una de dos condiciones fijas con $2
        `select e.id::text, e.status as st, e.city_id as city, e.sales_frozen_reason as frozen from events e where e.id = $1::bigint and ${DUENO(q)} for update`, [eventoId, arg(q)])).rows[0];
      if (!e) throw no("Ese evento no existe.", "That event does not exist.");
      if (!["live", "paused"].includes(e.st)) throw no("Solo se pausa un evento publicado.", "Only a live event can be paused.");
      if (pausar === (e.st === "paused")) { await alGuardar?.(c); return; }
      const der = pausar ? null : await (await import("./derechos-retencion")).avisoPanel(c, "event", eventoId);
      if (der) throw no(der.es, der.en);
      if (!pausar && e.frozen) throw no(`To'Latino congeló la venta: ${e.frozen}. Escríbenos desde tu panel › Más › Ayuda y Soporte.`, `To'Latino froze sales: ${e.frozen}. Write to us from your dashboard › More › Help and Support.`);
      // Reanudar solo vuelve a vender un evento que ya estaba publicado y aprobado (pausado); nunca publica algo sin revisión.
      if (pausar) await c.query(`update events set status = 'paused' where id = $1::bigint and status = 'live'`, [eventoId]);
      else await c.query(`update events set status = 'live' where id = $1::bigint and status = 'paused' and approved_at is not null`, [eventoId]);
      await c.query(`insert into event_changes (event_id, city_id, kind, before, after, by_user, by_kind) values ($1::bigint, $2, $3, $4::jsonb, $5::jsonb, $6, $7)`,
        [eventoId, e.city, pausar ? "paused" : "resumed", JSON.stringify({ venta: e.st }), JSON.stringify({ venta: pausar ? "paused" : "live" }), q.userId, byKind(q)]);
      await alGuardar?.(c);
    });
    pasesPronto();
    if (!pausar) { const F = (await db().query<{ id: string }>(`select id::text from event_dates where event_id = $1::bigint and status = 'scheduled' and ends_at > now()`, [eventoId])).rows; for (const f of F) await (await import("./espera")).ofrecer(f.id).catch(() => 0); }
    return { ok: true };
  } catch (e) { return atrapa(e); }
}

/* To'Latino congela (o descongela) la venta: el evento queda pausado y el organizador no la reabre; el negocio recibe el motivo.
   alGuardar: la auditoría de quien decide, en la misma transacción que el cambio (como pausarVenta). */
export async function congelarVenta(q: Extract<Quien, { tipo: "admin" }>, eventoId: string, congelar: boolean, motivo: string, alGuardar?: AlGuardar): Promise<Res> {
  if (!ID.test(String(eventoId))) return falla("Ese evento no existe.", "That event does not exist.");
  const m = limpiar(motivo, 300);
  if (m.length < 4) return falla("Escribe el motivo.", "Write the reason.");
  let aviso: { biz: string; t: Bi } | null = null;
  try {
    await tx(async (c) => {
      const e = (await c.query<{ st: string; city: string; frozen: boolean; biz: string; t: Bi }>(
        // nosemgrep: tolatino-sql-con-texto-interpolado — DUENO(q) devuelve una de dos condiciones fijas con $2
        `select e.status as st, e.city_id as city, e.sales_frozen_at is not null as frozen, e.business_id as biz, e.title as t from events e where e.id = $1::bigint and ${DUENO(q)} for update`, [eventoId, arg(q)])).rows[0];
      if (!e) throw no("Ese evento no existe.", "That event does not exist.");
      if (!["live", "paused"].includes(e.st)) throw no("Solo se congela un evento publicado.", "Only a live event can be frozen.");
      if (congelar === e.frozen) { await alGuardar?.(c); return; }
      if (congelar) await c.query(`update events set sales_frozen_at = now(), sales_frozen_by = $2, sales_frozen_reason = $3, status = 'paused' where id = $1::bigint`, [eventoId, q.userId, m]);
      else await c.query(`update events set sales_frozen_at = null, sales_frozen_by = null, sales_frozen_reason = null, status = 'live' where id = $1::bigint and status = 'paused' and approved_at is not null`, [eventoId]);
      await c.query(`insert into event_changes (event_id, city_id, kind, reason_key, note, by_user, by_kind) values ($1::bigint, $2, $3, 'admin', $4, $5, 'admin')`, [eventoId, e.city, congelar ? "frozen" : "unfrozen", m, q.userId]);
      if (congelar) aviso = { biz: e.biz, t: e.t };
      await alGuardar?.(c);
    });
    pasesPronto();
    if (aviso) { const a = aviso as { biz: string; t: Bi }; await (await import("./avisos")).avisarNegocio(a.biz, "evt_venta_congelada", { evento: a.t, motivo: m }, { href: `/panel/${a.biz}/eventos?det=evt:${eventoId}`, ref: ["event", eventoId] }); }
    return { ok: true };
  } catch (e) { return atrapa(e); }
}

/* ── Cambiar la fecha o la hora (una fecha que no empezó) ── */
export async function moverFecha(q: Quien, fechaId: string, x: { dia: unknown; h0: unknown; h1: unknown }, alGuardar?: AlGuardar<{ avisados: number }>): Promise<Res<{ cambio: string; avisados: number }>> {
  if (!ID.test(String(fechaId))) return falla("Esa fecha no existe.", "That date does not exist.");
  const dia = String(x?.dia ?? ""), h0 = Math.floor(Number(x?.h0)), h1 = Math.floor(Number(x?.h1));
  if (!DIA.test(dia) || !Number.isFinite(h0) || !Number.isFinite(h1) || h0 < 0 || h0 > 1439 || h1 <= h0 || h1 > h0 + 720) return falla("Revisa el día y las horas (termina después de empezar, hasta 12 h).", "Check the day and times (it ends after it starts, up to 12 h).");
  let r: { cambio: string; eid: string; kind: string; title: Bi; antes: string; ahora: string } | null = null;
  try {
    r = await tx(async (c) => {
      const d = (await c.query<{ eid: string; st: string; dst: string; empezo: boolean; pend: string | null; kind: string; dmin: number; tz: string; city: string; ldate: string; s0: number; s1: number; title: Bi; idx: number }>(
        // nosemgrep: tolatino-sql-con-texto-interpolado — DUENO(q) devuelve una de dos condiciones fijas con $2
        `select e.id::text as eid, e.status as st, d.status as dst, d.starts_at <= now() as empezo, e.pending_status as pend, e.kind, e.doors_before_min as dmin, ci.timezone as tz, d.city_id as city,
                d.local_date::text as ldate, (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as s0,
                (extract(epoch from d.ends_at - d.starts_at) / 60)::int + (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as s1,
                e.title, d.day_index as idx
           from event_dates d join events e on e.id = d.event_id join cities ci on ci.id = d.city_id where d.id = $1::bigint and ${DUENO(q)} for update of d, e`, [fechaId, arg(q)])).rows[0];
      if (!d) throw no("Esa fecha no existe.", "That date does not exist.");
      if (!["live", "paused"].includes(d.st) || d.dst !== "scheduled") throw no("Solo se cambia una fecha publicada y en pie.", "Only a live date that is still on can change.");
      if (d.empezo) throw no("Esta fecha ya empezó: no se mueve.", "This date already started: it cannot move.");
      if (d.pend === "review") throw no("Tienes un cambio en revisión. Espera la respuesta de To'Latino y luego cambia la fecha.", "You have a change under review. Wait for To'Latino's answer, then change the date.");
      // 6f · Una fecha de una serie se mueve sola («esta fecha»: las demás siguen la regla); un día de un evento de varios días, no.
      if (d.kind === "span") throw no("Un día de un evento de varios días no se mueve solo. Cancela el evento con devolución y crea otro.", "A day of a multi-day event cannot move on its own. Cancel the event with refunds and create another.");
      if (dia === d.ldate && h0 === d.s0 && h1 === d.s1) throw no("No cambió nada.", "Nothing changed.");
      const t = (await c.query<{ s: string; f: string; p: string; futuro: boolean; dentro: boolean }>(
        `select ($1::date + make_interval(mins => $2))::timestamp at time zone $5 as s, ($1::date + make_interval(mins => $3))::timestamp at time zone $5 as f,
                (($1::date + make_interval(mins => $2))::timestamp at time zone $5) - make_interval(mins => $4) as p,
                ($1::date + make_interval(mins => $2))::timestamp at time zone $5 > now() + interval '1 hour' as futuro,
                $1::date <= (now() at time zone $5)::date + ${cfgSql("evt_dias_adelante")} as dentro`, [dia, h0, h1, d.dmin, d.tz])).rows[0]!;
      if (!t.futuro) throw no("La nueva fecha tiene que ser al menos en una hora.", "The new date has to be at least an hour from now.");
      if (!t.dentro) throw no("Esa fecha está demasiado lejos.", "That date is too far ahead.");
      await c.query(`update event_dates set starts_at = $2, ends_at = $3, doors_at = $4, local_date = $5::date, moved_at = case when $6 then now() else moved_at end where id = $1::bigint`, [fechaId, t.s, t.f, t.p, dia, d.kind === "series"]);
      if (d.kind === "single" && d.idx === 0) await c.query(`update events set start_date = $2::date, start_min = $3, end_min = $4 where id = $1::bigint`, [d.eid, dia, h0, h1]);
      // El RSVP guarda el lugar hasta las puertas nuevas; el recordatorio del día antes vuelve a salir para la fecha nueva.
      await (await import("./rsvp")).moverRsvps(c, fechaId, t.p);
      const kind = dia === d.ldate ? "time_changed" : "moved";
      const ch = (await c.query<{ id: string }>(`insert into event_changes (event_id, event_date_id, city_id, kind, before, after, by_user, by_kind) values ($1::bigint, $2::bigint, $3, $4, $5::jsonb, $6::jsonb, $7, $8) returning id::text`,
        [d.eid, fechaId, d.city, kind, JSON.stringify({ dia: d.ldate, h0: d.s0, h1: d.s1 }), JSON.stringify({ dia, h0, h1 }), q.userId, byKind(q)])).rows[0]!.id;
      // 9n · La auditoría entra con el cambio; «avisados» son los que van a esa fecha (a quienes avisarCambio les escribe justo después).
      if (alGuardar) await alGuardar(c, { avisados: (await quienesVan(c, [fechaId])).length });
      return { cambio: ch, eid: d.eid, kind, title: d.title, antes: `${diaCorto(d.ldate, true)} · ${hora(d.s0)}`, ahora: `${diaCorto(dia, true)} · ${hora(h0)}` };
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return falla("Ya hay una fecha de este evento a esa hora.", "This event already has a date at that time.");
    return atrapa(e);
  }
  // 8g · La fecha nueva ya está en los pases de Wallet (trigger de 0129): que salga ya, con el mismo aviso.
  pasesPronto();
  const avisados = await avisarCambio(r!.cambio);
  return { ok: true, cambio: r!.cambio, avisados };
}

/* Quién va a una fecha: los que tienen boletos vivos (pagados, recibidos o cortesía) y los que van con RSVP. */
async function quienesVan(q: Q, fechas: string[]): Promise<{ id: string; num: string | null }[]> {
  return (await q.query<{ id: string; num: string | null }>(
    `select u::text as id, max(num) as num from (
       select t.holder_user_id as u, case when o.user_id = t.holder_user_id and o.pay_mode = 'app' then o.number end as num
         from tickets t join operations o on o.id = t.operation_id where t.event_date_id = any($1::bigint[]) and t.status in ('valid', 'used') and t.holder_user_id is not null
       union all select r.user_id, null from rsvps r where r.event_date_id = any($1::bigint[]) and r.status = 'going') x
      group by u`, [fechas])).rows;
}
/* Los avisos de un cambio de fecha u hora (SMS crítico), una vez por persona y cambio (si se corta, el barrido manda lo que falte). */
async function avisarCambio(cambio: string): Promise<number> {
  const ch = (await db().query<{ fid: string; kind: string; t: Bi; slug: string; antes: { dia: string; h0: number }; ahora: { dia: string; h0: number } }>(
    `select x.event_date_id::text as fid, x.kind, e.title as t, e.slug, x.before as antes, x.after as ahora from event_changes x join events e on e.id = x.event_id where x.id = $1::bigint and x.kind in ('moved', 'time_changed')`, [cambio])).rows[0];
  if (!ch) return 0;
  const L = await quienesVan(db(), [ch.fid]), ya = await yaAvisados(ch.kind === "moved" ? "evt_movido" : "evt_hora_cambio", "evt_cambio", cambio);
  const { avisar } = await import("./avisos"), b = await base();
  let n = 0;
  // S-72 (1247) · Quien vendió boletos de esta fecha cuando el negocio era suyo: se mueve su pago, y lo que se devuelva sale de ahí.
  const V = (await qAcceso<{ uid: string | null; n: string }>({ sistema: "avisos-evt-cx" }, `select distinct v.uid::text, b.name as n from operations o join businesses b on b.id = o.business_id cross join lateral evt_venta_dueno(o.id) v
      where o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed' and (o.details->>'event_date_id')::bigint = $1::bigint and not v.hoy`, [ch.fid])).rows;
  if (V.length) { const yaV = await yaAvisados("evt_movido_antes", "evt_cambio", cambio);
    for (const v of V) if (v.uid && !yaV.has(v.uid)) await avisar(v.uid, "evt_movido_antes", { negocio: v.n, evento: ch.t, cuando: cuandoBi(ch.ahora.dia, ch.ahora.h0), antes: cuandoBi(ch.antes.dia, ch.antes.h0) }, { href: "/soporte", ref: ["evt_cambio", cambio] }); }
  for (const u of L) {
    if (ya.has(u.id)) continue;
    const href = u.num ? `/eventos/orden/${u.num}` : `/eventos/${ch.slug}?fecha=${ch.fid}`;
    await avisar(u.id, ch.kind === "moved" ? "evt_movido" : "evt_hora_cambio", { evento: ch.t, cuando: cuandoBi(ch.ahora.dia, ch.ahora.h0), antes: cuandoBi(ch.antes.dia, ch.antes.h0), enlace: `${b}${href}` },
      { href, ref: ["evt_cambio", cambio] });
    n++;
  }
  return n + ya.size;
}
async function yaAvisados(tpl: string, refKind: string, refId: string): Promise<Set<string>> {
  return new Set((await db().query<{ u: string }>(`select user_id::text as u from notifications where tpl = $1 and ref_kind = $2 and ref_id = $3`, [tpl, refKind, refId])).rows.map((x) => x.u));
}

/* ── «Me quedo con la nueva fecha» / «Devolución total» (quien pagó la orden, hasta el nuevo inicio; sin respuesta = se queda) ── */
export async function elegirCambio(userId: string, numero: string, eleccion: "keep" | "refund", otraVez = false): Promise<Res<{ monto: number; devolucion?: EstadoDev; ya?: true; espera?: true }>> {
  if (!NUM_B.test(String(numero)) || !["keep", "refund"].includes(eleccion)) return falla("Esa orden no existe.", "That order does not exist.");
  let hecho: { rf: string | null; ya?: string | null; espera?: true; trasBanco?: string; total: number; fid: string; title: Bi; biz: string; holders: string[] } | null = null;
  try {
    hecho = await tx(async (c) => {
      await ponerAcceso(c, { usuario: userId });
      const o = (await c.query<{ id: string; fid: string; city: string; biz: string; title: Bi; ch: string | null; abierto: boolean }>(
        `select o.id::text, d.id::text as fid, o.city_id as city, o.business_id as biz, e.title,
                (select x.id::text from event_changes x where x.event_date_id = d.id and x.kind in ('moved', 'time_changed') and x.at > o.sent_at order by x.at desc, x.id desc limit 1) as ch,
                e.status in ('live', 'paused') and d.status = 'scheduled' and d.starts_at > now() as abierto
           from operations o join event_dates d on d.id = (o.details->>'event_date_id')::bigint join events e on e.id = d.event_id
          where o.number = $1 and o.kind = 'tickets' and o.user_id = $2 and o.pay_mode = 'app' and o.status = 'confirmed' for update of o`, [numero, userId])).rows[0];
      if (!o || !o.ch) throw no("Esta orden no tiene un cambio de fecha que elegir.", "This order has no date change to choose on.");
      const ya = (await c.query<{ choice: string; amt: number | null; rid: string | null }>(`select x.choice, r.amount_cents as amt, r.id::text as rid from ticket_choices x left join refunds r on r.id = x.refund_id or r.idem_key = 'evtmv-' || x.change_id || '-' || x.operation_id where x.operation_id = $1::bigint and x.change_id = $2::bigint order by r.id desc nulls last limit 1`, [o.id, o.ch])).rows[0];
      if (ya) { if (ya.choice !== eleccion) throw no("Ya elegiste para este cambio.", "You already chose for this change."); return { rf: null, ya: ya.rid, ...(ya.choice === "refund" && !ya.rid ? { espera: true as const } : {}), total: ya.amt ?? 0, fid: o.fid, title: o.title, biz: o.biz, holders: [] }; }
      if (!o.abierto) throw no("La fecha nueva ya empezó: tus boletos valen para esa fecha.", "The new date already started: your tickets are for that date.");
      if (eleccion === "keep") {
        await c.query(`insert into ticket_choices (operation_id, change_id, user_id, city_id, choice) values ($1::bigint, $2::bigint, $3, $4, 'keep')`, [o.id, o.ch, userId, o.city]);
        return { rf: null, total: 0, fid: o.fid, title: o.title, biz: o.biz, holders: [] };
      }
      const idem = `evtmv-${o.ch}-${o.id}`;
      // 24 dic · Otra devolución de esta orden va en camino y Stripe no la confirma: lo elegido queda anotado y la devolución la termina sola el barrido (barrerElecciones), por lo que falte.
      const r: DevTotal | null = await anotarDevolucionTotal(c, { op: o.id, por: "event_moved", actor: userId, byKind: "user", idem, motivo: MOTIVO_MOVIDO, usados: false }).catch((e: unknown) => { if (mensajeDe(e) === EN_DUDA) return null; throw e; });
      // Seguridad · S-123 · El banco ya cerró y dio solo una parte: lo pedido queda anotado y vuelve el resto (boletos-deuda), con la llave de esa disputa.
      const trasBanco = r?.disputa ? await restoTrasElBanco(c, o.id) : null;
      if (trasBanco) {
        await c.query(`insert into ticket_choices (operation_id, change_id, user_id, city_id, choice) values ($1::bigint, $2::bigint, $3, $4, 'refund')`, [o.id, o.ch, userId, o.city]);
        return { rf: null, espera: true as const, trasBanco, total: 0, fid: o.fid, title: o.title, biz: o.biz, holders: [] };
      }
      if (r?.disputa) throw no("Tu cobro está en disputa con tu banco: lo que vuelve lo decide esa disputa. No cambió nada.", "Your charge is in a dispute with your bank: that dispute decides what comes back. Nothing changed.");
      if (!r) {
        await c.query(`insert into ticket_choices (operation_id, change_id, user_id, city_id, choice) values ($1::bigint, $2::bigint, $3, $4, 'refund')`, [o.id, o.ch, userId, o.city]);
        return { rf: null, espera: true as const, total: 0, fid: o.fid, title: o.title, biz: o.biz, holders: [] };
      }
      if (!r.rf && !r.ya) throw no("Ya no hay boletos que devolver en esta orden.", "There are no tickets left to refund in this order.");
      await c.query(`insert into ticket_choices (operation_id, change_id, user_id, city_id, choice, refund_id) values ($1::bigint, $2::bigint, $3, $4, 'refund', $5::bigint)`, [o.id, o.ch, userId, o.city, r.rf]);
      const yaId = r.ya ? (await c.query<{ id: string }>(`select id::text from refunds where idem_key = $1`, [idem])).rows[0]?.id ?? null : null;
      return { rf: r.rf, ya: yaId, total: r.total, fid: o.fid, title: o.title, biz: o.biz, holders: r.holders.filter((h) => h !== userId) };
    });
  } catch (e) {
    // Dos toques a la vez: la otra ya eligió; se lee lo que quedó (una vez).
    if ((e as { code?: string }).code === "23505") return otraVez ? { ok: true, monto: 0, ya: true } : elegirCambio(userId, numero, eleccion, true);
    if (e instanceof Error && /devolucion_de_mas|devolucion_sin_cobro/.test(e.message)) return falla("Esta orden ya no tiene tanto por devolver.", "This order no longer has that much to refund.");
    return atrapa(e);
  }
  if (hecho.trasBanco) await anotarVueltaDisputa(hecho.trasBanco).catch((e: unknown) => console.error(`[eventos] resto tras el banco, disputa ${hecho.trasBanco}: ${mensajeDe(e)}`)); // si no, la anota el barrido
  if (hecho.espera) return { ok: true, monto: 0, espera: true };
  if (!hecho.rf) return { ok: true, monto: hecho.total, ...(hecho.ya ? { devolucion: await estadoDevolucion(hecho.ya) } : {}) };
  const devolucion = await terminarMovido({ ...hecho, rf: hecho.rf }, userId, numero);
  return { ok: true, monto: hecho.total, devolucion };
}
const MOTIVO_MOVIDO = "Cambió de fecha: devolución total";
/* La devolución por el cambio de fecha ya anotada: la pasarela, los avisos y su lugar a la lista de espera. La usan el toque de la persona y el barrido. */
async function terminarMovido(hecho: { rf: string; total: number; fid: string; title: Bi; biz: string; holders: string[] }, userId: string, numero: string): Promise<EstadoDev> {
  pasesPronto();
  // 9v · La pantalla y el aviso dicen lo que hizo la pasarela, no lo decidido.
  const devolucion = await mandarDevolucion(hecho.rf);
  const { avisar, avisarNegocio } = await import("./avisos");
  await avisar(userId, "evt_devolucion_total", { evento: hecho.title, monto: dinero(hecho.total), dinero: dineroDevolucion(devolucion, hecho.total) }, { href: `/eventos/orden/${numero}`, ref: ["tickets", numero] });
  for (const h of hecho.holders) await avisar(h, "bol_anulado", { codigo: { es: "Tu boleto", en: "Your ticket" }, evento: hecho.title, motivo: { es: "Quien lo pagó pidió la devolución por el cambio de fecha", en: "The person who paid asked for a refund because of the date change" } }, { href: "/cuenta/boletos", ref: ["tickets", numero] });
  await avisarNegocio(hecho.biz, "evt_devolucion", { evento: hecho.title, cuantos: { es: "boletos", en: "tickets" }, num: numero }, { href: `/panel/${hecho.biz}/eventos`, ref: ["tickets", numero] });
  await (await import("./espera")).ofrecer(hecho.fid).catch(() => 0);
  return devolucion;
}
/* 24 dic · Quien pidió su dinero por el cambio de fecha mientras otra devolución suya no se confirmaba: en cuanto se confirma, vuelve lo que falta, sin que lo pida otra vez (aunque la
   fecha nueva ya haya empezado: lo pidió a tiempo). Con la misma llave que su toque: nunca dos. */
const PIDIO_Y_ESPERA = `x.choice = 'refund' and x.refund_id is null and not exists (select 1 from refunds r where r.idem_key = 'evtmv-' || x.change_id || '-' || x.operation_id)
        and exists (select 1 from tickets t where t.operation_id = x.operation_id and t.kind = 'paid' and t.status = 'valid')`;
async function barrerElecciones(B: import("./barrido-uno").Fallos): Promise<number> {
  const L = (await db().query<{ op: string; ch: string; uid: string; num: string; fid: string; biz: string; title: Bi }>(
    `select o.id::text as op, x.change_id::text as ch, x.user_id::text as uid, o.number as num, o.details->>'event_date_id' as fid, o.business_id as biz, o.details->'title' as title
       from ticket_choices x join operations o on o.id = x.operation_id and o.status = 'confirmed' where ${PIDIO_Y_ESPERA} order by x.id limit 50`)).rows;
  let n = 0;
  await B.cada(L, (x) => `cambio de fecha, orden ${x.num}`, async (x) => {
    const r = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "cancelar-evento" });
      return anotarDevolucionTotal(c, { op: x.op, por: "event_moved", actor: x.uid, byKind: "user", idem: `evtmv-${x.ch}-${x.op}`, motivo: MOTIVO_MOVIDO, usados: false });
    }).catch((e: unknown) => { if (mensajeDe(e) === EN_DUDA) return null; throw e; });
    if (!r) { await alertarEspera(x.op, false).catch(() => undefined); return; }
    if (r.rf) { n++; await terminarMovido({ rf: r.rf, total: r.total, fid: x.fid, title: x.title, biz: x.biz, holders: r.holders.filter((h) => h !== x.uid) }, x.uid, x.num); }
  });
  return n;
}

/* ── Cancelar una fecha o todo el evento ── */
export async function cancelarEvento(q: Quien, eventoId: string, alcance: "date" | "event", fechaId: string | null, motivo: MotivoCx | "admin", nota: string, alGuardar?: AlGuardar<{ porDevolver: number }>, porSeguridad = false): Promise<Res<{ cx: string; devueltas: number; pendientes: number }>> {
  if (!ID.test(String(eventoId)) || (fechaId !== null && !ID.test(String(fechaId)))) return falla("Ese evento no existe.", "That event does not exist.");
  if (!(motivo in MOTIVOS_CX) || (motivo === "admin") !== (q.tipo === "admin")) return falla("Elige el motivo.", "Pick the reason.");
  const n = limpiar(nota, 500);
  // S-46 · Por seguridad la nota va vacía: el motivo del equipo queda en el evento oculto y en la auditoría, no en lo que leen los que iban.
  if (q.tipo === "admin" && !porSeguridad && n.length < 4) return falla("Escribe el motivo.", "Write the reason.");
  let cx: string;
  try {
    cx = await tx(async (c) => {
      const e = (await c.query<{ id: string; st: string; city: string; biz: string; kind: string }>(
        // nosemgrep: tolatino-sql-con-texto-interpolado — DUENO(q) devuelve una de dos condiciones fijas con $2
        `select e.id::text, e.status as st, e.city_id as city, e.business_id as biz, e.kind from events e where e.id = $1::bigint and ${DUENO(q)} for update`, [eventoId, arg(q)])).rows[0];
      if (!e) throw no("Ese evento no existe.", "That event does not exist.");
      // 11 dic (OP1 · B) · Cancelar dos veces (doble toque, otra pestaña, la red que repite): la segunda no hace nada y lo dice. El candado del evento
      // (for update) pone en fila a las que llegan a la vez: la primera cancela; las demás leen «cancelled» aquí (evt6cx2).
      if (e.st === "cancelled") throw no(YA_CANCELADO.es, YA_CANCELADO.en);
      if (!["live", "paused"].includes(e.st)) throw no("Solo se cancela un evento publicado.", "Only a live event can be cancelled.");
      // 6f · Un evento de varios días se cancela entero (un pase vale todos los días: no se cancela un día suelto).
      if (e.kind === "span" && alcance === "date") throw no("Un evento de varios días se cancela entero.", "A multi-day event is cancelled as a whole.");
      // S-46 · Un evento de varios días es un solo boleto: si ya empezó el primero, ya empezó entero y no se cancela solo.
      if (porSeguridad && e.kind === "span" && (await c.query(`select 1 from event_dates where event_id = $1::bigint and status in ('scheduled', 'done') and starts_at <= now() limit 1`, [eventoId])).rowCount) throw no("Este evento ya empezó.", "This event already started.");
      const F = (await c.query<{ id: string }>(`select id::text from event_dates where event_id = $1::bigint and status = 'scheduled' and ends_at > now() and (not $2::boolean or starts_at > now()) order by starts_at for update`, [eventoId, porSeguridad])).rows.map((x) => x.id);
      if (!F.length) throw no("Este evento ya no tiene fechas por delante.", "This event has no dates ahead.");
      let scope = alcance;
      if (scope === "date" && (!fechaId || !F.includes(fechaId))) {
        const ya = fechaId ? (await c.query<{ st: string }>(`select status as st from event_dates where id = $1::bigint and event_id = $2::bigint`, [fechaId, eventoId])).rows[0]?.st === "cancelled" : false;
        throw ya ? no(`${YA_CANCELADO.es} Esa fecha ya no está en pie.`, `${YA_CANCELADO.en} That date is no longer on.`) : no("Esa fecha ya no está en pie.", "That date is no longer on.");
      }
      if (scope === "date" && F.length === 1) scope = "event";
      const fechas = scope === "date" ? [fechaId!] : F;
      const ch = (await c.query<{ id: string }>(`insert into event_changes (event_id, event_date_id, city_id, kind, reason_key, note, by_user, by_kind) values ($1::bigint, $2::bigint, $3, $4, $5, $6, $7, $8) returning id::text`,
        [eventoId, scope === "date" ? fechaId : null, e.city, scope === "date" ? "date_cancelled" : "cancelled", motivo, n || null, q.userId, byKind(q)])).rows[0]!.id;
      const id = (await c.query<{ id: string }>(
        `insert into event_cancellations (event_id, event_date_id, business_id, city_id, scope, change_id, reason_key, note, by_user, by_kind) values ($1::bigint, $2::bigint, $3, $4, $5, $6::bigint, $7, $8, $9, $10) returning id::text`,
        [eventoId, scope === "date" ? fechaId : null, e.biz, e.city, scope, ch, motivo, n || null, q.userId, byKind(q)])).rows[0]!.id;
      await c.query(`update event_dates set status = 'cancelled', cancel_reason = $2 where id = any($1::bigint[]) and status = 'scheduled'`, [fechas, MOTIVOS_CX[motivo].es]);
      if (scope === "event") await c.query(`update events set status = 'cancelled', cancelled_at = now(), cancelled_by = $2, cancel_reason = $3 where id = $1::bigint`, [eventoId, byKind(q), `${MOTIVOS_CX[motivo].es}${n ? ` · ${n}` : ""}`.slice(0, 500)]);
      // Lo apartado se suelta, la lista de espera se cierra y las cortesías se anulan (no hay dinero que devolver).
      await (await import("./boletos")).soltarApartadosDe(c, fechas);
      await c.query(`update waitlist set status = 'left' where event_date_id = any($1::bigint[]) and status in ('waiting', 'offered')`, [fechas]);
      await c.query(`update ticket_transfers set status = 'cancelled', ended_at = now() where event_date_id = any($1::bigint[]) and status = 'pending' and kind = 'comp'`, [fechas]);
      const comps = (await c.query<{ id: string }>(`update tickets set status = 'void', void_reason = 'Evento cancelado' where event_date_id = any($1::bigint[]) and kind = 'comp' and status in ('valid', 'used') returning id::text`, [fechas])).rows.map((x) => x.id);
      if (comps.length) await c.query(`insert into ticket_log (ticket_id, operation_id, city_id, kind, by_user, by_kind, reason) select id, operation_id, city_id, 'anulado', $2, $3, 'Evento cancelado' from tickets where id = any($1::bigint[])`,
        [comps, q.userId, q.tipo === "business" ? "business" : "staff"]);
      // 9n · La auditoría entra con la cancelación. Las devoluciones van después en lotes (procesarCancelacion) y su avance queda en
      // event_cancellations (orders_n, refunded_cents): aquí, cuántas órdenes pagadas quedan por devolver al cancelar.
      if (alGuardar) await alGuardar(c, { porDevolver: (await c.query<{ n: number }>(
        `select count(*)::int as n from operations o where o.kind = 'tickets' and o.status = 'confirmed' and (o.details->>'event_date_id')::bigint = any($1::bigint[])
            and exists (select 1 from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status in ('valid', 'used'))`, [fechas])).rows[0]!.n });
      return id;
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return falla(`${YA_CANCELADO.es} Esta fecha ya se canceló.`, `${YA_CANCELADO.en} This date was already cancelled.`);
    return atrapa(e);
  }
  // Las devoluciones: unas en el acto (evt_cancelar_lote); el resto, el barrido. Luego los avisos y la regla de Confianza.
  const lote = (await db().query<{ n: number }>(`select ${cfgSql("evt_cancelar_lote")} as n`)).rows[0]!.n; // de la base en el momento (sin la caché de 15 s)
  // 8g · Los pases de Wallet de esa fecha ya quedaron anulados (trigger de 0129): que salga ya, con el mismo aviso.
  pasesPronto();
  const p = await procesarCancelacion(cx, { ordenes: lote, ms: 20_000 });
  await avisarCancelacion(cx).catch(() => 0);
  await avisarAntesCx(cx).catch(() => undefined);
  await revisarCancelaciones(cx).catch(() => undefined);
  return { ok: true, cx, devueltas: p.ordenes, pendientes: p.quedan };
}

/* Las fechas de una cancelación (la fecha, o todas las canceladas del evento). */
async function fechasDe(q: Q, cx: { eid: string; fid: string | null }): Promise<string[]> {
  if (cx.fid) return [cx.fid];
  // Todo el evento: las fechas que canceló ESTA cancelación (una fecha cancelada antes tiene la suya).
  return (await q.query<{ id: string }>(`select d.id::text from event_dates d where d.event_id = $1::bigint and d.status = 'cancelled'
                                           and not exists (select 1 from event_cancellations y where y.event_date_id = d.id)`, [cx.eid])).rows.map((x) => x.id);
}
/* 24 dic · Una orden que se quedó para otra vuelta porque Stripe no ha confirmado una devolución nuestra que ya iba en camino (boletos-ventana › DEVUELTO_EN_DUDA): lo normal es un
   minuto. Si esa devolución lleva más de 10 min, el equipo de dinero lo ve en su alerta (una por devolución; se cierra sola cuando sale). */
async function alertarEspera(op: string, cancelado = true): Promise<void> {
  const r = (await qAcceso<{ id: string; amt: number; biz: string | null; city: string | null; num: string }>({ sistema: "cancelar-evento" },
    `select r.id::text, r.amount_cents as amt, p.business_id as biz, p.city_id as city, o.number as num from payments p join operations o on o.id = p.operation_id join refunds r on r.payment_id = p.id
      where o.id = $1::bigint and ${DEVUELTO_EN_DUDA} and r.status = 'pending' and r.manual_at is null and r.sent_at < now() - interval '10 minutes' order by r.id limit 1`, [op])).rows[0];
  if (r) await (await import("./dinero-alertas")).alertar("refund_stuck", r.id, { monto: r.amt, negocio: r.biz, ciudad: r.city, detalle: {
    es: `Orden ${r.num}: ${cancelado ? "su evento se canceló" : "la persona pidió su dinero por el cambio de fecha"} y lo que falta por devolver espera a esta devolución de ${dinero(r.amt)}, que Stripe no ha confirmado.`,
    en: `Order ${r.num}: ${cancelado ? "its event was cancelled" : "the person asked for a refund after the date change"} and what is left to refund is waiting on this ${dinero(r.amt)} refund, which Stripe has not confirmed.` } });
}
/* Las devoluciones de una cancelación, orden por orden (cada una en su transacción: si algo se corta, lo hecho queda hecho y lo demás lo
   sigue el barrido). Una orden con el cobro a medias (retenido) espera a que se cobre o se anule. Termina cuando no queda ningún boleto
   pagado vivo ni cobro a medias en esas fechas. */
export async function procesarCancelacion(cxId: string, lim: { ordenes: number; ms: number }): Promise<{ ordenes: number; quedan: number; hecha: boolean }> {
  const cx = (await db().query<{ id: string; eid: string; fid: string | null; by: string | null; kind: string; reason: MotivoCx | "admin"; st: string }>(
    `select id::text, event_id::text as eid, event_date_id::text as fid, by_user::text as by, by_kind as kind, reason_key as reason, status as st from event_cancellations where id = $1::bigint`, [cxId])).rows[0];
  if (!cx || cx.st !== "running") return { ordenes: 0, quedan: 0, hecha: true };
  const fechas = await fechasDe(db(), cx), t0 = Date.now(), saltar: string[] = [];
  const PEND = `o.kind = 'tickets' and o.status = 'confirmed' and (o.details->>'event_date_id')::bigint = any($1::bigint[])
                and exists (select 1 from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status in ('valid', 'used'))`;
  let n = 0;
  while (n < lim.ordenes && Date.now() - t0 < lim.ms) {
    const op = (await qAcceso<{ id: string }>({ sistema: "cancelar-evento" }, 
      `select o.id::text from operations o where ${PEND} and not exists (select 1 from payments p where p.operation_id = o.id and p.status = 'held') and not (o.id = any($2::bigint[])) order by o.id limit 1`, [fechas, saltar])).rows[0]?.id;
    if (!op) break;
    // E1 (LAUNCH 875) · El costo REAL de la tarjeta de su cobro (lo que Stripe se quedó), si la conciliación todavía no lo trajo: una pregunta, fuera de la
    // transacción. Si no contesta, queda el estimado.
    // El import en SU try (como en conciliacion): si el módulo del costo no carga, la devolución al comprador sigue igual (el dinero del cliente
    // primero) y el costo queda ESTIMADO con la tarifa de siempre (pasarela › costoSim, la misma de costo-tarjeta › estimado), dicho en el registro.
    // Guardián stripeCostoSaldoCalendario.
    let CT: typeof import("./costo-tarjeta") | null = null;
    try { CT = await import("./costo-tarjeta"); await CT.leerCostoDeOperacion(op); }
    catch (e) { console.error("[evt-cambios] costo de la tarjeta:", String((e as Error)?.message ?? e).slice(0, 200)); }
    const r = await tx(async (c) => {
      await ponerAcceso(c, { sistema: "cancelar-evento" });
      const d = await anotarDevolucionTotal(c, { op, por: "event_cancelled", actor: cx.by, byKind: cx.kind === "admin" ? "staff" : "business", idem: `evtcx-${cx.id}-${op}`, motivo: `Evento cancelado: ${MOTIVOS_CX[cx.reason].es}`, usados: true });
      // El costo de la tarjeta de lo devuelto lo absorbe To'Latino (§6 #24); queda para Confianza. E1 · El real de Stripe (balance_transaction.fee) en
      // proporción a lo devuelto; sin él, el estimado (2.9 % + 30 ¢), y la parte estimada queda aparte (card_cost_est_cents, 0321).
      const k = d.ya ? { centavos: 0, real: true } : CT ? await CT.costoAbsorbido(c, op, d.total) : { centavos: costoSim(d.total), real: false };
      await c.query(`update event_cancellations set orders_n = orders_n + 1, refunded_cents = refunded_cents + $2, card_cost_cents = card_cost_cents + $3, card_cost_est_cents = card_cost_est_cents + $4
                      where id = $1::bigint`, [cx.id, d.ya ? 0 : d.total, k.centavos, k.real ? 0 : k.centavos]);
      return d;
    }).catch((e) => { console.error("[evt-cambios] cancelación", cx.id, op, String((e as Error)?.message ?? e).slice(0, 200)); return null; });
    if (!r) { saltar.push(op); await alertarEspera(op).catch(() => undefined); continue; }
    n++;
    pasesPronto();
    if (r.rf) await ejecutarDevolucion(r.rf).catch(() => false);
  }
  const quedan = (await qAcceso<{ n: number; held: number }>({ sistema: "cancelar-evento" }, 
    `select (select count(*)::int from operations o where ${PEND}) as n,
            (select count(*)::int from operations o join payments p on p.operation_id = o.id where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = any($1::bigint[]) and p.status = 'held') as held`, [fechas])).rows[0]!;
  // 24 dic · Una orden con dos cobros: los boletos se devolvieron con el primero; el segundo también es de la persona.
  if (quedan.n === 0) for (const x of await cobrosDeMas(fechas)) await anotarCobroDeMas(x).catch((e) => { console.error("[evt-cambios] segundo cobro", x.pid, String((e as Error)?.message ?? e).slice(0, 200)); });
  const hecha = quedan.n === 0 && quedan.held === 0 && !(await cobrosDeMas(fechas)).length;
  if (hecha) await db().query(`update event_cancellations set status = 'done' where id = $1::bigint and status = 'running'`, [cx.id]);
  return { ordenes: n, quedan: quedan.n, hecha };
}

/* 9v (25 nov) · El dinero de las órdenes pagadas de un evento cancelado, como de verdad quedó (de la base): hecha (Stripe la aceptó), en camino (pendiente: el
   barrido la sigue mandando con la misma llave), fallida (no salió y nadie la volvió a hacer ni la resolvió a mano: la tiene el equipo de dinero), disputa
   (el cobro está en disputa con el banco: anotarDevolucionTotal no lo devuelve, anula los boletos) y falta (una orden que el lote todavía no tocó: la
   devolución total la hace el barrido). Lo usan el aviso de la cancelación y la orden del comprador. Antes el aviso decía «Te devolvemos todo» a todos,
   también a quien no se le devolvía nada (disputa, sin cobro). Guardián devueltoSoloSiSalio. */
export type DineroCx = { hecha: number; camino: number; fallida: number; disputa: boolean; abierta: boolean; banco: number; falta: boolean };
const ORDENES_PAGADAS = `o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed' and (o.details->>'event_date_id')::bigint = any($1::bigint[])`;
const ORDEN_PAGADA_2 = `o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed' and (o.details->>'event_date_id')::bigint = any($2::bigint[])`;
/* Seguridad · S-02 · Lo devuelto y las disputas salen de los cobros (con RLS): el texto vive dentro de la consulta que declara quién pide. */
async function dineroCx<R extends QueryResultRow>(quien: Acceso, cual: "porPersona" | "orden", valores: unknown[]): Promise<R[]> {
  const DISPUTA = `exists (select 1 from payments p join disputes d on d.payment_id = p.id where p.operation_id = o.id and p.kind = 'full' and d.status in ('needs_response', 'under_review', 'lost', 'accepted'))`;
  const ABIERTA = `exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and ${EN_EL_BANCO})`;
  const BANCO_DIO = `coalesce((select sum(${DEL_BANCO}) from payments p where p.operation_id = o.id and p.kind = 'full'), 0)`;
  const DEV_CX = (st: string) => `(select coalesce(sum(r.amount_cents), 0) from refunds r join payments p on p.id = r.payment_id where p.operation_id = o.id and (r.initiated_by = 'event_cancelled' or r.idem_key like 'evtdsp-%' or r.idem_key like 'evtsob-%') and ${st})`;
  const FALLIDA_ABIERTA = `r.status = 'failed' and r.manual_at is null and r.chargeback_at is null and not exists (select 1 from refunds y where y.retry_of = r.id)`;
  const DINERO_CX = `coalesce(sum(${DEV_CX(`(r.status = 'done' or (r.status = 'failed' and r.manual_at is not null))`)}), 0)::int as hecha, coalesce(sum(${DEV_CX("r.status = 'pending'")}), 0)::int as camino,
                     coalesce(sum(${DEV_CX(FALLIDA_ABIERTA)}), 0)::int as fallida, coalesce(bool_or(${DISPUTA}), false) as disputa,
                     coalesce(bool_or(${ABIERTA}), false) as abierta, coalesce(sum(${BANCO_DIO}), 0)::int as banco,
                     coalesce(bool_or(not ${DISPUTA} and exists (select 1 from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status in ('valid', 'used'))), false) as falta`;
  // Por persona (el aviso de la cancelación: $1 las fechas) o de una orden ($1 la orden, $2 sus fechas).
  const POR_PERSONA = `select o.user_id::text as u, ${DINERO_CX} from operations o where o.kind = 'tickets' and ${ORDENES_PAGADAS} group by o.user_id`;
  const DE_LA_ORDEN = `select count(*)::int as n, ${DINERO_CX} from operations o where o.id = $1::bigint and ${ORDEN_PAGADA_2}`;
  return txAcceso(quien, async (c) => (await c.query<R>(cual === "orden" ? DE_LA_ORDEN : POR_PERSONA, valores)).rows);
}
export function dineroCancelacion(d: DineroCx): Bi {
  const es: string[] = [], en: string[] = [];
  const va = d.hecha + d.camino, inc = d.banco > 0 ? { es: "", en: "" } : { es: ", cargos incluidos", en: ", fees included" };
  if (d.camino > 0 || d.falta) {
    es.push(d.falta ? "Te devolvemos todo lo que pagaste, cargos incluidos: la devolución va en camino a tu tarjeta." : `Te devolvemos ${dinero(va)}${inc.es}: la devolución va en camino a tu tarjeta.`);
    en.push(d.falta ? "We refund everything you paid, fees included: the refund is on its way to your card." : `We refund ${dinero(va)}${inc.en}: the refund is on its way to your card.`);
  } else if (d.hecha > 0) {
    es.push(`Te devolvimos ${dinero(d.hecha)}${inc.es}; tu banco lo muestra en 3–5 días hábiles.`);
    en.push(`We refunded ${dinero(d.hecha)}${inc.en}; your bank shows it in 3–5 business days.`);
  }
  if (d.fallida > 0) {
    es.push(`La devolución de ${dinero(d.fallida)} no salió: el equipo de To'Latino ya tiene el aviso para resolverlo contigo.`);
    en.push(`The ${dinero(d.fallida)} refund did not go through: the To'Latino team already has the alert to sort it out with you.`);
  }
  if (d.abierta) {
    es.push("Tu cobro está en disputa con tu banco: esperamos lo que decida, sin plazo. Si no te devuelve todo, lo que falte te lo devolvemos nosotros y te avisamos.");
    en.push("Your charge is in a dispute with your bank: we wait for its decision, with no deadline. If it does not return everything, we refund what is missing and let you know.");
  }
  if (d.banco > 0) {
    es.push(`Tu banco te devolvió ${dinero(d.banco)} por la disputa.`);
    en.push(`Your bank returned ${dinero(d.banco)} to you for the dispute.`);
  }
  if (!es.length) { es.push("No quedaba nada por devolverte de esta orden. Tus boletos ya no entran."); en.push("There was nothing left to refund on this order. Your tickets no longer get in."); }
  else if (!d.fallida && !d.abierta) { es.push("No tienes que hacer nada."); en.push("Nothing to do on your end."); }
  return { es: es.join(" "), en: en.join(" ") };
}
/* Los avisos de una cancelación (SMS crítico), una vez por persona: quien pagó (lo que de verdad pasa con su dinero: dineroCancelacion), quien tiene un
   boleto o una cortesía («ya no entran») y quien va con RSVP. */
/* S-72 (1247) · Lo que se devuelve de boletos que vendió un dueño anterior sale de su pago: se le dice a esa persona, una vez por cancelación, cuánto. */
export async function avisarAntesCx(cxId: string): Promise<void> {
  // Solo cuando ya se devolvió todo: el monto es lo que de verdad salió. Si quedó a medias, lo manda el barrido.
  const cx = (await db().query<{ id: string; eid: string; fid: string | null; t: Bi; n: string }>(`select x.id::text, x.event_id::text as eid, x.event_date_id::text as fid, e.title as t, b.name as n from event_cancellations x join events e on e.id = x.event_id join businesses b on b.id = e.business_id where x.id = $1::bigint and x.status <> 'running'`, [cxId])).rows[0];
  if (!cx) return;
  const L = (await qAcceso<{ uid: string | null; m: number }>({ sistema: "avisos-evt-cx" },
    `select evt_tramo_dueno(o.business_id, evt_tramo(o.business_id, o.sent_at))::text as uid, sum(r.amount_cents)::int as m from operations o join payments p on p.operation_id = o.id and p.kind = 'full' join refunds r on r.payment_id = p.id and r.idem_key = 'evtcx-' || $2 || '-' || o.id and r.status in ('pending', 'done')
      where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = any($1::bigint[]) and not evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at)) group by 1`, [await fechasDe(db(), cx), cx.id])).rows;
  const ya = await yaAvisados("evt_cancelado_antes", "evt_cx", cx.id), { avisar } = await import("./avisos");
  for (const x of L) if (x.uid && !ya.has(x.uid)) await avisar(x.uid, "evt_cancelado_antes", { negocio: cx.n, evento: cx.t, monto: dinero(x.m) }, { href: "/soporte", ref: ["evt_cx", cx.id] });
}
export async function avisarCancelacion(cxId: string): Promise<number> {
  const cx = (await db().query<{ id: string; eid: string; fid: string | null; scope: string; reason: MotivoCx | "admin"; note: string | null; t: Bi; slug: string; ldate: string; h0: number; biz: string }>(
    `select x.id::text, x.event_id::text as eid, x.event_date_id::text as fid, x.scope, x.reason_key as reason, x.note, e.title as t, e.slug,
            d.local_date::text as ldate, (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as h0, e.business_id as biz
       from event_cancellations x join events e on e.id = x.event_id
       join lateral (select * from event_dates z where z.id = coalesce(x.event_date_id, (select min(y.id) from event_dates y where y.event_id = x.event_id and y.status = 'cancelled'))) d on true
       join cities ci on ci.id = d.city_id where x.id = $1::bigint`, [cxId])).rows[0];
  if (!cx) return 0;
  const fechas = await fechasDe(db(), cx);
  const tpl = cx.scope === "date" ? "evt_fecha_cancelada" : "evt_cancelado", ya = await yaAvisados(tpl, "evt_cx", cx.id);
  const P = (await db().query<{ u: string; num: string }>(
    `select distinct on (o.user_id) o.user_id::text as u, o.number as num from operations o where o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed' and (o.details->>'event_date_id')::bigint = any($1::bigint[]) order by o.user_id, o.id desc`, [fechas])).rows;
  const H = (await db().query<{ u: string }>(`select distinct holder_user_id::text as u from tickets where event_date_id = any($1::bigint[]) and holder_user_id is not null`, [fechas])).rows.map((x) => x.u);
  const R = (await db().query<{ u: string }>(`select distinct user_id::text as u from rsvps where event_date_id = any($1::bigint[]) and status = 'going'`, [fechas])).rows.map((x) => x.u);
  const pago = new Map(P.map((x) => [x.u, x.num]));
  // 9v · Lo que pasa con el dinero de CADA quien pagó, leído de la base (nunca «te devolvemos todo» a ciegas): lo devuelto, lo que va en camino (pendiente, o
  // la orden que el lote todavía no tocó: el barrido la sigue), lo que no salió, el cobro en disputa con el banco (no se devuelve aquí) y la orden sin nada que devolver.
  const D = new Map((await dineroCx<DineroCx & { u: string }>({ sistema: "avisos-evt-cx" }, "porPersona", [fechas])).map((x) => [x.u, x]));
  const nota = cx.note && cx.reason !== "admin" ? ` (${cx.note.slice(0, 80)})` : "", motivo: Bi = { es: `${MOTIVOS_CX[cx.reason].es}${nota}`, en: `${MOTIVOS_CX[cx.reason].en}${nota}` };   // los dos idiomas: avisos › avisar pone el de quien lo recibe
  const { avisar } = await import("./avisos");
  let n = 0;
  for (const u of new Set([...pago.keys(), ...H, ...R])) {
    if (ya.has(u)) continue;
    const num = pago.get(u), d = D.get(u);
    const dinero: Bi = num && d ? dineroCancelacion(d) : H.includes(u) ? { es: "Tus boletos ya no entran. No tienes que hacer nada.", en: "Your tickets no longer get in. Nothing to do on your end." }
      : { es: "Si ibas, no tienes que hacer nada.", en: "If you were going, nothing to do on your end." };
    const href = num ? `/eventos/orden/${num}` : `/eventos/${cx.slug}`;
    await avisar(u, tpl, { evento: cx.t, cuando: cuandoBi(cx.ldate, cx.h0), motivo, dinero }, { href, ref: ["evt_cx", cx.id] });
    n++;
  }
  return n;
}

/* Confianza (§6 #24): las cancelaciones de un organizador con boletos vendidos, en el plazo de Configuración, abren UN caso abierto. */
async function revisarCancelaciones(cxId: string) {
  await db().query(
    `insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority)
     select 'evtcx', 'business', x.business_id, x.business_id, x.city_id, 'alta' from event_cancellations x
      where x.id = $1::bigint and x.by_kind = 'business'
        and (select count(*) from event_cancellations y where y.business_id = x.business_id and y.by_kind = 'business' and y.created_at > now() - make_interval(days => ${cfgSql("evt_cancelaciones_dias")})
               and exists (select 1 from tickets t where t.event_id = y.event_id and t.kind = 'paid' and (y.event_date_id is null or t.event_date_id = y.event_date_id)))
            >= ${cfgSql("evt_cancelaciones_confianza")}
     on conflict (queue, subject_kind, subject_id) where status = 'open' do nothing`, [cxId]);
}

/* Barrido: las cancelaciones que quedaron a medias siguen (y sus avisos), y los avisos de un cambio de fecha que se cortaron. */
export async function barrerCancelaciones(): Promise<number> {
  // 9t9 · Cada cancelación por su cuenta (lib/barrido-uno.ts): una que falla no deja a las demás (ni a los avisos de los cambios) sin seguir; la tarea sale
  // fallida diciendo cuál. Una que sigue a medias (muchas órdenes) vuelve la corrida siguiente; por tandas sin repetirla, no tapa a las de detrás.
  const U = await import("./barrido-uno"), B = new U.Fallos("evtCancelaciones");
  let n = 0;
  await U.porTandas(B, 20, async (vistos) => (await db().query<{ id: string }>(
    `select id::text from event_cancellations where status = 'running' and not (id = any($1::bigint[])) order by created_at, event_cancellations.id limit 20`, [vistos])).rows, (x) => `cancelacion ${x.id}`, async (x) => {
    const r = await procesarCancelacion(x.id, { ordenes: 200, ms: 20_000 });
    n += r.ordenes;
    await avisarCancelacion(x.id).catch(() => 0);
    await avisarAntesCx(x.id).catch(() => undefined);
  }, { clave: (x) => x.id, tandas: 2 });
  const C = (await db().query<{ id: string }>(
    `select x.id::text from event_changes x where x.kind in ('moved', 'time_changed') and x.at > now() - interval '2 days' and x.at < now() - interval '1 minute'
        and not exists (select 1 from notifications n where n.ref_kind = 'evt_cambio' and n.ref_id = x.id::text) order by x.at limit 20`)).rows;
  for (const x of C) await avisarCambio(x.id).catch(() => 0);
  // S-72 · El aviso al dueño anterior que se cortó (de los negocios que cambiaron de dueño, los últimos dos días). Cada uno va una vez.
  await U.porTandas(B, 20, async (vistos) => (await qAcceso<{ id: string }>({ sistema: "avisos-evt-cx" },
    `select x.id::text from event_cancellations x where x.status <> 'running' and x.created_at > now() - interval '2 days' and not (x.id = any($1::bigint[])) and exists (select 1 from business_owner_changes o where o.business_id = x.business_id)
        and not exists (select 1 from notifications n where n.tpl = 'evt_cancelado_antes' and n.ref_kind = 'evt_cx' and n.ref_id = x.id::text) order by x.id limit 20`, [vistos])).rows, (x) => `aviso al dueño anterior ${x.id}`, async (x) => { await avisarAntesCx(x.id); }, { clave: (x) => x.id, tandas: 1 });
  n += await barrerElecciones(B);
  B.fin();
  return n;
}

/* ── AVISOS A LOS QUE VAN (push y en la app; nunca SMS) ── */
export async function avisarAsistentes(negocio: string, userId: string, eventoId: string, textoRaw: unknown, alGuardar?: AlGuardar<{ n: number }>): Promise<Res<{ n: number }>> {
  if (!ID.test(String(eventoId))) return falla("Ese evento no existe.", "That event does not exist.");
  const texto = limpiar(textoRaw, 160);
  if (texto.length < 5) return falla("Escribe el aviso (5 a 160 letras).", "Write the notice (5 to 160 characters).");
  // 9n-2 · El aviso llega a todos los que van sin que nadie lo lea antes: pasa por la auto-moderación (5d) ANTES de salir (L848). Si lo marca, no sale.
  {
    const ci = (await db().query<{ c: string }>(`select city_id as c from businesses where id = $1`, [negocio])).rows[0]?.c ?? null;
    const rev = await (await import("./moderacion")).revisarTextoSuelto(db(), { texto, autor: userId, ciudad: ci, donde: `Aviso del organizador (evento ${eventoId})` });
    if (!rev.ok) return falla(rev.msg.es, rev.msg.en);
  }
  let r: { id: string; L: string[]; t: Bi; org: string; slug: string; fid: string };
  try {
    r = await tx(async (c) => {
      const e = (await c.query<{ fid: string | null; t: Bi; org: string; slug: string; st: string }>(
        `select (select d.id::text from event_dates d where d.event_id = e.id and d.status = 'scheduled' and d.ends_at > now() order by d.starts_at limit 1) as fid, e.title as t, b.name as org, e.slug, e.status as st
           from events e join businesses b on b.id = e.business_id where e.id = $1::bigint and e.business_id = $2`, [eventoId, negocio])).rows[0];
      if (!e) throw no("Ese evento no existe.", "That event does not exist.");
      if (!["live", "paused"].includes(e.st) || !e.fid) throw no("Solo se avisa en un evento publicado con una fecha por delante.", "Notices go only on a live event with a date ahead.");
      const L = (await quienesVan(c, [e.fid])).map((x) => x.id);
      if (!L.length) throw no("Todavía no va nadie.", "Nobody is going yet.");
      const id = (await c.query<{ id: string }>(`insert into event_notices (event_id, event_date_id, city_id, text, by_user, sent_n) select event_id, id, city_id, $2, $3, $4 from event_dates where id = $1::bigint returning id::text`,
        [e.fid, texto, userId, L.length])).rows[0]!.id;
      await alGuardar?.(c, { n: L.length });
      return { id, L, t: e.t, org: e.org, slug: e.slug, fid: e.fid };
    });
  } catch (e) {
    // El tope lo decidió la base en el momento (cfg_int); el mensaje dice ese mismo número, no el de la caché de 15 s.
    if (e instanceof Error && /evt_aviso_max/.test(e.message)) { const m = (await db().query<{ m: number }>(`select ${cfgSql("evt_aviso_max")} as m`)).rows[0]!.m; return falla(`Hasta ${m} avisos por fecha. Ya los mandaste.`, `Up to ${m} notices per date. You already sent them.`); }
    return atrapa(e);
  }
  await (await import("./avisos")).avisarMuchos(r.L, "evt_aviso", { es: { evento: r.t.es, negocio: r.org, texto }, en: { evento: bi(r.t, false), negocio: r.org, texto } }, { href: `/eventos/${r.slug}?fecha=${r.fid}`, ref: ["evt_aviso", r.id] });
  return { ok: true, n: r.L.length };
}

/* 24 dic · Lo que volvería si se cancela la fecha d ahora: la misma cuenta que anotarDevolucionTotal, orden por orden (los boletos vivos y los extras sin devolver, nunca más de lo que queda
   del cobro), más el segundo cobro entero de una orden que tenga dos (boletos-deuda). Un cobro en el banco no se devuelve aquí, y el cargo de un boleto ya cancelado no vuelve: ni se suman ni
   se cuentan (`ordenes` = a cuántas les vuelve dinero). La prueba lo compara con lo devuelto de verdad. */
const POR_DEVOLVER = `select d.id::text, coalesce(sum(z.vuelve) filter (where $2::boolean or z.hoy), 0)::int as monto, count(distinct z.op) filter (where z.vuelve > 0)::int as ordenes from event_dates d
  left join lateral (select o.id as op, evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at)) as hoy, case when ${COBRO_DE_MAS} then ${QUEDA_COBRO} when o.status <> 'confirmed' or not exists (select 1 from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status in ('valid', 'used')) then 0
                     else least(${QUEDA_COBRO}, (select coalesce(sum(t.price_cents), 0) from tickets t where t.operation_id = o.id and t.kind = 'paid' and t.status in ('valid', 'used'))
                       + (select coalesce(sum(l.line_total_cents), 0) from operation_lines l where l.operation_id = o.id and l.options->0->>'k' = 'a' and not exists (select 1 from ticket_refund_lines y where y.line_id = l.id))) end as vuelve
                    from operations o join payments p on p.operation_id = o.id and p.kind = 'full' and p.status in ('captured', 'partially_refunded')
                   where o.kind = 'tickets' and (o.details->>'event_date_id')::bigint = d.id
                     and not exists (select 1 from disputes w where w.payment_id = p.id and w.status in ('needs_response', 'under_review', 'lost', 'accepted'))) z on true
 where d.event_id = $1::bigint and d.status <> 'skipped' group by d.id, d.starts_at order by d.starts_at limit 120`;

/* ── Lo que ve el panel en la ficha del evento ── */
export type CambiosPanel = {
  congelado: string | null; avisoMax: number; avisos: { t: string; n: number; at: string }[];
  cambios: { kind: string; antes: string | null; ahora: string | null; motivo: string | null; by: string; at: string; que?: { es: string; en: string } | null; nota?: string | null }[];
  fechas: { id: string; dia: string; h0: number; h1: number; st: string; empezo: boolean; cae: boolean; personas: number; monto: number | null; ordenes: number; antes: number }[]; // S-72 · monto: lo del dueño de hoy (el equipo, todo); antes: órdenes que vendió un dueño anterior
  cancelacion: { st: string; ordenes: number; devuelto: number | null; pendientes: number; motivo: string; at: string } | null;
  eleccion: { keep: number; refund: number; sin: number } | null; van: number; kind: string;
};
/* Seguridad · S-69 · Sin la parte «Cobros», los montos no salen del servidor (null). */
export async function cambiosPanel(negocio: string, eventoId: string, cobra: boolean, todas = false): Promise<CambiosPanel | null> {
  if (!ID.test(eventoId)) return null;
  const e = (await db().query<{ frozen: string | null; kind: string }>(`select sales_frozen_reason as frozen, kind from events where id = $1::bigint and business_id = $2`, [eventoId, negocio])).rows[0];
  if (!e) return null;
  const [A, C, F, X, cfg, G] = await Promise.all([
    db().query<{ t: string; n: number; at: string }>(`select text as t, sent_n as n, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from event_notices where event_id = $1::bigint order by at desc limit 6`, [eventoId]),
    db().query<{ kind: string; b: { dia?: string; h0?: number } | null; a: { dia?: string; h0?: number; que?: { es: string; en: string } } | null; reason: string | null; by: string; at: string; note: string | null }>(
      `select kind, before as b, after as a, reason_key as reason, by_kind as by, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, note from event_changes where event_id = $1::bigint order by at desc, id desc limit 12`, [eventoId]),
    qAcceso<{ id: string; dia: string; h0: number; h1: number; st: string; empezo: boolean; cae: boolean; personas: number; antes: number }>({ negocio }, 
      `select d.id::text, d.local_date::text as dia, (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as h0,
              (extract(epoch from d.ends_at - d.starts_at) / 60)::int + (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as h1,
              d.status as st, d.starts_at <= now() as empezo, d.status = 'scheduled' and d.ends_at > now() as cae,
              (select count(distinct t.holder_user_id)::int from tickets t where t.event_date_id = d.id and t.status in ('valid', 'used')) + (select count(*)::int from rsvps r where r.event_date_id = d.id and r.status = 'going') as personas,
              (select count(*)::int from operations o where o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed' and (o.details->>'event_date_id')::bigint = d.id and not evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at))
                  and exists (select 1 from tickets t where t.operation_id = o.id and t.status in ('valid', 'used'))) as antes
         from event_dates d join cities ci on ci.id = d.city_id where d.event_id = $1::bigint and d.status <> 'skipped' order by d.starts_at limit 120`, [eventoId, todas]),
    qAcceso<{ st: string; ordenes: number; devuelto: number; reason: MotivoCx | "admin"; at: string; pendientes: number }>({ negocio }, 
      `select x.status as st, x.orders_n as ordenes,
              -- S-72 · Lo devuelto de boletos de un dueño anterior no es del de hoy: solo lo ve el equipo.
              (case when $2::boolean then x.refunded_cents else greatest(0, x.refunded_cents - coalesce((select sum(r.amount_cents) from operations o join payments p on p.operation_id = o.id join refunds r on r.payment_id = p.id and r.idem_key = 'evtcx-' || x.id || '-' || o.id
                where o.kind = 'tickets' and (o.details->>'event_id')::bigint = x.event_id and r.status in ('pending', 'done') and not evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at))), 0)) end + coalesce((select sum(r.amount_cents) from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id
                where (r.idem_key like 'evtdsp-%' or r.idem_key like 'evtsob-%') and r.status in ('pending', 'done') and r.reason not like '%por el cambio de fecha' and (o.details->>'event_id')::bigint = x.event_id and ($2::boolean or evt_tramo_de_hoy(o.business_id, evt_tramo(o.business_id, o.sent_at)))), 0))::int as devuelto, x.reason_key as reason, to_char(x.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
              (select count(*)::int from refunds r join payments p on p.id = r.payment_id join operations o on o.id = p.operation_id
                where r.status = 'pending' and (r.initiated_by = 'event_cancelled' or ((r.idem_key like 'evtdsp-%' or r.idem_key like 'evtsob-%') and r.reason not like '%por el cambio de fecha')) and (o.details->>'event_id')::bigint = x.event_id) as pendientes
         from event_cancellations x where x.event_id = $1::bigint order by x.created_at desc limit 1`, [eventoId, todas]),
    valores("evt_aviso_max"),
    qAcceso<{ id: string; monto: number; ordenes: number }>({ negocio }, POR_DEVOLVER, [eventoId, todas]),
  ]);
  const ul = C.rows.find((x) => x.kind === "moved" || x.kind === "time_changed");
  const el = ul ? (await db().query<{ keep: number; refund: number; total: number }>(
    `select count(*) filter (where c.choice = 'keep')::int as keep, count(*) filter (where c.choice = 'refund')::int as refund,
            (select count(*)::int from operations o join event_changes x on x.id = (select id from event_changes where event_id = $1::bigint and kind in ('moved', 'time_changed') order by at desc, id desc limit 1)
              where o.kind = 'tickets' and o.pay_mode = 'app' and o.status = 'confirmed' and (o.details->>'event_date_id')::bigint = x.event_date_id and o.sent_at < x.at) as total
       from ticket_choices c where c.change_id = (select id from event_changes where event_id = $1::bigint and kind in ('moved', 'time_changed') order by at desc, id desc limit 1)`, [eventoId])).rows[0] : null;
  const fh = (x: { dia?: string; h0?: number } | null) => (x?.dia ? `${diaCorto(x.dia, true)} · ${hora(x.h0 ?? 0)}` : null);
  return {
    congelado: e.frozen, avisoMax: cfg.evt_aviso_max, avisos: A.rows, kind: e.kind,
    // 6j · Lo que ajustó To'Latino (cupo, venta extendida): qué y el motivo, para el panel y el Super Admin.
    cambios: C.rows.map((x) => ({ kind: x.kind, antes: fh(x.b), ahora: fh(x.a), motivo: x.reason ? MOTIVOS_CX[x.reason as MotivoCx]?.es ?? null : null, by: x.by, at: x.at,
      que: x.kind === "capacity_adjusted" || x.kind === "sales_extended" ? x.a?.que ?? null : null, nota: x.kind === "capacity_adjusted" || x.kind === "sales_extended" ? x.note : null })),
    fechas: F.rows.map((f) => { const g = G.rows.find((y) => y.id === f.id); return { ...f, monto: cobra ? g?.monto ?? 0 : null, ordenes: g?.ordenes ?? 0 }; }), van: F.rows.filter((f) => f.st === "scheduled" && !f.empezo).reduce((s, f) => s + f.personas, 0),
    cancelacion: X.rows[0] ? { st: X.rows[0].st, ordenes: X.rows[0].ordenes, devuelto: cobra ? X.rows[0].devuelto : null, pendientes: X.rows[0].pendientes, motivo: MOTIVOS_CX[X.rows[0].reason].es, at: X.rows[0].at } : null,
    eleccion: el ? { keep: el.keep, refund: el.refund, sin: Math.max(0, el.total - el.keep - el.refund) } : null,
  };
}

/* ── Lo que ve el cliente: la orden (cancelada o con cambio de fecha y su elección) y la ficha (cambió de fecha, último aviso) ── */
export type CambioOrden = {
  cancelada: { motivo: string; dinero: Bi } | null;
  movido: { antes: string; ahora: string; puede: boolean; eleccion: "keep" | "refund" | null; espera: boolean } | null;
  avisos: { t: string; at: string }[];
};
export async function cambioOrden(userId: string, numero: string): Promise<CambioOrden | null> {
  if (!NUM_B.test(String(numero))) return null;
  const o = (await db().query<{ id: string; fid: string; eid: string; dst: string; est: string; sent: string; abierto: boolean }>(
    `select o.id::text, d.id::text as fid, d.event_id::text as eid, d.status as dst, e.status as est, o.sent_at::text as sent,
            e.status in ('live', 'paused') and d.status = 'scheduled' and d.starts_at > now() as abierto
       from operations o join event_dates d on d.id = (o.details->>'event_date_id')::bigint join events e on e.id = d.event_id
      where o.number = $1 and o.kind = 'tickets' and o.user_id = $2`, [numero, userId])).rows[0];
  if (!o) return null;
  const [X, M, A] = await Promise.all([
    db().query<{ reason: MotivoCx | "admin"; note: string | null }>(`select reason_key as reason, note from event_cancellations where event_id = $1::bigint and (event_date_id is null or event_date_id = $2::bigint) order by created_at limit 1`, [o.eid, o.fid]),
    db().query<{ id: string; b: { dia: string; h0: number }; a: { dia: string; h0: number }; despues: boolean; choice: string | null; espera: boolean }>(
      `select h.id::text, h.before as b, h.after as a, h.at > $3::timestamptz as despues, (select c.choice from ticket_choices c where c.operation_id = $2::bigint and c.change_id = h.id) as choice,
              exists (select 1 from ticket_choices x where x.operation_id = $2::bigint and x.change_id = h.id and ${PIDIO_Y_ESPERA}) as espera
         from event_changes h where h.event_date_id = $1::bigint and h.kind in ('moved', 'time_changed') order by h.at desc, h.id desc limit 1`, [o.fid, o.id, o.sent]),
    db().query<{ t: string; at: string }>(`select text as t, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from event_notices where event_date_id = $1::bigint order by at desc limit 3`, [o.fid]),
  ]);
  const cancelada = o.dst === "cancelled" || o.est === "cancelled";
  // 9v · Lo que de verdad pasa con su dinero (hecha, en camino, fallida, disputa, sin procesar todavía): la orden no promete «se te devuelve todo» a ciegas.
  const dev = cancelada ? (await dineroCx<DineroCx & { n: number }>({ usuario: userId }, "orden", [o.id, [o.fid]]))[0] : null;
  const m = M.rows[0];
  return {
    cancelada: cancelada ? { motivo: X.rows[0] ? MOTIVOS_CX[X.rows[0].reason].es : "", dinero: dev?.n ? dineroCancelacion(dev) : { es: "Tus boletos ya no entran. No tienes que hacer nada.", en: "Your tickets no longer get in. Nothing to do on your end." } } : null,
    movido: m && m.despues && !cancelada ? { antes: `${diaCorto(m.b.dia, true)} · ${hora(m.b.h0)}`, ahora: `${diaCorto(m.a.dia, true)} · ${hora(m.a.h0)}`, puede: o.abierto && !m.choice, eleccion: (m.choice as "keep" | "refund" | null) ?? null, espera: m.espera } : null,
    avisos: A.rows,
  };
}
/* La ficha pública: si la fecha cambió (antes …) y el último aviso del organizador (sale primero en «Antes de ir»). */
export async function cambioFicha(fechaId: string): Promise<{ antes: string | null; aviso: string | null }> {
  if (!ID.test(fechaId)) return { antes: null, aviso: null };
  const [M, A] = await Promise.all([
    db().query<{ b: { dia: string; h0: number } }>(`select before as b from event_changes where event_date_id = $1::bigint and kind in ('moved', 'time_changed') and at > now() - interval '30 days' order by at desc, id desc limit 1`, [fechaId]),
    db().query<{ t: string }>(`select text as t from event_notices where event_date_id = $1::bigint order by at desc limit 1`, [fechaId]),
  ]);
  return { antes: M.rows[0] ? `${diaCorto(M.rows[0].b.dia, true)} · ${hora(M.rows[0].b.h0)}` : null, aviso: A.rows[0]?.t ?? null };
}
/* La ficha de un evento cancelado (ya no sale en Eventos): lo justo para decir que se canceló y qué pasa con el dinero. */
export async function fichaCancelada(slug: string, es: boolean): Promise<{ title: string; org: string; dia: string; h0: number; motivo: string; tix: boolean; img: string | null } | null> {
  const m = /^[a-z0-9-]{1,80}-(\d{1,18})$/.exec(String(slug ?? ""));
  if (!m) return null;
  const r = (await db().query<{ title: Bi; org: string; ldate: string; h0: number; reason: MotivoCx | "admin"; entry: string; img: string | null; slug: string }>(
    `select e.title, b.name as org, d.local_date::text as ldate, (extract(hour from d.starts_at at time zone ci.timezone) * 60 + extract(minute from d.starts_at at time zone ci.timezone))::int as h0,
            x.reason_key as reason, e.entry, e.slug,
            ${FOTO_EVENTO("e")} as img
       from event_cancellations x join events e on e.id = x.event_id join businesses b on b.id = e.business_id
       join event_dates d on d.id = coalesce(x.event_date_id, (select min(y.id) from event_dates y where y.event_id = e.id and y.status = 'cancelled')) join cities ci on ci.id = d.city_id
      where e.id = $1::bigint and e.approved_at is not null and e.hidden_at is null and (e.status = 'cancelled' or not exists (select 1 from event_dates z where z.event_id = e.id and z.listable))
      order by x.created_at desc limit 1`, [m[1]])).rows[0];
  if (!r || r.slug !== slug) return null;
  return { title: bi(r.title, es), org: r.org, dia: r.ldate, h0: r.h0, motivo: bi(MOTIVOS_CX[r.reason], es), tix: r.entry === "tickets", img: r.img };
}
