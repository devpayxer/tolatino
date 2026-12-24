import "server-only";
import type { Pool, PoolClient } from "pg";
import type { CosaD } from "./derechos-comun";

/* 24 dic (carril Confianza, pieza 2; 1227) · La marca de retención de un aviso de derechos de autor. Lo ocultado por un aviso solo vuelve por el cierre del
   aviso o por la contranotificación (lib/derechos-vuelta.ts). Todo lo que vuelve a mostrar algo pregunta aquí antes y lo dice; la base lo vuelve a exigir con sus
   disparadores (derechos_retencion). Guardián derechosDeAutor. */
type Q = Pool | PoolClient | Pick<PoolClient, "query">;
export async function retenidoPor(c: Q, kind: string, id: string): Promise<string | null> {
  return ((await (c as PoolClient).query<{ n: string | null }>(`select derechos_retenido($1, $2) as n`, [kind, id])).rows[0]?.n) ?? null;
}
/* El texto para el equipo, o null si nada lo retiene. */
export async function noVuelve(c: Q, kind: CosaD, id: string, E2: (a: string, b: string) => string): Promise<string | null> {
  const n = await retenidoPor(c, kind, id);
  return n ? E2(`Lo oculta el aviso de derechos de autor ${n}: solo vuelve si ese aviso se levanta o con la respuesta de quien lo publicó.`, `Copyright notice ${n} keeps it hidden: it only comes back if that notice is lifted or with the answer of whoever posted it.`) : null;
}
/* Los avisos de siempre («Puedes apelar») se callan: ya sale el del aviso de derechos. */
export async function calla(kind: string, id: string): Promise<boolean> {
  const { db } = await import("./db");
  return !!(await retenidoPor(db(), kind, id).catch(() => null));
}
export const RAZON = (numero: string) => `Aviso de derechos de autor ${numero}`;
