import "server-only";
import { soloCobros } from "./aviso-dinero";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { cerrarCita, cobrarAntesDeCerrar, depositoPendiente } from "./cita-cierre";
import { POR_ASIGNAR } from "./cita-por-asignar";
import type { Q } from "./citas";
import { noCambia } from "./cambio-cita";
import { SIN_PRECIO } from "./cita-precio";
import { CANCELADA, llaveCita, MOTIVO, vuelveTodo, type Razon } from "./cita-razones";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import { rebajaAlEquipo } from "./ayuda-acuerdo";
import { dicho, dineroCliente, dineroNegocio, llaveSalida, saldar, seDebe } from "./devolucion-sola";
import { cobrarLiquidacion, estadoEstimado, planLiquidar } from "./estimados";
import { usd } from "./dinero-comun";
import { antesDe, horaL, horasTxt, laHora, minTxt, type Cierre, type Limite } from "./plazo-txt";
import { COLA_AYUDA_SQL } from "./colas";
import { CABE_MOVER, LIMITE_SQL } from "./plazo-negocio";
export { LIMITE_SQL }; // vive con el plazo (lib/plazo-negocio.ts)
import { PROMETIDA_SQL } from "./urgencia-ronda";
import type { Pregunta } from "./silencio-texto";
import { PLAN_PARADO_SQL } from "./plan-parada";
import { PEDIR_AYUDA_SQL } from "./ayuda-etapa";
import { FALTO_CON, SIFUI_HASTA } from "./ayuda-etapa";
export { pedirAyuda, type Falto, type PedirAyuda } from "./ayuda-etapa"; // la Ayuda con la cita abierta: citaVista la lee junto con lo demás de este archivo
export { PEDIR_AYUDA_SQL };
/* S-104 · Lo que se ve después de «No llegó», en Tu cita y en el panel. Con alias o = operations y c = cities. */
export const FALTO_SQL = FALTO_CON(LIMITE_SQL(SIFUI_HASTA, "c.timezone"));

/* 22 dic (Citas · salidas; reglas 7, 11, 13 y 14 de docs/diseno/plan/citas-dinero-salidas.md) · Las salidas de una cita confirmada que no son «se dio»:
   - moverHora: la ÚNICA que cambia el día y la hora de una cita. Con la hora se mueve su franja y se olvidan los recordatorios, el «voy tarde» y el aviso de espera de la hora de
     antes. Quien llama ya tiene el candado del negocio y revisó a la persona y la hora. Guardián moverHoraUnaPuerta.
   - cambiarPersona: la ÚNICA que pasa una cita a otra persona del equipo, sin mover su hora. Quien llama (citas-negocio › pasarCita) ya tiene el candado y la revisó.
   - abrirPropuesta: la ÚNICA que guarda la hora que propone el negocio, en la solicitud nueva («Otra hora») y en la cita confirmada. Una sola cuenta del plazo: las horas de
     Configuración (cita_prop_h), y nunca después de la hora propuesta ni, en la confirmada que todavía no empieza, de la hora de la cita; en la solicitud con el depósito retenido, tampoco de lo que vive la
     retención (cita_tope_envio): nunca se acepta con la retención muerta.
   - propuestaAbierta: el cambio de hora sin responder, de cualquiera de los dos lados. Una cita tiene una sola: quien va a proponer o a mover la hora la mira antes.
   - alCancelar: qué pasa si el cliente cancela AHORA (si puede, por qué cuenta y cuánto vuelve). La misma cuenta la usan la acción (citas-flujo › citaCliente) y la pantalla
     (citas › citaVista): lo que se dice antes de tocar es lo que se hace.
   - llegadaPuede: hasta cuándo valen «Voy en camino» y «Llegué», y qué hace falta para «No había nadie». La misma cuenta para el paso (citas-flujo › citaPaso) y para el panel.
   - deberDevolucion: lo que se le debe devolver queda escrito en la MISMA transacción que cancela, por la única puerta que hay (lib/devolucion-sola.ts): ella lo devuelve y, si el proceso
     se corta, lo termina su barrido, sin límite de días.
   - barrerSalidas: el aviso al negocio cuando pasó la franja y no marcó nada, la pregunta a los dos (lib/cita-silencio.ts), las citas que nadie marcó en `cita_sinmarcar_h` horas y las visitas «Listas» que nadie cerró.
   Este archivo no importa citas-flujo (él importa este): los avisos llegan como argumento. */
type Bi = { es: string; en: string };

/* ── Cuándo termina ── (con «o» = operations y «c» = cities). La franja (details.win, en minutos del día) si la hay; a domicilio sin franja guardada, las 2 horas que se le
   dicen al cliente; en lo demás, lo que dura. Una franja que no pasa de su inicio no vale. */
