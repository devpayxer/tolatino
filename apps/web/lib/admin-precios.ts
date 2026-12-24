import "server-only";
import { db } from "./db";
import type { Staff } from "./admin";

/* Super Admin › Negocios › Precios: los servicios, platos y artículos cuyo precio cambió diez veces o más de una sola vez. Solo se mira: el precio lo cambia el negocio.
   Lo anota la base (1168 item_price_log, un disparador de items), así que sale lo haga quien lo haga. Acotado a las ciudades de la persona; cursor por id. */
export type SaltoPrecio = { id: string; item: string; mod: string; biz: string; negocio: string; name: { es: string; en?: string }; antes: number; ahora: number; hoy: number; vivo: boolean; at: string };
export type PasoPrecio = { id: string; antes: number; ahora: number; salto: boolean; at: string };
const POR_PAGINA = 30, HISTORIAL = 50, ID = /^\d{1,18}$/;
const FECHA = (c: string) => `to_char(${c} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const COLS = `l.id::text, l.item_id::text as item, i.module as mod, b.id as biz, b.name as negocio, i.name, l.was_cents as antes, l.now_cents as ahora, i.price_cents as hoy,
  (i.removed_at is null and i.status = 'live' and b.status = 'active') as vivo, ${FECHA("l.created_at")} as at`;
const DE = `item_price_log l join items i on i.id = l.item_id join businesses b on b.id = l.business_id`;
// La misma regla de ciudades de las otras vistas de Negocios: sin ciudades en su rol, todas.
const CIUDAD = `(cardinality($1::text[]) = 0 or l.city_id = any($1::text[]))`;

export async function vistaPrecios(s: Staff, cur: string | null): Promise<{ filas: SaltoPrecio[]; siguiente: string | null }> {
  const r = await db().query<SaltoPrecio>(`select ${COLS} from ${DE} where l.jump and ${CIUDAD} and ($2::bigint is null or l.id < $2::bigint) order by l.id desc limit $3::int`,
    [s.cities, cur && ID.test(cur) ? cur : null, POR_PAGINA + 1]);
  const filas = r.rows.slice(0, POR_PAGINA);
  return { filas, siguiente: r.rows.length > POR_PAGINA ? filas.at(-1)!.id : null };
}
/* El historial de un servicio: sus últimos cambios de precio, grandes o no. */
export async function historialPrecio(s: Staff, item: string): Promise<{ salto: SaltoPrecio; pasos: PasoPrecio[] } | null> {
  if (!ID.test(item)) return null;
  const salto = (await db().query<SaltoPrecio>(`select ${COLS} from ${DE} where l.item_id = $2::bigint and ${CIUDAD} order by l.jump desc, l.id desc limit 1`, [s.cities, item])).rows[0];
  if (!salto) return null;
  const pasos = (await db().query<PasoPrecio>(`select l.id::text, l.was_cents as antes, l.now_cents as ahora, l.jump as salto, ${FECHA("l.created_at")} as at from item_price_log l
    where l.item_id = $2::bigint and ${CIUDAD} order by l.id desc limit $3::int`, [s.cities, item, HISTORIAL])).rows;
  return { salto, pasos };
}
/* El número de la pestaña: los de los últimos 7 días. */
export async function cuentaPrecios(s: Staff): Promise<number> {
  return (await db().query<{ n: number }>(`select count(*)::int as n from item_price_log l where l.jump and ${CIUDAD} and l.created_at > now() - interval '7 days'`, [s.cities])).rows[0]?.n ?? 0;
}
