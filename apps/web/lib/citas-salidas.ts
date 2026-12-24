import "server-only";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { cerrarCita, cobrarAntesDeCerrar, depositoPendiente } from "./cita-cierre";
import type { Q } from "./citas";
import { devolverAlCancelar } from "./cobros";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import { rebajaAlEquipo } from "./ayuda-acuerdo";
import { dineroAlCancelar, dineroAlNegocio, type DevCancelar } from "./devolucion-cancelar";
import { dicho, dineroCliente, dineroNegocio, llaveSalida, saldar, seDebe } from "./devolucion-sola";
import { cobrarLiquidacion, planLiquidar } from "./estimados";
import type { Limite } from "./plazo-txt";
import type { Pregunta } from "./silencio-texto";
import { PEDIR_AYUDA_SQL } from "./ayuda-etapa";
export { pedirAyuda, type PedirAyuda } from "./ayuda-etapa"; // la Ayuda con la cita abierta: citaVista la lee junto con lo demás de este archivo
export { PEDIR_AYUDA_SQL };

/* 22 dic (Citas · salidas; reglas 7, 11, 13 y 14 de docs/diseno/plan/citas-dinero-salidas.md) · Las salidas de una cita confirmada que no son «se dio»:
   - moverHora: la ÚNICA que cambia el día y la hora de una cita. Con la hora se mueve su franja y se olvidan los recordatorios, el «voy tarde» y el aviso de espera de la hora de
     antes. Quien llama ya tiene el candado del negocio y revisó a la persona y la hora. Guardián moverHoraUnaPuerta.
   - cambiarPersona: la ÚNICA que pasa una cita a otra persona del equipo, sin mover su hora. Quien llama (citas-negocio › pasarCita) ya tiene el candado y la revisó.
   - abrirPropuesta: la ÚNICA que guarda la hora que propone el negocio, en la solicitud nueva («Otra hora») y en la cita confirmada. Una sola cuenta del plazo: las horas de
     Configuración (cita_prop_h), y nunca después de la hora propuesta ni, en la confirmada, de la hora de la cita.
   - propuestaAbierta: el cambio de hora sin responder, de cualquiera de los dos lados. Una cita tiene una sola: quien va a proponer o a mover la hora la mira antes.
   - alCancelar: qué pasa si el cliente cancela AHORA (si puede, por qué cuenta y cuánto vuelve). La misma cuenta la usan la acción (citas-flujo › citaCliente) y la pantalla
     (citas › citaVista): lo que se dice antes de tocar es lo que se hace.
   - barrerSalidas: el aviso al negocio cuando pasó la franja y no marcó nada, la pregunta a los dos (lib/cita-silencio.ts) y las citas que nadie marcó en `cita_sinmarcar_h` horas.
   Este archivo no importa citas-flujo (él importa este): los avisos llegan como argumento. */
type Bi = { es: string; en: string };

/* ── Cuándo termina ── (con «o» = operations y «c» = cities). La franja (details.win, en minutos del día) si la hay; a domicilio sin franja guardada, las 2 horas que se le
   dicen al cliente; en lo demás, lo que dura. Una franja que no pasa de su inicio no vale. */
const INICIO_M = `(extract(hour from o.scheduled_at at time zone c.timezone) * 60 + extract(minute from o.scheduled_at at time zone c.timezone))::int`;
export const FIN_SQL = `(o.scheduled_at + make_interval(mins => case
    when jsonb_typeof(o.details->'win') = 'number' and (o.details->>'win')::numeric > ${INICIO_M} then (o.details->>'win')::numeric::int - ${INICIO_M}
    when o.details->>'rubro' = 'auto' and o.details->>'dom' = 'true' then 120
    else coalesce(o.duration_min, 30) end))`;
/* Lo que alCancelar necesita del reloj, para el select de una cita: minutos desde que terminó, cuántos se esperan y a qué hora se puede marcar «No llegó». */
export const SALIDA_SQL = `${cfgSql("cita_sinmarcar_h")} as sola_h, floor(extract(epoch from now() - ${FIN_SQL}) / 60)::int as fin, ${cfgSql("cita_nollego_min")} as nl_min,
       to_char((${FIN_SQL} + make_interval(mins => ${cfgSql("cita_nollego_min")})) at time zone c.timezone, 'FMHH12:MI AM') as nl_h`;
/* El negocio marca «Llegué» desde estos minutos antes de la hora; y se le avisa que lo esperan a estos minutos de terminar la franja. */
export const LLEGUE_ANTES_MIN = 60;
const ESPERA_MIN = 15;

/* La cita va a donde está el cliente: Hogar siempre, y Auto cuando se pidió a domicilio (details.dom). La de taller de Auto no. */
export const aDom = (det: Record<string, unknown> | null | undefined) => det?.rubro === "hogar" || (det?.rubro === "auto" && det?.dom === true);
export const DOM_SQL = `(o.details->>'rubro' = 'hogar' or (o.details->>'rubro' = 'auto' and o.details->>'dom' = 'true'))`;

