import "server-only";
import { soloCobros } from "./aviso-dinero";
import type { PoolClient } from "pg";
import { ponerAcceso, qAcceso, txAcceso } from "./acceso-db";
import { VIAJE_MARCADO } from "./ayuda-etapa";
import { Fallos, porTandas } from "./barrido-uno";
import { devolverAlCancelar } from "./cobros";
import { COLA_AYUDA_SQL } from "./colas";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import { dineroAlCancelar, dineroAlCancelarCliente, dineroAlNegocio, type DevCancelar } from "./devolucion-cancelar";
import { cerrarAlertaSola } from "./dinero-alertas";

/* 23 dic (Transporte TR-1; reglas 1 a 7 y 13 de docs/diseno/plan/transporte-tr1-dinero-salidas.md) · Las salidas de un viaje, una caja o una mudanza que no son «llegó»:
   - alCancelarViaje: qué pasa si el cliente cancela AHORA. La misma cuenta la usan la acción (viajes › viajeCliente) y la pantalla (viajes › viajeVista).
   - candadoViaje: el orden de todos: primero la salida (el mismo candado que «Salió» y cancelar la salida) y después la reserva. A la vez, gana uno.
   - cancelarEntero: la ÚNICA que cancela algo confirmado devolviendo todo (el negocio, «no llegó», sin servicio, el equipo). El dinero va después de guardar
     (devolverEntero), con una llave por reserva y motivo: una sola devolución, la pida quien la pida.
   - alEquipo: el negocio marcó «Salió» o «Abordó» y el cliente dice que no llegó: no vuelve solo, lo decide el equipo.
   - barrerSalidasViaje: los avisos, la pregunta «¿Llegaste bien?», el cierre de lo que nadie marcó y el dinero que faltó pedir.
   Este archivo no importa viajes.ts (él importa este): los avisos llegan como argumento. Guardián salidasDelViaje. */
type Bi = { es: string; en: string };

/* ── El reloj ── (o = operations). Sale: la hora de la salida, o la nueva si va tarde. */
const SALE_SQL = `coalesce((select coalesce(r.late_until, r.run_at) from trip_runs r where r.id = entero_o_nulo(o.details->>'run')), o.scheduled_at)`;
const FIN_SQL = `(${SALE_SQL} + make_interval(mins => coalesce(o.duration_min, 60)))`;
const ESPERA_SQL = `(case when o.details->>'k' <> 'priv' then ${cfgSql("viaje_nollego_salida_min")}
    when exists (select 1 from subcategorias_vivas s where s.id = item_subcategoria(entero_o_nulo(o.details->>'svcId')) and s.business_type = 'air') then ${cfgSql("viaje_nollego_aero_min")}
    else ${cfgSql("viaje_nollego_priv_min")} end)`;
/* El negocio ya marcó algo de este viaje: salió, recogió, abordó o «no se presentó». */
const MARCADO_SQL = VIAJE_MARCADO;
/* Para el select de una reserva (alias o y c = cities). */
export const SALIDA_VIAJE_SQL = `floor(extract(epoch from now() - ${SALE_SQL}) / 60)::int as tarde_min, ${ESPERA_SQL} as espera_min, ${MARCADO_SQL} as marcado, negocio_se_fue(o.business_id) as se_fue,
       to_char((${SALE_SQL} + make_interval(mins => ${ESPERA_SQL})) at time zone c.timezone, 'FMHH12:MI AM') as desde, now() > greatest(${FIN_SQL}, ${SALE_SQL} + make_interval(mins => ${ESPERA_SQL})) + make_interval(hours => ${cfgSql("viaje_marca_h")}) as termino,
       coalesce(o.confirmed_at > now() - make_interval(mins => ${cfgSql("viaje_gracia_min")}) and o.scheduled_at - o.sent_at < interval '24 hours', false) as gracia`;
