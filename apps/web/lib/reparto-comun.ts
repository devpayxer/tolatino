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
/* JW (23 dic) · El efectivo de un pedido que se cobra al entregar, con el equipo del negocio: la propina es de quien lo lleva y se la queda en el momento; al negocio
   le entrega el resto. LA cuenta, una sola: la usan la pantalla de cobro, el paso «Entregado», el corte del negocio, Ganancias y el Super Admin.
   · Lo del negocio es el total sin la propina. Si dieron menos, lo que falta sale primero de la propina; solo si no alcanza le falta al negocio (`falta`).
   · Si dieron de más («quédate con el cambio»), lo de más es propina.
   La propina con tarjeta no pasa por aquí (BA: llega al negocio y él la paga). El gemelo en SQL lee lo guardado: cash_collected_cents es lo que el cliente dio.
   Un pedido que el negocio cerró desde su panel no tiene lo cobrado: su propina es la del pedido. Guardián efectivoUnaCuenta. */
export const PROPINA_EFECTIVO_MAX = 20000;
export const repartirEfectivo = (recibido: number, total: number, propina: number): { negocio: number; propina: number; falta: number } => {
  const suyo = Math.max(0, total - propina), negocio = Math.min(recibido, suyo);
  return { negocio, propina: recibido - negocio, falta: suyo - negocio };
};
/* Lo que se puede escribir como recibido, en dólares (los topes del campo). */
export const topeEfectivo = (total: number) => ({ min: 0, max: (total + PROPINA_EFECTIVO_MAX) / 100 });
/* Lo que se debía cobrar y ni un centavo más, en dólares, como lo pide la caja. */
export const topeTotal = (total: number) => ({ min: 0, max: total / 100 });
/* Lo que dice que le dieron: un entero de centavos, desde cero y no muy por encima del pedido. null = vale. */
export const efectivoMal = (efectivo: unknown, total: number, usd: (c: number) => string): { es: string; en: string } | null => {
  const n = efectivo == null ? NaN : Number(efectivo);
  if (!Number.isSafeInteger(n) || n < 0) return { es: `Confirma cuánto te dieron en efectivo. El pedido es de ${usd(total)}.`, en: `Confirm how much cash you were given. The order is ${usd(total)}.` };
  if (n > total + PROPINA_EFECTIVO_MAX) return { es: `Eso es mucho más que el pedido (${usd(total)}). Revisa lo que escribiste.`, en: `That is much more than the order (${usd(total)}). Check what you typed.` };
  return null;
};
/* 25 dic (dinero) · Lo que el cliente paga por un pedido de comida. Uno que se pidió con tarjeta y pasó a pagarse en persona no lleva los cargos de la app, como el que se pide en efectivo:
   lo que se congeló al pedir (total y cargos) no se toca, y esta cuenta se los quita. En los demás es el total. Guardián pedidoCobroDicho (7). */