/* ── Mover la hora ── */
/* La visita a la casa guarda el fin de su franja de 2 h (details.win): al mover la hora se mueve con ella ($3 = los minutos de la hora nueva). */
const WIN_CON = `case when details ? 'win' then details || jsonb_build_object('win', $3::int + 120) else details end`;
export type Mover = {
  id: string; ymd: string; m: number; tz: string;
  exp?: number | null;     // una solicitud sin responder: su plazo empieza otra vez (horas), nunca después de la hora nueva
  confirma?: boolean;      // con la hora nueva la cita queda confirmada (el cliente aceptó la que propuso el negocio)
  por: { evento: string; actor: "user" | "member" | "system" | "compa"; id: string | null; nota?: Bi };
};
/* false: la cita ya cambió o ya empezó, y no se tocó nada. */
export async function moverHora(c: Q, x: Mover): Promise<boolean> {
  const at = `(($2::date + make_interval(mins => $3::int)) at time zone $4)`;
  const r = await c.query<{ id: string }>(
    `update operations set scheduled_at = ${at}, late_notice_at = null, details = (${WIN_CON}) - 'rec24' - 'rec2' - 'late' - 'espera' - 'sm', updated_at = now(),
            respond_by = case when status = 'pending' and $5::int is not null then least(now() + make_interval(hours => $5::int), ${at}) else respond_by end,
            confirmed_at = case when $6::boolean then now() else confirmed_at end, status = case when $6::boolean then 'confirmed' else status end
      where id = $1::bigint and kind = 'appointment' and status in ('pending', 'change_proposed', 'confirmed') and coalesce(status_detail, '') = '' returning id::text`,
    [x.id, x.ymd, x.m, x.tz, x.exp ?? null, x.confirma === true]);
  if (!r.rows[0]) return false;
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [x.id, x.por.evento, x.por.actor, x.por.id, x.por.nota ? JSON.stringify(x.por.nota) : null]);
  return true;
}

/* false: la cita ya cambió, ya empezó o ya era de esa persona. La hora, la franja y los recordatorios siguen igual. */
export async function cambiarPersona(c: Q, x: { id: string; a: string; por: Mover["por"] }): Promise<boolean> {
  const r = await c.query(`update operations set member_id = $2::uuid, updated_at = now()
      where id = $1::bigint and kind = 'appointment' and status = 'confirmed' and coalesce(status_detail, '') = '' and member_id is distinct from $2::uuid`, [x.id, x.a]);
  if (!r.rowCount) return false;
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [x.id, x.por.evento, x.por.actor, x.por.id, x.por.nota ? JSON.stringify(x.por.nota) : null]);
  return true;
}

/* El cambio de hora abierto de una cita confirmada (con la cita bloqueada por quien llama) y lo que se le dice al cliente que quiere pedir otro. */
export async function propuestaAbierta(c: Q, opId: string): Promise<"business" | "customer" | null> {
  return (await c.query<{ side: "business" | "customer" }>(`select side from change_proposals where operation_id = $1::bigint and kind = 'time' and status = 'open' order by change_proposals.id desc limit 1`, [opId])).rows[0]?.side ?? null;
}
/* La hora límite de una respuesta, para decirla con su día (lib/plazo-txt.ts). `col` y `tz` son columnas o parámetros de quien escribe la consulta, nunca texto de afuera. */
export const LIMITE_SQL = (col: string, tz: string) =>
  `json_build_object('h', to_char(${col} at time zone ${tz}, 'FMHH12:MI AM'), 'dias', (${col} at time zone ${tz})::date - (now() at time zone ${tz})::date, 'ymd', (${col} at time zone ${tz})::date::text)`;
/* Quien llama ya tiene el candado del negocio, bloqueó la cita, vio que no hay otra propuesta abierta y que la hora está libre. El plazo se copia aquí: cambiar la Configuración no lo toca. */
export async function abrirPropuesta(c: Q, x: { id: string; ymd: string; m: number; member: string | null; tz: string; actorId: string }): Promise<Limite> {
  return (await c.query<{ hasta: Limite }>(
    `insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by)
     select o.id, 'time', $2::jsonb, $3, 'business', least(now() + make_interval(hours => ${cfgSql("cita_prop_h")}), ($4::date + make_interval(mins => $5::int)) at time zone $6, case when o.status = 'confirmed' then o.scheduled_at end)
       from operations o where o.id = $1::bigint returning ${LIMITE_SQL("respond_by", "$6")} as hasta`,
    [x.id, JSON.stringify({ ymd: x.ymd, m: x.m, member: x.member }), x.actorId, x.ymd, x.m, x.tz])).rows[0]!.hasta;
}
export const YA_HAY_PROPUESTA: Record<"business" | "customer", Bi> = {
  customer: { es: "Ya pediste un cambio: espera la respuesta.", en: "You already asked for a change: wait for the reply." },
  business: { es: "El negocio te propuso otra hora: contesta esa primero.", en: "The business proposed another time: answer that one first." },
};

