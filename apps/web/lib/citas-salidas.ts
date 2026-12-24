import "server-only";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { cerrarCita, cobrarAntesDeCerrar, depositoPendiente } from "./cita-cierre";
import type { Q } from "./citas";
import { devolverAlCancelar, soltarRetencion } from "./cobros";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import { rebajaAlEquipo } from "./ayuda-acuerdo";
import { dineroAlCancelar, dineroAlNegocio, soltadaO, type DevCancelar } from "./devolucion-cancelar";
import { cobrarLiquidacion, planLiquidar } from "./estimados";
import { usd } from "./dinero-comun";
import type { Limite } from "./plazo-txt";
import { CABE_MOVER, LIMITE_SQL } from "./plazo-negocio";
export { LIMITE_SQL }; // vive con el plazo (lib/plazo-negocio.ts)
import { PEDIR_AYUDA_SQL } from "./ayuda-etapa";
export { pedirAyuda, type PedirAyuda } from "./ayuda-etapa"; // la Ayuda con la cita abierta: citaVista la lee junto con lo demás de este archivo
export { PEDIR_AYUDA_SQL };

/* 22 dic (Citas · salidas; reglas 7, 11, 13 y 14 de docs/diseno/plan/citas-dinero-salidas.md) · Las salidas de una cita confirmada que no son «se dio»:
   - moverHora: la ÚNICA que cambia el día y la hora de una cita. Con la hora se mueve su franja y se olvidan los recordatorios, el «voy tarde» y el aviso de espera de la hora de
     antes. Quien llama ya tiene el candado del negocio y revisó a la persona y la hora. Guardián moverHoraUnaPuerta.
   - cambiarPersona: la ÚNICA que pasa una cita a otra persona del equipo, sin mover su hora. Quien llama (citas-negocio › pasarCita) ya tiene el candado y la revisó.
   - abrirPropuesta: la ÚNICA que guarda la hora que propone el negocio, en la solicitud nueva («Otra hora») y en la cita confirmada. Una sola cuenta del plazo: las horas de
     Configuración (cita_prop_h), y nunca después de la hora propuesta ni, en la confirmada, de la hora de la cita; en la solicitud con el depósito retenido, tampoco de lo que vive la
     retención (cita_tope_envio): nunca se acepta con la retención muerta.
   - propuestaAbierta: el cambio de hora sin responder, de cualquiera de los dos lados. Una cita tiene una sola: quien va a proponer o a mover la hora la mira antes.
   - alCancelar: qué pasa si el cliente cancela AHORA (si puede, por qué cuenta y cuánto vuelve). La misma cuenta la usan la acción (citas-flujo › citaCliente) y la pantalla
     (citas › citaVista): lo que se dice antes de tocar es lo que se hace.
   - barrerSalidas: el aviso al negocio cuando pasó la franja y no marcó nada, y las citas que nadie marcó en `cita_sinmarcar_h` horas.
   Este archivo no importa citas-flujo (él importa este): los avisos llegan como argumento. */
type Bi = { es: string; en: string };

/* ── Cuándo termina ── (con «o» = operations y «c» = cities). La franja (details.win, en minutos del día) si la hay; a domicilio sin franja guardada, las 2 horas que se le
   dicen al cliente; en lo demás, lo que dura. Una franja que no pasa de su inicio no vale. */
const INICIO_M = `(extract(hour from o.scheduled_at at time zone c.timezone) * 60 + extract(minute from o.scheduled_at at time zone c.timezone))::int`;
export const FIN_SQL = `(o.scheduled_at + make_interval(mins => case
    when jsonb_typeof(o.details->'win') = 'number' and (o.details->>'win')::numeric > ${INICIO_M} then (o.details->>'win')::numeric::int - ${INICIO_M}
    when o.details->>'rubro' = 'auto' and o.details->>'dom' = 'true' then 120
    else coalesce(o.duration_min, 30) end))`;
/* Regla 4c · El negocio la confirmó cuando ya corría el plazo de cancelar con costo, y la persona eligió esa hora ANTES de que empezara: no tuvo cuándo cancelar gratis. «Eligió» = la última
   vez que la puso ella (la envió, la movió, pidió el cambio que le aceptaron o aceptó la que le propusieron): quien la elige ya dentro de ese plazo sabe la regla. */
