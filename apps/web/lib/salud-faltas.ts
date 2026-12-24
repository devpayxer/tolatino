import "server-only";
import { ACEPTADO_SQL } from "./ayuda-etapa";
import { cfgSql } from "./config";

/* DO-3 · La historia de una persona con UN consultorio, en una sola lectura (la ficha y el envío de la cita dicen lo mismo):
   · paciente: ya la atendieron ahí (una cita terminada; una a la que no llegó no cuenta, salvo que quedara que sí fue).
   · debeLlamar: no llegó a sp_nollego_veces citas de ese consultorio en los últimos sp_nollego_meses y el consultorio encendió «Que llame». No cuenta la que la persona discutió («No me atendieron», «Sí fui»).
   Nunca mira otros consultorios: a la persona no se la marca en la app. Guardián saludNoLlego. */
type Q = { query<T>(q: string, p?: unknown[]): Promise<{ rows: T[] }> };
export type HistoriaSalud = { paciente: boolean; debeLlamar: boolean };
export async function historiaSalud(c: Q, userId: string | null, negocio: string): Promise<HistoriaSalud> {
  if (!userId) return { paciente: false, debeLlamar: false };
  const r = (await c.query<{ vino: boolean; llamar: boolean }>(
    `select coalesce(bool_or(o.status = 'done' and (coalesce(o.status_detail, '') <> 'noshow' or ${ACEPTADO_SQL})), false) as vino,
            count(*) filter (where o.status = 'done' and o.status_detail = 'noshow' and o.done_at > now() - make_interval(months => ${cfgSql("sp_nollego_meses")})
                               and not exists (select 1 from help_requests h where h.operation_id = o.id and h.reason in ('noatendio', 'sifui'))) >= ${cfgSql("sp_nollego_veces")}
              and coalesce((select h.call_after_noshow from health_settings h where h.business_id = $2), false) as llamar
       from operations o where o.user_id = $1::uuid and o.business_id = $2 and o.kind = 'appointment' and o.details->>'rubro' = 'salud'`, [userId, negocio])).rows[0];
  return { paciente: !!r?.vino, debeLlamar: !!r?.llamar };
}
