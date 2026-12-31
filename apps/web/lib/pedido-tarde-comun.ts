/* S-89 (docs/diseno/plan/s89-pedido-que-no-queda-listo.md) · El reloj de un pedido aceptado que llega a su hora sin estar listo (o sin salir, con entrega), y el del
   listo que nadie recoge. Uno solo para el pedido del día y para el encargo: las pantallas, el barrido, la ayuda y la función que cancela preguntan con estas
   mismas condiciones. Sin importaciones que toquen la base. Todo sobre operations o. */
import type { ClaveConfig } from "./config";
import { CAPTURA_TERMINAL_SQL } from "./deposito-comun";
import { diaTexto, FRANJA_MIN, franjaTexto, horaPared, momentoTexto } from "./encargos-comun";
import { CON_DOORDASH_SQL } from "./entrega-tarde-comun";

type Bi = { es: string; en: string };
/* Cómo queda un pedido que se cierra por esto (operations.cancel_reason). Los dos primeros cuentan en la tasa del negocio (0864); los otros, no. */
export type MotivoTarde = "sin_listo" | "sin_salir" | "dd_tarde" | "sin_pago";
export const esMotivoTarde = (m: unknown): m is MotivoTarde => m === "sin_listo" || m === "sin_salir" || m === "dd_tarde" || m === "sin_pago";
/* Cerrado por el reloj (el sistema o quien pidió). sin_pago también lo elige el negocio al cancelar (pedido-cancelar.ts): ese lleva su propio texto. */
export const CERRO_RELOJ_SQL = `(o.cancel_reason in ('sin_listo', 'sin_salir', 'dd_tarde') or o.cancel_reason = 'sin_pago' and o.cancelled_by in ('user', 'system'))`;
export const MOTIVO_TARDE_L: Record<MotivoTarde | "no_recogido", Bi> = {
  sin_listo: { es: "No estuvo listo a su hora", en: "It was not ready on time" },
  sin_salir: { es: "No salió a su hora", en: "It did not leave on time" },
  dd_tarde: { es: "DoorDash no lo recogió a tiempo", en: "DoorDash did not pick it up in time" },
  sin_pago: { es: "No se pudo cobrar la tarjeta", en: "The card could not be charged" }, // 25 dic · no salió porque no debía salir: no es del negocio ni cuenta en su tasa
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
const ES_ENCARGO = `exists (select 1 from operation_encargos te where te.operation_id = o.id and te.clase = 'encargo')`; // F-1 · un pedido para otro día, en su día, es un pedido normal
const min = (enc: ClaveConfig, normal: ClaveConfig) => `make_interval(mins => case when ${ES_ENCARGO} then ${cfgSql(enc)} else ${cfgSql(normal)} end)`;
const ENC_PROMETIDA = `(select o.scheduled_at + case when te.modo = 'delivery' then interval '${FRANJA_MIN} minutes' else interval '0' end from operation_encargos te where te.operation_id = o.id and te.clase in ('encargo', 'fogon', 'semana'))`; // F-1 · la de un pedido para otro día la guardó la base (promised_at); F-2 · la de una venta con fecha es su hora, que puede cambiar el mismo día
/* A qué hora se prometió la PRIMERA vez: el encargo, la suya (con entrega, el final de su franja); lo demás, la que guardó la base al nacer el pedido (promised_at, 0704: estar listo o, con
   entrega, llegar). Los minutos que el negocio pide de más no la mueven. Mayoreo y los de antes no la guardan: cuando debía estar listo (ready_at). */
export const PROMETIDA_SQL = `coalesce(${ENC_PROMETIDA}, o.promised_at, o.ready_at)`;
/* La última que se le dijo con «Más minutos» (C-4a): la primera más lo pedido, una vez. Sin promised_at, ready_at ya los lleva. Hasta aquí se piden minutos; desde aquí se propone otra hora. */
export const VIGENTE_SQL = `coalesce(${ENC_PROMETIDA}, o.promised_at + make_interval(mins => o.extra_min), o.ready_at)`;
/* La que cuenta para el equipo y para cerrarlo solo: la vigente o la que propuso el negocio, la más tarde. */
export const EFECTIVA_SQL = `greatest(${VIGENTE_SQL}, (select td.new_at from operation_delays td where td.operation_id = o.id))`;
/* Lo que lleva este reloj: el pedido (también con fecha) y el de mayoreo (s89-mayoreo.md). El mercado de cada semana, no: lo pesa y lo lleva con sus propios pasos. */
export const DEL_RELOJ_SQL = `(o.kind = 'order' or o.kind = 'market_order' and o.mayoreo)`;
/* Su número en palabras (#1051, M-1051) y sus páginas. */
const esMayoreo = (n: string) => n.startsWith("M-");
export const verNumero = (n: string) => (esMayoreo(n) ? n : `#${n}`);
export const paginaDe = (n: string) => `/${esMayoreo(n) ? "mercado" : "pedido"}/${n}`;
export const panelDe = (negocio: string, n: string) => `/panel/${negocio}/hoy?det=${esMayoreo(n) ? "merc" : "ped"}:${n}`;
const RECOGIDO = `exists (select 1 from delivery_codes tk where tk.operation_id = o.id and tk.recogido_at is not null)`;
const DRIVE_VIVO = `exists (select 1 from drive_deliveries dd where dd.operation_id = o.id and dd.status not in ('delivered', 'returned', 'cancelled', 'quote_rejected'))`;
const DRIVE_SOPORTE = `exists (select 1 from drive_deliveries dd where dd.operation_id = o.id and dd.status not in ('delivered', 'returned', 'cancelled', 'quote_rejected') and dd.support_at is not null)`;
/* 27 dic · Lo que se recoge de una venta con fecha (Fogón) no lo lleva el reloj de «sin listo»: se entrega con su código y nadie marca «Listo», así que ese reloj le devolvería todo a quien no pasó
   a recoger. Sin cerrar, lo avisa y lo lleva al equipo lib/fogon-liquidacion.ts › sinMarcar; si de verdad no estaba, queda «No estaba listo» en la ayuda, que detiene el pago. A domicilio, sí: ahí espera el cliente. */
const RECOGE_FOGON = `(coalesce(o.mode, 'pickup') <> 'delivery' and exists (select 1 from operation_encargos te where te.operation_id = o.id and te.clase in ('fogon', 'semana')))`;
/* Aceptado y todavía en manos del negocio: sin «Listo» (para recoger) o sin salir (con entrega). */
export const SIN_LISTO_SQL = `(${DEL_RELOJ_SQL} and o.status = 'confirmed' and coalesce(o.stage, 'preparing') in ('accepted', 'preparing', 'ready') and (coalesce(o.mode, 'pickup') = 'delivery' or coalesce(o.stage, 'preparing') <> 'ready')
  and not ${RECOGIDO} and (not ${CON_DOORDASH_SQL} or ${DRIVE_VIVO}) and not ${RECOGE_FOGON} and not camion_espera(o.id))`; // C-9 · el camión que no ha llegado tiene su propio reloj (lib/camion.ts)
/* Listo y esperando a DoorDash: el atraso no es del negocio. No se cancela solo (lo ve el equipo) y el viaje lo cancela To'Latino. */
export const ESPERA_DOORDASH_SQL = `(coalesce(o.stage, '') = 'ready' and ${DRIVE_VIVO})`;

export const AVISO_CLIENTE_SQL = min("encargo_tarde_min", "pedido_tarde_min");
/* Nunca antes de que se le haya avisado, aunque en Configuración queden cruzados. */
export const PLAZO_CANCELA_SQL = `greatest(${AVISO_CLIENTE_SQL}, ${min("encargo_tarde_min", "pedido_tarde_cancela_min")})`;
export const PLAZO_TARDE_EQUIPO_SQL = `greatest(${PLAZO_CANCELA_SQL}, ${min("encargo_tarde_equipo_min", "pedido_tarde_equipo_min")})`;
export const PLAZO_SOLO_SQL = `greatest(${PLAZO_CANCELA_SQL}, case when ${ES_ENCARGO} then make_interval(hours => ${cfgSql("encargo_tarde_auto_h")}) else make_interval(mins => ${cfgSql("pedido_tarde_auto_min")}) end)`;
/* El cliente lo cancela y se le devuelve todo: pasado el plazo desde la hora prometida; en cuanto el negocio propone otra hora (puede decir que no); y, si aceptó
   esa hora, otra vez cuando también pasa. «Seguir esperando» no se lo quita. */
export const CLIENTE_CANCELA_SQL = `(${SIN_LISTO_SQL} and coalesce((select case when td.accepted_at is not null then now() >= greatest(td.new_at, ${PROMETIDA_SQL}) + ${AVISO_CLIENTE_SQL} else td.new_at is not null or now() >= ${PROMETIDA_SQL} + ${PLAZO_CANCELA_SQL} end
    from operation_delays td where td.operation_id = o.id), now() >= ${PROMETIDA_SQL} + ${PLAZO_CANCELA_SQL}))`;
/* Se cancela solo: nadie contestó en el plazo o, en un pedido del día, el negocio ya cerró. Nunca sin haberle avisado antes con tiempo (si el barrido estuvo
   parado, primero avisa), ni lo que espera a DoorDash, ni lo que ya está con el equipo porque DoorDash no dejó cancelar su viaje. Un descanso entre turnos no es cerrar: vale si no
   vuelve a abrir en las próximas seis horas. */
const CERRO_SQL = `(not ${ES_ENCARGO} and not camion_de(o.id) and now() >= ${EFECTIVA_SQL} + ${PLAZO_CANCELA_SQL}
  and (select negocio_abierto(o.business_id, (${EFECTIVA_SQL} at time zone tc.timezone)::timestamp) and not exists (select 1 from generate_series(0, 360, 20) tg(m) where negocio_abierto(o.business_id, ((now() + make_interval(mins => tg.m)) at time zone tc.timezone)::timestamp)) from cities tc where tc.id = o.city_id))`;
export const SE_CANCELA_SOLO_SQL = `(${SIN_LISTO_SQL} and not ${ESPERA_DOORDASH_SQL} and not ${DRIVE_SOPORTE} and (now() >= ${EFECTIVA_SQL} + ${PLAZO_SOLO_SQL} or ${CERRO_SQL}) and not op_cobro_por_aclarar(o.id)
  and exists (select 1 from operation_delays td where td.operation_id = o.id and td.warned_at <= now() - ${PLAZO_CANCELA_SQL}))`;
/* 0829 · Ni lo que espera que alguien decida un cobro en efectivo: la base tampoco lo deja. */
/* Por qué se cierra: lo que faltó. Con el viaje de DoorDash ya cancelado por esto mismo (un reintento), sigue siendo por DoorDash. */
export const MOTIVO_TARDE_SQL = `(case when ${ESPERA_DOORDASH_SQL} or exists (select 1 from drive_closures tk where tk.operation_id = o.id and tk.order_cancelled and tk.closing = 'tolatino_cancel') then 'dd_tarde'
  when o.kind = 'order' and o.pay_mode = 'app' and exists (select 1 from payments tp where tp.operation_id = o.id and tp.kind = 'full' and tp.status in ('held', 'released') and tp.failure_code in ${CAPTURA_TERMINAL_SQL}) then 'sin_pago'
  when o.stage = 'ready' then 'sin_salir' else 'sin_listo' end)`;
/* El negocio propone otra hora: desde la prometida con sus minutos de más (antes, «Más minutos»: un botón a la vez; un encargo, desde tres horas antes), hasta dos veces, y otra solo cuando la anterior ya pasó.
   Con DoorDash ya pedido no: su Dasher ya tiene su hora (como DoorDash y Uber Eats, que solo dejan mover la hora antes de que alguien vaya por él). */
export const PROPONE_SQL = `(${SIN_LISTO_SQL} and not ${DRIVE_VIVO} and now() >= ${VIGENTE_SQL} - case when ${ES_ENCARGO} then interval '3 hours' else interval '0' end
  and not exists (select 1 from operation_delays td where td.operation_id = o.id and (td.times >= ${OTRA_HORA_VECES} or td.new_at > now())))`;

/* ── Listo y nadie lo recoge ── */
export const SIN_RECOGER_SQL = `(${DEL_RELOJ_SQL} and o.status = 'confirmed' and o.stage = 'ready' and coalesce(o.mode, 'pickup') <> 'delivery' and not camion_espera(o.id))`;
/* Lo que se devuelve al cancelar una venta (fogones f): si cancela el equipo, todo lo que sigue sin marcar; si cancela el negocio, no lo que era de un día que ya había pasado. */
export const VUELVE_AL_CANCELAR_SQL = `(f.cancelada_equipo or not exists (select 1 from operation_encargos te where te.operation_id = o.id and te.clase = 'fogon' and te.fecha < (f.cancelada_at at time zone zona_ciudad(o.city_id))::date))`;
/* Fogón · Su día ya pasó y nadie lo marcó, para recoger o a domicilio. Uno de una venta cancelada que todavía se está devolviendo no cuenta: ese vuelve, no se cierra. */
export const FOGON_PASADO_SQL = `(o.kind = 'order' and o.status = 'confirmed' and coalesce(o.stage, 'preparing') in ('accepted', 'preparing', 'ready')
  and exists (select 1 from operation_encargos te where te.operation_id = o.id and te.clase in ('fogon', 'semana') and te.fecha < (now() at time zone zona_ciudad(o.city_id))::date)
  and not exists (select 1 from fogon_apartados ta join fogones f on f.id = ta.fogon_id where ta.operation_id = o.id and f.estado = 'cancelada' and ${VUELVE_AL_CANCELAR_SQL}))`;
/* Fogón · Para recoger, sin marcar y con su día ya pasado (en la hora de su ciudad). El negocio o el equipo dicen qué pasó (lib/fogon-cerrar.ts); nada se devuelve solo. */
export const FOGON_SIN_MARCAR_SQL = `(${FOGON_PASADO_SQL} and coalesce(o.mode, 'pickup') <> 'delivery')`;
/* Desde cuándo espera: desde que está listo o desde su hora, lo que sea después. */
export const ESPERA_DESDE_SQL = `greatest(coalesce((select max(tv.at) from operation_events tv where tv.operation_id = o.id and tv.kind = 'ready'), o.updated_at), ${VIGENTE_SQL})`;
export const NADIE_DESDE_SQL = `(${ESPERA_DESDE_SQL} + make_interval(mins => ${cfgSql("sinrecoger_aviso_min")}))`;
export const RECORDADO_SQL = `(select tn.at from notif_once tn where tn.key = 'ord_sin_recoger:' || o.id)`;
/* Hasta cuándo se guarda: el cierre del local; un encargo, el del siguiente día que abre. Con alcohol, nunca pasa la noche. Sin horario puesto, el plazo de Configuración. Se anota
   al recordárselo (lo que se le dice es lo que vale) y el negocio puede dar más. */
const DIAS_GUARDA = `case when ${ES_ENCARGO} and not o.alcohol then 2 else 1 end`;
/* C-9 · En un camión, hasta que se va: la hora publicada de su parada. */
export const GUARDA_NUEVA_SQL = `greatest(coalesce(camion_hasta(o.id), guarda_sin_recoger(o.business_id, ${ESPERA_DESDE_SQL}, ${DIAS_GUARDA}, ${cfgSql("sinrecoger_cierra_h")}, coalesce(o.alcohol, false))), now() + interval '45 minutes')`;
export const GUARDA_MAS_SQL = `(select coalesce(cierre_del_local(o.business_id, greatest(td.hold_until, now())), greatest(td.hold_until, now()) + make_interval(hours => ${cfgSql("sinrecoger_cierra_h")})) from operation_delays td where td.operation_id = o.id)`;
export const GUARDA_VECES = 3;
export const HASTA_SQL = `(select td.hold_until from operation_delays td where td.operation_id = o.id)`;
/* Una ayuda por este pedido que todavía decide: sin contestar, con el equipo, o contestada hace menos de un día (puede no estar de acuerdo y pasarla al equipo). */
export const AYUDA_VIVA_SQL = `exists (select 1 from help_requests th where th.operation_id = o.id and (th.status in ('open', 'escalated') or th.status = 'answered' and coalesce(th.reply_at, th.updated_at) > now() - interval '24 hours'))`;
/* Queda «No recogido»: al cumplirse lo que se le dijo, y nunca antes de 45 minutos después del primer recordatorio. Sin recordatorio, no se cierra. */
export const SE_CIERRA_SQL = `(case when not op_cobro_por_aclarar(o.id) and ${HASTA_SQL} is not null and ${RECORDADO_SQL} is not null then greatest(${HASTA_SQL}, ${RECORDADO_SQL} + interval '45 minutes') end)`;
/* Los recordatorios de después del primero. Un pedido del día: a la hora y poco antes de cerrar. Un encargo: al día siguiente, cuando abren. */
const RECORDADO_YA = (k: string) => `exists (select 1 from notif_once tn where tn.key = 'ord_sin_recoger:' || o.id || ':${k}')`;
const ANTES_DE_CERRAR = `(${HASTA_SQL} - make_interval(mins => ${cfgSql("sinrecoger_cierre_min")}))`;
export const RECUERDA_SQL = `(case when ${RECORDADO_SQL} is null then 'primero' when now() >= ${HASTA_SQL} or ${RECORDADO_SQL} > now() - interval '10 minutes' then null
  when ${ES_ENCARGO} then case when not ${RECORDADO_YA("otrodia")} and (select (now() at time zone tc.timezone)::date > (${RECORDADO_SQL} at time zone tc.timezone)::date and negocio_abierto(o.business_id, (now() at time zone tc.timezone)::timestamp) from cities tc where tc.id = o.city_id) then 'otrodia' end
  when now() >= ${ANTES_DE_CERRAR} then case when not ${RECORDADO_YA("cierre")} then 'cierre' end
  when now() >= ${ESPERA_DESDE_SQL} + make_interval(mins => ${cfgSql("sinrecoger_aviso2_min")}) and not ${RECORDADO_YA("hora")} then 'hora' end)`;
/* El repartidor que lo tiene asignado y no llega por él: desde que debía salir (o desde que se marcó listo, si fue después) o desde que se le asignó. */
const ASIGNADO_AT = `(select max(ta.at) from operation_events ta where ta.operation_id = o.id and ta.kind = 'driver_assigned')`;
export const REP_NO_LLEGA_SQL = `(${SIN_LISTO_SQL} and o.mode = 'delivery' and o.driver_id is not null and not ${DRIVE_VIVO}
  and now() >= greatest(${ASIGNADO_AT}, (select max(tv.at) from operation_events tv where tv.operation_id = o.id and tv.kind = 'ready'), coalesce(${ENC_PROMETIDA}, o.ready_at)) + make_interval(mins => ${cfgSql("repartidor_llega_min")}))`;
/* Lo que su propia página y la del panel dicen de uno que se cerró por esto. */
export type CierreTarde = { m: MotivoTarde | "no_recogido"; por: "user" | "system" | "business" | "admin"; dinero: Bi };
/* «No estaba listo» en la ayuda: dice «Listo» y no lo está, va tarde y ya se puede cancelar, o se cerró diciendo que nadie lo recogió (7 días). */
export const NO_RECOGIDO_SQL = `(o.kind = 'order' and o.status = 'cancelled' and o.cancel_reason = 'no_recogido' and o.cancelled_at > now() - interval '7 days')`;
export const NO_ESTABA_LISTO_SQL = `(${SIN_RECOGER_SQL} and now() >= ${PROMETIDA_SQL} or ${RECOGE_FOGON} and o.status = 'confirmed' and now() >= ${PROMETIDA_SQL} or ${CLIENTE_CANCELA_SQL} or ${NO_RECOGIDO_SQL})`;

/* 31 dic · Cuántos minutos pidió el negocio DESPUÉS de aceptar: lo escogido al aceptar no es «pidió más». Un pedido aceptado sin escoger los lleva en extra_min, como siempre. */
export const PIDIO_SQL = "coalesce(entero_o_nulo(o.details->>'pidio_min')::int, o.extra_min::int)";
/* A qué hora está listo hoy: la que el cliente aceptó o, si no, la de siempre. */
export const LISTO_AHORA_SQL = `coalesce((select td.new_at from operation_delays td where td.operation_id = o.id and td.accepted_at is not null), o.ready_at)`;
/* Y a qué hora empieza la franja de un encargo con entrega: la de la hora que aceptó (null: la suya de siempre). */
export const FRANJA_NUEVA_SQL = `(select td.new_at - interval '${FRANJA_MIN} minutes' from operation_delays td where td.operation_id = o.id and td.accepted_at is not null and o.kind = 'order')`;
/* Lo que el repartidor tiene que saber de un encargo: a qué hora empieza su franja y, si no es hoy, qué día («HH:MM» o «AAAA-MM-DD HH:MM»; null: no es un encargo). Un encargo que
   pasó a mañana dice su día en la oferta, en el pedido y en el aviso: sin él, quien lo lleva saldría hoy (COM-11). */
export const FRANJA_REP_SQL = `(select case when tx.t::date <> (now() at time zone tx.z)::date then to_char(tx.t, 'YYYY-MM-DD HH24:MI') else to_char(tx.t, 'HH24:MI') end || case when exists (select 1 from operation_encargos ta where ta.operation_id = o.id and ta.clase in ('apertura', 'fogon', 'semana')) then '*' else '' end
  from (select coalesce(${FRANJA_NUEVA_SQL}, o.scheduled_at) at time zone tz.timezone as t, tz.timezone as z from cities tz where tz.id = o.city_id) tx
  where exists (select 1 from operation_encargos te where te.operation_id = o.id))`;
export type FranjaRep = { hora: string; dia: Bi | null; pedido?: true /* F-1 · un pedido para otro día (el «*» de FRANJA_REP_SQL): se le dice pedido */ };
export const franjaRep = (x: string | null | undefined): FranjaRep | null => { if (!x) return null; const pedido = x.endsWith("*") ? { pedido: true as const } : {}, [a = "", b] = x.replace("*", "").split(" "); return b ? { hora: b, dia: diaTexto(a), ...pedido } : { hora: a, dia: null, ...pedido }; };
/* «vie, 25 de dic · 4:00 PM–5:00 PM», o solo la franja si es hoy. */
export const franjaRepTexto = (f: FranjaRep): Bi => { const t = franjaTexto(f.hora); return { es: f.dia ? `${f.dia.es} · ${t}` : t, en: f.dia ? `${f.dia.en} · ${t}` : t }; };
/* La calle del aviso, con el día y la franja detrás cuando el encargo no es para hoy. */
export const calleConDia = (calle: string, x: string | null): string | Bi => { const f = franjaRep(x); if (!f?.dia) return calle; const t = franjaRepTexto(f); return { es: `${calle} (${t.es})`, en: `${calle} (${t.en})` }; };
/* Lo que ve el cliente en su pedido y el negocio en su panel. Las horas ya vienen en palabras y en el reloj del negocio. */
export type TardeCliente = { era: Bi; nueva: Bi | null; hora: Bi | null; dd: boolean; visto: string | null; paso: boolean; veces: number; acepto: boolean; espera: boolean; puede: boolean; desde: Bi | null; sola: Bi | null };
export type TardePanel = { era: Bi; dd: boolean; paso: boolean; nueva: Bi | null; acepto: boolean; espera: boolean; puede: boolean; desde: Bi | null; sola: Bi | null; propone: { min: number; at: string /* la hora exacta que dice el botón: es la que se manda */; hora: Bi }[] };
export type SinRecoger = { hasta: Bi | null; puede: boolean; mas: Bi | null; alcohol: boolean; devuelve: boolean /* mayoreo: si nadie lo recoge, vuelve todo */ };
