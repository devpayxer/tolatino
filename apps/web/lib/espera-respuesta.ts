import "server-only";
import type { PoolClient } from "pg";
import { cfgSql, type ClaveConfig } from "./config";
import { LIMITE_SQL } from "./plazo-negocio";
import type { Limite } from "./plazo-txt";

/* 24 dic · Una parte dijo algo que toca el dinero de la otra («No pude entrar», «No llegó»…) y la otra tiene unas horas para contestar antes de que valga. Lo comparten las categorías: cada una
   pone su clave en operations.details y su plazo de Configuración.
   details.<clave>: lo que se dijo (datos) · desde · hasta. La hora límite se escribe UNA vez, al decirlo: cambiar la Configuración después no la toca. Contestar es pedir la Ayuda de la cita
   (lib/ayuda-cita.ts): no hay otro camino, y se lee de help_requests. Nada de esto mueve dinero. */
export type EsperaRespuesta = { hasta: Limite; abierta: boolean; contesto: boolean };
const CLAVE = /^[a-z]{3,20}$/;

/* Con la cita ya bloqueada por quien llama. Contesta la hora límite, en la hora de la ciudad; null si esa cita ya tenía una con esta clave (no se escribe otra vez). */
export async function esperaDeRespuesta(c: Pick<PoolClient, "query">, x: { opId: string; clave: string; horas: ClaveConfig; datos: Record<string, unknown> }): Promise<Limite | null> {
  if (!CLAVE.test(x.clave)) throw new Error("clave de espera");
  return (await c.query<{ hasta: Limite }>(
    `update operations o set details = o.details || jsonb_build_object($2::text, $3::jsonb || jsonb_build_object('desde', now(), 'hasta', now() + make_interval(hours => ${cfgSql(x.horas)})))
       from cities c where c.id = o.city_id and o.id = $1::bigint and not o.details ? $2::text returning ${LIMITE_SQL("(o.details #>> array[$2::text, 'hasta'])::timestamptz", "c.timezone")} as hasta`,
    [x.opId, x.clave, JSON.stringify(x.datos)])).rows[0]?.hasta ?? null;
}
/* Para el select de una cita (o = operations): hasta cuándo, si todavía corre y si ya contestó. null: esa cita no espera nada. */
export function ESPERA_SQL(clave: string, tz: string): string {
  if (!CLAVE.test(clave)) throw new Error("clave de espera");
  const hasta = `(o.details #>> '{${clave},hasta}')::timestamptz`;
  return `case when o.details #>> '{${clave},hasta}' is not null then json_build_object('hasta', ${LIMITE_SQL(hasta, tz)}, 'abierta', ${hasta} > now(),
         'contesto', exists (select 1 from help_requests h where h.operation_id = o.id and coalesce(h.widened_at, h.created_at) >= (o.details #>> '{${clave},desde}')::timestamptz)) end`;
}
