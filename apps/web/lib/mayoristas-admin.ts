import "server-only";
import type { PoolClient } from "pg";
import type { Staff } from "./admin";
import { db } from "./db";
import type { EstadoMayorista } from "./mayoreo";

/* P-3 (plan docs/diseno/plan/productos-p3.md) · Mayorista confirmado, para el Super Admin. Quien vende por caja paga en esos pedidos la comisión «mayor» solo
   si el equipo lo confirmó; mientras tanto, la de sus pedidos de Mercados. La cuenta es de la base (mayoreo_comision_bp y mayoreo_comision_de); la historia
   (mayorista_confirmaciones) es solo de inserción. Confirmar y quitar: app/admin/acciones-planes.ts. */
type Q = Pick<PoolClient, "query">;
export type Mayorista360 = { estado: EstadoMayorista; vende: boolean; bp: number; bpConfirmado: number; bpSin: number; historia: { id: string; confirmado: boolean; quien: string | null; motivo: string; at: string }[] };
export async function mayoristaDe(negocio: string, c: Q = db()): Promise<Mayorista360 | null> {
  const r = (await c.query<Omit<Mayorista360, "historia">>(
    `select mayorista_estado(b.id) as estado, coalesce(s.enabled, false) as vende, mayoreo_comision_bp(b.id) as bp, mayoreo_comision_de(b.id, true) as "bpConfirmado", mayoreo_comision_de(b.id, false) as "bpSin"
       from businesses b left join mayoreo_settings s on s.business_id = b.id where b.id = $1 and es_mayorista(b.id)`, [negocio])).rows[0];
  if (!r) return null;
  const historia = (await c.query<Mayorista360["historia"][number]>(
    `select m.id::text, m.confirmado, m.motivo, to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
            (select coalesce(nullif(trim(coalesce(u.first_name, '') || ' ' || coalesce(u.last_name, '')), ''), 'Equipo') from users u where u.id = m.staff_id) as quien
       from mayorista_confirmaciones m where m.business_id = $1 order by m.id desc limit 10`, [negocio])).rows;
  return { ...r, historia };
}

/* Los que esperan: venden por caja, están abiertos y nadie del equipo ha dicho que sí ni que no. Por cursor (negocio), solo sus ciudades. */
export type MayoristaEspera = { negocio: string; nombre: string; ciudad: string; bp: number; bpConfirmado: number; pedidos: number };
const ESPERA = `from mayoreo_settings s join businesses b on b.id = s.business_id join cities ci on ci.id = b.city_id
  where s.enabled and b.status in ('active', 'temp_closed') and mayorista_estado(b.id) = 'pendiente' and (cardinality($1::text[]) = 0 or b.city_id = any($1::text[]))`;
const POR_PAG = 30;
export async function mayoristasPorConfirmar(s: Staff, despues: string | null = null): Promise<{ filas: MayoristaEspera[]; mas: string | null }> {
  const k = despues && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(despues) && despues.length <= 120 ? despues : null;
  const rows = (await db().query<MayoristaEspera>(
    `select b.id as negocio, b.name as nombre, ci.name as ciudad, mayoreo_comision_bp(b.id) as bp, mayoreo_comision_de(b.id, true) as "bpConfirmado",
            (select count(*)::int from operations o where o.business_id = b.id and o.kind = 'market_order' and o.mayoreo) as pedidos
       ${ESPERA} and ($2::text is null or b.id > $2) order by b.id limit ${POR_PAG + 1}`, [s.cities, k])).rows;
  const filas = rows.slice(0, POR_PAG);
  return { filas, mas: rows.length > POR_PAG ? filas[filas.length - 1]!.negocio : null };
}
export const cuantosPorConfirmar = async (s: Staff): Promise<number> => (await db().query<{ n: number }>(`select count(*)::int as n ${ESPERA}`, [s.cities])).rows[0]?.n ?? 0;