const LIBRE_HASTA = `(o.scheduled_at - make_interval(hours => coalesce(bp.cancel_free_h, 2)))`;
const CONFIRMO_TARDE = `(o.status = 'confirmed' and coalesce(o.confirmed_at > ${LIBRE_HASTA}, false) and ${LIBRE_HASTA} > greatest(o.sent_at,
         (select max(e.at) from operation_events e where e.operation_id = o.id and e.kind in ('changed', 'alt_accepted')),
         (select max(cp.created_at) from change_proposals cp where cp.operation_id = o.id and cp.kind = 'time' and cp.side = 'customer' and cp.status = 'accepted')))`;
/* Lo que alCancelar necesita del reloj, para el select de una cita: minutos desde que terminó, cuántos se esperan, a qué hora se puede marcar «No llegó» y si la confirmaron tarde (con «bp» =
   booking_policies). */
export const SALIDA_SQL = `${CONFIRMO_TARDE} as conf_tarde, ${cfgSql("cita_sinmarcar_h")} as sola_h, floor(extract(epoch from now() - ${FIN_SQL}) / 60)::int as fin, ${cfgSql("cita_nollego_min")} as nl_min,
       to_char((${FIN_SQL} + make_interval(mins => ${cfgSql("cita_nollego_min")})) at time zone c.timezone, 'FMHH12:MI AM') as nl_h`;
/* El negocio marca «Llegué» desde estos minutos antes de la hora; y se le avisa que lo esperan a estos minutos de terminar la franja. */
export const LLEGUE_ANTES_MIN = 60;
const ESPERA_MIN = 15;

/* La cita va a donde está el cliente: Hogar siempre, y Auto cuando se pidió a domicilio (details.dom). La de taller de Auto no. */
export const aDom = (det: Record<string, unknown> | null | undefined) => det?.rubro === "hogar" || (det?.rubro === "auto" && det?.dom === true);
const DOM_SQL = `(o.details->>'rubro' = 'hogar' or (o.details->>'rubro' = 'auto' and o.details->>'dom' = 'true'))`;

/* ── Mover la hora ── */
/* La visita a la casa guarda el fin de su franja de 2 h (details.win): al mover la hora se mueve con ella ($3 = los minutos de la hora nueva). */
const WIN_CON = `case when details ? 'win' then details || jsonb_build_object('win', $3::int + 120) else details end`;
export type Mover = {
  id: string; ymd: string; m: number; tz: string;
  confirma?: boolean;      // con la hora nueva la cita queda confirmada (el cliente aceptó la que propuso el negocio)
  por: { evento: string; actor: "user" | "member" | "system" | "compa"; id: string | null; nota?: Bi };
};
/* false: la cita ya cambió o ya empezó, y no se tocó nada. Una solicitud sin contestar empieza otra vez su plazo (plazo_cita: con el local abierto y con el tope desde que se ENVIÓ); la que
   ya venció no revive, y la que ya casi llega a ese tope no se mueve (quien llama lo dice antes: plazo-negocio › noCabeMover). El tiempo de respuesta
   (answer_from) no empieza otra vez si ya corría y el local está abierto: pasa a la apertura solo si ahora está cerrado, o si todavía no empezaba. */
export async function moverHora(c: Q, x: Mover): Promise<boolean> {
  if (!(await conQuienSePropuso(c, x))) return false;
  const at = `(($2::date + make_interval(mins => $3::int)) at time zone $4)`;
  const r = await c.query<{ id: string }>(
    `with z as materialized (select z.vence, z.abre, z.horas from operations q cross join lateral plazo_cita(q.business_id, ${at}, q.sent_at) z where q.id = $1::bigint and q.status = 'pending')
     update operations set scheduled_at = ${at}, late_notice_at = null, details = (${WIN_CON}) - 'rec24' - 'rec2' - 'late' - 'espera' - 'plazoAntes', updated_at = now(),
            respond_by = case when status = 'pending' then (select vence from z) else respond_by end, answer_h = case when status = 'pending' then (select horas from z) else answer_h end,
            answer_from = case when status = 'pending' and ((select abre from z) > now() or answer_from > now()) then (select abre from z) else answer_from end,
            confirmed_at = case when $5::boolean then now() else confirmed_at end, status = case when $5::boolean then 'confirmed' else status end
      where id = $1::bigint and (status <> 'pending' or (coalesce(respond_by > now(), true) and ${CABE_MOVER})) and kind = 'appointment' and status in ('pending', 'change_proposed', 'confirmed') and coalesce(status_detail, '') = '' returning id::text`,
    [x.id, x.ymd, x.m, x.tz, x.confirma === true]);
  if (!r.rows[0]) return false;
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [x.id, x.por.evento, x.por.actor, x.por.id, x.por.nota ? JSON.stringify(x.por.nota) : null]);
  return true;
}

