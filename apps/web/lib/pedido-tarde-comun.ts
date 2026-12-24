/* S-89 (docs/diseno/plan/s89-pedido-que-no-queda-listo.md) · El reloj de un pedido aceptado que llega a su hora sin estar listo (o sin salir, con entrega), y el del
   listo que nadie recoge. Uno solo para el pedido del día y para el encargo: las pantallas, el barrido, la ayuda y la función que cancela preguntan con estas
   mismas condiciones. Sin importaciones que toquen la base. Todo sobre operations o. */
import type { ClaveConfig } from "./config";
import { FRANJA_MIN, horaPared, momentoTexto } from "./encargos-comun";
import { CON_DOORDASH_SQL } from "./entrega-tarde-comun";

type Bi = { es: string; en: string };
/* Cómo queda un pedido que se cierra por esto (operations.cancel_reason). Los dos primeros cuentan en la tasa del negocio (0864); los otros, no. */
export type MotivoTarde = "sin_listo" | "sin_salir" | "dd_tarde";
export const esMotivoTarde = (m: unknown): m is MotivoTarde => m === "sin_listo" || m === "sin_salir" || m === "dd_tarde";
export const MOTIVO_TARDE_L: Record<MotivoTarde | "no_recogido", Bi> = {
  sin_listo: { es: "No estuvo listo a su hora", en: "It was not ready on time" },
  sin_salir: { es: "No salió a su hora", en: "It did not leave on time" },
  dd_tarde: { es: "DoorDash no lo recogió a tiempo", en: "DoorDash did not pick it up in time" },
  no_recogido: { es: "Nadie lo recogió", en: "Nobody picked it up" },
};
/* «las 3:00 PM» si es de hoy; si no, «el vie, 25 de dic, 3:00 PM». Va detrás de «para», «desde» o «hasta». x: hora de la base en el reloj del negocio (AAAA-MM-DD HH:MM). */
export function cuando(x: string, hoy: string): Bi {
  const [f = "", h = ""] = x.split(" "), t = horaPared(h), m = momentoTexto(x);
  return f === hoy ? { es: `${t.startsWith("1:") ? "la" : "las"} ${t}`, en: t } : { es: `el ${m.es}`, en: m.en };
}
export const aLas = (b: Bi): Bi => (b.es.startsWith("el ") ? { es: b.es, en: `on ${b.en}` } : { es: `a ${b.es}`, en: `at ${b.en}` });
/* Las horas que el negocio puede proponer, en minutos desde ahora. Como DoorDash y Uber Eats (de 5 a 60), y para un encargo más largo; 1440 = mañana a la misma hora. */
export const OTRA_HORA_MIN = { pedido: [10, 15, 20, 30, 45, 60], encargo: [30, 60, 120, 180, 1440] } as const;
export const OTRA_HORA_VECES = 2;
export const MISMA_HORA_MANANA = 1440;

const cfgSql = (k: ClaveConfig) => `cfg_int('${k}')`; // como config › cfgSql, que es solo del servidor
const ES_ENCARGO = `exists (select 1 from operation_encargos te where te.operation_id = o.id)`;
const min = (enc: ClaveConfig, normal: ClaveConfig) => `make_interval(mins => case when ${ES_ENCARGO} then ${cfgSql(enc)} else ${cfgSql(normal)} end)`;
/* A qué hora se prometió: el encargo, la suya (con entrega, el final de su franja); lo demás, cuando debía estar listo (con entrega, cuando debía salir). */
export const PROMETIDA_SQL = `coalesce((select o.scheduled_at + case when te.modo = 'delivery' then interval '${FRANJA_MIN} minutes' else interval '0' end from operation_encargos te where te.operation_id = o.id), o.ready_at)`;
/* La que cuenta para el equipo y para cerrarlo solo: la prometida o la que propuso el negocio, la más tarde. */
export const EFECTIVA_SQL = `greatest(${PROMETIDA_SQL}, (select td.new_at from operation_delays td where td.operation_id = o.id))`;
const RECOGIDO = `exists (select 1 from delivery_codes tk where tk.operation_id = o.id and tk.recogido_at is not null)`;
const DRIVE_VIVO = `exists (select 1 from drive_deliveries dd where dd.operation_id = o.id and dd.status not in ('delivered', 'returned', 'cancelled', 'quote_rejected'))`;
/* Aceptado y todavía en manos del negocio: sin «Listo» (para recoger) o sin salir (con entrega). */
export const SIN_LISTO_SQL = `(o.kind = 'order' and o.status = 'confirmed' and coalesce(o.stage, 'preparing') in ('accepted', 'preparing', 'ready') and (coalesce(o.mode, 'pickup') = 'delivery' or coalesce(o.stage, 'preparing') <> 'ready')
  and not ${RECOGIDO} and (not ${CON_DOORDASH_SQL} or ${DRIVE_VIVO}))`;
