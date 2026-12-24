/* 9n · Lo que el Repartidor puede llevar: el pedido de comida (#1051, kind 'order') y el pedido del mercado con envío (M-6101, kind 'market_order').
   Un solo lugar para el número, el tipo y a dónde lleva cada aviso (guardián mercadoConRepartidor: ninguna pieza del Repartidor vuelve a mirar
   solo los pedidos de comida). Sin «server-only»: la app del repartidor y el panel también formatean el número. */

/* El número de un pedido que el Repartidor lleva: «1051» o «M-6101». */
export const NUM_REPARTO = /^(?:\d{1,12}|M-\d{1,10})$/;
export const esNumReparto = (n: unknown): n is string => typeof n === "string" && NUM_REPARTO.test(n);
export const esMercado = (n: string) => n.startsWith("M-");
/* Los tipos de pedido que lleva el Repartidor (SQL). */
export const KIND_REPARTO = `('order', 'market_order')`;
/* Un delivery que lleva el Repartidor (SQL sobre el alias de operations). */
export const repartoSql = (a = "o") => `${a}.kind in ${KIND_REPARTO} and not ${a}.mayoreo and coalesce(${a}.mode, 'pickup') = 'delivery'`;
/* El pedido del mercado sale con el repartidor solo cuando el mercado lo marcó «Está listo» (después de pesar y del OK del cliente si hacía falta);
   el de comida, desde que se acepta (como siempre). */
export const listoParaRepartoSql = (a = "o") => `(${a}.kind = 'order' or ${a}.status_detail = 'listo')`;
/* P-2b · Un encargo con fecha sale con el repartidor solo cuando está «Listo» Y ya es su día (el reloj de la ciudad del negocio); lo que no es un encargo
   no cambia. LA regla del día: va junto a listoParaRepartoSql en todo lo que toma, ofrece, asigna, cuenta o enseña un pedido al repartidor (las ofertas, la
   asignación automática y a mano, «mis entregas», los activos y la ruta). El cobro se mira aparte, en el paso (encargos-ciclo › motivoSalida; la base lo
   repite: 0552). Guardián encargoConFecha. */
export const encargoEnSuDiaSql = (a = "o") => `not exists (select 1 from operation_encargos ee join cities ec on ec.id = ee.city_id where ee.operation_id = ${a}.id
  and not (coalesce(${a}.stage, '') in ('ready', 'on_the_way') and (clock_timestamp() at time zone ec.timezone)::date >= ee.fecha))`;
/* Cómo se ve el número: el de comida con «#», el del mercado tal cual. */
export const numVisible = (n: string) => (esMercado(n) ? n : `#${n}`);
/* A dónde lleva un aviso: el pedido del cliente y el detalle en el panel. */
export const hrefCliente = (n: string) => (esMercado(n) ? `/mercado/${n}` : `/pedido/${n}`);
export const detPanel = (n: string) => (esMercado(n) ? `merc:${n}` : `ped:${n}`);

/* 9w-12i4 · Los pasos de un tramo de Envío o Mandao desde los que el EQUIPO cancela. Recogido en adelante (picked_up, at_dropoff, returning) ya no se
   cancela: lo termina soporte. Revisión de Opus (9w-12i4) · Con un repartidor en camino (PASOS_EN_CAMINO: aceptado o en la recogida) tampoco: cancelar
   gratis le quitaría lo de la cancelación (plan §3.6: «Cancelar · $3», entero al repartidor; el al revés de 9w-11 «cancelar gratis con repartidor en
   camino»). Quien pidió cancela desde su Mandao y paga lo de siempre; si el problema es el repartidor, el equipo lo quita («Quitar y reasignar»). Lo
   comparten la acción (servidor, bajo el candado de los tramos) y el botón de la pantalla. */
export const PASOS_CANCELABLES = new Set(["scheduled", "waiting_counterpart", "searching", "offered", "no_driver"]);
export const PASOS_EN_CAMINO = new Set(["accepted", "at_pickup"]);
/* P-2b y A-1 · La propina de un pedido que el repartidor llevó y nadie recibió se quedó cobrada (encargo-no-entregado): es suya, aunque la entrega no cuente.
   Si no se llevó por otra causa, se devolvió y no cuenta; en efectivo no se cobró nada. */
export const propinaSinEntregar = `(o.status = 'cancelled' and o.cancel_reason = 'enc_nadie' and o.pay_mode = 'app')`;
/* A-1 · «Llegué» es de quien lo lleva AHORA: el evento de esa persona, después de la última vez que se asignó. Si el pedido pasa a otro repartidor (o vuelve al
   mismo), se marca otra vez. a: el alias de operations; uid: su cuenta (uuid). */
export const llegoSql = (a: string, uid: string) => `exists (select 1 from operation_events e where e.operation_id = ${a}.id and e.kind = 'driver_arrived' and e.actor_id = ${uid}::text
  and e.at >= coalesce((select max(x.at) from operation_events x where x.operation_id = ${a}.id and x.kind = 'driver_assigned'), '-infinity'))`;
/* repartidor2-6 · «Va por el pedido» es de quien lo lleva ahora: lo que tocó el repartidor de antes no cuenta. */
export const empezoSql = (a: string) => `exists (select 1 from operation_events e where e.operation_id = ${a}.id and e.kind = 'driver_started'
  and e.at >= coalesce((select max(x.at) from operation_events x where x.operation_id = ${a}.id and x.kind = 'driver_assigned'), '-infinity'))`;
