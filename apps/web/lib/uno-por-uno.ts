import "server-only";
import type { PoolClient } from "pg";

/* Seguridad · S-65 */
export async function unoPorUno(c: Pick<PoolClient, "query">, que: "publicar" | "comentar" | "evento", userId: string): Promise<void> {
  await c.query(`select pg_advisory_xact_lock(hashtextextended('igual:' || $1::text || ':' || $2::text, 0))`, [que, userId]);
}
