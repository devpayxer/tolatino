import "server-only";
import type { Pool, PoolClient } from "pg";
import { valores } from "./config";
import { abrirCasoFrenada } from "./vivienda-cola";

/* 23 dic (Br-2; bienes-raices-completa.md §4 y §5, regla 4) · Las señales de rechazo repetido en Bienes Raíces. No prueban nada ni castigan solas: abren el caso del negocio en
   Colas › Vivienda justa para que una persona lo mire. Cuentan los últimos 30 días, desde la última vez que el equipo cerró su caso:
     · «no puedo ese día», solicitudes que dejó vencer y «No vino»: si juntas llegan al mínimo Y a la parte de todas las que recibió (Configuración);
     · «ya se rentó» y volvió a publicarse antes de 30 días: una basta.
   Nunca se mira ni se guarda quién era la persona. Al negocio no se le avisa. */
export type Senales = { pedidas: number; dia: number; vencidas: number; noVino: number; republicadas: number };
type Q = Pool | PoolClient;
const DESDE = `greatest(now() - interval '30 days', coalesce((select max(q.decided_at) from queue_items q where q.queue = 'vivienda' and q.subject_kind = 'business' and q.subject_id = $1 and q.business_id = $1 and q.status = 'decided'), '-infinity'))`;
export async function senalesDe(c: Q, negocio: string): Promise<Senales> {
  return (await c.query<Senales>(
    `select count(*)::int as pedidas, count(*) filter (where o.details->>'rechazo' = 'dia')::int as dia, count(*) filter (where o.status = 'expired')::int as vencidas,
            count(*) filter (where o.status_detail = 'noshow')::int as "noVino",
            (select count(*)::int from audit_entries a where a.action = 'inm.vivienda.republicada' and a.target_kind = 'business' and a.target_id = $1 and a.at > ${DESDE}) as republicadas
       from operations o where o.kind = 'visit' and o.business_id = $1 and o.details->>'rubro' = 'inm' and o.sent_at > ${DESDE}`, [negocio])).rows[0]!;
}
export const pasaDeLoNormal = (s: Senales, min: number, pct: number) => { const n = s.dia + s.vencidas + s.noVino; return n >= min && n * 100 >= pct * s.pedidas; };
export async function mirarSenales(c: PoolClient, negocio: string, ciudad: string) {
  const k = await valores("vivienda_senal_min", "vivienda_senal_pct");
  if (pasaDeLoNormal(await senalesDe(c, negocio), k.vivienda_senal_min, k.vivienda_senal_pct)) await abrirCasoFrenada(c, negocio, ciudad);
}
export async function volvioAPublicar(c: PoolClient, negocio: string, itemId: string) {
  const x = (await c.query<{ city: string }>(
    `select o.city_id as city from operations o where o.kind = 'visit' and o.business_id = $1 and o.details->>'item_id' = $2 and o.status = 'cancelled' and o.details->>'rechazo' = 'rentada' and o.cancelled_at > now() - interval '30 days' limit 1`, [negocio, itemId])).rows[0];
  if (!x) return;
  await c.query(`insert into audit_entries (actor_kind, action, target_kind, target_id, city_id, after) values ('system', 'inm.vivienda.republicada', 'business', $1, $2, $3::jsonb)`, [negocio, x.city, JSON.stringify({ item: itemId })]);
  await abrirCasoFrenada(c, negocio, x.city);
}