export type RelojViaje = { tarde_min: number; espera_min: number; marcado: boolean; se_fue: boolean; desde: string; termino: boolean; gracia: boolean };

/* ── Si el cliente cancela ahora ── */
export type RazonCx = "solicitud" | "a_tiempo" | "gracia" | "tarde" | "no_llego" | "sin_servicio";
export type SalidaViaje = {
  puede: boolean; razon: RazonCx;
  mitad: number;       // lo que se cobra por cancelar tarde (la mitad, hacia abajo); 0 en todo lo demás
  noLlego: "espera" | "cancela" | "equipo" | null; // pasada la hora: todavía hay que esperar · ya puede cancelar y vuelve todo · el negocio marcó que salió: lo ve el equipo
  desde: string;       // la hora en que se abre
  pregunta: boolean;   // terminó hace rato y nadie lo marcó: «¿Llegaste bien?»
  llegue: boolean;     // el cliente ya puede decir «Llegué bien» (la caja la cierra el negocio)
};
export function alCancelarViaje(o: RelojViaje & { status: string; detail: string | null; tot: number; hours_to: number; det: Record<string, unknown> }): SalidaViaje {
  const conf = o.status === "confirmed", caja = o.det.k === "caja";
  const vencio = conf && o.tarde_min >= o.espera_min;
  // Pasado el rato de marcarlo, nadie sabe si se dio: un «no llegó» tan tarde lo mira el equipo, no vuelve solo.
  const equipo = vencio && (o.marcado || o.termino);
  const razon: RazonCx = !conf ? "solicitud" : o.se_fue ? "sin_servicio" : vencio ? "no_llego" : o.hours_to >= 24 ? "a_tiempo" : o.gracia ? "gracia" : "tarde";
  return { puede: ["pending", "change_proposed"].includes(o.status) || (conf && !o.marcado && (!equipo || o.se_fue)), razon, mitad: razon === "tarde" && o.tot > 0 ? Math.floor(o.tot / 2) : 0,
    // La caja ya recogida tiene su fecha prometida: no es «no ha llegado».
    noLlego: !conf || o.tarde_min < 0 || (caja && o.marcado) ? null : !vencio ? "espera" : equipo ? "equipo" : "cancela", desde: o.desde, pregunta: conf && !caja && o.termino, llegue: conf && !caja && o.tarde_min >= 0 };
}

/* ── Escribir ── */
export async function candadoViaje(c: PoolClient, numero: string): Promise<void> {
  // También la salida propuesta: aceptarla toma sus asientos, y dos a la vez en orden distinto se trabarían.
  const L = (await c.query<{ run: string }>(`select s.run_id::text as run from run_seats s join operations o on o.id = s.operation_id where o.number = $1 and o.kind = 'trip' and s.status in ('held', 'boarded', 'noshow')
    union select p.proposed->>'run' from change_proposals p join operations o on o.id = p.operation_id where o.number = $1 and o.kind = 'trip' and p.status = 'open' and p.proposed->>'run' is not null order by 1`, [numero])).rows;
  for (const x of L) await c.query(`select pg_advisory_xact_lock(hashtext('salida:' || $1))`, [x.run]);
}
export type RazonEntera = "no_llego" | "negocio" | "salida" | "sin_servicio" | "equipo";
const LLAVE: Record<RazonEntera, string> = { no_llego: "vnx", negocio: "vbx", salida: "vsx", sin_servicio: "vfx", equipo: "vax" };
const MOTIVO: Record<RazonEntera, string> = { no_llego: "El negocio no llegó", negocio: "El negocio canceló", salida: "El negocio canceló la salida", sin_servicio: "El negocio ya no da servicio", equipo: "Lo canceló el equipo de To'Latino" };
type RazonVuelve = RazonEntera | "a_tiempo" | "gracia"; // las del cliente que tampoco cobran nada
const VUELVE: Record<RazonVuelve, { llave: string; motivo: string }> = { ...(Object.fromEntries(Object.keys(LLAVE).map((r) => [r, { llave: LLAVE[r as RazonEntera], motivo: MOTIVO[r as RazonEntera] }])) as Record<RazonEntera, { llave: string; motivo: string }>),
  a_tiempo: { llave: "vcx", motivo: "Cancelación a tiempo" }, gracia: { llave: "vcx", motivo: "Cancelación a tiempo" } };