const INICIO_M = `(extract(hour from o.scheduled_at at time zone c.timezone) * 60 + extract(minute from o.scheduled_at at time zone c.timezone))::int`;
export const FIN_SQL = `coalesce(o.arrive_by, o.scheduled_at + make_interval(mins => case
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
export const SALIDA_SQL = `${CONFIRMO_TARDE} as conf_tarde, floor(extract(epoch from now() - ${FIN_SQL}) / 60)::int as fin, case when o.arrive_by is null then ${cfgSql("cita_nollego_min")} else ${cfgSql("em_nollego_min")} end as nl_min,
       to_char((${FIN_SQL} + make_interval(mins => case when o.arrive_by is null then ${cfgSql("cita_nollego_min")} else ${cfgSql("em_nollego_min")} end)) at time zone c.timezone, 'FMHH12:MI AM') as nl_h, (negocio_se_fue(o.business_id) or ${POR_ASIGNAR}) as ido`;
/* El cliente ya aprobó algo: trabajan o terminaron (el precio fijo se aceptó al reservar), o dijo que sí a una línea del estimado. Un solo sitio: de esto depende que el negocio pueda cancelar
   en la casa y que valga «No había nadie». */
export const APROBADO_SQL = `(coalesce(o.status_detail, '') in ('work', 'xtra', 'ready') or exists (select 1 from estimate_lines l where l.operation_id = o.id and l.decision = 'ok'))`;
/* Lo que llegadaPuede necesita, para el select de una cita. El tope de «Llegué» nunca pasa de la hora en que el cliente puede marcar «No llegó». llego_tras: minutos desde la hora de la cita
   hasta que se marcó «Llegué» (menos de 0 = antes). prometio: los mismos minutos hasta la hora que prometió quien tomó una urgencia (operations.arrive_by); null en las demás. */
export const LLEGADA_SQL = `case when o.details ? 'emer' then ceil(extract(epoch from ${PROMETIDA_SQL} - o.scheduled_at) / 60)::int end as prometio, ${APROBADO_SQL} as aprobado, least(${cfgSql("llegue_tope_min")}, ${cfgSql("cita_nollego_min")}) as lleg_tope, ${cfgSql("cita_camino_min")} as cam_min, ${cfgSql("nadie_espera_min")} as nadie_min,
       ceil(extract(epoch from coalesce((select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'arrived'), o.updated_at) - o.scheduled_at) / 60)::int as llego_tras,
       exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved') as ayuda_viva,
       (o.details ? 'espero' or exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio')) as esperaba`;
/* El negocio marca «Llegué» desde estos minutos antes de la hora; y se le avisa que lo esperan a estos minutos de terminar la franja. */
export const LLEGUE_ANTES_MIN = 60;
const ESPERA_MIN = 15;

/* La cita va a donde está el cliente: Hogar siempre, y Auto cuando se pidió a domicilio (details.dom). La de taller de Auto no. Estas llegan en una franja de 2 h y marcan «Voy en camino». */
export const aDom = (det: Record<string, unknown> | null | undefined) => det?.rubro === "hogar" || (det?.rubro === "auto" && det?.dom === true);
/* BEL-4 · Las de aDom y además Belleza a domicilio (details.dom, sin rubro), que va a su hora exacta: ni franja ni «Voy en camino». Es lo que se pregunta para «No llegó» y para no dar la dirección del local. */
export const bellDom = (det: Record<string, unknown> | null | undefined) => det?.dom === true && !det?.rubro;
export const vaAlCliente = (det: Record<string, unknown> | null | undefined) => aDom(det) || bellDom(det);
/* BEL-4 · Los avisos de una cita de Belleza a domicilio lo dicen junto a la hora o al servicio; nunca llevan la dirección. */
export const horaDom = (hora: string, dom: boolean): string | Bi => (dom ? { es: `${hora}, a domicilio`, en: `${hora}, at your place` } : hora);
export const svcDom = (s: Bi, dom: boolean): Bi => (dom ? { es: `${s.es} a domicilio`, en: `${s.en || s.es} at the client's place` } : s);
export const DOM_SQL = `(o.details->>'rubro' = 'hogar' or (o.details->>'rubro' = 'auto' and o.details->>'dom' = 'true'))`;
const VA_SQL = `(coalesce(o.details->>'rubro', '') = 'hogar' or coalesce(o.details->>'dom', '') = 'true')`; // la misma cuenta que vaAlCliente, para el aviso de que nadie llegó

/* ── La llegada ── */
/* La hora prometida de una urgencia (operations.arrive_by), en minutos desde la hora de la cita (que es cuando se aceptó); 0 en las demás. Un solo sitio. */
export const horaPrometida = (o: { prometio: number | null }): number => Math.max(0, o.prometio ?? 0);
export type ParaLlegar = { detail: string | null; det: Record<string, unknown>; hm: string; mins_to: number; pasan: number; fin: number; nl_min: number; nl_h: string; aprobado: boolean; lleg_tope: number; cam_min: number; nadie_min: number; llego_tras: number; ayuda_viva: boolean; esperaba: boolean /* dijo «No ha llegado nadie», aunque ya esté resuelto */; prometio: number | null };
const APROBADA: Bi = { es: "El cliente ya aprobó trabajo en esta visita: termínala o acuérdalo con él en la Ayuda.", en: "The client already approved work on this visit: finish it or settle it with them in Help." };
/* null: se puede marcar ahora. Si no, por qué. Quien llama ya vio que la cita es a domicilio y está confirmada. */
export function llegadaPuede(o: ParaLlegar, paso: "camino" | "llegue" | "nadie"): Bi | null {
  const [h, m] = o.hm.split(":").map(Number), ini = h! * 60 + m!, hora = (n: number) => horaL(n), la = (n: number) => laHora(horaL(n));
  if (paso !== "nadie") {
    if (paso === "camino" && o.mins_to > o.cam_min) {
      const T = (es: boolean) => (o.cam_min % 60 ? minTxt(o.cam_min, es) : horasTxt(o.cam_min / 60, es));
      return { es: `Todavía es temprano: marca «Voy en camino» desde ${T(true)} antes de ${la(ini)}.`, en: `It is still early: mark “On my way” from ${T(false)} before ${hora(ini)}.` };
    }
    if (paso === "llegue" && o.mins_to > LLEGUE_ANTES_MIN) return { es: `Todavía es temprano: marca «Llegué» desde 1 hora antes de ${la(ini)}.`, en: `It is still early: mark “I arrived” from 1 hour before ${hora(ini)}.` };
    if (o.fin < o.lleg_tope) return null;
    if (o.prometio != null) return { es: `Prometiste llegar a ${la(ini + horaPrometida(o))} y ya pasó el tiempo para marcarlo. Cancela la visita o escríbele al cliente.`, en: `You promised to arrive at ${hora(ini + horaPrometida(o))} and the time to mark it has passed. Cancel the visit or message the client.` };
    const fin = ini + o.pasan - o.fin, sola = !!noCambia(o.det, { dos: false, flota: false }); // plan y urgencia no cambian de hora
    return sola ? { es: `La franja terminó a ${la(fin)} y ya pasó el tiempo para marcarlo. Cancela la visita o escríbele al cliente.`, en: `The window ended at ${hora(fin)} and the time to mark it has passed. Cancel the visit or message the client.` }
      : { es: `La franja terminó a ${la(fin)} y ya pasó el tiempo para marcarlo. Propón otra hora o cancela la visita.`, en: `The window ended at ${hora(fin)} and the time to mark it has passed. Propose another time or cancel the visit.` };
  }
  if (o.aprobado) return APROBADA;
  if (o.detail === "est") return { es: "Ya le mandaste el precio completo. Si no se va a hacer, cancela la visita.", en: "You already sent the full price. If it is not going ahead, cancel the visit." };
  // Pasado el tiempo de «Llegué» ya no se puede mandar a marcarlo: lo que queda es «No se hizo» (KC).
  if (o.detail !== "in" && o.prometio == null && o.fin >= o.lleg_tope) return { es: "Ya pasó el tiempo para marcarlo. Si fuiste y no había nadie, toca «No se hizo» y lo revisa el equipo de To'Latino.", en: "The time to mark it has passed. If you went and nobody was home, tap “It did not happen” and the To'Latino team reviews it." };
  if (o.detail !== "in") return { es: "Primero marca «Llegué». «No había nadie» es para cuando ya estás ahí.", en: "Mark “I arrived” first. “Nobody home” is for when you are already there." };
  if (o.ayuda_viva) return { es: "Esta visita tiene una Ayuda sin resolver: lo que pasó se decide ahí.", en: "This visit has an open help request: what happened is settled there." };
  // 31 dic · Quien dijo «No ha llegado nadie» estaba esperando: aunque lo haya retirado o el caso esté cerrado, por aquí no se queda su depósito.
  if (o.esperaba) return { es: "El cliente dijo que estaba esperando: «No había nadie» ya no se puede marcar. Si la visita no se hizo, cancélala; si sí fuiste, déjala así: si nadie la mueve, la revisa To'Latino.", en: "The client said they were waiting: “Nobody home” can no longer be marked. If the visit did not happen, cancel it; if you did go, leave it as it is: if nobody moves it, To'Latino reviews it." };
  // Desde esa hora el cliente puede decir «No llegó»: quien no lo marcó a tiempo cancela, y vuelve lo pagado. En una urgencia no hay depósito que perder y, después de «Llegué», la persona
  // puede buscar a otro cuando quiera: ahí solo cuenta la espera.
  if (o.prometio == null && o.fin >= o.nl_min) return { es: `Eso se marca antes de ${laHora(o.nl_h)}. Si no se dio la visita, cancélala; si fuiste y no había nadie, escríbele a Soporte.`, en: `That is marked before ${o.nl_h}. If the visit did not happen, cancel it; if you went and nobody was home, contact Support.` };
  // Se espera desde lo último entre «Llegué» y la hora de la cita (en una urgencia, la prometida), más lo que el cliente avisó que va tarde.
  const desde = Math.max(o.llego_tras, horaPrometida(o)) + o.nadie_min + Math.max(0, Math.min(60, Number(o.det?.late) || 0));
  return o.mins_to <= 0 && o.pasan >= desde ? null : { es: `Espera hasta ${la(ini + desde)}: es el tiempo que tiene el cliente.`, en: `Wait until ${hora(ini + desde)}: that is the time the client has.` };
}
/* El negocio puede cancelar la cita entera: sin empezar o en camino; a domicilio, también ya en la casa; y en cualquiera (también el taller) con el estimado sin contestar. Siempre mientras el
   cliente no aprobó nada. */
export const negocioCancela = (o: { status: string; detail: string | null; det: Record<string, unknown>; aprobado: boolean }): boolean =>
  o.status === "confirmed" && (!o.detail || o.detail === "road" || (!o.aprobado && (o.detail === "est" || (aDom(o.det) && o.detail === "in"))));

/* ── Mover la hora ── */
/* La visita a la casa guarda el fin de su franja de 2 h (details.win): al mover la hora se mueve con ella ($3 = los minutos de la hora nueva). */
const WIN_CON = `case when details ? 'win' then details || jsonb_build_object('win', $3::int + 120) else details end`;
export type Mover = {
  id: string; ymd: string; m: number; tz: string;
  con?: string | null;     // BEL-3 · y pasa a esta persona, la que se revisó junto con la hora (quien llama la miró: sigue, recibe, hace el servicio y está libre)
  confirma?: boolean;      // con la hora nueva la cita queda confirmada (el cliente aceptó la que propuso el negocio)
  tarde?: boolean;            // la hora se propuso pasada la franja y el cliente la aceptó: vale también «en camino», y la cita vuelve a estar sin empezar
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
     update operations set scheduled_at = ${at}, late_notice_at = null, details = (${WIN_CON}) - 'rec24' - 'rec2' - 'late' - 'espera' - 'plazoAntes' - 'sm', status_detail = case when $6::boolean then null else status_detail end, updated_at = now(),
            respond_by = case when status = 'pending' then (select vence from z) else respond_by end, answer_h = case when status = 'pending' then (select horas from z) else answer_h end,
            answer_from = case when status = 'pending' and ((select abre from z) > now() or answer_from > now()) then (select abre from z) else answer_from end,
            confirmed_at = case when $5::boolean then now() else confirmed_at end, status = case when $5::boolean then 'confirmed' else status end, member_id = coalesce($7::uuid, member_id)
      where id = $1::bigint and (status <> 'pending' or (coalesce(respond_by > now(), true) and ${CABE_MOVER})) and kind = 'appointment' and status in ('pending', 'change_proposed', 'confirmed') and coalesce(status_detail, '') = any(case when $6::boolean then array['', 'road'] else array[''] end) returning id::text`,
    [x.id, x.ymd, x.m, x.tz, x.confirma === true, x.tarde === true, x.con ?? null]);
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
export async function cambiarPersona(c: Q, x: { id: string; a: string; relevo?: true; por: Mover["por"]; conHora?: boolean }): Promise<boolean> {
  // E-4 · `relevo`: quien la llevaba se va (citas-relevo); vale para toda cita viva, también empezada. La que esperaba respuesta a otra hora vuelve a pendiente, a su hora.
  const r = x.relevo ? await c.query(`update operations set member_id = $2::uuid, details = details || '{"pasada": true}', status = case when status = 'change_proposed' then 'pending' else status end, respond_by = case when status = 'change_proposed' then greatest(respond_by, (select vence from plazo_cita(business_id, scheduled_at, sent_at))) else respond_by end, updated_at = now()
      where id = $1::bigint and kind = 'appointment' and status in ('pending', 'change_proposed', 'confirmed') and coalesce(status_detail, '') not in ('done', 'noshow') and member_id is distinct from $2::uuid`, [x.id, x.a])
    : await c.query(`update operations set member_id = $2::uuid, details = case when $3::boolean then details - 'pasada' else details || '{"pasada": true}' end, updated_at = now()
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
              case when o.status = 'pending' and exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'deposit' and p.status = 'held') then cita_tope_envio(o.sent_at) end, case when o.status = 'confirmed' and o.scheduled_at > now() then o.scheduled_at end)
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
  // solicitud: nadie la confirmó · a_tiempo · tarde: dentro del plazo del negocio · confirmo_tarde: también dentro, pero el negocio la confirmó cuando ya corría · pasada: también dentro, pero el negocio la pasó a otra persona del equipo · camino: el negocio ya va para allá · no_llego: pasó la franja y nadie llegó.
  // lic_vencida (H-3): venció la licencia de ese servicio (la marca lib/cita-licencia.ts) y la visita no ha empezado: cancelar no cuesta y vuelve todo, aunque sea tarde o vayan en camino; así se lo dice el aviso.
  razon: "solicitud" | "a_tiempo" | "confirmo_tarde" | "pasada" | "tarde" | "camino" | "no_llego" | "lic_vencida";
  vuelve: number;   // de lo cobrado, lo que se devuelve
  queda: number;    // de lo cobrado, lo que se queda el negocio
  retenido: number; // lo retenido sin cobrar, que se suelta
};
type ParaSalir = { status: string; detail: string | null; det: Record<string, unknown>; mins_to: number; cxh: number; conf_tarde: boolean; fin: number; nl_min: number; ido: boolean; dep: number; pay: string | null; amount: number | null; refunded: number | null };
export function alCancelar(o: ParaSalir): Salida {
  const conf = o.status === "confirmed", d = o.detail ?? "", road = conf && d === "road";
  const razon = !conf ? "solicitud" : o.ido ? "a_tiempo" /* Decisión DE · si el negocio ya no da servicio, o quien la llevaba se fue y sigue por asignar (E-4), todo vuelve */ : bellDom(o.det) && !d && o.fin >= o.nl_min ? "no_llego" : aDom(o.det) && (!d || road) && o.fin >= o.nl_min ? "no_llego" : conf && (!d || road) && o.det.lic_vencida ? "lic_vencida" : road ? "camino" : o.mins_to >= o.cxh * 60 ? "a_tiempo" : o.conf_tarde && o.mins_to > 0 ? "confirmo_tarde" : o.det?.pasada === true && o.mins_to > 0 ? "pasada" : "tarde"; // pasada la hora ya no: no presentarse sigue costando lo mismo
  const cobrado = o.pay === "captured" || o.pay === "partially_refunded" ? Math.max(0, (o.amount ?? o.dep) - (o.refunded ?? 0)) : 0;
  const pierde = (razon === "tarde" || razon === "camino") && o.dep > 0 && cobrado > 0;
  // Profesionales: pasada la hora ya no se cancela; la oficina marca qué pasó, y si no atendió, está la Ayuda.
  const yaFue = conf && o.det?.rubro === "pro" && o.mins_to <= 0;
  return { puede: ["pending", "change_proposed", "confirmed"].includes(o.status) && !yaFue && (!d || d === "seg" || road) && !yaDijeron(o.det), razon, vuelve: pierde ? 0 : cobrado, queda: pierde ? cobrado : 0, retenido: o.pay === "held" ? o.amount ?? o.dep : 0 };
}
/* «No llegó» del cliente, para la pantalla: null si no aplica (no es a domicilio, no está confirmada, ya llegaron, o el negocio ya no da servicio: ahí cancelar devuelve todo). */
export const noLlegoVista = (o: ParaSalir & { nl_h: string }): { puede: boolean; desde: string } | null =>
  (!o.ido && vaAlCliente(o.det) && o.status === "confirmed" && ["", "road"].includes(o.detail ?? "") && !yaDijeron(o.det) ? { puede: o.fin >= o.nl_min, desde: o.nl_h } : null);