/* ── Si el cliente cancela ahora ── */
/* KC (24 dic) · Ya pasó, y el cliente dijo que sí se hizo o el negocio que no: cancelarla ya no es una salida. El primero tiene su Ayuda cuando quede hecha; la segunda la decide el equipo. */
export const yaDijeron = (det: Record<string, unknown> | null | undefined): "si" | "no" | null => { const s = det?.sm as { si?: string; no?: string } | undefined; return s?.no ? "no" : s?.si ? "si" : null; };
export type Salida = {
  puede: boolean;
  // solicitud: nadie la confirmó · a_tiempo · tarde: dentro del plazo del negocio · camino: el negocio ya va para allá · no_llego: pasó la franja y nadie llegó.
  razon: "solicitud" | "a_tiempo" | "tarde" | "camino" | "no_llego";
  vuelve: number;   // de lo cobrado, lo que se devuelve
  queda: number;    // de lo cobrado, lo que se queda el negocio
  retenido: number; // lo retenido sin cobrar, que se suelta
};
type ParaSalir = { status: string; detail: string | null; det: Record<string, unknown>; mins_to: number; cxh: number; fin: number; nl_min: number; dep: number; pay: string | null; amount: number | null; refunded: number | null };
export function alCancelar(o: ParaSalir): Salida {
  const conf = o.status === "confirmed", d = o.detail ?? "", road = conf && d === "road";
  const razon = !conf ? "solicitud" : aDom(o.det) && (!d || road) && o.fin >= o.nl_min ? "no_llego" : road ? "camino" : o.mins_to >= o.cxh * 60 ? "a_tiempo" : "tarde";
  const cobrado = o.pay === "captured" || o.pay === "partially_refunded" ? Math.max(0, (o.amount ?? o.dep) - (o.refunded ?? 0)) : 0;
  const pierde = (razon === "tarde" || razon === "camino") && o.dep > 0 && cobrado > 0;
  return { puede: ["pending", "change_proposed", "confirmed"].includes(o.status) && (!d || d === "seg" || road) && !yaDijeron(o.det), razon, vuelve: pierde ? 0 : cobrado, queda: pierde ? cobrado : 0, retenido: o.pay === "held" ? o.amount ?? o.dep : 0 };
}
/* «No llegó» del cliente, para la pantalla: null si no aplica (no es a domicilio, no está confirmada o ya llegaron). */
export const noLlegoVista = (o: ParaSalir & { nl_h: string }): { puede: boolean; desde: string } | null =>
  (aDom(o.det) && o.status === "confirmed" && ["", "road"].includes(o.detail ?? "") && !yaDijeron(o.det) ? { puede: o.fin >= o.nl_min, desde: o.nl_h } : null);

/* Todo lo pagado vuelve. Lo retenido se suelta; si al soltarlo resulta que ya estaba cobrado, se devuelve, con la misma llave (una sola devolución). */
type Deposito = { id: string; pay: string | null; pid: string | null; amount: number | null; refunded: number | null };
type ParaDevolver = { actorId: string | null; motivo: string; idem: string; por: "business" | "policy" };
export async function devolverTodo(o: Deposito, x: ParaDevolver): Promise<DevCancelar> {
  const d = await devolverAlCancelar(o, x);
  return d.e === "cobrada" ? devolverLoCobrado(o.id, x) : d;
}
export async function devolverLoCobrado(id: string, x: ParaDevolver): Promise<DevCancelar> {
  const p = (await qAcceso<Deposito>({ sistema: "cobros" },
    `select operation_id::text as id, status as pay, id::text as pid, amount_cents as amount, refunded_cents as refunded from payments where operation_id = $1::bigint and kind = 'deposit' order by payments.id desc limit 1`, [id])).rows[0];
  return p ? devolverAlCancelar(p, x) : { e: "nada", monto: 0 };
}

/* ── El barrido ── */
export type Avisos = {
  cliente: (numero: string, tpl: string, extra?: Record<string, string | Bi>, o?: { unaVez?: string }) => Promise<void>;
  negocio: (numero: string, tpl: string, extra?: Record<string, string | number | Bi>, o?: { unaVez?: string }) => Promise<void>;
};
const HORA = 3600_000;
let ultimaHora = 0; // la pasada por hora de lo que nadie marcó
/* `numero`: solo esa cita (al abrirla o al tocarla). Sin él, todas: el aviso de espera en cada vuelta y lo sin marcar una vez por hora. */
export async function barrerSalidas(a: Avisos, numero: string | null = null): Promise<void> {
  await avisarEspera(a, numero);
  const S = await import("./cita-silencio"); // por import(): él lee las piezas de este archivo al cargarse
  await S.preguntar(a, numero);
  if (!numero && Date.now() - ultimaHora < HORA) return;
  await repararCanceladas(a, numero); // primero el dinero que ya se debe
  await cerrarSinMarcar(a, numero);
  await cerrarListas(a, numero);
  await preguntarSiTermino(a, numero);
  await S.pasarAlEquipo(a, numero);
  if (!numero) ultimaHora = Date.now(); // si algo falló arriba, la vuelta siguiente lo intenta otra vez
}