type Quien = { por: "user" | "business" | "admin" | "system"; actorId: string | null };
/* Dentro de la transacción de quien llama, con candadoViaje y la fila bloqueada. false: ya cambió y no se tocó nada. `sinMarcar`: solo si el negocio no marcó que salió. */
export async function cancelarEntero(c: PoolClient, x: { id: string; razon: RazonEntera; motivo?: string; nota: Bi; sinMarcar: boolean } & Quien): Promise<boolean> {
  const u = await c.query(
    `update operations o set status = 'cancelled', cancelled_by = $2, cancelled_at = now(), cancel_reason = $3, details = o.details || $4::jsonb, respond_by = null, updated_at = now()
      where o.id = $1::bigint and o.kind = 'trip' and o.status = 'confirmed' and (not $5::boolean or not ${MARCADO_SQL})`,
    [x.id, x.por, x.razon, JSON.stringify({ cobroMitad: 0, ...(x.motivo ? { motivoNeg: x.motivo } : {}) }), x.sinMarcar]);
  if (!u.rowCount) return false;
  const S = (await c.query<{ run: string; seats: number }>(`update run_seats set status = 'cancelled', updated_at = now() where operation_id = $1::bigint and status in ('held', 'boarded', 'noshow') returning run_id::text as run, seats`, [x.id])).rows;
  for (const s of S) await c.query(`update trip_runs set seats_booked = greatest(0, seats_booked - $2), updated_at = now() where id = $1::bigint`, [s.run, s.seats]);
  await c.query(`update change_proposals set status = 'declined', answered_at = now() where operation_id = $1::bigint and status = 'open'`, [x.id]);
  // Ya vuelve todo: el reclamo de dinero que seguía abierto (no llegó, llegó tarde, me cobraron de más) se cierra con su motivo, para que nadie lo decida después. Los demás
  // (manejo inseguro, equipaje, otro) siguen con el equipo: cancelar no los tapa.
  // Quien del equipo la está decidiendo en este instante tiene su fila: no se espera (se trabarían), la decide.
  const Q = (await c.query<{ id: string; libre: boolean }>(`with q as (select q.id from queue_items q join help_requests h on q.subject_kind = 'help_request' and q.subject_id = h.id::text where h.operation_id = $1::bigint and q.status = 'open'),
      l as (select z.id from queue_items z where z.id in (select id from q) for update skip locked) select q.id::text, q.id in (select id from l) as libre from q`, [x.id])).rows;
  const h = Q.some((z) => !z.libre) ? undefined : (await c.query<{ id: string }>(`update help_requests set status = 'resolved', closed_by = $3, resolved_at = now(), updated_at = now(), resolution = $2 where operation_id = $1::bigint and status <> 'resolved' and reason in ('nollego', 'tarde', 'cobro') returning id::text`,
    [x.id, `${MOTIVO[x.razon]}: vuelve todo lo pagado.`, x.por === "admin" ? "admin" : "system"])).rows[0];
  if (h) await c.query(`update queue_items set status = 'decided', decision = 'cerrada', reason = $2, decided_at = now() where subject_kind = 'help_request' and subject_id = $1 and status = 'open'`, [h.id, MOTIVO[x.razon]]);
  await evento(c, x.id, "cancelled", x.por === "business" ? "member" : x.por, x.actorId, x.nota);
  return true;
}
const evento = (c: PoolClient, id: string, kind: string, actor: string, actorId: string | null, nota: Bi | null = null) =>
  c.query(`insert into operation_events (operation_id, kind, actor, actor_id, note) values ($1::bigint, $2, $3, $4, $5::jsonb)`, [id, kind, actor, actorId, nota ? JSON.stringify(nota) : null]);

