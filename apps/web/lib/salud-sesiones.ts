import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { db, tx } from "./db";

/* DO-7 · Doctores: cuántas sesiones del paquete van («Sesión 3 de 6»), como el uso del paquete que enseña Jane App.
   · No se guarda en ningún lado: se cuenta al leer, con las citas de ESA persona, en ESE consultorio, de ese paquete y para el mismo paciente. Cancelar una o no llegar no la gasta.
   · El consultorio la corrige si alguna se hizo sin la app: esa cita queda anclada (details.sesEs) y las que siguen cuentan desde ahí.
   · Al pasar la última, o tras PAUSA_DIAS sin ninguna, empieza un paquete nuevo. Nada se cobra en la app: el paquete se paga en el consultorio. */
type Q = { query<T>(q: string, p?: unknown[]): Promise<{ rows: T[] }> };
type Bi = { es: string; en: string };
export type Sesion = { n: number; de: number };
const PAUSA_DIAS = 180;
type Fila = { numero: string; de: number; es: number | null; t: number };
const CUENTA = `o.details->>'rubro' = 'salud' and o.details->>'k' = 'pack' and o.details->>'ses' is not null
  and (o.status in ('pending', 'change_proposed', 'confirmed') or (o.status = 'done' and coalesce(o.status_detail, '') <> 'noshow'))`;

const cadena = async (c: Q, userId: string, negocio: string, svcId: string, para: string) => (await c.query<Fila>(
  `select o.number as numero, (o.details->>'ses')::int as de, (o.details->>'sesEs')::int as es, extract(epoch from o.scheduled_at)::float8 as t from operations o
    where o.kind = 'appointment' and o.user_id = $1::uuid and o.business_id = $2 and o.details->>'svcId' = $3 and coalesce(o.details->>'para', 'yo') = $4 and ${CUENTA} order by o.scheduled_at, o.id`, [userId, negocio, svcId, para])).rows;
function contar(L: Fila[]): (Sesion & { numero: string; t: number })[] {
  const R: (Sesion & { numero: string; t: number })[] = [];
  for (const x of L) {
    const a = R[R.length - 1], sigue = a && a.n < a.de && x.t - a.t <= PAUSA_DIAS * 86400 ? a.n + 1 : 1, n = x.es ?? sigue;
    R.push({ numero: x.numero, t: x.t, de: x.de, n: n > x.de ? 1 : n });
  }
  return R;
}

/* La sesión de una cita. null = no es de un paquete con sesiones, o esa cita no gastó ninguna. */
export async function sesionDe(x: { userId: string; negocio: string; numero: string; det: unknown }): Promise<Sesion | null> {
  const d = x.det as { k?: string; ses?: number | null; svcId?: string; para?: string };
  if (d.k !== "pack" || !d.ses || !d.svcId) return null;
  const r = contar(await cadena(db(), x.userId, x.negocio, d.svcId, d.para ?? "yo")).find((z) => z.numero === x.numero);
  return r ? { n: r.n, de: r.de } : null;
}

/* La que tocaría si pide otra a esa hora (epoch, en segundos); sin hora, después de la última que tiene. sigue = ese paquete ya empezó: su precio ya va en otra cita. */
export async function sesionQueSigue(c: Q, userId: string, negocio: string, svcId: string, de: number, para: string, cuando: number | null): Promise<Sesion & { sigue: boolean }> {
  const L = await cadena(c, userId, negocio, svcId, para), t = cuando ?? Math.max(Date.now() / 1000, L[L.length - 1]?.t ?? 0), k = L.filter((x) => x.t <= t).length;
  const R = contar([...L.slice(0, k), { numero: "", de, es: null, t }, ...L.slice(k)]);
  return { n: R[k]!.n, de, sigue: R[k]!.n > 1 || (R[k + 1]?.n ?? 1) > 1 };
}

/* Lo que se dice del precio en una sesión que no es la primera. Se decide al leer (cancelar otra o corregirla cambia cuál es la primera), y solo si paga el precio sin seguro. */
export const precioDeSesion = (p: Bi, s: Sesion | null, sinSeguro: boolean): Bi => (s && s.n > 1 && sinSeguro ? { es: `Del paquete · ${p.es}`, en: `Part of the package · ${p.en}` } : p);

/* El consultorio la corrige, en una cita confirmada o terminada hace 30 días o menos. */
export async function sesionPoner(negocio: string, numero: string, n: number, alGuardar: (c: PoolClient) => Promise<void>): Promise<{ ok: true } | { ok: false; msg: Bi }> {
  return tx(async (c) => {
    await ponerAcceso(c, { negocio });
    await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]); // el mismo candado que pedir una cita
    const r = Number.isInteger(n) && n >= 1 && n <= 60 ? (await c.query(
      `update operations o set details = o.details || jsonb_build_object('sesEs', $3::int), updated_at = now()
        where o.kind = 'appointment' and o.business_id = $1 and o.number = $2 and ${CUENTA} and (o.status = 'confirmed' or o.done_at > now() - interval '30 days') and $3::int <= (o.details->>'ses')::int`, [negocio, numero, n])).rowCount : 0;
    if (!r) return { ok: false as const, msg: { es: "Eso se corrige en una cita confirmada, o hasta 30 días después de terminar.", en: "This can be corrected on a confirmed visit, or up to 30 days after it ends." } };
    await alGuardar(c);
    return { ok: true as const };
  });
}
