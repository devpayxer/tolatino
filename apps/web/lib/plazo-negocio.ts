import "server-only";
import type { Q } from "./citas";
import { cfgSql } from "./config";
import { db } from "./db";
import type { Limite, PlazoVista } from "./plazo-txt";

/* 23 dic (Hogar H-1b; docs/diseno/plan/plazo-del-negocio.md) · El plazo que tiene un negocio para contestar: cuenta solo con el local abierto. La única puerta desde la app a las
   funciones de la base (0596: plazo_negocio y plazo_cita, que lleva los topes de una cita). Nadie más suma horas: el plazo se calcula DENTRO del mismo insert o update, con el reloj de la
   base, y se guardan con él operations.answer_from (desde cuándo corre el tiempo de respuesta) y answer_h (con cuántas horas se envió). Si el negocio cambia su horario después, la base lo alarga
   sola (0597), con esas horas.
   Los textos, reglas y casos: pruebas/e2e/plazo-negocio.cjs (la cuenta) y plazo-citas.cjs (por el servidor). */

/* ── Para escribir. Los argumentos son parámetros ($n) o columnas de quien arma la consulta, nunca texto de afuera. ── */
/* Un día y unos minutos del día, en la hora de la ciudad. */
export const EN = (ymd: string, m: string, tz: string) => `((${ymd}::date + make_interval(mins => ${m}::int)) at time zone ${tz})`;
/* La primera línea de un insert: `with z as (…)`; después, «(select vence from z)», «(select abre from z)» y «(select horas from z)». Solo se calcula si se usa. */
export const PLAZO_CITA = (biz: string, hora: string) => `with z as materialized (select vence, abre, horas from plazo_cita(${biz}, ${hora}))`;
/* El cambio de hora que pide el cliente en una cita confirmada: el plazo del negocio, antes de la primera de las dos horas (la de ahora y la que pide). */
export const PLAZO_CAMBIO = (biz: string, vieja: string, nueva: string) => `(select vence from plazo_cita(${biz}, least(${vieja}, ${nueva})))`;

/* Un plazo en horas (un encargo con fecha): menos de 24, con el local abierto; 24 o más, de reloj y al menos plazo_min_abierto_h con el local abierto (regla 5).
   Nunca después de `tope` ni de las 144 horas que aguanta lo retenido. */
export const PLAZO_HORAS = (biz: string, h: string, tope: string) =>
  `(select vence from plazo_negocio(${biz}, now(), (case when ${h}::int >= 24 then cfg_int('plazo_min_abierto_h') else ${h}::int end) * 60, least(${tope}, cita_tope_envio(now())), case when ${h}::int >= 24 then now() + make_interval(hours => ${h}::int) end))`;
/* Un pedido de Comida: estos minutos con el local abierto. El tope lo arma lib/pedir.ts › topeResponder. */
export const PEDIDO_MIN = 10;
/* Un plazo por horas, de los que no son una cita (un pedido de mayoreo): los minutos abiertos que pide y, si son 24 h o más, el suelo de reloj. La misma regla de plazo_cita (0596). `h`: un
   parámetro o columna con las horas, nunca texto de afuera. */
export const ABIERTO_MIN = (h: string) => `(case when ${h}::int >= 24 then cfg_int('plazo_min_abierto_h') else ${h}::int end) * 60`;
export const PISO_RELOJ = (h: string) => `case when ${h}::int >= 24 then now() + make_interval(hours => ${h}::int) end`;

/* ── Lo que tardó en contestar, en minutos (con «o» = operations y answered_at puesto) ── Desde que empezó a contar (la apertura, si pidieron con el local cerrado); contestada antes, 0. */
export const RESPUESTA_MIN = `(greatest(0, extract(epoch from o.answered_at - coalesce(o.answer_from, o.sent_at))) / 60)`;

/* ── Al mover una solicitud sin contestar ── El tope se mide desde que se envió: si ya casi se cumplió, la hora nueva no le daría tiempo a nadie. */
const MIN_MOVER = 30;
export const CABE_MOVER = `cita_tope_envio(sent_at) > now() + interval '${MIN_MOVER} minutes'`;
export async function noCabeMover(c: Q, id: string): Promise<{ es: string; en: string } | null> {
  const r = (await c.query<{ no: boolean }>(`select status = 'pending' and coalesce(respond_by > now(), true) and not (${CABE_MOVER}) as no from operations where id = $1::bigint`, [id])).rows[0];
  return r?.no ? { es: "Esta solicitud lleva casi 6 días esperando y ya no se puede mover. Cancélala, sin costo, y pide otra vez con la hora nueva.", en: "This request has been waiting almost 6 days and can no longer be moved. Cancel it, at no cost, and ask again with the new time." } : null;
}

/* ── La Ayuda y «No me atendieron» (0598, regla 10) ── El plazo lo guarda la base al pedir y al ampliar (help_requests.respond_by, plazo_ayuda); aquí solo se lee. Vacía: las horas de
   reloj de antes. `h`: el alias con su punto, o nada. */