/* Todo lo pagado vuelve, después de guardar. Lo retenido se suelta; si al soltarlo resulta que ya estaba cobrado, se devuelve con la misma llave. */
export async function devolverEntero(id: string, numero: string, razon: RazonVuelve, actorId: string | null): Promise<DevCancelar> {
  const x = { actorId, motivo: VUELVE[razon].motivo, idem: `${VUELVE[razon].llave}-${numero}`, por: razon === "equipo" ? "admin" as const : razon === "negocio" || razon === "salida" ? "business" as const : "policy" as const };
  const lee = async () => (await qAcceso<{ id: string; pay: string | null; pid: string | null; amount: number | null; refunded: number | null }>({ sistema: "cobros" },
    `select operation_id::text as id, status as pay, id::text as pid, amount_cents as amount, refunded_cents as refunded from payments where operation_id = $1::bigint and kind = 'full' order by payments.id desc limit 1`, [id])).rows[0];
  const p = await lee();
  if (!p) return { e: "nada", monto: 0 };
  const d = await devolverAlCancelar(p, x);
  if (d.e !== "cobrada") return d;
  const p2 = await lee();
  return p2 ? devolverAlCancelar(p2, x) : d;
}

/* El reclamo del cliente que decide el equipo (el negocio lo ve, pero no lo cierra). Una ayuda de otra cosa ya resuelta se abre otra vez; un «no llegó» ya decidido, no.
   null: ya tiene una solicitud. */
export async function alEquipo(c: PoolClient, x: { id: string; userId: string; nota: Bi; body: string }): Promise<string | null> {
  const h = (await c.query<{ id: string; number: string; biz: string; city: string }>(
    `insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, escalated_at, escalated_by)
     select 'H-' || nextval('help_request_number_seq'), o.id, o.business_id, o.city_id, o.user_id, 'nollego', 'devolver', $3, 'escalated', now(), 'user' from operations o where o.id = $1::bigint and o.user_id = $2::uuid
     on conflict (operation_id) do update set status = 'escalated', escalated_at = now(), escalated_by = 'user', reason = 'nollego', wants = 'devolver', body = left(help_requests.body || ' · ' || excluded.body, 500), decision = null, offer_cents = null,
       resolution = null, resolved_at = null, resolved_by = null, closed_by = null, updated_at = now() where help_requests.status = 'resolved' and help_requests.reason <> 'nollego'
     returning id::text, number, business_id as biz, city_id as city`, [x.id, x.userId, x.body])).rows[0];
  if (!h) return null;
  await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', $1, $2, $3, 'alta' on conflict do nothing`, [h.id, h.biz, h.city]);
  await evento(c, x.id, "help", "user", x.userId, x.nota);
  return h.number;
}

/* El viaje se cierra como hecho: lo confirma el cliente, el equipo o el reloj. La caja solo la cierra una persona. */
export async function cerrarViaje(c: PoolClient, x: { id: string; actor: "user" | "admin" | "system"; actorId: string | null; nota: Bi }): Promise<boolean> {
  const u = await c.query(`update operations set status = 'done', status_detail = 'llego', done_at = now(), updated_at = now() where id = $1::bigint and kind = 'trip' and status = 'confirmed' and ($2::text = 'admin' or details->>'k' is distinct from 'caja')`, [x.id, x.actor]);
  if (!u.rowCount) return false;
  await evento(c, x.id, "run_arrived", x.actor, x.actorId, x.nota);
  return true;
}

