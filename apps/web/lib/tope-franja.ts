import "server-only";
import type { Pool, PoolClient } from "pg";
import { qAcceso } from "./acceso-db";

/* C-4b (docs/diseno/plan/comida-parte-4.md, T1 y T2; 1506) · Cuántos pedidos o platos saca la cocina cada 15 minutos. Lleno: «lo antes posible» pasa a la primera franja con sitio, y las horas llenas no se
   ofrecen. Todo se decide antes de retener, dentro del candado del negocio de crearPedido; la base lo vuelve a exigir (operation_franjas_antes). Solo lo de hoy: lo de otro día tiene sus topes.
   Comparado (regla 4): Toast (tope de platos cada 15 minutos que alarga la hora) y DoorDash (alarga la espera cuando la cocina está llena). */
type Q = Pool | PoolClient;
type Bi = { es: string; en: string };
export type TopeFranja = { pedidos: number | null; platos: number | null };
export const FRANJA_COCINA = 15;
export const PEDIDOS_MAX = 200, PLATOS_MAX = 1000;
const BUSCA = 240; // «lo antes posible» no se corre más de cuatro horas

const cabe = (t: TopeFranja, u: { pedidos: number; platos: number } | undefined, n: number): boolean =>
  !u?.pedidos || (u.pedidos + 1 <= (t.pedidos ?? Infinity) && u.platos + n <= (t.platos ?? Infinity));
/* null = sin tope: sin interruptor en su ciudad, sin Pro o sin ponerlo. */
export async function topeFranjaDe(c: Q, negocio: string): Promise<TopeFranja | null> {
  const t = (await c.query<TopeFranja>(`select t.pedidos::int, t.platos::int from cocina_topes t join businesses b on b.id = t.business_id join business_stats_cache s on s.business_id = b.id
      where t.business_id = $1 and s.plan = 'pro' and b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.tope_franja', b.city_id)`, [negocio])).rows[0];
  return t && (t.pedidos || t.platos) ? t : null;
}
/* Lo ocupado, por minuto del día del negocio (los de después de medianoche siguen: 1455 es 12:15 AM). */
async function ocupadas(c: Q, x: { negocio: string; hoy: string; tz: string }, desde: number, hasta: number): Promise<Map<number, { pedidos: number; platos: number }>> {
  const r = await c.query<{ m: number; pedidos: number; platos: number }>(
    `select g.m, f.pedidos, f.platos from generate_series($4::int, $5::int, ${FRANJA_COCINA}) g(m) join franjas_ocupadas($1, ($2::date + make_interval(mins => $4::int)) at time zone $3, ($2::date + make_interval(mins => $5::int)) at time zone $3) f
        on f.franja = ($2::date + make_interval(mins => g.m)) at time zone $3`, [x.negocio, x.hoy, x.tz, desde, hasta]);
  return new Map(r.rows.map((y) => [y.m, y]));
}
const cuarto = (m: number) => Math.floor(m / FRANJA_COCINA) * FRANJA_COCINA;

/* Para un pedido: `listo` = el minuto en que tendría que estar listo. fijo: la persona eligió la hora (no se mueve). hasta: el cierre. */
export async function franjaPara(c: Q, x: { negocio: string; hoy: string; tz: string; listo: number; platos: number; fijo: boolean; hasta: number | null }): Promise<{ ok: true; listo: number; franja: number } | { ok: false } | null> {
  const t = await topeFranjaDe(c, x.negocio);
  if (!t) return null;
  const a = cuarto(x.listo), z = x.fijo ? a : cuarto(Math.min(x.listo + BUSCA, Math.max(x.listo, x.hasta ?? Infinity))), O = await ocupadas(c, x, a, z);
  for (let m = a; m <= z; m += FRANJA_COCINA) if (cabe(t, O.get(m), x.platos)) return { ok: true, listo: Math.max(x.listo, m), franja: m };
  return { ok: false };
}
export async function guardarFranja(c: PoolClient, x: { opId: string; negocio: string; hoy: string; tz: string; franja: number; platos: number }): Promise<void> {
  await c.query(`insert into operation_franjas (operation_id, business_id, franja, platos) values ($1::bigint, $2, ($3::date + make_interval(mins => $4::int)) at time zone $5, $6)`, [x.opId, x.negocio, x.hoy, x.franja, x.tz, x.platos]);
}
/* Para la pantalla, con un plato: cuánto se corre «lo antes posible» y qué horas ya no tienen sitio. camino: minutos de llevarlo. null = sin tope. */
export async function franjasHoy(c: Q, x: { negocio: string; hoy: string; tz: string; listo: number; hasta: number | null; horas: number[]; camino: number }): Promise<{ demora: number | null /* null: hoy ya no queda sitio para «lo antes posible» */; llenas: Set<number>; llenasD: Set<number> } | null> {
  const t = await topeFranjaDe(c, x.negocio);
  if (!t) return null;
  const a = cuarto(x.listo), z = cuarto(Math.min(x.listo + BUSCA, Math.max(x.listo, x.hasta ?? Infinity))), ini = cuarto(Math.min(a, ...x.horas.map((h) => h - x.camino))), fin = cuarto(Math.max(z, ...x.horas));
  const O = await ocupadas(c, x, Math.max(0, ini), fin); let demora: number | null = null;
  for (let m = a; m <= z; m += FRANJA_COCINA) if (cabe(t, O.get(m), 1)) { demora = Math.max(x.listo, m) - x.listo; break; }
  const llena = (m: number) => !cabe(t, O.get(cuarto(m)), 1);
  return { demora, llenas: new Set(x.horas.filter(llena)), llenasD: new Set(x.horas.filter((h) => llena(h - x.camino))) };
}
export const LLENA_HORA: Bi = { es: "Esa hora se llenó. Elige otra.", en: "That time just filled up. Pick another." };
export const LLENA_HOY: Bi = { es: "La cocina no tiene sitio para más pedidos ahora. Elige otra hora o intenta más tarde.", en: "The kitchen can’t take more orders right now. Pick another time or try later." };
export const errorFranja = (e: unknown): Bi | null => ((e as { hint?: string } | null)?.hint === "franja_llena" ? LLENA_HORA : null);

