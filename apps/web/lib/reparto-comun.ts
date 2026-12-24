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
const suyoSql = (a: string) => `greatest(0, ${a}.total_cents - ${a}.tip_cents)`;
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
/* Por pedido y persona cuenta lo ÚLTIMO decidido: una corrección, a más o a menos, sustituye a lo anterior. `hasta`: como estaba al decidirse esa fila (el corte de un día no cambia
   porque después se decida otra cosa); sin él, como está ahora. */
const misma = (a: string, b: string) => `cuenta_que_queda(${a}.driver_user) = cuenta_que_queda(${b}.driver_user)`;
const tras = (a: string, b: string) => `(${a}.resolved_at, ${a}.id) > (${b}.resolved_at, ${b}.id)`;
export const ultimoCobroSql = (l = "l", hasta?: string) => `not exists (select 1 from delivery_late_steps lu where lu.operation_id = ${l}.operation_id and lu.outcome = 'cobro' and ${misma("lu", l)} and ${tras("lu", l)}${hasta ? ` and not ${tras("lu", hasta)}` : ""})`;
const primeroSql = (l: string) => `(select row(lf.resolved_at, lf.id) from delivery_late_steps lf where lf.operation_id = ${l}.operation_id and lf.outcome = 'cobro' and ${misma("lf", l)} order by lf.resolved_at, lf.id limit 1)`;
const sinEntregarSql = (o: string) => `(${o}.status = 'cancelled' or coalesce(${o}.status_detail, '') in ('devuelto', 'dd_perdido', 'dd_cliente'))`;
/* El cliente pagó dos veces: de lo que cobró esta persona, lo que pasa del total contando lo que cobraron las de antes. */
const sobraSql = (l: string, o: string, hasta?: string) => `(case when ${cuentaAparteSql(l, o)} and not ${sinEntregarSql(o)} then (
  select case when p.antes > 0 then greatest(0, least(${l}.settled_cents, p.antes + ${l}.settled_cents - ${o}.total_cents)) else 0 end
    from (select coalesce(${o}.cash_collected_cents, 0) + coalesce((select sum(lz.settled_cents) from delivery_late_steps lz where lz.operation_id = ${o}.id and not ${misma("lz", l)} and ${cuentaAparteSql("lz", o)}
            and ${ultimoCobroSql("lz", hasta)}${hasta ? ` and not ${tras("lz", hasta)}` : ""} and ${primeroSql("lz")} < ${primeroSql(l)}), 0) as antes) p) else 0 end)`;
/* Lo que hay que devolverle al cliente por el PEDIDO, menos lo que ya se le devolvió. Va en la última decisión aparte del pedido; en las demás, 0. Menos que cero: se le devolvió de más.
   Lo que no se entregó lo devuelve el equipo (quedaSinEntregarSql). */
export const devolverSql = (l = "l", o = "o") => `(case when ${l}.outcome = 'cobro' and not ${sinEntregarSql(o)} and ${l}.id = (select lv.id from delivery_late_steps lv where lv.operation_id = ${o}.id and ${cuentaAparteSql("lv", o)} order by lv.resolved_at desc, lv.id desc limit 1)
  then (select sum(${sobraSql("lw", o)}) from delivery_late_steps lw where lw.operation_id = ${o}.id and ${cuentaAparteSql("lw", o)} and ${ultimoCobroSql("lw")})
     - (select coalesce(sum(lr.returned_cents), 0) from delivery_late_steps lr where lr.operation_id = ${o}.id) else 0 end)::int`;
/* Lo del negocio en lo anotado aparte: la cuenta de siempre, salvo que haya que devolvérselo al cliente (eso no es propina de nadie). */
const aparteNegocioSql = (l: string, o: string, hasta?: string) => `greatest(${negocioDeSql(`${l}.settled_cents`, o)}, ${sobraSql(l, o, hasta)})`;
const enPedidoSql = (l: string, o: string) => `(${negocioDeSql(`${l}.settled_cents`, o)} - case when ${l}.was_cents is null then 0 else ${negocioDeSql(`${l}.was_cents`, o)} end)`;
/* Lo que esa decisión movió en el corte de su día: el monto o, si corrige, la diferencia con la anterior (también si baja). */
export const mueveSql = (l = "l", o = "o") => `(case when ${l}.in_order then ${enPedidoSql(l, o)}
  else ${aparteNegocioSql(l, o, l)} - coalesce((select ${aparteNegocioSql("la", o, "la")} from delivery_late_steps la where la.operation_id = ${o}.id and la.outcome = 'cobro' and not la.in_order and ${misma("la", l)} and ${tras(l, "la")}
    order by la.resolved_at desc, la.id desc limit 1), 0) end)::int`;
/* Lo que esa persona le entregó al negocio de este pedido, marcado. */
export const entregadoSql = (l = "l") => `(select coalesce(sum(lh.handed_cents), 0) from delivery_late_steps lh where lh.operation_id = ${l}.operation_id and ${misma("lh", l)})::int`;
/* Lo que esa persona le debe al negocio por este pedido, con lo último decidido y menos lo ya entregado. Va en su última decisión; en las demás, 0. Menos que cero: entregó de más. */
export const debeSql = (l = "l", o = "o") => `(case when ${l}.outcome = 'cobro' and (${l}.in_order or ${cuentaAparteSql(l, o)}) and ${ultimoCobroSql(l)} then
  case when ${l}.in_order then (select sum(${enPedidoSql("li", o)}) from delivery_late_steps li where li.operation_id = ${o}.id and li.outcome = 'cobro' and li.in_order and ${misma("li", l)}) else ${aparteNegocioSql(l, o)} end - ${entregadoSql(l)} else 0 end)::int`;
/* Cobrado aparte y el pedido no se entregó: lo que falta devolverle de esa persona. Lo que el negocio ya le devolvió no se vuelve a pedir. */
export const quedaSinEntregarSql = (l = "l") => `greatest(0, least(${l}.settled_cents - (select coalesce(sum(lr.returned_cents), 0) from delivery_late_steps lr where lr.operation_id = ${l}.operation_id and ${misma("lr", l)}),
  (select sum(lw.settled_cents) from delivery_late_steps lw where lw.operation_id = ${l}.operation_id and lw.outcome = 'cobro' and not lw.in_order and ${ultimoCobroSql("lw")}) - (select coalesce(sum(lr.returned_cents), 0) from delivery_late_steps lr where lr.operation_id = ${l}.operation_id)))::int`;
/* La cuenta de siempre (suyoSql) sobre un monto cualquiera: lo del negocio. */
export const negocioDeSql = (x: string, a = "o") => `least(${x}, ${suyoSql(a)})`;
export const faltaDeSql = (x: string, a = "o") => `(${suyoSql(a)} - ${negocioDeSql(x, a)})`;
/* El pedido ya salió: lo marcó «Recogí» su repartidor, o el negocio confirmó que se lo dio. Sigue siendo así aunque después se le quite el repartidor: alguien lo tiene en la mano. */
export const yaSalioSql = (a: string) => `(coalesce(${a}.stage, '') = 'on_the_way' or exists (select 1 from delivery_codes dc where dc.operation_id = ${a}.id and dc.recogido_at is not null))`;
