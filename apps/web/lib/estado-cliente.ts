import "server-only";
import type { PoolClient } from "pg";

/* CA-7a, porción P (P4 · docs/diseno/plan/ca7a.md) · El estado del cliente cuando el servicio va a su dirección. Lo que pide un permiso se reserva solo si el negocio lo
   tiene vigente también en ESE estado, y sin regla allí no se reserva (articulo_en_estado, 0533). El estado sale de la dirección guardada en el servidor; nunca de la pantalla.
   Como Thumbtack y Angi, que comprueban la licencia por oficio Y por estado. En el mismo estado del negocio ya decidió CONTROL_OK. */
type Q = { query: PoolClient["query"] };
export type Destino = { casa: string } | { dir: string } | { texto: string } | { negocio: string };

/* El estado de una fila de user_addresses: el que puso el servidor al ubicarla, el de su código postal o el de su ciudad. */
export const ESTADO_DIR = (a: string) => `coalesce(${a}.state, estado_de_zip(${a}.zip), (select ec.state from cities ec where ec.id = ${a}.city_id))`;
/* El de un lugar guardado como texto («calle, 18201»; lib/lugar-auto.ts lo termina siempre en su código postal). */
export const ESTADO_TEXTO = (p: string) => `estado_de_zip(substring(${p}::text from '([0-9]{5})$'))`;

export const SIN_PERMISO_AHI = { es: "Este negocio no tiene el permiso que pide este servicio en el estado de tu dirección.", en: "This business does not have the permit this service needs in your address’s state." };

export async function atiendeEnDestino(c: Q, item: string, d: Destino): Promise<boolean> {
  type R = { ok: boolean };
  const r = "casa" in d ? await c.query<R>(`select articulo_en_estado($1::bigint, (select ${ESTADO_DIR("a")} from user_homes h join user_addresses a on a.id = h.address_id where h.id = $2::uuid)) as ok`, [item, d.casa])
    : "dir" in d ? await c.query<R>(`select articulo_en_estado($1::bigint, (select ${ESTADO_DIR("a")} from user_addresses a where a.id = $2::uuid)) as ok`, [item, d.dir])
    : "texto" in d ? await c.query<R>(`select articulo_en_estado($1::bigint, ${ESTADO_TEXTO("$2")}) as ok`, [item, d.texto])
    : await c.query<R>(`select articulo_en_estado($1::bigint, (select ci.state from businesses b join cities ci on ci.id = b.city_id where b.id = $2)) as ok`, [item, d.negocio]);
  return r.rows[0]?.ok === true;
}