/* ── Lo que se debe ── */
/* Dentro de la transacción que cancela, con la cita bloqueada: si la razón devuelve el depósito, queda escrito (devolucion-sola › seDebe) con la llave de su única devolución. Lo que se perdió
   (tarde) no se anota nunca. Contesta esa llave: después del commit, quien canceló hace saldar(llave), manda su aviso con lo que pasó y dicho(llave); si se corta, lo termina barrerDeudas.
   null = no se debe nada. */
export async function deberDevolucion(c: Q, x: { opId: string; razon: Razon; perdio?: boolean; actorId: string | null }): Promise<string | null> {
  if (!vuelveTodo(x.razon, x.perdio === true)) return null;
  const o = (await c.query<{ num: string; hid: string | null }>(`select o.number as num, (select max(h.id)::text from help_requests h where h.operation_id = o.id and h.reason = 'noatendio') as hid from operations o where o.id = $1::bigint`, [x.opId])).rows[0];
  if (!o) return null;
  const idem = llaveCita(x.razon, o.num, o.hid);
  await seDebe(c, { opId: x.opId, idem, motivo: MOTIVO[x.razon] ?? CANCELADA, por: x.razon === "negocio" ? "business" : "policy", actorId: x.actorId, kinds: ["deposit"] });
  return idem;
}

