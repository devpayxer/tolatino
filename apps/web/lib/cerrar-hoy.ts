import "server-only";
import type { PoolClient } from "pg";
import { db } from "./db";
import { totalPagaSql } from "./reparto-comun";

/* C-4a (K1, regla 9) · «Cerrar por hoy»: primero se cierra y después se enseñan los pedidos de hoy que siguen vivos (Comida y Mercados, también los programados para
   hoy). Lo normal es terminarlos; cancelar uno es el núcleo de siempre (lib/pedido-cancelar.ts), con su permiso y su motivo. Nada se cancela solo.
   El cierre toma el candado de pedir (pedido:<negocio>, el de lib/pedir.ts y lib/mercado.ts): un pedido que estaba entrando se guarda antes y sale en la lista, o
   entra después y lee «cerrado». */
export async function ponerCierreDeHoy(c: PoolClient, negocio: string, cerrar: boolean) {
  await c.query(`select pg_advisory_xact_lock(hashtext('pedido:' || $1))`, [negocio]);
  await c.query(
    `update businesses b set closed_on = case when $2 then (clock_timestamp() at time zone c.timezone)::date else null end, closed_on_at = case when $2 then clock_timestamp() end, updated_at = now()
       from cities c where c.id = b.city_id and b.id = $1`, [negocio, cerrar]);
}

export type VivoHoy = { numero: string; merc: boolean; who: string; entrega: boolean; hora: string | null; programado: boolean; total: number; paso: "pend" | "cocina" | "listo" | "camino"; tarjeta: boolean; de: number /* cuántos hay de verdad (la lista enseña hasta 100) */ };
/* Ni los de otro día ni los encargos (tienen su fecha y su agenda) ni lo de por mayor. Lo que ya venció y nadie barrió no sale. */
export async function vivosDeHoy(negocio: string): Promise<VivoHoy[]> {
  return (await db().query<VivoHoy>(
    `select o.number as numero, o.kind = 'market_order' as merc, coalesce(nullif(u.first_name, ''), '—') as who, o.mode = 'delivery' as entrega, o.scheduled_at is not null as programado,
            to_char(coalesce(o.scheduled_at + make_interval(mins => o.extra_min), o.ready_at) at time zone c.timezone, 'FMHH12:MI AM') as hora,
            case when o.kind = 'market_order' then coalesce((o.details->>'est_cents')::int, o.total_cents) else ${totalPagaSql("o")} end as total, o.pay_mode = 'app' as tarjeta,
            case when o.status = 'pending' then 'pend' when o.stage = 'on_the_way' then 'camino' when o.stage = 'ready' then 'listo' else 'cocina' end as paso, count(*) over ()::int as de
       from operations o join users u on u.id = o.user_id join cities c on c.id = o.city_id
      where o.business_id = $1 and o.kind in ('order', 'market_order') and not o.mayoreo and (o.status = 'confirmed' or o.status = 'pending' and o.respond_by > now())
        and not exists (select 1 from operation_encargos e where e.operation_id = o.id and (e.clase = 'encargo' or e.fecha <> (now() at time zone c.timezone)::date))
        and ((coalesce(o.scheduled_at, o.ready_at, o.sent_at) at time zone c.timezone)::date = (now() at time zone c.timezone)::date
             or o.kind = 'order' and (o.sent_at at time zone c.timezone)::date = (now() at time zone c.timezone)::date)
      order by o.status = 'pending' desc, coalesce(o.scheduled_at, o.ready_at), o.id limit 100`, [negocio])).rows;
}