/* ── El barrido ── */
export type AvisosViaje = {
  cliente: (numero: string, tpl: string, extra?: Record<string, string | Bi>, unaVez?: string) => Promise<unknown>;
  negocio: (numero: string, tpl: string, extra?: import("./aviso-dinero").VarsNegocio, unaVez?: string) => Promise<unknown>;
};
const HORAS = (k: string) => `make_interval(hours => ${k})`;
const SIN_AYUDA = `not exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved')`;
const ABIERTO = `o.status = 'confirmed' and o.scheduled_at < now()`;
const DATO_PREG = `(o.details->>'preguntado')::timestamptz`;
/* Lo que ya volvió entero (lo decidió el equipo desde Ayuda) no se dio: no se pregunta, y se cierra como cancelado, nunca como «Llegaste». */
/* Lo que nadie marcó: preguntado al cliente y con su tiempo para contestar. Si el negocio ya no da servicio no hace falta preguntar. */
const POR_CERRAR = `${ABIERTO} and o.details->>'k' is distinct from 'caja' and ${FIN_SQL} < now() - ${HORAS(cfgSql("viaje_cierre_h"))} and ${SIN_AYUDA}
        and (negocio_se_fue(o.business_id) or exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status = 'refunded') or ${DATO_PREG} < now() - ${HORAS(`greatest(1, ${cfgSql("viaje_cierre_h")} - ${cfgSql("viaje_pregunta_h")})`)})
        and not exists (select 1 from payments p join refunds r on r.payment_id = p.id where p.operation_id = o.id and r.status = 'pending')`;

export async function barrerSalidasViaje(a: AvisosViaje): Promise<void> {
  const B = new Fallos("viajesSalidas");
  // Pasó la hora y el negocio no marcó «Salió» (la salida por asiento tiene el suyo: viajes › avisarSinSalir). Uno a cada uno, una vez.
  const E = (await db().query<{ number: string; desde: string }>(
    `update operations o set details = o.details || jsonb_build_object('espera', now()), updated_at = now() from cities c
      where c.id = o.city_id and o.kind = 'trip' and ${ABIERTO} and o.details->>'run' is null and not ${MARCADO_SQL} and not (o.details ? 'espera') and o.scheduled_at > now() - interval '6 hours'
        and ${SALE_SQL} < now() - make_interval(mins => ${cfgSql("viaje_aviso_min")})
      returning o.number, to_char((${SALE_SQL} + make_interval(mins => ${ESPERA_SQL})) at time zone c.timezone, 'FMHH12:MI AM') as desde`)).rows;
  await B.cada(E, (x) => `espera ${x.number}`, async (x) => { await a.negocio(x.number, "biz_viaje_espera", { desde: x.desde }); await a.cliente(x.number, "viaje_sin_llegar", { desde: x.desde }); });
  // Terminó y sigue abierto: se le recuerda al negocio, y después se le pregunta al cliente. Con una ayuda abierta no se pregunta.
  const R = (await db().query<{ number: string }>(
    `update operations o set details = o.details || jsonb_build_object('recordado', now()), updated_at = now() where o.kind = 'trip' and ${ABIERTO} and o.details->>'k' is distinct from 'caja' and not (o.details ? 'recordado')
        and ${FIN_SQL} < now() - make_interval(hours => ${cfgSql("viaje_marca_h")}) returning o.number`)).rows;
  await B.cada(R, (x) => `recordar ${x.number}`, (x) => a.negocio(x.number, "biz_viaje_sinmarcar", {}, `biz_viaje_sinmarcar:${x.number}`));
  const P = (await qAcceso<{ number: string }>({ sistema: "barrido-viajes" },
    `update operations o set details = o.details || jsonb_build_object('preguntado', now()), updated_at = now() where o.kind = 'trip' and ${ABIERTO} and o.details->>'k' is distinct from 'caja' and not (o.details ? 'preguntado')
        and ${FIN_SQL} < now() - make_interval(hours => ${cfgSql("viaje_pregunta_h")}) and ${SIN_AYUDA} and not exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status = 'refunded') and not negocio_se_fue(o.business_id) returning o.number`)).rows;
  await B.cada(P, (x) => `preguntar ${x.number}`, (x) => a.cliente(x.number, "viaje_bien", {}, `viaje_bien:${x.number}`));
  await porTandas(B, 50, porCerrar, (x) => x.id, (x) => sinMarcar(a, x));
  await porTandas(B, 50, porDevolver, (x) => x.id, async (x) => {
    const d = await devolverEntero(x.id, x.number, x.razon, null), t = dineroAlCancelar(d);
    if (x.razon === "a_tiempo" || x.razon === "gracia") {
      await a.cliente(x.number, "viaje_cx", { dinero: dineroAlCancelarCliente(d) }, `viaje_reparado:${x.number}`); await a.negocio(x.number, "biz_viaje_cx", {}, `viaje_reparado:${x.number}`);
    } else if (x.razon === "no_llego") await a.negocio(x.number, "biz_viaje_nollego", { dinero: soloCobros(dineroAlNegocio(d)) }, `viaje_reparado:${x.number}`);
    else await a.cliente(x.number, x.razon === "sin_servicio" ? "viaje_sin_servicio" : x.razon === "salida" ? "viaje_cancelada" : x.razon === "equipo" ? "viaje_equipo_cx" : "viaje_neg_cx", { motivo: x.motivo ?? "", dinero: t }, `viaje_reparado:${x.number}`);
  });
  await porTandas(B, 50, restoTarde, (x) => x.id, async (x) => {
    const d = await devolverAlCancelar({ id: x.id, pay: x.pay, pid: x.pid, amount: x.amount, refunded: x.refunded }, { actorId: null, motivo: "Cancelación tarde: el resto que faltaba", idem: `vcx-${x.number}`, por: "policy", seQueda: x.queda });
    if (d.e === "hecha" || d.e === "en_camino") await cerrarAlertaSola("refund_stuck", `cancelacion:vcx-${x.number}`, { es: "La otra devolución terminó y esta ya se pidió", en: "The other refund finished and this one was requested" });
  });
  B.fin();
}
const porCerrar = (vistos: string[]) => txAcceso({ sistema: "barrido-viajes" }, async (c) => (await c.query<{ id: string; number: string }>(
  `select o.id::text, o.number from operations o where o.kind = 'trip' and ${POR_CERRAR} and not (o.id = any ($1::bigint[])) order by o.scheduled_at, o.id limit 50`, [vistos])).rows);