export const AYUDA_VENCE = (h: string) => `coalesce(${h}respond_by, coalesce(${h}widened_at, ${h}created_at) + make_interval(hours => cfg_int('ayuda_negocio_h')))`;
/* Ya venció. La primera condición es la del índice (0598); la segunda, la exacta. */
export const AYUDA_VENCIDA = (h: string) => `(coalesce(${h}respond_by, ${h}widened_at, ${h}created_at) <= now() and coalesce(${h}respond_by, coalesce(${h}widened_at, ${h}created_at) + make_interval(hours => cfg_int('ayuda_negocio_h'))) <= now())`;
/* Las horas que tiene de verdad para contestar: las de una solicitud ya pedida, y las que tendría si se pide ahora. */
export const AYUDA_HORAS = (h: string) => `ceil(extract(epoch from coalesce(${h}respond_by, coalesce(${h}widened_at, ${h}created_at) + make_interval(hours => cfg_int('ayuda_negocio_h'))) - coalesce(${h}widened_at, ${h}created_at)) / 3600)::int`;
export const AYUDA_HORAS_AHORA = (biz: string) => `ceil(extract(epoch from plazo_ayuda(${biz}) - now()) / 3600)::int`;
export const horasAyudaAhora = async (negocio: string, c: Q = db()) => (await c.query<{ h: number }>(`select ${AYUDA_HORAS_AHORA("$1")} as h`, [negocio])).rows[0]!.h;

/* ── Para leer: lo que se le dice al cliente ── La hora límite con su día (lib/plazo-txt.ts); nula si la columna está vacía. */
export const LIMITE_SQL = (col: string, tz: string) =>
  `json_build_object('h', to_char(${col} at time zone ${tz}, 'FMHH12:MI AM'), 'dias', (${col} at time zone ${tz})::date - (now() at time zone ${tz})::date, 'ymd', (${col} at time zone ${tz})::date::text)`;
export type PlazoCita = {
  hasta: Limite;          // hasta cuándo contesta el negocio
  abierto: boolean;       // ahora mismo cuenta: está abierto (y no son las horas en que los avisos callan)
  abre: Limite | null;    // cuándo abre, si está cerrado; nulo: no abre en 14 días
  margen: number;         // los minutos con el local abierto que le quedan para contestar antes de que la cita ya no dé tiempo; 0 si vence antes de abrir
  poco: boolean;          // menos de 30: puede que no alcance a confirmar, y se dice ANTES de enviar
  conHorario: boolean;    // el negocio puso su horario
};
const POCO_MIN = 30;
type Fila = { hasta: Limite; abierto: boolean; abre: Limite | null; margen: number; hor: boolean };
const vista = (r: Fila | undefined): PlazoCita | null => (r ? { hasta: r.hasta, abierto: r.abierto, abre: r.abierto ? null : r.abre, margen: r.margen, poco: r.margen < POCO_MIN, conHorario: r.hor } : null);
const VISTA = (hasta: string) => `select ${LIMITE_SQL(hasta, "x.tz")} as hasta, coalesce(z.abre <= now(), false) as abierto, case when z.abre is not null then ${LIMITE_SQL("z.abre", "x.tz")} end as abre,
            case when z.abre >= ${hasta} then 0 else coalesce(z.abiertos_min, 0) end as margen, z.con_horario as hor`;

/* ANTES de enviar: qué plazo tendría el negocio si se envía ahora. `i` y `m`: el día (0 = hoy) y los minutos de la hora elegida; sin ellos, todavía no la eligió. `cambia`: la cita propia
   que se está moviendo (la solicitud conserva su envío; la confirmada mira también su hora de ahora). */
export async function plazoAntesDeEnviar(negocio: string, i: number | null, m: number | null, cambia: { userId: string; numero: string } | null = null, c: Q = db()): Promise<PlazoCita | null> {
  return vista((await c.query<Fila>(
    `with x as (select b.id, coalesce(ci.timezone, 'America/New_York') as tz from businesses b left join cities ci on ci.id = b.city_id where b.id = $1),
          h as (select case when $2::int is not null and $3::int is not null then ((now() at time zone x.tz)::date + $2::int + make_interval(mins => $3::int)) at time zone x.tz end as at from x),
          o as (select status, scheduled_at, sent_at from operations where number = $4 and user_id = $5::uuid and business_id = $1 and kind = 'appointment')
     ${VISTA("z.vence")}
       from x cross join h left join o on true
      cross join lateral plazo_cita(x.id, case when o.status = 'confirmed' then least(o.scheduled_at, h.at) else h.at end, case when o.status = 'pending' then o.sent_at else now() end) z`,
    [negocio, i, m, cambia?.numero ?? null, cambia?.userId ?? null])).rows[0]);
}
/* Comida: hasta cuándo contestarían un pedido enviado ahora. `tope`: los minutos del día (reloj del negocio) de los que no pasa. */
export type PlazoPedido = { hasta: Limite; abierto: boolean; abre: Limite | null };
export async function plazoPedidoAhora(negocio: string, ymd: string, tope: number, tz: string): Promise<PlazoPedido | null> {
  const r = (await db().query<PlazoPedido>(
    `select ${LIMITE_SQL("z.vence", "$4")} as hasta, coalesce(z.abre <= now(), false) as abierto, case when z.abre is not null then ${LIMITE_SQL("z.abre", "$4")} end as abre
       from plazo_negocio($1, now(), ${PEDIDO_MIN}, ${EN("$2", "$3", "$4")}) z`, [negocio, ymd, tope, tz])).rows[0];
  return r ? { ...r, abre: r.abierto ? null : r.abre } : null;
}
/* Ya enviada: la hora límite que se guardó, si el negocio está abierto ahora y cuánto le queda abierto hasta una hora antes de la cita (no hasta la hora límite: en la última media
   hora de su plazo, una cita de la semana que viene sigue diciendo hasta cuándo contestan). Solo la solicitud viva que espera al negocio (y suya: quien llama la lee por persona). */