/* 24 dic (Belleza, pieza A) · La hora que propuso el negocio puede ser con otra persona (change_proposals.proposed.member). Al aceptarla, la cita pasa a esa persona, si sigue en el equipo, recibe
   citas y esa hora la tiene libre; si no, no se mueve nada. Con la misma persona, o cuando la hora no viene de una propuesta del negocio, no hace nada. */
async function conQuienSePropuso(c: Q, x: Mover): Promise<boolean> {
  const p = (await c.query<{ a: string | null; puede: boolean }>(
    `select q.a::text, coalesce(exists (select 1 from business_members m where m.id = q.a and m.business_id = o.business_id and m.status = 'active' and m.takes_bookings and m.leaving is null)
            and not exists (select 1 from operations z where z.member_id = q.a and z.id <> o.id and z.kind = 'appointment' and z.status in ('pending', 'confirmed') and coalesce(z.status_detail, '') not in ('done', 'noshow')
                              and z.scheduled_at < q.en + make_interval(mins => coalesce(o.duration_min, 30) + o.buffer_min) and z.scheduled_at + make_interval(mins => coalesce(z.duration_min, 30) + z.buffer_min) > q.en), false) as puede
       from operations o
       cross join lateral (select p.side, p.proposed, p.status, p.answered_at from change_proposals p where p.operation_id = o.id and p.kind = 'time' order by p.id desc limit 1) p
       cross join lateral (select nullif(p.proposed->>'member', '')::uuid as a, (($2::date + make_interval(mins => $3::int)) at time zone $4) as en) q
      where o.id = $1::bigint and p.side = 'business' and (p.status = 'open' or (p.status = 'accepted' and p.answered_at = now()))
        and (p.proposed->>'ymd')::date = $2::date and (p.proposed->>'m')::int = $3::int and q.a is distinct from o.member_id`, [x.id, x.ymd, x.m, x.tz])).rows[0];
  if (!p?.a) return true;
  return p.puede && cambiarPersona(c, { id: x.id, a: p.a, por: { evento: "reassigned", actor: "system", id: null, nota: { es: "Cambió quien atiende, con la hora aceptada", en: "Who attends changed, with the accepted time" } }, conHora: true });
}

/* false: la cita ya cambió, ya empezó o ya era de esa persona. La hora, la franja y los recordatorios siguen igual. El cliente no la eligió: puede cancelar gratis hasta que empiece (details.pasada,
   alCancelar), salvo que venga con una hora que él mismo aceptó o que se le propone (`conHora`). */
export async function cambiarPersona(c: Q, x: { id: string; a: string; por: Mover["por"]; conHora?: boolean }): Promise<boolean> {
  const r = await c.query(`update operations set member_id = $2::uuid, details = case when $3::boolean then details - 'pasada' else details || '{"pasada": true}' end, updated_at = now()
      where id = $1::bigint and kind = 'appointment' and status in ('pending', 'change_proposed', 'confirmed') and coalesce(status_detail, '') = '' and member_id is distinct from $2::uuid`, [x.id, x.a, x.conHora === true]);
  if (!r.rowCount) return false;
  await c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [x.id, x.por.evento, x.por.actor, x.por.id, x.por.nota ? JSON.stringify(x.por.nota) : null]);
  return true;
}

/* El cambio de hora abierto de una cita confirmada (con la cita bloqueada por quien llama) y lo que se le dice al cliente que quiere pedir otro. */
export async function propuestaAbierta(c: Q, opId: string): Promise<"business" | "customer" | null> {
  return (await c.query<{ side: "business" | "customer" }>(`select side from change_proposals where operation_id = $1::bigint and kind = 'time' and status = 'open' order by change_proposals.id desc limit 1`, [opId])).rows[0]?.side ?? null;
}
/* Quien llama ya tiene el candado del negocio, bloqueó la cita, vio que no hay otra propuesta abierta y que la hora está libre. El plazo se copia aquí: cambiar la Configuración no lo toca. */
export async function abrirPropuesta(c: Q, x: { id: string; ymd: string; m: number; member: string | null; tz: string; actorId: string }): Promise<Limite> {
  return (await c.query<{ hasta: Limite }>(
    `insert into change_proposals (operation_id, kind, proposed, created_by, side, respond_by)
     select o.id, 'time', $2::jsonb, $3, 'business', least(now() + make_interval(hours => ${cfgSql("cita_prop_h")}), ($4::date + make_interval(mins => $5::int)) at time zone $6,
              case when o.status = 'pending' and exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status = 'held') then cita_tope_envio(o.sent_at) end, case when o.status = 'confirmed' then o.scheduled_at end)
       from operations o where o.id = $1::bigint returning ${LIMITE_SQL("respond_by", "$6")} as hasta`,
    [x.id, JSON.stringify({ ymd: x.ymd, m: x.m, member: x.member }), x.actorId, x.ymd, x.m, x.tz])).rows[0]!.hasta;
}
export const YA_HAY_PROPUESTA: Record<"business" | "customer", Bi> = {
  customer: { es: "Ya pediste un cambio: espera la respuesta.", en: "You already asked for a change: wait for the reply." },
  business: { es: "El negocio te propuso otra hora: contesta esa primero.", en: "The business proposed another time: answer that one first." },
};