/* Pasó la franja y el negocio no marcó nada: se le dice una vez que lo esperan. */
async function avisarEspera(a: Avisos, numero: string | null) {
  const L = (await db().query<{ number: string }>(
    `update operations o set details = o.details || jsonb_build_object('espera', now()), updated_at = now() from cities c
      where c.id = o.city_id and o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.status_detail, '') = '' and not (o.details ? 'espera') and ${DOM_SQL} and ($1::text is null or o.number = $1)
        and o.scheduled_at > now() - interval '3 days' and o.scheduled_at < now() and ${FIN_SQL} <= now() - make_interval(mins => ${ESPERA_MIN}) and ${FIN_SQL} > now() - interval '24 hours'
      returning o.number`, [numero])).rows;
  for (const x of L) await a.negocio(x.number, "biz_cita_espera");
}

/* Nadie marcó cómo terminó, `cita_sinmarcar_h` horas después (decisión KC, 24 dic; nada nuevo se cobra):
   - Sin marcar o «en camino», preguntadas dos veces (lib/cita-silencio.ts) y pasado el plazo que se les dijo (details.sm.hasta). Callan los dos → vencida «sin marcar» y el depósito vuelve al
     cliente, una vez (visita_sinmarcar_vuelve). El cliente dijo que sí y el negocio calla → hecha, con lo ya acordado. Trabajo aprobado, una Ayuda o una disputa abiertas → decide el equipo.
   - «En atención» (Belleza, Doctores) → se cierra con el total que tiene, sin decir cómo pagó, como siempre.
   El carro en el taller y la visita empezada no se cierran. Tampoco la que tiene su «No me atendieron» sin resolver (lo cierra lib/citas-no-atendida.ts), ni la que tiene una devolución en
   camino. Con el «No me atendieron» ya contestado o resuelto se cierra sin devolver: ahí nadie calló, y lo que se decidió no se deshace. */
const RECLAMO_ABIERTO = `exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio'
          and (h.status in ('open', 'escalated') or (h.status = 'answered' and h.reply_at > now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")}))))`;
const RECLAMO_CONTESTADO = `exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio' and h.status in ('answered', 'resolved'))`;
/* Con esto nunca se devuelve sola. Una Ayuda cuenta en cualquier estado, también contestada o cerrada: de esa visita ya se habló, y nadie deshace solo lo que se dijo o se decidió ahí. La rebaja ya
   acordada sigue su camino (ayuda-acuerdo › rebajaAlEquipo) y «No me atendieron», el suyo (RECLAMO_*). */
export const DECIDE_EQUIPO = `(exists (select 1 from estimate_lines l where l.operation_id = o.id and l.decision = 'ok')
          or exists (select 1 from payments p where p.operation_id = o.id and p.kind in ('estimate', 'extra') and p.status in ('held', 'captured', 'partially_refunded'))
          or exists (select 1 from help_requests h where h.operation_id = o.id and h.reason <> 'noatendio' and h.agreed_state is distinct from 'agreed')
          or exists (select 1 from disputes d where d.operation_id = o.id and d.status in ('needs_response', 'under_review')))`;
/* Lo que se DICE en la pregunta: si nadie contesta, la revisa el equipo. Es lo de arriba, lo que ya tiene el equipo, y la rebaja acordada si el cliente no dijo que sí (si lo dijo, se cierra con ella). */
export const REVISA_EQUIPO = `(${DECIDE_EQUIPO} or o.details #>> '{sm,eq}' is not null
          or (o.details #>> '{sm,si}' is null and exists (select 1 from help_requests h where h.operation_id = o.id and h.agreed_state = 'agreed')))`;
/* El equipo la tiene: desde cuándo (eq) y en qué paso estaba (ep). Si después alguien la movió de paso, ya contestó: deja de tenerla. El carro que está en el taller nunca entra. */
export const EQ_NUEVO = `jsonb_build_object('eq', now(), 'ep', coalesce(o.status_detail, ''))`;
export const LA_TIENE_EL_EQUIPO = `(o.details #>> '{sm,eq}' is not null and case when coalesce(o.status_detail, '') in ('', 'road') then coalesce(o.details #>> '{sm,ep}', '') in ('', 'road')
          else ${DOM_SQL} and o.status_detail in ('in', 'est', 'work', 'xtra') and o.status_detail = o.details #>> '{sm,ep}' end)`;
/* El equipo ya dio por resuelta su alerta (después de tenerla): la cita se cierra sin mover dinero. */
const EQUIPO_RESOLVIO = `exists (select 1 from money_alerts m where m.kind = 'visit_stuck' and m.subject_id = 'cita:' || o.id
          and (select n.action in ('resuelta', 'resuelta_a_mano') and n.at >= (o.details #>> '{sm,eq}')::timestamptz from money_alert_notes n where n.alert_id = m.id order by n.at desc, n.id desc limit 1))`;
