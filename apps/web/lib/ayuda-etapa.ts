import "server-only";
import type { PoolClient } from "pg";
import { cfgSql } from "./config";

/* 22 dic (Citas · salidas, S4 de docs/diseno/plan/citas-dinero-salidas.md) · En qué momento está la cita de una ayuda. De esto depende si el dinero se devuelve o se acuerda:
   - 'media': Auto y Hogar, en camino, en la casa o el taller, con el estimado o trabajando. Nada se devuelve por la Ayuda (el cobro final lo volvería a tomar): se acuerda una
     rebaja y se aplica al cerrar (lib/ayuda-acuerdo.ts).
   - 'sin': confirmada y sin empezar. Aquí solo cabe «No me atendieron» (lib/citas-no-atendida.ts).   - 'otra': confirmada y empezada en las demás categorías: el dinero espera a que termine.
   - 'fuera': terminada, cancelada o de otro tipo: lo de siempre (se devuelve por la puerta de siempre). Profesionales tras la consulta ('hired') también: no cobra en la app.
   Con alias o = operations. */
export type Etapa = "media" | "sin" | "otra" | "fuera";
export const CITA_SIN_EMPEZAR = `(o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.status_detail, '') = '')`;
export const CITA_A_MEDIAS = `(o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.details->>'rubro', '') in ('auto', 'hogar') and o.status_detail in ('road', 'in', 'est', 'work', 'xtra', 'ready'))`;
export const ETAPA_SQL = `case when ${CITA_A_MEDIAS} then 'media' when ${CITA_SIN_EMPEZAR} then 'sin'
    when o.kind = 'appointment' and o.status = 'confirmed' and coalesce(o.status_detail, '') <> 'hired' then 'otra' else 'fuera' end`;
/* En el local del negocio (Hogar va siempre a la casa; Auto, si se pidió a domicilio), pasados los minutos de Configuración desde la hora, y hasta 7 días. */
export const PUEDE_NO_ATENDIDA = `(${CITA_SIN_EMPEZAR} and not (coalesce(o.details->>'rubro', '') = 'hogar' or (coalesce(o.details->>'rubro', '') = 'auto' and coalesce(o.details->>'dom', '') = 'true'))
    and o.scheduled_at <= now() - make_interval(mins => ${cfgSql("cita_noatendio_min")}) and o.scheduled_at > now() - interval '7 days')`;

/* El mismo candado que cada paso de la cita (lib/citas-flujo.ts): quien lo toma ve la cita como quedó, y dos a la vez se deciden aquí. */
export async function etapaConCandado(c: PoolClient, negocio: string, opId: string): Promise<Etapa> {
  await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
  return (await c.query<{ e: Etapa }>(`select ${ETAPA_SQL} as e from operations o where o.id = $1::bigint and o.business_id = $2 for update of o`, [opId, negocio])).rows[0]?.e ?? "fuera";
}