/* ── Si el cliente cancela ahora ── */
export type Salida = {
  puede: boolean;
  // solicitud: nadie la confirmó · a_tiempo · tarde: dentro del plazo del negocio · confirmo_tarde: también dentro, pero el negocio la confirmó cuando ya corría · camino: el negocio ya va para allá · no_llego: pasó la franja y nadie llegó.
  razon: "solicitud" | "a_tiempo" | "confirmo_tarde" | "tarde" | "camino" | "no_llego";
  vuelve: number;   // de lo cobrado, lo que se devuelve
  queda: number;    // de lo cobrado, lo que se queda el negocio
  retenido: number; // lo retenido sin cobrar, que se suelta
};
type ParaSalir = { status: string; detail: string | null; det: Record<string, unknown>; mins_to: number; cxh: number; conf_tarde: boolean; fin: number; nl_min: number; dep: number; pay: string | null; amount: number | null; refunded: number | null };
export function alCancelar(o: ParaSalir): Salida {
  const conf = o.status === "confirmed", d = o.detail ?? "", road = conf && d === "road";
  const razon = !conf ? "solicitud" : aDom(o.det) && (!d || road) && o.fin >= o.nl_min ? "no_llego" : road ? "camino" : o.mins_to >= o.cxh * 60 ? "a_tiempo" : o.conf_tarde && o.mins_to > 0 ? "confirmo_tarde" : o.det?.pasada === true && o.mins_to > 0 ? "confirmo_tarde" : "tarde"; // pasada la hora ya no: no presentarse sigue costando lo mismo
  const cobrado = o.pay === "captured" || o.pay === "partially_refunded" ? Math.max(0, (o.amount ?? o.dep) - (o.refunded ?? 0)) : 0;
  const pierde = (razon === "tarde" || razon === "camino") && o.dep > 0 && cobrado > 0;
  // Profesionales: pasada la hora ya no se cancela; la oficina marca qué pasó, y si no atendió, está la Ayuda.
  const yaFue = conf && o.det?.rubro === "pro" && o.mins_to <= 0;
  return { puede: ["pending", "change_proposed", "confirmed"].includes(o.status) && !yaFue && (!d || d === "seg" || road), razon, vuelve: pierde ? 0 : cobrado, queda: pierde ? cobrado : 0, retenido: o.pay === "held" ? o.amount ?? o.dep : 0 };
}
/* «No llegó» del cliente, para la pantalla: null si no aplica (no es a domicilio, no está confirmada o ya llegaron). */
export const noLlegoVista = (o: ParaSalir & { nl_h: string }): { puede: boolean; desde: string } | null =>
  (aDom(o.det) && o.status === "confirmed" && ["", "road"].includes(o.detail ?? "") ? { puede: o.fin >= o.nl_min, desde: o.nl_h } : null);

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
  if (!numero && Date.now() - ultimaHora < HORA) return;
  await repararCanceladas(a, numero); // primero el dinero que ya se debe
  await cerrarSinMarcar(a, numero);
  await cerrarListas(a, numero);
  await preguntarSiTermino(a, numero);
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

/* Nadie marcó cómo terminó, `cita_sinmarcar_h` horas después (regla 14: nada nuevo se cobra). Sin marcar o «en camino» → vencida «sin marcar»: el depósito cobrado queda como está y el
   cliente puede pedir ayuda; el que seguía retenido se suelta. «En atención» (Belleza, Doctores) → se cierra con el total que tiene, sin decir cómo pagó. El carro en el taller o la
   visita empezada no se tocan. Tampoco la que tiene su «No me atendieron» sin resolver (lo cierra lib/citas-no-atendida.ts), ni la que tiene dinero en marcha: una devolución en camino o
   una retención del estimado sin liquidar. */