async function sinMarcar(a: AvisosViaje, x: { id: string; number: string }): Promise<void> {
  const que = await tx(async (c): Promise<"cerrado" | "devuelto" | null> => {
    await candadoViaje(c, x.number);
    await ponerAcceso(c, { sistema: "barrido-viajes" });
    const o = (await c.query<{ ido: boolean; vuelto: boolean }>(`select negocio_se_fue(o.business_id) as ido, exists (select 1 from payments p where p.operation_id = o.id and p.kind = 'full' and p.status = 'refunded') as vuelto from operations o where o.id = $1::bigint and o.kind = 'trip' and ${POR_CERRAR} for update of o`, [x.id])).rows[0];
    if (!o) return null;
    if (o.vuelto) { await cancelarEntero(c, { id: x.id, razon: "equipo", sinMarcar: false, por: "system", actorId: null, nota: { es: "Ya se había devuelto todo: queda cancelado", en: "Everything had already been refunded: it stays cancelled" } }); return null; }
    if (o.ido) return (await cancelarEntero(c, { id: x.id, razon: "sin_servicio", sinMarcar: false, por: "system", actorId: null,
      nota: { es: "El negocio ya no da servicio y nadie lo marcó: se cancela y vuelve todo lo pagado", en: "The business no longer operates and nobody marked it: cancelled, and everything paid goes back" } })) ? "devuelto" : null;
    return (await cerrarViaje(c, { id: x.id, actor: "system", actorId: null, nota: { es: "Se cerró solo: nadie dijo que algo salió mal", en: "Closed on its own: nobody said anything went wrong" } })) ? "cerrado" : null;
  });
  if (que === "cerrado") await a.cliente(x.number, "viaje_cerrado", {}, `viaje_cerrado:${x.number}`);
  if (que === "devuelto") await a.cliente(x.number, "viaje_sin_servicio", { dinero: dineroAlCancelar(await devolverEntero(x.id, x.number, "sin_servicio", null)) }, `viaje_reparado:${x.number}`);
}
/* Se canceló devolviendo todo, se guardó, y el proceso se cortó antes de pedir la devolución: se pide, con la misma llave (nunca dos). */
const LLAVE_SQL = `case o.cancel_reason when 'no_llego' then 'vnx-' when 'negocio' then 'vbx-' when 'salida' then 'vsx-' when 'sin_servicio' then 'vfx-' when 'equipo' then 'vax-' when 'a_tiempo' then 'vcx-' when 'gracia' then 'vcx-' end || o.number`; // las mismas de VUELVE
// La que tiene su deuda escrita (S-126) la termina lib/devolucion-sola.ts: aquí no se pide otra.
const porDevolver = async (vistos: string[]) => (await qAcceso<{ id: string; number: string; razon: RazonVuelve; motivo: string | null }>({ sistema: "cobros" },
  `select o.id::text, o.number, o.cancel_reason as razon, o.details->>'motivoNeg' as motivo from operations o join payments p on p.operation_id = o.id and p.kind = 'full'
    where o.kind = 'trip' and o.status = 'cancelled' and o.cancel_reason in ('no_llego', 'negocio', 'salida', 'sin_servicio', 'equipo', 'a_tiempo', 'gracia') and o.cancelled_at between now() - interval '10 days' and now() - interval '5 minutes'
      and p.status in ('captured', 'partially_refunded') and p.amount_cents > coalesce(p.refunded_cents, 0) and not (o.id = any ($1::bigint[]))
      and not exists (select 1 from refund_dues d where d.operation_id = o.id)
      and not exists (select 1 from refunds r where r.payment_id = p.id and (r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) = ${LLAVE_SQL}))
    order by o.cancelled_at, o.id limit 50`, [vistos])).rows;