/* Se pregunta (y se puede contestar) desde estos minutos después de terminar su hora. */
export const PREGUNTA_MIN = 30;
/* Lo que se le dice a una cita al preguntar, y se cumple: hasta cuándo (nunca antes del mediodía siguiente, para que el segundo aviso salga de día) y si el depósito vuelve. */
const SM_HASTA = `greatest(${FIN_SQL} + make_interval(hours => ${cfgSql("cita_sinmarcar_h")}), ((now() at time zone c.timezone)::date + 1 + time '12:00') at time zone c.timezone)`;
export const SM_NUEVO = `jsonb_build_object('hasta', ${SM_HASTA}, 'v', ${cfgSql("visita_sinmarcar_vuelve")})`;
/* La pregunta, para Tu cita y para el panel (con o = operations y c = cities, dentro del select de la cita). Va con «${REVISA_EQUIPO} as sm_dec», que lee cobros: en una consulta que declara quién pide. */
export const PREGUNTA_SQL = `(o.status = 'confirmed' and coalesce(o.status_detail, '') in ('', 'road') and ${FIN_SQL} <= now() - interval '${PREGUNTA_MIN} minutes' and not ${RECLAMO_ABIERTO} and not ${RECLAMO_CONTESTADO}) as sm_ab,
       ${LIMITE_SQL(`coalesce((o.details #>> '{sm,hasta}')::timestamptz, ${SM_HASTA})`, "c.timezone")} as sm_hasta, coalesce((o.details #>> '{sm,v}')::int, ${cfgSql("visita_sinmarcar_vuelve")}) as sm_v, o.details #>> '{sm,si}' is not null as sm_si, o.details #>> '{sm,no}' is not null as sm_no,
       (o.status = 'confirmed' and ${LA_TIENE_EL_EQUIPO}) as sm_eq, (o.status = 'expired' and o.status_detail = 'sinmarcar' and (o.details #>> '{sm,eq}' is not null or ${RECLAMO_CONTESTADO})) as sm_hab, ${FIN_SQL} > now() - make_interval(mins => ${cfgSql("cita_nollego_min")}) as sm_na,
       (o.status = 'expired' and exists (select 1 from refund_dues rd where rd.operation_id = o.id)) as sm_dev`;
export type FilaPregunta = { sm_ab: boolean; sm_hasta: Limite; sm_v: number; sm_si: boolean; sm_no: boolean; sm_hab: boolean; sm_eq: boolean; sm_dec: boolean; sm_na: boolean; sm_dev: boolean };
export const preguntaVista = (r: FilaPregunta): Pregunta | null => (r.sm_ab || r.sm_eq ? { abierta: r.sm_ab, si: r.sm_si, no: r.sm_no, equipo: r.sm_eq, decide: r.sm_dec, nadie: r.sm_na, hasta: r.sm_hasta, vuelve: r.sm_v === 1 } : null);
/* El cliente dice que sí se hizo. Quien llama ya tiene el candado y revisó la cita. null: ya lo había dicho. Devuelve lo que se le dice al negocio. */
export async function clienteDiceQueSi(c: Q, opId: string): Promise<Pick<Pregunta, "si" | "decide" | "hasta" | "vuelve"> | null> {
  const r = (await c.query<{ hasta: Limite; v: number; decide: boolean }>(
    `update operations o set details = jsonb_set(o.details, '{sm}', ${SM_NUEVO} || coalesce(o.details->'sm', '{}'::jsonb) || jsonb_build_object('si', now())), updated_at = now() from cities c
      where c.id = o.city_id and o.id = $1::bigint and o.details #>> '{sm,si}' is null returning ${LIMITE_SQL("(o.details #>> '{sm,hasta}')::timestamptz", "c.timezone")} as hasta, (o.details #>> '{sm,v}')::int as v, ${REVISA_EQUIPO} as decide`, [opId])).rows[0];
  return r ? { si: true, decide: r.decide, hasta: r.hasta, vuelve: r.v === 1 } : null;
}
/* El negocio dice que no se hizo y no le queda otro paso que marcar (el taller, a domicilio pasada su hora, o el cliente ya dijo que sí): la tiene el equipo desde ese momento, y no se devuelve ni
   se cierra sola. Quien llama ya tiene el candado y revisó la cita. false: ya lo había dicho. */
export async function negocioDiceQueNo(c: Q, opId: string): Promise<boolean> {
  return !!(await c.query(
    `update operations o set details = jsonb_set(o.details, '{sm}', ${SM_NUEVO} || coalesce(o.details->'sm', '{}'::jsonb) || case when ${LA_TIENE_EL_EQUIPO} then '{}'::jsonb else ${EQ_NUEVO} end || jsonb_build_object('no', now())), updated_at = now()
       from cities c where c.id = o.city_id and o.id = $1::bigint and o.details #>> '{sm,no}' is null`, [opId])).rowCount;
}

const VENCIO_SIN_MARCAR = `(o.scheduled_at < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")}) and ${FIN_SQL} < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")}))`;
const SIN_MARCAR = `o.kind = 'appointment' and o.status = 'confirmed' and o.scheduled_at < now()
        and ((o.status_detail = 'live' and coalesce(o.details->>'rubro', '') in ('', 'salud') and ${VENCIO_SIN_MARCAR} and not exists (select 1 from payments p where p.operation_id = o.id and p.kind in ('estimate', 'extra') and p.status = 'held'))
          or (${LA_TIENE_EL_EQUIPO} and ${EQUIPO_RESOLVIO})
          or (coalesce(o.status_detail, '') in ('', 'road') and o.details #>> '{sm,eq}' is null
            and ((o.details #>> '{sm,p2}' is not null and (o.details #>> '{sm,hasta}')::timestamptz <= now()) or (${RECLAMO_CONTESTADO} and ${VENCIO_SIN_MARCAR}))))
        and not ${RECLAMO_ABIERTO} and not exists (select 1 from payments p join refunds r on r.payment_id = p.id where p.operation_id = o.id and r.status = 'pending')`;
async function cerrarSinMarcar(a: Avisos, numero: string | null) {
  const vistas: string[] = [];
  for (let k = 0; k < 20; k++) {
    const L = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ id: string; number: string; biz: string; cobra: boolean }>(
      `select o.id::text, o.number, o.business_id as biz, coalesce(o.status_detail = 'live', false) or (o.details #>> '{sm,si}' is not null and o.details #>> '{sm,eq}' is null and not ${RECLAMO_CONTESTADO} and not ${DECIDE_EQUIPO}) as cobra from operations o join cities c on c.id = o.city_id
        where ${SIN_MARCAR} and ($1::text is null or o.number = $1) and ($1::text is not null or o.scheduled_at > now() - interval '60 days') and not (o.id = any($2::bigint[]))
        order by o.scheduled_at limit 50`, [numero, vistas]))).rows;
    for (const x of L) {
      vistas.push(x.id);
      await sinMarcar(a, x).catch((e) => console.error(`[sin marcar] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
    }
    if (L.length < 50) return;
  }
}
/* El aviso ya dice «No se cobró nada nuevo»: lo que sigue no lo repite. */
const sinRepetir = (s: string) => { const r = s.replace(/^(No se cobró nada|Nothing was charged): /, ""); return r.charAt(0).toUpperCase() + r.slice(1); };
async function sinMarcar(a: Avisos, x: { id: string; number: string; biz: string; cobra: boolean }) {
  if (x.cobra) await cobrarAntesDeCerrar(x.id); // la que va a quedar hecha: su depósito se cuenta antes de cerrar
  let rebaja = false, hablada = false; // había una rebaja acordada en la Ayuda: la revisa el equipo · se cierra después de hablarse en la Ayuda o con el equipo
  const que = await tx(async (c): Promise<"cerrada" | "hecha" | "equipo" | "vencida" | null> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
    await ponerAcceso(c, { sistema: "barrido-citas" });
    const o = (await c.query<{ live: boolean; si: boolean; v: number; visto: boolean; dijo: boolean; decide: boolean; hay: boolean; held: boolean }>(
      `select o.status_detail is not distinct from 'live' as live, o.details #>> '{sm,si}' is not null as si, coalesce((o.details #>> '{sm,v}')::int, 0) as v, o.details #>> '{sm,eq}' is not null as visto, ${RECLAMO_CONTESTADO} as dijo, ${DECIDE_EQUIPO} as decide,
              exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status in ('held', 'captured', 'partially_refunded')) as hay, exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status = 'held') as held
         from operations o join cities c on c.id = o.city_id where o.id = $1::bigint and ${SIN_MARCAR} for update of o`, [x.id])).rows[0];
    if (!o) return null;
    const ev = (kind: string, es: string, en: string) => c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, $2, 'system', $3::jsonb)`, [x.id, kind, JSON.stringify({ es, en })]);
    if (o.live) {
      if ((await depositoPendiente(c, x.id)) || !(await cerrarCita(c, x.id))) return null;
      await ev("done", "Se cerró sola: nadie la marcó como terminada", "Closed automatically: nobody marked it as done");
      await planLiquidar(c, x.id, "system", null); // el mismo camino que los demás cierres: la rebaja acordada en la Ayuda se aplica aquí
      return "cerrada";
    }
    // Trabajo aprobado, una Ayuda o una disputa abiertas: no se devuelve ni se cierra sola. Sigue confirmada, y cualquiera de los dos la puede marcar todavía.
    if (o.decide && !o.visto) {
      await c.query(`update operations o set details = jsonb_set(o.details, '{sm}', coalesce(o.details->'sm', '{}'::jsonb) || ${EQ_NUEVO}), updated_at = now() where o.id = $1::bigint`, [x.id]);
      await ev("team_review", "Nadie dijo cómo terminó: la revisa el equipo de To'Latino", "Nobody said how it ended: the To'Latino team reviews it");
      return "equipo";
    }
    if (o.si && !o.visto && !o.dijo) { // solo contestó el cliente: hecha, con lo ya acordado (también la rebaja de la Ayuda, que se aplica al liquidar)
      if ((await depositoPendiente(c, x.id)) || !(await cerrarCita(c, x.id))) return null;
      await ev("done", "El cliente dijo que sí se hizo y el negocio no contestó: quedó hecha", "The customer said it happened and the business did not answer: it is done");
      await planLiquidar(c, x.id, "system", null);
      await (await import("./recordatorios-veh")).alEntregar(c, x.id); // Auto: los recordatorios del carro, en la misma transacción
      return "hecha";
    }
    rebaja = await rebajaAlEquipo(c, x.id); // antes de cerrarla: al vencer, la base da por cancelado lo acordado
    const callan = !rebaja && !o.visto && !o.dijo; // nadie dijo nada, y nada que revisar
    hablada = o.visto || o.dijo;
    await c.query(`update operations set status = 'expired', status_detail = 'sinmarcar', updated_at = now() where id = $1::bigint`, [x.id]);
    await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [x.id]);
    if (hablada) await ev("expired", "Se cerró después de lo que se habló, sin cobrar nada nuevo", "Closed after what was discussed, with nothing new charged");
    else await ev("expired", "Nadie dijo cómo terminó: se cerró sin cobrar nada nuevo", "Nobody said how it ended: closed with nothing new charged");
    // Lo que se les dijo al preguntar: el depósito vuelve. El que sigue retenido se suelta siempre: esa cita ya no se va a cobrar (lo retenido de un estimado lo suelta estimados › repararEstimados).
    if ((callan && o.v === 1 && o.hay) || o.held) await seDebe(c, { opId: x.id, idem: llaveSalida(x.number), motivo: { es: "Nadie dijo si la cita se hizo", en: "Nobody said if the booking happened" }, por: "policy", actorId: null, kinds: ["deposit"] });
    // La visita de un plan mensual no lleva depósito: no hay nada que devolver. Aquí, en esta transacción, se conecta su reposición cuando se junte Hogar 2 (planes › reponerVisita).
    return "vencida";
  });
  // Sin retenciones que liquidar (SIN_MARCAR y DECIDE_EQUIPO): no cobra nada nuevo; devuelve lo que toque de la rebaja.
  if (que === "cerrada" || que === "hecha") await cobrarLiquidacion(x.id).catch((e) => console.error(`[sin marcar] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`)); // el barrido lo reintenta; los avisos salen igual
  if (que === "hecha") {
    await a.cliente(x.number, "cita_dijo_si", {}, { unaVez: `cita_dijo_si:${x.id}` });
    await a.negocio(x.number, "biz_cita_dijo_si", {}, { unaVez: `biz_cita_dijo_si:${x.id}` });
  }
  if (que !== "vencida") return; // al equipo la pasa cita-silencio › pasarAlEquipo, en esta misma vuelta
  const L = await saldar(llaveSalida(x.number)), t = L.length ? dineroCliente(L) : null;
  await a.cliente(x.number, hablada ? "cita_hablada" : "cita_sinmarcar", { dev: rebaja ? { es: " La rebaja que acordaron en la Ayuda la revisa el equipo de To'Latino.", en: " The To'Latino team is reviewing the reduction you agreed in Help." } : t ? { es: ` ${sinRepetir(t.es)}`, en: ` ${sinRepetir(t.en)}` } : "" });
  await a.negocio(x.number, hablada ? "biz_cita_hablada" : "biz_cita_sinmarcar", { dinero: L.length ? dineroNegocio(L) : "" });
  await dicho(llaveSalida(x.number));
}