/* ── El barrido ── */
export type Avisos = {
  cliente: (numero: string, tpl: string, extra?: Record<string, string | Bi>, o?: { unaVez?: string }) => Promise<void>;
  negocio: (numero: string, tpl: string, extra?: import("./aviso-dinero").VarsNegocio, o?: { unaVez?: string }) => Promise<void>;
};
const HORA = 3600_000;
let ultimaHora = 0; // la pasada por hora de lo que nadie marcó
/* `numero`: solo esa cita (al abrirla o al tocarla). Sin él, todas: el aviso de espera en cada vuelta; lo sin marcar y lo que canceló la app anterior (anotarDeAntes), una vez por hora. */
export async function barrerSalidas(a: Avisos, numero: string | null = null): Promise<void> {
  await avisarEspera(a, numero);
  const S = await import("./cita-silencio"); // por import(): él lee las piezas de este archivo al cargarse
  await S.preguntar(a, numero);
  if (!numero && Date.now() - ultimaHora < HORA) return;
  await anotarDeAntes(numero); // primero el dinero que ya se debe
  await cerrarSinMarcar(a, numero);
  await cerrarListas(a, numero);
  await avisarCierre(a, numero);
  await atascadasAlEquipo(numero);
  await preguntarSiTermino(a, numero);
  await S.pasarAlEquipo(a, numero);
  if (!numero) ultimaHora = Date.now(); // si algo falló arriba, la vuelta siguiente lo intenta otra vez
}

/* El negocio propuso otra hora y el cliente todavía tiene su plazo para contestar. */
const ESPERA_RESPUESTA = `exists (select 1 from change_proposals cp where cp.operation_id = o.id and cp.kind = 'time' and cp.side = 'business' and cp.status = 'open' and cp.respond_by > now())`;
/* Pasó la franja y el negocio no marcó nada: se le dice una vez que lo esperan. */
async function avisarEspera(a: Avisos, numero: string | null) {
  const L = (await db().query<{ number: string }>(
    `update operations o set details = o.details || jsonb_build_object('espera', now()), updated_at = now() from cities c
      where c.id = o.city_id and o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.status_detail, '') = '' and not (o.details ? 'espera') and ${VA_SQL} and ($1::text is null or o.number = $1)
        and not (coalesce(o.details->>'plan', '') <> '' and negocio_se_fue(o.business_id)) and o.scheduled_at > now() - interval '3 days' and o.scheduled_at < now() and ${FIN_SQL} <= now() - make_interval(mins => ${ESPERA_MIN}) and ${FIN_SQL} > now() - interval '24 hours' and not ${ESPERA_RESPUESTA}
      returning o.number`, [numero])).rows;
  for (const x of L) await a.negocio(x.number, "biz_cita_espera");
}

/* Nadie marcó cómo terminó, `cita_sinmarcar_h` horas después (decisión KC, 24 dic; nada nuevo se cobra):
   - Sin marcar o «en camino», preguntadas dos veces (lib/cita-silencio.ts) y pasado el plazo que se les dijo (details.sm.hasta). Callan los dos → vencida «sin marcar» y el depósito vuelve al
     cliente, una vez (visita_sinmarcar_vuelve). El cliente dijo que sí y el negocio calla → hecha, con lo ya acordado. Trabajo aprobado, una Ayuda o una disputa abiertas → decide el equipo.
   - «En atención» (Belleza, Doctores) → se cierra con el total que tiene, sin decir cómo pagó, como siempre.
   El carro en el taller y la visita empezada no se cierran. Tampoco la que tiene su «No me atendieron» sin resolver (lo cierra lib/citas-no-atendida.ts), ni la que tiene una devolución en
   camino. Con el «No me atendieron» ya contestado o resuelto se cierra sin devolver: ahí nadie calló, y lo que se decidió no se deshace. */
/* Seguridad · S-112 · El banco está decidiendo sobre un cobro de esta cita: nada se cierra ni se cobra solo hasta que conteste. */
export const DISPUTA_ABIERTA = `cita_en_disputa(o.id)`;
/* En una cita «En atención» frena cualquier Ayuda sin contestar, no solo «No me atendieron»: cerrarla sola cobraría lo que se está reclamando. */
const RECLAMO_ABIERTO = `exists (select 1 from help_requests h where h.operation_id = o.id and (h.reason = 'noatendio' or o.status_detail = 'live')
          and (h.status in ('open', 'escalated') or (h.status = 'answered' and h.reply_at > now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")}))))`;
const RECLAMO_CONTESTADO = `exists (select 1 from help_requests h where h.operation_id = o.id and h.reason = 'noatendio' and h.status in ('answered', 'resolved'))`;
/* Con esto nunca se devuelve sola. Una Ayuda cuenta en cualquier estado, también contestada o cerrada: de esa visita ya se habló, y nadie deshace solo lo que se dijo o se decidió ahí. La rebaja ya
   acordada sigue su camino (ayuda-acuerdo › rebajaAlEquipo) y «No me atendieron», el suyo (RECLAMO_*). La última: el cliente dice que sí se hizo, pero nadie aprobó un precio («desde», un rango o sin
   medida). Cerrarla daría por final un precio que nadie acordó (Seguridad · S-107). */
