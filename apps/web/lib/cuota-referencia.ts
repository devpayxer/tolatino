import "server-only";
import type { Pool, PoolClient } from "pg";
import { db } from "./db";
import type { Prestamo, RefCuota } from "./cuota-casa";

/* 23 dic (Br-1) · La referencia vigente de la cuota estimada (migración 1040): la tasa por tipo de préstamo y el impuesto y seguro del ESTADO, cada una con
   su fecha y su fuente. Manda la más reciente y tiene que estar sin vencer hoy en la ciudad; si falta una de las dos, no sale ninguna y la casa se
   muestra sin cuota. Nunca se usa la de otro estado ni un valor por defecto (DG). */
type Q = Pool | PoolClient;
export async function referenciasCuota(ciudad: string, c: Q = db()): Promise<Partial<Record<Prestamo, RefCuota>>> {
  const r = await c.query<RefCuota>(
    `with hoy as (select ci.state, (now() at time zone ci.timezone)::date as d from cities ci where ci.id = $1),
          m as (select distinct on (loan) * from mortgage_references, hoy where as_of <= hoy.d order by loan, as_of desc, id desc),
          h as (select distinct on (scope) x.* from home_cost_references x, hoy where x.scope = hoy.state and x.as_of <= hoy.d order by scope, as_of desc, id desc)
     select m.loan as prestamo, m.rate_bp as "tasaBp", m.months as meses, m.mi_bp as "miBp", m.as_of::text as fecha, m.source as fuente, m.source_url as "fuenteUrl",
            h.scope as estado, h.tax_bp as "impuestoBp", h.insurance_bp as "seguroBp", h.as_of::text as "costosFecha", h.source as "costosFuente", h.source_url as "costosUrl"
       from m, h, hoy where m.expires_on >= hoy.d and h.expires_on >= hoy.d`, [ciudad]);
  return Object.fromEntries(r.rows.map((x) => [x.prestamo, x]));
}
