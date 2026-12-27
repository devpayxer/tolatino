import "server-only";
import type { PoolClient } from "pg";

/* 23 dic (TR-1, regla 9) · El cambio que el negocio pide sobre un viaje ya confirmado: otra hora (o salida) o un precio menor. Lo leen la pantalla del cliente y la del negocio, y quien lo
   acepta (con candado). Aparte de viajes-cambios.ts porque viajes.ts lo lee y aquel lo importa a él. */
export type CambioV = { id: string; ymd: string | null; m: number | null; run: string | null; cents: number | null; motivo: string | null; hasta: number };
export async function cambioAbierto(c: { query: PoolClient["query"] }, opId: string, lock = false): Promise<CambioV | null> {
  return (await c.query<CambioV>(
    `select id::text, proposed->>'ymd' as ymd, (proposed->>'m')::int as m, proposed->>'run' as run, (proposed->>'cents')::int as cents, reason->>'es' as motivo, (extract(epoch from respond_by) * 1000)::float8 as hasta
       from change_proposals where operation_id = $1::bigint and side = 'business' and status = 'open' and respond_by > now() order by change_proposals.id desc limit 1${lock ? " for update" : ""}`, [opId])).rows[0] ?? null;
}