export const DECIDE_EQUIPO = `(exists (select 1 from estimate_lines l where l.operation_id = o.id and l.decision = 'ok')
          or exists (select 1 from payments p where p.operation_id = o.id and p.kind in ('estimate', 'extra') and p.status in ('held', 'captured', 'partially_refunded'))
          or exists (select 1 from help_requests h where h.operation_id = o.id and h.reason <> 'noatendio' and h.agreed_state is distinct from 'agreed')
          or (o.details #>> '{sm,si}' is not null and ${SIN_PRECIO("o")})
          or ${DISPUTA_ABIERTA})`;
/* Lo que se DICE en la pregunta: si nadie contesta, la revisa el equipo. Es lo de arriba, lo que ya tiene el equipo, y la rebaja acordada si el cliente no dijo que sí (si lo dijo, se cierra con ella). */
export const REVISA_EQUIPO = `(${DECIDE_EQUIPO} or o.details #>> '{sm,eq}' is not null
          or (o.details #>> '{sm,si}' is null and exists (select 1 from help_requests h where h.operation_id = o.id and h.agreed_state = 'agreed')))`;
/* El equipo la tiene: desde cuándo (eq) y en qué paso estaba (ep). Si después alguien la movió de paso, ya contestó: deja de tenerla. El carro que está en el taller entra solo si su taller lo pidió (pide: estimado-silencio › pedirPararAlEquipo).
   Con `pide`, pasar de «Algo más» al trabajo o al revés no la suelta: solo la suelta terminarlo (citas-flujo › listo) o que el equipo decida. */
export const EQ_NUEVO = `jsonb_build_object('eq', now(), 'ep', coalesce(o.status_detail, ''))`;
export const LA_TIENE_EL_EQUIPO = `(o.details #>> '{sm,eq}' is not null and case when coalesce(o.status_detail, '') in ('', 'road') then coalesce(o.details #>> '{sm,ep}', '') in ('', 'road')
          else (${DOM_SQL} or o.details #>> '{sm,pide}' is not null) and o.status_detail in ('in', 'est', 'work', 'xtra')
            and (o.status_detail = o.details #>> '{sm,ep}' or (o.details #>> '{sm,pide}' is not null and o.status_detail in ('work', 'xtra') and o.details #>> '{sm,ep}' in ('work', 'xtra'))) end)`;
/* Lo mismo sin SQL, para la que todavía no ha empezado: nadie contestó o el negocio dijo «No se hizo», y la revisa el equipo. Desde ahí «No llegó» y «No había nadie» no valen: cerrarían su revisión y el negocio se
   quedaría un depósito que se le dijo a la persona que no se mueve. */
export const enManosDelEquipo = (det: Record<string, unknown> | null | undefined, paso: string | null | undefined): boolean => {
  const s = det?.sm as { eq?: string; ep?: string } | undefined;
  return !!s?.eq && ["", "road"].includes(paso ?? "") && ["", "road"].includes(s.ep ?? "");
};
/* El equipo ya dio por resuelta su alerta (después de tenerla): la cita se cierra sin mover dinero. Con una disputa abierta, no (S-128): espera al banco, y el equipo lo sabe (cita-silencio › pasarAlEquipo). */
export const EQUIPO_RESOLVIO = `exists (select 1 from money_alerts m where m.kind = 'visit_stuck' and m.subject_id = 'cita:' || o.id
          and (select n.action in ('resuelta', 'resuelta_a_mano') and n.at >= (o.details #>> '{sm,eq}')::timestamptz from money_alert_notes n where n.alert_id = m.id order by n.at desc, n.id desc limit 1))`;
/* Se pregunta (y se puede contestar) desde estos minutos después de terminar su hora. */
export const PREGUNTA_MIN = 30;
/* Lo que se le dice a una cita al preguntar, y se cumple: hasta cuándo (nunca antes del mediodía siguiente, para que el segundo aviso salga de día) y si el depósito vuelve. */
const SM_HASTA = `greatest(${FIN_SQL} + make_interval(hours => ${cfgSql("cita_sinmarcar_h")}), ((now() at time zone c.timezone)::date + 1 + time '12:00') at time zone c.timezone)`;
export const SM_NUEVO = `jsonb_build_object('hasta', ${SM_HASTA}, 'v', ${cfgSql("visita_sinmarcar_vuelve")})`;
/* Ni se pregunta ni se cierra sola: el negocio propuso otra hora y el cliente todavía puede contestar; o es la visita pagada de un plan de un negocio que se fue (lib/planes.ts › barrerVisitasSinDar); o está por asignar: sin nadie que la atendiera
   no «quedó sin marcar» (E-4: citas-relevo la cancela y la devuelve). */