export async function plazoDeSolicitud(opId: string, c: Q = db()): Promise<PlazoCita | null> {
  return vista((await c.query<Fila>(
    `with x as (select o.business_id as id, o.respond_by, o.scheduled_at, coalesce(ci.timezone, 'America/New_York') as tz from operations o left join cities ci on ci.id = o.city_id
                 where o.id = $1::bigint and o.kind = 'appointment' and o.status = 'pending' and o.respond_by is not null and coalesce(o.status_detail, '') <> 'seg')
     ${VISTA("x.respond_by")} from x cross join lateral plazo_negocio(x.id, now(), 1, greatest(x.respond_by, x.scheduled_at - interval '60 minutes'), null, true) z`, [opId])).rows[0]);
}

/* Una mesa pedida ahora (lib/reservas.ts): cuándo contestaría el restaurante. De noche también cuenta si está abierto (regla 3b: comida y mesas no usan p_despierto). `tope`: la hora de la mesa, si ya se eligió. */
export async function plazoMesa(negocio: string, min: number, tope: string | null = null, c: Q = db()): Promise<PlazoVista | null> {
  return (await c.query<PlazoVista>(
    `select ${LIMITE_SQL("z.vence", "x.tz")} as hasta, coalesce(z.abre <= now(), false) as abierto, case when z.abre > now() then ${LIMITE_SQL("z.abre", "x.tz")} end as abre,
            coalesce(z.abre > now() and z.vence < z.abre + interval '10 minutes', false) as poco
       from (select b.id, coalesce(ci.timezone, 'America/New_York') as tz from businesses b left join cities ci on ci.id = b.city_id where b.id = $1) x
      cross join lateral plazo_negocio(x.id, now(), $2::int, $3::timestamptz, null, false) z`, [negocio, min, tope])).rows[0] ?? null;
}

/* El plazo de una visita o una prueba de manejo (lib/visitas-inm.ts): las horas de Configuración con el local abierto y nunca después de una hora antes. ok: queda más de media hora para contestar. */
export async function plazoVisita(c: Q, negocio: string, hora: string): Promise<{ rb: string; abre: string | null; ok: boolean }> {
  return (await c.query<{ rb: string; abre: string | null; ok: boolean }>(
    `select vence::text as rb, abre::text as abre, vence > now() + interval '30 minutes' as ok from plazo_negocio($1, now(), cfg_int('vis_responder_h') * 60, $2::timestamptz - interval '1 hour')`, [negocio, hora])).rows[0]!;
}

/* ── Para los avisos al negocio (0599) ── «las 4:30 PM del 26/12» / «4:30 PM on 12/26»: con su día siempre, porque un aviso se puede leer al día siguiente. */
export const venceTxt = (x: Limite) => ({ es: `${/^1:/.test(x.h) ? "la" : "las"} ${x.h} del ${Number(x.ymd.slice(8, 10))}/${Number(x.ymd.slice(5, 7))}`, en: `${x.h} on ${Number(x.ymd.slice(5, 7))}/${Number(x.ymd.slice(8, 10))}` });
/* La hora límite de la solicitud sin contestar o, si el cliente pidió cambiar una confirmada, la de ese cambio. Nulo si no hay ninguna viva. */
export async function venceDeAviso(numero: string, c: Q = db()): Promise<{ vence?: { es: string; en: string } }> {
  const r = (await c.query<{ v: Limite | null }>(
    `select case when x.at is not null then ${LIMITE_SQL("x.at", "x.tz")} end as v
       from (select coalesce((select p.respond_by from change_proposals p where p.operation_id = o.id and p.side = 'customer' and p.status = 'open' order by p.id desc limit 1),
                             case when o.status = 'pending' then o.respond_by end) as at, coalesce(ci.timezone, 'America/New_York') as tz
               from operations o left join cities ci on ci.id = o.city_id where o.number = $1 and o.kind in ('appointment', 'order', 'table')) x`, [numero])).rows[0];
  return r?.v ? { vence: venceTxt(r.v) } : {};
}