const RECLAMO_ABIERTO = `exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio'
          and (h.status in ('open', 'escalated') or (h.status = 'answered' and h.reply_at > now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")}))))`;
const SIN_MARCAR = `o.kind = 'appointment' and o.status = 'confirmed' and (coalesce(o.status_detail, '') in ('', 'road') or (o.status_detail = 'live' and coalesce(o.details->>'rubro', '') in ('', 'salud')))
        and o.scheduled_at < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")}) and ${FIN_SQL} < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")})
        and not ${RECLAMO_ABIERTO} and not exists (select 1 from payments p where p.operation_id = o.id and ((p.kind in ('estimate', 'extra') and p.status = 'held')
          or exists (select 1 from refunds r where r.payment_id = p.id and r.status = 'pending')))`;
async function cerrarSinMarcar(a: Avisos, numero: string | null) {
  const vistas: string[] = [];
  for (let k = 0; k < 20; k++) {
    const L = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ id: string; number: string; biz: string; live: boolean }>(
      `select o.id::text, o.number, o.business_id as biz, o.status_detail = 'live' as live from operations o join cities c on c.id = o.city_id
        where ${SIN_MARCAR} and ($1::text is null or o.number = $1) and ($1::text is not null or o.scheduled_at > now() - interval '60 days') and not (o.id = any($2::bigint[]))
        order by o.scheduled_at limit 50`, [numero, vistas]))).rows;
    for (const x of L) {
      vistas.push(x.id);
      await sinMarcar(a, x).catch((e) => console.error(`[sin marcar] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
    }
    if (L.length < 50) return;
  }
}
async function sinMarcar(a: Avisos, x: { id: string; number: string; biz: string; live: boolean }) {
  if (x.live) await cobrarAntesDeCerrar(x.id);
  let rebaja = false; // había una rebaja acordada en la Ayuda: la revisa el equipo
  const que = await tx(async (c): Promise<"cerrada" | "vencida" | null> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
    await ponerAcceso(c, { sistema: "barrido-citas" });
    const o = (await c.query<{ live: boolean }>(`select o.status_detail is not distinct from 'live' as live from operations o join cities c on c.id = o.city_id where o.id = $1::bigint and ${SIN_MARCAR} for update of o`, [x.id])).rows[0];
    if (!o) return null;
    const nota = (es: string, en: string) => JSON.stringify({ es, en });
    if (o.live) {
      if ((await depositoPendiente(c, x.id)) || !(await cerrarCita(c, x.id))) return null;
      await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'done', 'system', $2::jsonb)`, [x.id, nota("Se cerró sola: nadie la marcó como terminada", "Closed automatically: nobody marked it as done")]);
      await planLiquidar(c, x.id, "system", null); // el mismo camino que los demás cierres: la rebaja acordada en la Ayuda se aplica aquí
      return "cerrada";
    }
    rebaja = await rebajaAlEquipo(c, x.id); // antes de cerrarla: al vencer, la base da por cancelado lo acordado
    await c.query(`update operations set status = 'expired', status_detail = 'sinmarcar', updated_at = now() where id = $1::bigint`, [x.id]);
    await c.query(`update change_proposals set status = 'expired', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [x.id]);
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'expired', 'system', $2::jsonb)`, [x.id, nota("Nadie marcó cómo terminó: se cerró sin cobrar nada", "Nobody marked how it ended: closed with nothing charged")]);
    return "vencida";
  });
  if (que === "cerrada") await cobrarLiquidacion(x.id); // sin retenciones que liquidar (SIN_MARCAR): no cobra nada nuevo; devuelve lo que toque de la rebaja
  if (que !== "vencida") return;
  const s = await soltarRetencion(x.id, { es: "La cita quedó sin marcar", en: "The booking was left unmarked" });
  await a.cliente(x.number, "cita_sinmarcar", { dev: rebaja ? { es: " La rebaja que acordaron en la Ayuda la revisa el equipo de To'Latino.", en: " The To'Latino team is reviewing the reduction you agreed in Help." } : s.e === "nada" ? "" : soltadaO(s, { es: ` Se soltó la retención de ${usd(s.monto)} de tu tarjeta.`, en: ` The ${usd(s.monto)} hold on your card was released.` }) });
  await a.negocio(x.number, "biz_cita_sinmarcar");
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