export const SIN_OTRO_DUENO = `not (coalesce(o.details->>'plan', '') <> '' and negocio_se_fue(o.business_id)) and not ${ESPERA_RESPUESTA} and not ${POR_ASIGNAR}`;
/* La pregunta, para Tu cita y para el panel (con o = operations y c = cities, dentro del select de la cita). Va con «${REVISA_EQUIPO} as sm_dec», que lee cobros: en una consulta que declara quién pide. */
export const PREGUNTA_SQL = `(o.status = 'confirmed' and coalesce(o.status_detail, '') in ('', 'road') and ${SIN_OTRO_DUENO} and ${FIN_SQL} <= now() - interval '${PREGUNTA_MIN} minutes' and not ${RECLAMO_ABIERTO} and not ${RECLAMO_CONTESTADO}) as sm_ab,
       ${LIMITE_SQL(`coalesce((o.details #>> '{sm,hasta}')::timestamptz, ${SM_HASTA})`, "c.timezone")} as sm_hasta, coalesce((o.details #>> '{sm,v}')::int, ${cfgSql("visita_sinmarcar_vuelve")}) as sm_v, o.details #>> '{sm,si}' is not null as sm_si, o.details #>> '{sm,no}' is not null as sm_no,
       (o.status = 'confirmed' and ${LA_TIENE_EL_EQUIPO}) as sm_eq, (o.status = 'expired' and o.status_detail = 'sinmarcar' and (o.details #>> '{sm,eq}' is not null or ${RECLAMO_CONTESTADO})) as sm_hab, ${FIN_SQL} > now() - make_interval(mins => ${cfgSql("cita_nollego_min")}) as sm_na,
       (o.status = 'expired' and exists (select 1 from refund_dues rd where rd.operation_id = o.id)) as sm_dev, ${PLAN_PARADO_SQL("o")} as sm_plan`;
export type FilaPregunta = { sm_ab: boolean; sm_hasta: Limite; sm_v: number; sm_si: boolean; sm_no: boolean; sm_hab: boolean; sm_eq: boolean; sm_dec: boolean; sm_na: boolean; sm_dev: boolean; sm_plan: number | null };
export const preguntaVista = (r: FilaPregunta): Pregunta | null => (r.sm_ab || r.sm_eq ? { abierta: r.sm_ab, si: r.sm_si, no: r.sm_no, equipo: r.sm_eq, decide: r.sm_dec, nadie: r.sm_na, hasta: r.sm_hasta, vuelve: r.sm_v === 1, plan: r.sm_plan } : null);
/* El cliente dice que sí se hizo. Quien llama ya tiene el candado y revisó la cita. null: ya lo había dicho. Devuelve lo que se le dice al negocio. */
export async function clienteDiceQueSi(c: Q, opId: string): Promise<Pick<Pregunta, "si" | "decide" | "hasta" | "vuelve" | "plan"> | null> {
  const r = (await c.query<{ hasta: Limite; v: number; decide: boolean; plan: number | null }>(
    `update operations o set details = jsonb_set(o.details, '{sm}', ${SM_NUEVO} || coalesce(o.details->'sm', '{}'::jsonb) || jsonb_build_object('si', now())), updated_at = now() from cities c
      where c.id = o.city_id and o.id = $1::bigint and o.details #>> '{sm,si}' is null returning ${LIMITE_SQL("(o.details #>> '{sm,hasta}')::timestamptz", "c.timezone")} as hasta, (o.details #>> '{sm,v}')::int as v, ${REVISA_EQUIPO} as decide, ${PLAN_PARADO_SQL("o")} as plan`, [opId])).rows[0];
  return r ? { si: true, decide: r.decide, hasta: r.hasta, vuelve: r.v === 1, plan: r.plan } : null;
}
/* El negocio dice que no se hizo y no le queda otro paso que marcar (el taller, a domicilio pasada su hora, o el cliente ya dijo que sí): la tiene el equipo desde ese momento, y no se devuelve ni
   se cierra sola. Quien llama ya tiene el candado y revisó la cita. false: ya lo había dicho. */
export async function negocioDiceQueNo(c: Q, opId: string): Promise<boolean> {
  return !!(await c.query(
    `update operations o set details = jsonb_set(o.details, '{sm}', ${SM_NUEVO} || coalesce(o.details->'sm', '{}'::jsonb) || case when ${LA_TIENE_EL_EQUIPO} then '{}'::jsonb else ${EQ_NUEVO} end || jsonb_build_object('no', now())), updated_at = now()
       from cities c where c.id = o.city_id and o.id = $1::bigint and o.details #>> '{sm,no}' is null`, [opId])).rowCount;
}

const VENCIO_SIN_MARCAR = `(o.scheduled_at < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")}) and ${FIN_SQL} < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")}))`;
const SIN_MARCAR = `o.kind = 'appointment' and o.status = 'confirmed' and (o.scheduled_at < now() or o.details #>> '{sm,pide}' is not null)
        and ((o.status_detail = 'live' and coalesce(o.details->>'rubro', '') in ('', 'salud') and ${VENCIO_SIN_MARCAR} and not ${DISPUTA_ABIERTA} and not exists (select 1 from payments p where p.operation_id = o.id and p.kind in ('estimate', 'extra') and p.status = 'held'))
          or (${LA_TIENE_EL_EQUIPO} and ${EQUIPO_RESOLVIO} and not ${DISPUTA_ABIERTA})
          or (coalesce(o.status_detail, '') in ('', 'road') and o.details #>> '{sm,eq}' is null
            and ((o.details #>> '{sm,p2}' is not null and (o.details #>> '{sm,hasta}')::timestamptz <= now()) or (${RECLAMO_CONTESTADO} and ${VENCIO_SIN_MARCAR}))))
        and ${SIN_OTRO_DUENO}
        and not ${RECLAMO_ABIERTO} and not exists (select 1 from payments p join refunds r on r.payment_id = p.id where p.operation_id = o.id and r.status = 'pending')`;
async function cerrarSinMarcar(a: Avisos, numero: string | null) {
  const vistas: string[] = [];
  for (let k = 0; k < 20; k++) {
    const L = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ id: string; number: string; biz: string; cobra: boolean }>(
      `select o.id::text, o.number, o.business_id as biz, coalesce(o.status_detail = 'live', false) or (o.details #>> '{sm,si}' is not null and o.details #>> '{sm,eq}' is null and not ${RECLAMO_CONTESTADO} and not ${DECIDE_EQUIPO}) as cobra from operations o join cities c on c.id = o.city_id
        where ${SIN_MARCAR} and ($1::text is null or o.number = $1) and ($1::text is not null or o.scheduled_at > now() - interval '60 days' or o.details #>> '{sm,pide}' is not null) and not (o.id = any($2::bigint[]))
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
  let rep: import("./planes").Reposicion | null = null; // la visita que repone a esta, si es de un plan
  let rebaja = false, hablada = false; // había una rebaja acordada en la Ayuda: la revisa el equipo · se cierra después de hablarse en la Ayuda o con el equipo
  const que = await tx(async (c): Promise<"cerrada" | "hecha" | "equipo" | "vencida" | null> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
    await ponerAcceso(c, { sistema: "barrido-citas" });
    const o = (await c.query<{ live: boolean; si: boolean; v: number; visto: boolean; dijo: boolean; decide: boolean; hay: boolean; held: boolean; plan: string | null; parada: boolean }>(
      `select o.status_detail is not distinct from 'live' as live, o.details->>'plan' as plan, ${PLAN_PARADO_SQL("o")} is not null as parada, o.details #>> '{sm,si}' is not null as si, coalesce((o.details #>> '{sm,v}')::int, 0) as v, o.details #>> '{sm,eq}' is not null as visto, ${RECLAMO_CONTESTADO} as dijo, ${DECIDE_EQUIPO} as decide,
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
    // La visita de un plan mensual no lleva depósito: se cierra sin haberse dado, así que se repone (una sola; si en la Ayuda ya se repuso, no hace nada: planes › reponerVisita).
    // Salvo la de un plan que estuvo parado y que nadie contestó: se le dijo que ese mes no se cobra, y otra visita lo cobraría en su día (lib/plan-parada.ts).
    if (callan && o.parada) o.plan = null;
    if (o.plan) rep = await (await import("./planes")).reponerVisita(c, x.id, "silencio");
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
  await a.negocio(x.number, hablada ? "biz_cita_hablada" : "biz_cita_sinmarcar", { dinero: soloCobros(L.length ? dineroNegocio(L) : "") });
  if (rep) await (await import("./planes")).avisarReposicion(x.number, rep, "otro");
  await dicho(llaveSalida(x.number));
}

/* 23 dic (Hogar H-1a, P3) · Una visita «Lista» (Hogar, o Auto a domicilio) que nadie cierra en `cita_sinmarcar_h` horas se cierra sola, como si el cliente la confirmara: se cobra solo lo que
   aprobó y vuelve lo que sobró del depósito. El carro que espera en el taller no entra: se cierra cuando lo recogen.
   Con una Ayuda (D-3): abierta o en revisión, no se cierra. Contestada, primero se le avisa al cliente (avisarCierre) y se cierra `cita_sinmarcar_h` horas después de ese aviso, que nunca es
   anterior a la respuesta: nadie paga por sorpresa. Una propuesta que no aceptó no se aplica; la puede aceptar después (ayuda-acuerdo › aceptarTarde).
   De más de 60 días no se cierra ni se cobra nada solo: la que tiene una Ayuda contestada pasa al equipo de To'Latino. */
const ESPERA_H = `make_interval(hours => ${cfgSql("cita_sinmarcar_h")})`;
const LISTA_EN = `coalesce((select max(e.at) from operation_events e where e.operation_id = o.id and e.kind = 'ready'), o.updated_at)`;
const ES_LISTA = `o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail = 'ready' and ${DOM_SQL}`;
const RECIENTE = `o.scheduled_at > now() - interval '60 days'`;
/* El aviso vale si salió después de la última respuesta y de que quedara «Lista». */
const AVISADA = `coalesce(h.close_notice_at > greatest(h.reply_at, ${LISTA_EN}), false)`;
const AYUDA_FRENA = `exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved' and not (h.status = 'answered' and ${AVISADA} and h.close_notice_at < now() - ${ESPERA_H}))`;
/* 31 dic · «No ha llegado nadie» que nadie retiró ni resolvió: el negocio dijo «Sí estuve», y su «Entregado» no cierra la visita al momento. La cierra cerrarListas cuando se cumple el aviso de
   abajo (avisarCierre); en revisión, espera al equipo. La persona sí la puede cerrar con «Todo bien». */
export const NADIE_FRENA = `(exists (select 1 from help_requests hn where hn.operation_id = o.id and hn.reason = 'noatendio' and hn.status <> 'resolved') and ${DOM_SQL} and (${AYUDA_FRENA} or o.scheduled_at >= now() - ${ESPERA_H}))`;
const LISTA = `${ES_LISTA} and ${RECIENTE} and o.scheduled_at < now() - ${ESPERA_H} and ${LISTA_EN} < now() - ${ESPERA_H} and not ${AYUDA_FRENA} and not ${DISPUTA_ABIERTA}`;
/* Lo que Tu cita dice del cierre: a las tantas horas · la fecha, si ya se le avisó · nada de «se cierra sola» mientras la Ayuda lo frena. Con «c» = cities. */
export type { Cierre };
export const CIERRE_SQL = `case when ${ES_LISTA} and ${RECIENTE} and not ${DISPUTA_ABIERTA} then coalesce(
         (select case when h.status = 'answered' and ${AVISADA} then json_build_object('k', 'fecha', 'el', ${LIMITE_SQL(`(greatest(h.close_notice_at, o.scheduled_at) + ${ESPERA_H})`, "c.timezone")}) else json_build_object('k', 'ayuda') end
            from help_requests h where h.operation_id = o.id and h.status <> 'resolved'), json_build_object('k', 'horas', 'h', ${cfgSql("cita_sinmarcar_h")})) end as cierre`;
/* El aviso de antes: hasta cuándo puede decir algo, qué se cobra o vuelve al cerrarse y, si hay una propuesta sin aceptar, que la puede aceptar. Se manda con su marca (una sola vez, también con
   dos pasadas) y solo si quedó se anota: si el proceso se corta en medio, el plazo empieza en la pasada siguiente, nunca antes de que la persona lo sepa. La que cumpliría los 60 días antes de
   cerrarse no se avisa: pasa al equipo. */
async function avisarCierre(a: Avisos, numero: string | null) {
  const L = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ h: string; id: string; number: string; vez: string; oferta: number | null; el: Limite }>(
    `select h.id::text as h, o.id::text, o.number, floor(extract(epoch from greatest(h.reply_at, ${LISTA_EN})))::bigint::text as vez, case when h.decision = 'alt' and h.agreed_state is null then h.offer_cents end as oferta,
            ${LIMITE_SQL(`(greatest(now(), o.scheduled_at) + ${ESPERA_H})`, "c.timezone")} as el
       from operations o join cities c on c.id = o.city_id join help_requests h on h.operation_id = o.id and h.status = 'answered'
      where ${ES_LISTA} and o.scheduled_at > now() - interval '60 days' + ${ESPERA_H} and not ${AVISADA} and not ${DISPUTA_ABIERTA} and ($1::text is null or o.number = $1) order by o.scheduled_at limit 500`, [numero]))).rows;
  for (const x of L) await (async () => {
    const d = (await txAcceso({ sistema: "barrido-citas" }, (c) => estadoEstimado(c, x.id))).dinero, el = { ...x.el, dias: 9 }; // siempre con la fecha: un aviso se puede leer otro día
    const p: Bi[] = [], marca = `cita_cierra_ayuda:${x.h}:${x.vez}`;
    if (d.cierre.tarjeta > 0) p.push({ es: ` Al cerrarse se cobran ${usd(d.cierre.tarjeta)} a tu tarjeta.`, en: ` Closing it charges ${usd(d.cierre.tarjeta)} to your card.` });
    if (d.vuelve > 0) p.push({ es: ` Al cerrarse vuelven ${usd(d.vuelve)} a tu tarjeta.`, en: ` Closing it returns ${usd(d.vuelve)} to your card.` });
    if (d.cierre.local > 0) p.push({ es: ` En persona le pagas ${usd(d.cierre.local)}.`, en: ` You pay them ${usd(d.cierre.local)} in person.` });
    await a.cliente(x.number, "cita_cierra_ayuda", { cierra: { es: antesDe(el, true), en: antesDe(el, false) }, dinero: { es: p.map((z) => z.es).join(""), en: p.map((z) => z.en).join("") },
      oferta: x.oferta ? { es: ` Te propuso ${usd(x.oferta)} menos: si te sirve, acéptalo en tu solicitud.`, en: ` They offered ${usd(x.oferta)} off: if it works for you, accept it in your request.` } : "" }, { unaVez: marca });
    await db().query(`update help_requests h set close_notice_at = now() from operations o where h.id = $1::bigint and o.id = h.operation_id and h.status = 'answered' and ${ES_LISTA} and not ${AVISADA}
                        and exists (select 1 from notif_once n where n.key = $2 || ':' || h.user_id::text)`, [x.h, marca]);
  })().catch((e) => console.error(`[cierre avisado] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
}
/* De más de 60 días y con la Ayuda contestada: nadie la va a cerrar sola. El caso pasa a la cola de Ayuda del equipo, que decide con los dos. */
async function atascadasAlEquipo(numero: string | null) {
  await txAcceso({ sistema: "barrido-citas" }, async (c) => {
    const L = (await c.query<{ id: string; op: string; biz: string; city: string }>(
      `update help_requests h set status = 'escalated', escalated_at = now(), escalated_by = 'system', updated_at = now() from operations o
        where o.id = h.operation_id and h.status = 'answered' and ${ES_LISTA} and not ${RECIENTE} and ($1::text is null or o.number = $1) returning h.id::text, o.id::text as op, h.business_id as biz, h.city_id as city`, [numero])).rows;
    for (const x of L) {
      await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'normal' on conflict do nothing`, [x.id, x.biz, x.city]);
      await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'help_review', 'system', $2::jsonb)`, [x.op, JSON.stringify({ es: "Lleva más de 60 días lista sin cerrarse: la revisa el equipo de To'Latino. No se cobró nada", en: "Ready for over 60 days without closing: the To'Latino team reviews it. Nothing was charged" })]);
    }
  });
}
async function cerrarListas(a: Avisos, numero: string | null) {
  const vistas: string[] = [];
  for (let k = 0; k < 20; k++) {
    const L = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ id: string; number: string; biz: string; auto: boolean }>(
      `select o.id::text, o.number, o.business_id as biz, o.details->>'rubro' = 'auto' as auto from operations o where ${LISTA} and ($1::text is null or o.number = $1)
          and not (o.id = any($2::bigint[])) order by o.scheduled_at limit 50`, [numero, vistas]))).rows;
    for (const x of L) {
      vistas.push(x.id);
      await cerrarLista(a, x).catch((e) => console.error(`[visita lista] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
    }
    if (L.length < 50) return;
  }
}
async function cerrarLista(a: Avisos, x: { id: string; number: string; biz: string; auto: boolean }) {
  await cobrarAntesDeCerrar(x.id);
  const cerro = await tx(async (c): Promise<false | "sola" | "ayuda"> => {
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [x.biz]);
    await ponerAcceso(c, { sistema: "barrido-citas" });
    if (!(await c.query(`select 1 from operations o where o.id = $1::bigint and ${LISTA} for update of o`, [x.id])).rowCount) return false;
    // La Ayuda también se bloquea y se vuelve a mirar: si en este momento el cliente pide la revisión, gana quien llegó primero.
    const ayuda = !!(await c.query(`select 1 from help_requests where operation_id = $1::bigint and status <> 'resolved' for update`, [x.id])).rowCount;
    if (ayuda && !(await c.query(`select 1 from operations o where o.id = $1::bigint and ${LISTA}`, [x.id])).rowCount) return false;
    if ((await depositoPendiente(c, x.id)) || !(await cerrarCita(c, x.id))) return false;
    await c.query(`insert into operation_events (operation_id, kind, actor, note) values ($1::bigint, 'done', 'system', $2::jsonb)`, [x.id, JSON.stringify(ayuda ? { es: "Se cerró sola: la Ayuda ya estaba contestada y, después del aviso, el cliente no dijo nada más", en: "Closed automatically: the help request had a reply and, after the notice, the client said nothing else" }
      : { es: "Se cerró sola: ya estaba lista y nadie dijo lo contrario", en: "Closed automatically: it was ready and nobody said otherwise" })]);
    await planLiquidar(c, x.id, "system", null);
    await (await import("./recordatorios-veh")).alEntregar(c, x.id); // Auto a domicilio: los recordatorios del carro, en la misma transacción
    return ayuda ? "ayuda" : "sola";
  });
  if (!cerro) return;
  await cobrarLiquidacion(x.id).catch((e) => console.error(`[visita lista] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`)); // el barrido lo reintenta; los avisos salen igual
  await a.cliente(x.number, cerro === "ayuda" ? "cita_cerrada_ayuda" : "cita_cerrada_sola", {}, { unaVez: `cita_cerrada_sola:${x.id}` });
  await a.negocio(x.number, "biz_cita_cerrada_sola", {}, { unaVez: `biz_cita_cerrada_sola:${x.id}` });
}
/* Sigue en la casa o «trabajando» y ya pasaron esas horas: no se cierra sola (nadie dijo que terminó). Se le pregunta al negocio, una vez. */
async function preguntarSiTermino(a: Avisos, numero: string | null) {
  const L = (await txAcceso({ sistema: "barrido-citas" }, (c) => c.query<{ id: string; number: string }>(
    `select o.id::text, o.number from operations o where o.kind = 'appointment' and o.status = 'confirmed' and o.status_detail in ('in', 'work') and ${DOM_SQL} and ($1::text is null or o.number = $1)
        and o.scheduled_at < now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")}) and o.scheduled_at > now() - make_interval(hours => ${cfgSql("cita_sinmarcar_h")} + 72) order by o.scheduled_at limit 500`, [numero]))).rows;
  for (const x of L) await a.negocio(x.number, "biz_cita_trabajo", {}, { unaVez: `biz_cita_trabajo:${x.id}` }).catch((e) => console.error(`[visita abierta] ${x.number}: ${String((e as Error)?.message ?? e).slice(0, 200)}`));
}