/* Listo y esperando a DoorDash: el atraso no es del negocio. No se cancela solo (lo ve el equipo) y el viaje lo cancela To'Latino. */
export const ESPERA_DOORDASH_SQL = `(coalesce(o.stage, '') = 'ready' and ${DRIVE_VIVO})`;

export const AVISO_CLIENTE_SQL = min("encargo_tarde_min", "pedido_tarde_min");
/* Nunca antes de que se le haya avisado, aunque en Configuración queden cruzados. */
export const PLAZO_CANCELA_SQL = `greatest(${AVISO_CLIENTE_SQL}, ${min("encargo_tarde_min", "pedido_tarde_cancela_min")})`;
export const PLAZO_TARDE_EQUIPO_SQL = `greatest(${PLAZO_CANCELA_SQL}, ${min("encargo_tarde_equipo_min", "pedido_tarde_equipo_min")})`;
export const PLAZO_SOLO_SQL = `greatest(${PLAZO_CANCELA_SQL}, case when ${ES_ENCARGO} then make_interval(hours => ${cfgSql("encargo_tarde_auto_h")}) else make_interval(mins => ${cfgSql("pedido_tarde_auto_min")}) end)`;
/* El cliente lo cancela y se le devuelve todo: pasado el plazo desde la hora prometida; en cuanto el negocio propone otra hora (puede decir que no); y, si aceptó
   esa hora, otra vez cuando también pasa. «Seguir esperando» no se lo quita. */
export const CLIENTE_CANCELA_SQL = `(${SIN_LISTO_SQL} and coalesce((select case when td.accepted_at is not null then now() >= td.new_at + ${AVISO_CLIENTE_SQL} else td.new_at is not null or now() >= ${PROMETIDA_SQL} + ${PLAZO_CANCELA_SQL} end
    from operation_delays td where td.operation_id = o.id), now() >= ${PROMETIDA_SQL} + ${PLAZO_CANCELA_SQL}))`;
/* Se cancela solo: nadie contestó en el plazo o, en un pedido del día, el negocio ya cerró. Nunca sin haberle avisado antes con tiempo (si el barrido estuvo
   parado, primero avisa), ni lo que espera a DoorDash. */
const CERRO_SQL = `(not ${ES_ENCARGO} and now() >= ${EFECTIVA_SQL} + ${PLAZO_CANCELA_SQL}
  and (select negocio_abierto(o.business_id, (${EFECTIVA_SQL} at time zone tc.timezone)::timestamp) and not negocio_abierto(o.business_id, (now() at time zone tc.timezone)::timestamp) from cities tc where tc.id = o.city_id))`;
export const SE_CANCELA_SOLO_SQL = `(${SIN_LISTO_SQL} and not ${ESPERA_DOORDASH_SQL} and (now() >= ${EFECTIVA_SQL} + ${PLAZO_SOLO_SQL} or ${CERRO_SQL})
  and exists (select 1 from operation_delays td where td.operation_id = o.id and td.warned_at <= now() - ${PLAZO_CANCELA_SQL}))`;