/* 23 dic (Hogar H-1a, P3) · Una visita «Lista» (Hogar, o Auto a domicilio) que nadie cierra en `cita_sinmarcar_h` horas se cierra sola, como si el cliente la confirmara: se cobra solo lo que
   aprobó y vuelve lo que sobró del depósito. Con una Ayuda sin resolver no se cierra: primero se contesta. El carro que espera en el taller no entra: se cierra cuando lo recogen. */
const LISTA = `o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail = 'ready' and ${DOM_SQL} and o.scheduled_at < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")})
        and coalesce((select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'ready'), o.updated_at) < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")})
        and not exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved')`;
async function cerrarListas(a: Avisos, numero: string | null) {
  const vistas: string[] = [];
  for (let k = 0; k < 20; k++) {
    const L = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ id: string; number: string; biz: string; auto: boolean }>(
      `select o.id::text, o.number, o.business_id as biz, o.details->>'rubro' = 'auto' as auto from operations o where ${LISTA} and ($1::text is null or o.number = $1)
          and ($1::text is not null or o.scheduled_at > now() - interval '60 days') and not (o.id = any($2::bigint[])) order by o.scheduled_at limit 50`, [numero, vistas]))).rows;
    for (const x of L) {
      vistas.push(x.id);
      await cerrarLista(a, x).catch((e) => console.error(`[visita lista] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
    }
    if (L.length < 50) return;
  }
}
async function cerrarLista(a: Avisos, x: { id: string; number: string; biz: string; auto: boolean }) {
  await cobrarAntesDeCerrar(x.id);
  const cerro = await tx(async (c): Promise<boolean> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
    await ponerAcceso(c, { sistema: "barrido-citas" });
    if (!(await c.query(`select 1 from operations o where o.id = $1::bigint and ${LISTA} for update of o`, [x.id])).rowCount) return false;
    if ((await depositoPendiente(c, x.id)) || !(await cerrarCita(c, x.id))) return false;
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'done', 'system', $2::jsonb)`, [x.id, JSON.stringify({ es: "Se cerró sola: ya estaba lista y nadie dijo lo contrario", en: "Closed automatically: it was ready and nobody said otherwise" })]);
    await planLiquidar(c, x.id, "system", null);
    await (await import("./recordatorios-veh")).alEntregar(c, x.id); // Auto a domicilio: los recordatorios del carro, en la misma transacción
    return true;
  });
  if (!cerro) return;
  await cobrarLiquidacion(x.id).catch((e) => console.error(`[visita lista] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`)); // el barrido lo reintenta; los avisos salen igual
  await a.cliente(x.number, "cita_cerrada_sola", {}, { unaVez: `cita_cerrada_sola:${x.id}` });
  await a.negocio(x.number, "biz_cita_cerrada_sola", {}, { unaVez: `biz_cita_cerrada_sola:${x.id}` });
}
/* Sigue en la casa o «trabajando» y ya pasaron esas horas: no se cierra sola (nadie dijo que terminó). Se le pregunta al negocio, una vez. */
async function preguntarSiTermino(a: Avisos, numero: string | null) {
  const L = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ id: string; number: string }>(
    `select o.id::text, o.number from operations o where o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail in ('in', 'work') and ${DOM_SQL} and ($1::text is null or o.number = $1)
        and o.scheduled_at < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")}) and o.scheduled_at > now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")} + 72) order by o.scheduled_at limit 500`, [numero]))).rows;
  for (const x of L) await a.negocio(x.number, "biz_cita_trabajo", {}, { unaVez: `biz_cita_trabajo:${x.id}` }).catch((e) => console.error(`[visita abierta] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
}

/* La cita se canceló devolviendo todo («No llegó» del cliente, o la canceló el negocio), se guardó, y el proceso se cortó antes de pedir la devolución: se pide, con la misma llave (nunca
   dos). Una retención sin soltar la suelta su propio barrido (cobros).
   S-82 (24 dic) · También la que canceló el cliente con «no perdió» (perdio en false: a tiempo, sin confirmar, o se le dijo que no costaba): si el depósito quedó cobrado —el proceso se cortó,
   o la pasarela lo había cobrado y el barrido lo supo después (cobros › cobradaConSuRegla)— vuelve solo, con la misma llave cx-. La alerta cobrada: queda como rastro. Guardián citaSinPerderSeDevuelve. */
const SIN_PERDER = "(o.cancelled_by = 'user' and o.cancel_reason in ('a_tiempo', 'solicitud', 'tarde') and o.details->>'perdio' = 'false')";
export const llaveNegocio = (numero: string) => `cbx-${numero}`;
async function repararCanceladas(a: Avisos, numero: string | null) {
  const L = (await qAcceso<Deposito & { number: string; uid: string; biz: boolean; sin: boolean; dicho: boolean }>({ sistema: "cobros" },
    `select o.id::text, o.number, o.user_id::text as uid, o.cancel_reason = 'negocio' as biz, ${SIN_PERDER} as sin,
            exists (select 1 from notifications n where n.tpl = 'biz_cita_cx' and n.ref_kind = 'appointment' and n.ref_id = o.number) as dicho, p.status as pay, p.id::text as pid, p.amount_cents as amount, p.refunded_cents as refunded
       from operations o join payments p on p.operation_id = o.id and p.kind = 'deposit'
      where o.kind = 'appointment' and o.status = 'cancelled' and (o.cancel_reason in ('no_llego', 'negocio') or (${SIN_PERDER} and not exists (select 1 from disputes di where di.operation_id = o.id and di.status <> 'won'))) and o.scheduled_at > now() - interval '10 days' and o.scheduled_at < now() + interval '60 days'
        and o.cancelled_at between now() - interval '10 days' and now() - interval '5 minutes' and ($1::text is null or o.number = $1) and p.status in ('captured', 'partially_refunded') and p.amount_cents > coalesce(p.refunded_cents, 0)
        and not exists (select 1 from refunds r where r.payment_id = p.id and (r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) = case when o.cancel_reason = 'negocio' then 'cbx-' else 'cx-' end || o.number))
      order by o.scheduled_at limit 50`, [numero])).rows;
  for (const x of L) await devolverTodo(x, x.biz ? { actorId: null, motivo: "El negocio canceló la cita", idem: llaveNegocio(x.number), por: "business" } : { actorId: x.uid, motivo: x.sin ? "Cancelación de la cita" : "El negocio no llegó", idem: `cx-${x.number}`, por: "policy" })
    // El aviso iba después del dinero: si el proceso se cortó, tampoco salió. Dos pasadas a la vez, uno solo.
    .then((d) => { const t = dineroAlCancelar(d), unaVez = { unaVez: `cita_reparada:${x.number}` };
      // Al negocio ya se le dijo que se canceló (y que el depósito volvía): no se repite.
      if (x.sin) return x.dicho ? undefined : a.negocio(x.number, "biz_cita_cx", { dinero: dineroAlNegocio(d) }, unaVez);
      return x.biz ? a.cliente(x.number, "cita_biz_cx", { dinero: { es: ` ${t.es}`, en: ` ${t.en}` } }, unaVez) : a.negocio(x.number, "biz_cita_nollego", { dinero: dineroAlNegocio(d) }, unaVez); })
    .catch((e) => console.error(`[devolver] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
}