/* Canceló tarde con otra devolución de ese cobro en camino: la del resto no se pudo ni anotar (su alerta refund_stuck). Terminada la otra, se pide, con la misma llave y
   dejando lo que se queda el negocio (cobroMitad). Si alguien del equipo ya tomó o cerró esa alerta, la lleva esa persona. */
const restoTarde = async (vistos: string[]) => (await qAcceso<{ id: string; number: string; pay: string; pid: string; amount: number; refunded: number; queda: number }>({ sistema: "cobros" },
  `select o.id::text, o.number, p.status as pay, p.id::text as pid, p.amount_cents as amount, p.refunded_cents as refunded, (o.details->>'cobroMitad')::int as queda
     from operations o join payments p on p.operation_id = o.id and p.kind = 'full' join money_alerts a on a.kind = 'refund_stuck' and a.subject_id = 'cancelacion:vcx-' || o.number
    where o.kind = 'trip' and o.status = 'cancelled' and o.cancel_reason = 'tarde' and o.cancelled_at between now() - interval '10 days' and now() - interval '5 minutes'
      and p.status in ('captured', 'partially_refunded') and (o.details->>'cobroMitad')::int > 0 and p.amount_cents - p.refunded_cents > (o.details->>'cobroMitad')::int
      and not exists (select 1 from money_alert_notes n where n.alert_id = a.id)
      and not exists (select 1 from refunds r where r.payment_id = p.id and (r.status = 'pending' or split_part(r.idem_key, '~fallida-', 1) = 'vcx-' || o.number)) and not (o.id = any ($1::bigint[]))
    order by o.cancelled_at, o.id limit 50`, [vistos])).rows;