export const cargosAppSql = (a = "o") => `(case when ${a}.kind = 'order' and ${a}.pay_mode in ('local', 'entrega') then 0 else ${a}.service_fee_cents + ${a}.small_order_fee_cents end)`;
const totalSinCargosSql = (a: string) => `(${a}.total_cents - ${a}.service_fee_cents - ${a}.small_order_fee_cents + ${cargosAppSql(a)})`;
/* 1 ene 2027 (1517) · El pedido a domicilio que pasó a recoger no paga el envío ni la propina: lo que nunca se cobró se resta aquí; lo ya cobrado lo resta su devolución. Guardián pasarARecoger. */
export const recogerQuitaSql = (a = "o", parte: "las_dos" | "envio" | "propina" = "las_dos") => `(case when ${a}.kind = 'order' and ${a}.mode = 'pickup' then recoger_quita(${a}.id, 'nunca', '${parte}') else 0 end)`;
export const totalPagaSql = (a = "o") => `(${totalSinCargosSql(a)} - ${recogerQuitaSql(a)})`;
/* Lo que se le quitó al total por pasar a pagarse en persona, para quien arma su total de otra forma (Super Admin, el archivo del negocio). */
export const cargosQuitadosSql = (a = "o") => `(${a}.service_fee_cents + ${a}.small_order_fee_cents - ${cargosAppSql(a)} + ${recogerQuitaSql(a)})`;
const suyoSql = (a: string) => `greatest(0, ${totalPagaSql(a)} - ${a}.tip_cents)`;
export const efectivoNegocioSql = (a = "o") => `least(${a}.cash_collected_cents, ${suyoSql(a)})`;
export const efectivoFaltaSql = (a = "o") => `(${suyoSql(a)} - ${efectivoNegocioSql(a)})`;
export const propinaRealSql = (a = "o") => `case when ${a}.pay_mode = 'entrega' and ${a}.cash_collected_cents is not null then ${a}.cash_collected_cents - ${efectivoNegocioSql(a)} else ${a}.tip_cents end`;
/* ¿El pedido espera que alguien decida un cobro en efectivo que subió tarde? Con el pedido ya bloqueado y en su propia consulta: ve lo que se guardó mientras esperaba. */
export const COBRO_ABIERTO: { es: string; en: string } = { es: "Un repartidor dice que ya cobró este pedido. Primero decide qué pasó con ese cobro.", en: "A driver says they already collected cash for this order. First decide what happened with that payment." };
/* Lo mismo, para el repartidor que lo iba a tomar. */
export const COBRO_ESPERA = { es: "El negocio está aclarando un cobro de este pedido. Por ahora no se puede tomar.", en: "The business is sorting out a payment on this order. It cannot be taken for now." };
export const cobroPorAclarar = async (c: Pick<import("pg").PoolClient, "query">, op: string): Promise<boolean> => !!(await c.query<{ x: boolean }>(`select op_cobro_por_aclarar($1::bigint) as x`, [op])).rows[0]?.x;
/* Lo que se le dice a quien lo lleva mientras se aclara el cobro de otra persona. */
export const NO_COBRES = { es: "Otra persona ya marcó el cobro de este pedido. No cobres otra vez: el negocio lo está aclarando.", en: "Someone else already recorded the payment for this order. Do not collect again: the business is sorting it out." };
/* 0829 · Por pedido y repartidor cuenta UN efectivo: el que quedó en el pedido. Lo que se le dio por cobrado aparte (l: delivery_late_steps) suma solo si el pedido (o) no tiene ya
   efectivo suyo (de su cuenta o de una juntada con la suya); si se corrigió, cada decisión suma lo que cambió (settled - was). Todo el que sume lo anotado aparte pregunta con esto. */
export const cuentaAparteSql = (l = "l", o = "o") => `(${l}.outcome = 'cobro' and not ${l}.in_order
  and not (${o}.cash_collected_cents is not null and exists (select 1 from delivery_drivers dm where dm.id = ${o}.driver_id and cuenta_que_queda(dm.user_id) = cuenta_que_queda(${l}.driver_user))))`;
/* Lo que cambió esa decisión: el monto entero o, si corrige, la diferencia. */
export const cambioSql = (l = "l") => `(${l}.settled_cents - coalesce(${l}.was_cents, 0))`;
/* La cuenta de siempre (suyoSql) sobre un monto cualquiera: lo del negocio. */
export const negocioDeSql = (x: string, a = "o") => `least(${x}, ${suyoSql(a)})`;
export const faltaDeSql = (x: string, a = "o") => `(${suyoSql(a)} - ${negocioDeSql(x, a)})`;
/* El pedido ya salió: lo marcó «Recogí» su repartidor, o el negocio confirmó que se lo dio. Sigue siendo así aunque después se le quite el repartidor: alguien lo tiene en la mano. */
export const yaSalioSql = (a: string) => `(coalesce(${a}.stage, '') = 'on_the_way' or exists (select 1 from delivery_codes dc where dc.operation_id = ${a}.id and dc.recogido_at is not null))`;
