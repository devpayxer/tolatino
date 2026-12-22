import "server-only";
import type { Pool, PoolClient } from "pg";
import { TARIFA_FABRICA } from "./oficios-texto";

/* Citas · dinero (22 dic, D1 de docs/diseno/plan/citas-dinero-salidas.md) · La mano de obra por hora de un negocio de Auto u Hogar. Esta es la ÚNICA función que la
   da para cobrar: si el negocio no tiene su fila en trade_settings, la crea con la de fábrica (el default de la columna, la misma que ya enseña «Tu herramienta»).
   Antes, sin fila, el estimado cobraba 0 × horas. Guardián tarifaNuncaCero; prueba tarifa-citas. */
type Q = PoolClient | Pool;

/* La fila de un negocio de Auto u Hogar, con lo de fábrica (cualquier otra categoría: nada). Repetible; dos a la vez dejan una sola. */
export async function asegurarTarifa(c: Q, negocio: string): Promise<void> {
  await c.query(`insert into trade_settings (business_id) select id from businesses where id = $1 and category_id in ('NEG-AUTO', 'NEG-HOGAR') on conflict (business_id) do nothing`, [negocio]);
}

/* crear: false = solo mirar (la vista del equipo no escribe nada del dueño): sin fila da la de fábrica y no la guarda. */
export async function tarifaDe(c: Q, negocio: string, crear = true): Promise<number> {
  const leer = async () => (await c.query<{ r: number }>(`select labor_rate_cents as r from trade_settings where business_id = $1`, [negocio])).rows[0]?.r;
  const hay = await leer();
  if (hay) return hay;
  if (!crear) return TARIFA_FABRICA;
  await asegurarTarifa(c, negocio);
  return (await leer()) ?? TARIFA_FABRICA;
}