/* Las que canceló la app anterior, que no lo anotaba: si siguen cobradas y sin su devolución, su deuda se escribe aquí y la termina barrerDeudas. Con la devolución ya pedida (la llave de
   entonces o la de ahora), no; con una en camino, tampoco: se mira en la vuelta siguiente. Si su aviso ya había salido, no se repite.
   S-82 (24 dic) · También la que canceló el cliente con «no perdió» (perdio en false: a tiempo, sin confirmar, o se le dijo que no costaba). Guardián citaSinPerderSeDevuelve. */
const SIN_PERDER = "(o.cancelled_by = 'user' and o.cancel_reason in ('a_tiempo', 'solicitud', 'tarde') and o.details->>'perdio' = 'false')";
async function anotarDeAntes(numero: string | null) {
  await qAcceso({ sistema: "cobros" }, `insert into refund_dues (operation_id, idem_key, kinds, reason, initiated_by, created_at, told_at)
     select z.id, z.llave, '{deposit}', $2::jsonb->z.motivo, case when z.motivo = 'negocio' then 'business' else 'policy' end, z.cancelled_at, case when z.dicho then now() end
       from (select o.id, o.cancelled_at, o.scheduled_at, p.id as pid, case when o.cancel_reason in ('no_llego', 'negocio', 'no_atendio') then o.cancel_reason else 'cancelada' end as motivo,
                    case o.cancel_reason when 'negocio' then 'cbx-' || o.number when 'no_atendio' then 'ayr-' || (select max(h.id) from help_requests h where h.operation_id = o.id and h.reason = 'noatendio') else 'cx-' || o.number end as llave,
                    exists (select 1 from notifications n where n.ref_kind = 'appointment' and n.ref_id = o.number and n.tpl = any(case o.cancel_reason when 'negocio' then array['cita_biz_cx', 'sal_cita_biz_cx'] when 'no_llego' then array['biz_cita_nollego']
                      when 'no_atendio' then array['cita_noatendio', 'sal_cita_noatendio'] else array['biz_cita_cx', 'biz_pro_cx', 'biz_sal_cx'] end)) as dicho
               from operations o join payments p on p.operation_id = o.id and p.kind = 'deposit'
              where o.kind = 'appointment' and o.status = 'cancelled' and (o.cancel_reason in ('no_llego', 'negocio', 'no_atendio') or (${SIN_PERDER} and not exists (select 1 from disputes di where di.operation_id = o.id and di.status <> 'won')))
                and o.scheduled_at > now() - interval '40 days' and o.scheduled_at < now() + interval '60 days'
                and o.cancelled_at between now() - case when o.cancel_reason = 'no_atendio' then interval '30 days' else interval '10 days' end and now() - interval '5 minutes' and ($1::text is null or o.number = $1) and p.status in ('captured', 'partially_refunded') and p.amount_cents > coalesce(p.refunded_cents, 0)) z
      where z.llave is not null and not exists (select 1 from refund_dues d where d.operation_id = z.id)
        and not exists (select 1 from refunds r where r.payment_id = z.pid and (r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) in (z.llave, z.llave || '-p' || z.pid)))
      order by z.scheduled_at limit 50 on conflict (idem_key) do nothing`, [numero, JSON.stringify({ ...MOTIVO, cancelada: CANCELADA })]);
}
