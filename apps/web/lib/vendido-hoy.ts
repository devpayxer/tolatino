import "server-only";
import { qAcceso } from "./acceso-db";
import { DETENIDO_SQL } from "./ayuda-etapa";
import { DEV_NEGOCIO } from "./cobros";

/* 23 dic (revisión de Comida: dinero-4 y admin-avisos-2) · «Vendido hoy», una sola cuenta para todo negocio, con pedidos o con citas.
   Entra lo que se CERRÓ hoy, en la hora de su ciudad: el pedido entregado o recogido y la cita o visita terminada, con su total final (lo cobrado en la app si fue más, por un extra).
   Sale, como en Cobros (lib/cobros.ts › cobrosPanel): lo devuelto, menos lo que To'Latino puso de su bolsillo (refunds.keep_transfer), y la parte de los cargos de To'Latino al cliente
   que no se devolvió. La comisión no se resta: es un gasto del negocio y Cobros la enseña aparte. Nunca baja de $0.
   S-89 · El que nadie recogió entra el día que se cerró, solo con lo cobrado en la app que el negocio se queda; sin cobro en la app no entró dinero y no cuenta.
   24 dic (Belleza) · Lo que se cerró sin darse (no llegó, no lo contrató, el trámite se cerró antes de terminar: SIN_VENTA) no es una venta: cuenta solo lo que se cobró en la app y el negocio se queda. Y la cita
   de una silla rentada no es venta del local: la cobra quien la renta (lib/citas-negocio.ts, la misma regla). */
/* El alcohol que volvió a la tienda en un pedido que no se pagó en la app: no se cobró, y se quita con su impuesto, redondeado como al cobrarlo (cuentaDeLaVuelta, lib/alcohol-entrega.ts).
   En la app no hace falta: ya vuelve como devolución. */
const ALCOHOL_NO_COBRADO = `(select coalesce(sum(l.line_total_cents) + case when o.kind = 'market_order' then sum(round(l.line_total_cents * tasa_de_linea(l) / 100)) else round(sum(l.line_total_cents * tasa_de_linea(l) / 100)) end, 0)::int
              from operation_lines l where l.operation_id = o.id and l.returned_at is not null)`;
const SIN_VENTA = "(o.status_detail in ('noshow', 'nollegaron', 'noid', 'sinterminar') or o.status_detail = 'nohire' and o.details->>'rubro' is distinct from 'pro')"; // Profesionales: «no contrató» llega después de la consulta, y la consulta sí se dio
/* S-104 y S-134 · Un depósito detenido todavía no es una venta (la regla entera, en ayuda-etapa › DETENIDO_SQL). */
const CUENTA_SQL = `
  select coalesce(sum(greatest(0, x.total - x.dev - case when x.pagado > 0 then round(x.cargos::numeric * greatest(0, x.pagado - x.dev) / x.pagado) else x.cargos end)), 0)::int as cents, count(*)::int as n
    from (select case when ${SIN_VENTA} or o.status = 'cancelled' then p.pagado when o.status_detail = 'devuelto' and p.pagado = 0 then greatest(0, o.total_cents - ${ALCOHOL_NO_COBRADO}) else greatest(o.total_cents, p.pagado) end as total, o.service_fee_cents + o.small_order_fee_cents as cargos, p.pagado, p.dev
            from operations o join cities c on c.id = o.city_id
            cross join lateral (select coalesce(sum(y.amount_cents), 0)::int as pagado,
                                       coalesce(sum(${DEV_NEGOCIO("y")}), 0)::int as dev
                                  from payments y where y.operation_id = o.id and y.status in ('captured', 'partially_refunded', 'refunded')) p
           where o.business_id = $1 and o.kind not in ('plan', 'quote', 'tickets') and (${SIN_VENTA} is not true or p.pagado > 0) and not ${DETENIDO_SQL}
             and not (o.kind = 'appointment' and coalesce(o.details->>'cuenta', (select 'silla' from business_members m where m.id = o.member_id and m.kind = 'renter'), '') = 'silla')
             and `;
export const VENDIDO_SQL = `${CUENTA_SQL}(o.status = 'done' and o.done_at > now() - interval '26 hours' and (o.done_at at time zone c.timezone)::date = (now() at time zone c.timezone)::date
               or o.status = 'cancelled' and o.cancel_reason = 'no_recogido' and not o.mayoreo and p.pagado > 0 and o.cancelled_at > now() - interval '26 hours' and (o.cancelled_at at time zone c.timezone)::date = (now() at time zone c.timezone)::date)) x`;
export async function vendidoHoy(negocio: string): Promise<{ cents: number; n: number }> {
  return (await qAcceso<{ cents: number; n: number }>({ negocio }, VENDIDO_SQL, [negocio])).rows[0] ?? { cents: 0, n: 0 };
}
/* 31 dic (Panel nuevo) · Lo mismo, de hace siete días y hasta esta misma hora de la ciudad (el cambio de hora no la mueve): «El lunes pasado a esta hora llevabas…». La cuenta es la de arriba,
   con lo que se haya devuelto después. Si ese día no se había vendido nada a esta hora, no hay con qué comparar (null). */
const HACE_7 = "((now() at time zone c.timezone - interval '7 days') at time zone c.timezone)";
const SUYO = "(not (select negocio_tuvo_otro_dueno($1)) or not coalesce(operacion_de_dueno_anterior($1, o.id), true))"; // lo que vendió un dueño anterior no se le dice al de hoy
export async function semanaPasadaHoy(negocio: string): Promise<number | null> {
  return (await qAcceso<{ cents: number }>({ negocio }, `${CUENTA_SQL}(o.status = 'done' and o.done_at > ${HACE_7} - interval '26 hours' and (o.done_at at time zone c.timezone)::date = (${HACE_7} at time zone c.timezone)::date
               or o.status = 'cancelled' and o.cancel_reason = 'no_recogido' and not o.mayoreo and p.pagado > 0 and o.cancelled_at > ${HACE_7} - interval '26 hours' and (o.cancelled_at at time zone c.timezone)::date = (${HACE_7} at time zone c.timezone)::date)
             and (o.status = 'done' and o.done_at > now() - interval '9 days' or o.status = 'cancelled' and o.cancelled_at > now() - interval '9 days') and case when o.status = 'done' then o.done_at else o.cancelled_at end <= ${HACE_7} and ${SUYO}) x`, [negocio])).rows[0]?.cents || null;
}
