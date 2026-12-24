import "server-only";
import { db } from "./db";
import type { Prestamo } from "./cuota-casa";

/* 23 dic (Br-1) · Catálogo › Cuota de una casa: la referencia que manda hoy por tipo de préstamo y por estado (migración 1040), y los estados con ciudades que no la tienen.
   Nada se edita ni se borra: se pone una fila nueva con su fuente. La que manda es la más reciente que ya empezó, vencida o no (vencida, no hay cuota). */
export type RefTasa = { loan: Prestamo; rate: number; months: number; mi: number; desde: string; hasta: string; vencida: boolean; fuente: string; url: string | null; quien: string | null };
export type RefCosto = { st: string; tax: number; ins: number; desde: string; hasta: string; vencida: boolean; fuente: string; url: string | null; quien: string | null };
export type CuotaAdmin = { hoy: string; tasas: RefTasa[]; costos: RefCosto[]; estados: { st: string; ciudades: number }[]; admin: boolean };
/* El día de hoy en la ciudad que va más adelante: una regla de un estado no «viene del futuro» mientras en alguna ciudad ya sea ese día. */
export const HOY_ADMIN = "(select max((now() at time zone hz.timezone)::date) from cities hz)";
export async function cuotaAdmin(admin: boolean): Promise<CuotaAdmin> {
  const quien = `nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), '')`;
  const [t, c, e] = await Promise.all([
    db().query<RefTasa>(`select distinct on (m.loan) m.loan, m.rate_bp as rate, m.months, m.mi_bp as mi, m.as_of::text as desde, m.expires_on::text as hasta, m.expires_on < ${HOY_ADMIN} as vencida, m.source as fuente, m.source_url as url, ${quien} as quien
      from mortgage_references m left join users u on u.id = m.created_by where m.as_of <= ${HOY_ADMIN} order by m.loan, m.as_of desc, m.id desc`),
    db().query<RefCosto>(`select distinct on (h.scope) h.scope as st, h.tax_bp as tax, h.insurance_bp as ins, h.as_of::text as desde, h.expires_on::text as hasta, h.expires_on < ${HOY_ADMIN} as vencida, h.source as fuente, h.source_url as url, ${quien} as quien
      from home_cost_references h left join users u on u.id = h.created_by where h.as_of <= ${HOY_ADMIN} order by h.scope, h.as_of desc, h.id desc`),
    db().query<{ st: string; ciudades: number; hoy: string }>(`select state as st, count(*)::int as ciudades, ${HOY_ADMIN}::text as hoy from cities where state is not null group by state order by count(*) desc, state`),
  ]);
  return { hoy: e.rows[0]?.hoy ?? "", tasas: t.rows, costos: c.rows, estados: e.rows.map(({ st, ciudades }) => ({ st, ciudades })), admin };
}