/* Por qué se cierra: lo que faltó. Con el viaje de DoorDash ya cancelado por esto mismo (un reintento), sigue siendo por DoorDash. */
export const MOTIVO_TARDE_SQL = `(case when ${ESPERA_DOORDASH_SQL} or exists (select 1 from drive_closures tk where tk.operation_id = o.id and tk.order_cancelled and tk.closing = 'tolatino_cancel') then 'dd_tarde'
  when o.stage = 'ready' then 'sin_salir' else 'sin_listo' end)`;
/* El negocio propone otra hora: desde la prometida (un encargo, desde tres horas antes), hasta dos veces, y otra solo cuando la anterior ya pasó.
   Con DoorDash ya pedido no: su Dasher ya tiene su hora (como DoorDash y Uber Eats, que solo dejan mover la hora antes de que alguien vaya por él). */
export const PROPONE_SQL = `(${SIN_LISTO_SQL} and not ${DRIVE_VIVO} and now() >= ${PROMETIDA_SQL} - case when ${ES_ENCARGO} then interval '3 hours' else interval '0' end
  and not exists (select 1 from operation_delays td where td.operation_id = o.id and (td.times >= ${OTRA_HORA_VECES} or td.new_at > now())))`;

/* ── Listo y nadie lo recoge ── */
export const SIN_RECOGER_SQL = `(o.kind = 'order' and o.status = 'confirmed' and o.stage = 'ready' and coalesce(o.mode, 'pickup') <> 'delivery')`;
/* Desde cuándo espera: desde que está listo o desde su hora, lo que sea después. */
export const ESPERA_DESDE_SQL = `greatest(coalesce((select max(tv.at) from operation_events tv where tv.operation_id = o.id and tv.kind = 'ready'), o.updated_at), ${PROMETIDA_SQL})`;
export const NADIE_DESDE_SQL = `(${ESPERA_DESDE_SQL} + make_interval(mins => ${cfgSql("sinrecoger_aviso_min")}))`;
export const SE_CIERRA_SQL = `(${ESPERA_DESDE_SQL} + greatest(make_interval(hours => ${cfgSql("sinrecoger_cierra_h")}), make_interval(mins => ${cfgSql("sinrecoger_aviso_min")}) + interval '2 hours'))`;
/* Lo que su propia página y la del panel dicen de uno que se cerró por esto. */
export type CierreTarde = { m: MotivoTarde | "no_recogido"; por: "user" | "system" | "business" | "admin"; dinero: Bi };
/* «No estaba listo» en la ayuda: dice «Listo» y no lo está, va tarde y ya se puede cancelar, o se cerró diciendo que nadie lo recogió (7 días). */
export const NO_RECOGIDO_SQL = `(o.kind = 'order' and o.status = 'cancelled' and o.cancel_reason = 'no_recogido' and o.cancelled_at > now() - interval '7 days')`;
export const NO_ESTABA_LISTO_SQL = `(${SIN_RECOGER_SQL} and now() >= ${PROMETIDA_SQL} or ${CLIENTE_CANCELA_SQL} or ${NO_RECOGIDO_SQL})`;

/* Lo que ve el cliente en su pedido y el negocio en su panel. Las horas ya vienen en palabras y en el reloj del negocio. */
export type TardeCliente = { era: Bi; nueva: Bi | null; hora: Bi | null; dd: boolean; visto: string | null; paso: boolean; veces: number; acepto: boolean; espera: boolean; puede: boolean; desde: Bi | null; sola: Bi | null };
export type TardePanel = { era: Bi; dd: boolean; paso: boolean; nueva: Bi | null; acepto: boolean; espera: boolean; puede: boolean; desde: Bi | null; sola: Bi | null; propone: { min: number; hora: Bi }[] };
export type SinRecoger = { hasta: Bi; puede: boolean; desde: Bi; alcohol: boolean };
