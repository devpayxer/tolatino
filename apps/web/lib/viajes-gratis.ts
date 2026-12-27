import "server-only";
import type { Pool, PoolClient } from "pg";
import type { Bi } from "./transporte-comun";
/* Transporte TR-2 (regla 7 de docs/diseno/plan/transporte-tr2-alta-catalogo.md) · ¿Este negocio recibe viajes en la app? Un solo lugar para la ficha, la reserva y el envío:
   Citas encendido, sin pausa y, con Free, hasta el tope del mes (free_ops_cap; el mismo contador de las demás categorías). Con Pro, sin tope. Solo mira lo NUEVO: un viaje ya pedido
   se confirma, se cambia y se cierra igual, con el tope lleno. */
type Q = Pick<Pool | PoolClient, "query">;
export type EnLinea = { ok: boolean; por: "apagado" | "pausa" | "tope" | null; mes: string | null };
export async function viajesEnLinea(c: Q, negocio: string): Promise<EnLinea> {
  const r = (await c.query<{ pro: boolean; citas: boolean; pausa: boolean; mes: string; lleno: boolean }>(
    `select coalesce(s.plan, 'free') = 'pro' as pro, 'citas' = any(b.modules_on) as citas, coalesce(b.modules_off, '{}'::jsonb) ?| array['citas', 'svc'] as pausa, z.mes,
            (select count(*) from operations o where o.business_id = b.id and o.kind <> 'table' and o.free_quota_month = z.mes) >= cfg_int('free_ops_cap') as lleno
       from businesses b join cities ci on ci.id = b.city_id left join business_stats_cache s on s.business_id = b.id
            cross join lateral (select to_char(now() at time zone ci.timezone, 'YYYY-MM') as mes) z where b.id = $1`, [negocio])).rows[0];
  const por = !r || !r.citas ? "apagado" : r.pausa ? "pausa" : !r.pro && r.lleno ? "tope" : null;
  return { ok: por === null, por, mes: r && !r.pro ? r.mes : null };
}
/* Al reservar: con Free, dos personas a la vez se cuentan una tras otra (el candado se suelta con la transacción). Va antes del candado de la salida y de bloquear filas. */
export async function apartarCupoGratis(c: PoolClient, negocio: string): Promise<EnLinea> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cupo-gratis:' || $1)) from business_stats_cache s right join businesses b on b.id = s.business_id where b.id = $1 and coalesce(s.plan, 'free') <> 'pro'`, [negocio]);
  return viajesEnLinea(c, negocio);
}
export const sinCupo = (e: EnLinea, n: string): Bi => (e.por === "tope"
  ? { es: `${n} no recibe más reservas en línea este mes. Llama para tu viaje.`, en: `${n} takes no more online bookings this month. Call about your trip.` }
  : { es: `${n} no toma reservas en línea por ahora: llama al negocio.`, en: `${n} is not taking online bookings right now: call the business.` });