/* ── El panel ── */
export type TopePanel = { on: boolean; pro: boolean; tope: TopeFranja };
export async function topePanel(negocio: string): Promise<TopePanel | null> {
  const r = (await qAcceso<{ on: boolean; pro: boolean; pedidos: number | null; platos: number | null }>({ negocio },
    `select b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.tope_franja', b.city_id) as on, coalesce(s.plan = 'pro', false) as pro, t.pedidos::int, t.platos::int
       from businesses b left join business_stats_cache s on s.business_id = b.id left join cocina_topes t on t.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  return r ? { on: r.on, pro: r.pro, tope: { pedidos: r.pedidos, platos: r.platos } } : null;
}
/* En la transacción de quien ya comprobó el permiso. */
export async function guardarTope(c: PoolClient, negocio: string, x: unknown): Promise<{ ok: true; antes: TopeFranja; v: TopeFranja } | { ok: false; msg: Bi }> {
  const y = (x && typeof x === "object" ? x : {}) as Record<string, unknown>, vale = (v: unknown, max: number) => v === null || (Number.isSafeInteger(v) && (v as number) >= 1 && (v as number) <= max);
  const pedidos = y.pedidos ?? null, platos = y.platos ?? null;
  if (!vale(pedidos, PEDIDOS_MAX)) return { ok: false, msg: { es: `Los pedidos cada 15 minutos van de 1 a ${PEDIDOS_MAX}.`, en: `Orders every 15 minutes go from 1 to ${PEDIDOS_MAX}.` } };
  if (!vale(platos, PLATOS_MAX)) return { ok: false, msg: { es: `Los platos cada 15 minutos van de 1 a ${PLATOS_MAX}.`, en: `Dishes every 15 minutes go from 1 to ${PLATOS_MAX}.` } };
  const b = (await c.query<{ on: boolean; pro: boolean; pedidos: number | null; platos: number | null }>(`select b.category_id = 'NEG-FOOD' and flag_en_ciudad('comida.tope_franja', b.city_id) as on, coalesce(s.plan = 'pro', false) as pro, t.pedidos::int, t.platos::int
      from businesses b left join business_stats_cache s on s.business_id = b.id left join cocina_topes t on t.business_id = b.id where b.id = $1 for update of b`, [negocio])).rows[0];
  if (!b?.on) return { ok: false, msg: { es: "El tope por franja todavía no está en tu ciudad.", en: "The time-slot limit isn’t available in your city yet." } };
  if (!b.pro && (pedidos || platos)) return { ok: false, msg: { es: "El tope por franja no está en tu plan.", en: "The time-slot limit isn’t in your plan." } }; // quitarlo se puede siempre
  await c.query(`insert into cocina_topes (business_id, city_id, pedidos, platos) select id, city_id, $2, $3 from businesses where id = $1 on conflict (business_id) do update set pedidos = excluded.pedidos, platos = excluded.platos, updated_at = now()`, [negocio, pedidos, platos]);
  return { ok: true, antes: { pedidos: b.pedidos, platos: b.platos }, v: { pedidos: pedidos as number | null, platos: platos as number | null } };
}
