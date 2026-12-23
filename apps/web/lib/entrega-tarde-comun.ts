/* A-1, piezas 5 y 6 (docs/diseno/plan/a1-pedidos-sin-callejon.md, reglas 10 a 12 y 14) · Cuándo un pedido con envío lleva demasiado «En camino». Un solo sitio para
   los plazos: desde «No me llegó» (lib/ayuda.ts y lib/ayuda-cita.ts) hasta la alarma (lib/entrega-tarde.ts). Sin importaciones que toquen la base.
   Los encargos con fecha no entran: su reloj es su franja (encargos-ciclo › avisarEnCamino y ayuda › NO_LLEGO). Lo que lleva DoorDash, tampoco (decisión BO). */
import { NO_ENTREGA_SQL } from "./encargo-no-entregado-comun";

/* Comida y Mercados: a la hora de salir, el aviso al negocio y «No me llegó»; a las 3, el equipo. */
export const CAMINO_AVISO_HORAS = 1;
export const CAMINO_EQUIPO_HORAS = 3;
/* Tiendas: el máximo de su rango de días («3-5» = 5) más 2, el aviso y «No me llegó»; 7 días después, el equipo. */
export const ENVIO_AVISO_DIAS = 2;
export const ENVIO_EQUIPO_DIAS = 7;
/* Un envío sin su rango guardado: el más largo que existe (delivery_settings.ship_days), para no alarmar antes de tiempo. */
export const ENVIO_MAX_DIAS = 7;
/* La ayuda de un pedido entregado, o cerrado como no entregado. */
export const AYUDA_DIAS = 7;

/* Sobre operations o. Cuándo salió: el evento «on_the_way», que escriben los que lo mandan (el negocio, el repartidor, el mercado y la tienda). Solo si no hay
   (datos de antes), updated_at: nunca es anterior a la salida, así que no adelanta nada. */
export const SALIO_SQL = `coalesce((select max(ev.at) from operation_events ev where ev.operation_id = o.id and ev.kind = 'on_the_way'), o.updated_at)`;
/* El máximo del rango de días va escrito en cada plazo (no en una constante aparte): así el PREPARE de sql9u alcanza a armar estas consultas. */
export const PLAZO_AVISO_SQL = `(case when o.kind = 'hold' then make_interval(days => coalesce(substring(o.details->>'ship_days' from '^[0-9]-([0-9])$')::int, ${ENVIO_MAX_DIAS}) + ${ENVIO_AVISO_DIAS}) else make_interval(hours => ${CAMINO_AVISO_HORAS}) end)`;
export const PLAZO_EQUIPO_SQL = `(case when o.kind = 'hold' then make_interval(days => coalesce(substring(o.details->>'ship_days' from '^[0-9]-([0-9])$')::int, ${ENVIO_MAX_DIAS}) + ${ENVIO_AVISO_DIAS + ENVIO_EQUIPO_DIAS}) else make_interval(hours => ${CAMINO_EQUIPO_HORAS}) end)`;
/* DoorDash lo tiene o lo llevó (la misma condición que encargo-no-entregado › CON_DOORDASH). */
export const CON_DOORDASH_SQL = `exists (select 1 from drive_deliveries dd where dd.operation_id = o.id and (dd.status not in ('cancelled', 'quote_rejected') or dd.picked_up_at is not null))`;
/* Sigue en camino y es de los que mira esta alarma. Las dos primeras condiciones, tal cual, son las del índice operations_en_camino_idx (0560). */
export const EN_CAMINO_SQL = `(o.status = 'confirmed' and o.stage = 'on_the_way' and o.kind in ('order', 'market_order', 'hold') and o.mode = 'delivery'
  and not exists (select 1 from operation_encargos ec where ec.operation_id = o.id) and not ${CON_DOORDASH_SQL})`;
/* Regla 10 · En camino y pasado el plazo: se puede decir «No me llegó». Sin fecha final: mientras siga en camino, tiene salida. */
export const SIN_LLEGAR_SQL = `(${EN_CAMINO_SQL} and ${SALIO_SQL} + ${PLAZO_AVISO_SQL} <= now())`;
/* Regla 12 · El negocio lo cerró como no entregado hace menos de 7 días. */
export const NO_ENTREGADO_SQL = `(o.status = 'cancelled' and o.cancel_reason in ${NO_ENTREGA_SQL} and o.cancelled_at > now() - interval '${AYUDA_DIAS} days')`;
