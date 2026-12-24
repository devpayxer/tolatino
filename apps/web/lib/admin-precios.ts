import "server-only";
import { db } from "./db";
import type { Staff } from "./admin";

/* Super Admin › Negocios › Precios: los servicios, platos y artículos cuyo precio cambió diez veces o más de una sola vez. Solo se mira: el precio lo cambia el negocio.
   La otra lista (vistaLejos): los que hoy están diez veces o más por encima de lo demás de su menú, su tienda o sus servicios; sirve para lo que se guardó mal antes de anotar.
   Lo anota la base (1168 item_price_log, un disparador de items), así que sale lo haga quien lo haga. Acotado a las ciudades de la persona; cursor por id. */
export type SaltoPrecio = { id: string; item: string; mod: string; biz: string; negocio: string; name: { es: string; en?: string }; antes: number; ahora: number; hoy: number; vivo: boolean; at: string };
/* 24 dic · Un precio diez veces o más sobre la mediana de LO DEMÁS de su menú, su tienda o sus servicios. Solo avisa. */
export type LejosPrecio = { item: string; mod: string; biz: string; negocio: string; name: { es: string; en?: string }; hoy: number; med: number; n: number };
export type PasoPrecio = { id: string; antes: number; ahora: number; salto: boolean; at: string };
/* Con menos de cuatro precios más, la mediana no dice nada. LEJOS_NEG: los negocios que mira una página, para no leer el catálogo entero de una vez. */
const LEJOS_NEG = 2000;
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
/* Los precios a la venta de unos negocios (`negs`), cada uno con la mediana de los demás de su clase en ese negocio: la misma parte (menú, tienda o servicios), la
   misma unidad, y lo que se cobra por pie² aparte. Fuera: casas y vehículos (en su negocio conviven con servicios de $50 y siempre saltarían), extras, porcentajes y lo que está a $0.
   La mediana de los demás sale de la lista ordenada entera: quien la pasa diez veces está después de la mitad, así que quitarlo no mueve las dos del centro. */
const lejosDe = (negs: string) => `select x.id, x.business_id, x.module, x.name, x.price_cents, x.k as n, round((x.a[(x.k + 1) / 2] + x.a[x.k / 2 + 1]) / 2.0)::int as med
  from (select i.id, i.business_id, i.module, i.name, i.price_cents, (count(*) over g - 1)::int as k, array_agg(i.price_cents) over (g order by i.price_cents rows between unbounded preceding and unbounded following) as a
    from items i join businesses b on b.id = i.business_id
    where i.business_id in (${negs}) and i.removed_at is null and i.status = 'live' and i.price_cents > 0 and not i.is_extra
      and i.svc_kind is distinct from 'pct' and not (i.module = 'svc' and b.category_id in ('NEG-INMUEBLE', 'NEG-DEALER'))
    window g as (partition by i.business_id, i.module, i.unit, (i.svc_kind is not distinct from 'area'))) x
  where x.k >= 4 and x.price_cents::bigint * 2 >= 10 * (x.a[(x.k + 1) / 2]::bigint + x.a[x.k / 2 + 1])`;
const LEJOS_COLS = `x.id::text as item, x.module as mod, b.id as biz, b.name as negocio, x.name, x.price_cents as hoy, x.med, x.n`;

/* La lista, negocio por negocio (cursor «negocio~artículo»). Una página puede venir corta, o vacía, y tener siguiente: ya miró sus LEJOS_NEG negocios. */
export async function vistaLejos(s: Staff, cur: string | null): Promise<{ filas: LejosPrecio[]; siguiente: string | null }> {
  const m = /^([^~]{1,120})~(\d{1,18})$/.exec(cur ?? ""), cb = m?.[1] ?? "", ci = m?.[2] ?? "0";
  const negs = (await db().query<{ id: string }>(`select id from businesses where status = 'active' and (cardinality($1::text[]) = 0 or city_id = any($1::text[])) and id >= $2 order by id limit $3::int`, [s.cities, cb, LEJOS_NEG + 1])).rows.map((x) => x.id);
  const mira = negs.slice(0, LEJOS_NEG);
  const r = await db().query<LejosPrecio>(`select ${LEJOS_COLS} from (${lejosDe("select unnest($1::text[])")}) x join businesses b on b.id = x.business_id
    where (x.business_id <> $2 or x.id > $3::bigint) order by b.id, x.id limit $4::int`, [mira, cb, ci, POR_PAGINA + 1]);
  const filas = r.rows.slice(0, POR_PAGINA), u = filas.at(-1);
  return { filas, siguiente: r.rows.length > POR_PAGINA ? `${u!.biz}~${u!.item}` : negs.length > LEJOS_NEG ? `${negs[LEJOS_NEG]}~0` : null };
}

/* El historial de un servicio: sus últimos cambios de precio, grandes o no. Uno que no cambió pero está muy por encima de lo demás también abre, sin pasos. */
export async function historialPrecio(s: Staff, item: string): Promise<{ salto: SaltoPrecio; pasos: PasoPrecio[]; lejos: LejosPrecio | null } | null> {
  if (!ID.test(item)) return null;
  const lejos = (await db().query<LejosPrecio & { at: string }>(`select ${LEJOS_COLS}, ${FECHA("now()")} as at from (${lejosDe("select business_id from items where id = $2::bigint")}) x join businesses b on b.id = x.business_id
    where x.id = $2::bigint and b.status = 'active' and (cardinality($1::text[]) = 0 or b.city_id = any($1::text[]))`, [s.cities, item])).rows[0] ?? null;
  const salto = (await db().query<SaltoPrecio>(`select ${COLS} from ${DE} where l.item_id = $2::bigint and ${CIUDAD} order by l.jump desc, l.id desc limit 1`, [s.cities, item])).rows[0]
    ?? (lejos ? { ...lejos, id: "0", antes: lejos.hoy, ahora: lejos.hoy, vivo: true } : null);
  if (!salto) return null;
  const pasos = (await db().query<PasoPrecio>(`select l.id::text, l.was_cents as antes, l.now_cents as ahora, l.jump as salto, ${FECHA("l.created_at")} as at from item_price_log l
    where l.item_id = $2::bigint and ${CIUDAD} order by l.id desc limit $3::int`, [s.cities, item, HISTORIAL])).rows;
  return { salto, pasos, lejos };
}
/* El número de la pestaña: los de los últimos 7 días. */
export async function cuentaPrecios(s: Staff): Promise<number> {
  return (await db().query<{ n: number }>(`select count(*)::int as n from item_price_log l where l.jump and ${CIUDAD} and l.created_at > now() - interval '7 days'`, [s.cities])).rows[0]?.n ?? 0;
}
