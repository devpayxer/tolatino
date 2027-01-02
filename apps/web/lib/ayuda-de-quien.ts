import "server-only";
import type { PoolClient } from "pg";
import { NADIE_ATENDIO } from "./ayuda-etapa";
import { COLA_AYUDA_SQL } from "./colas";
import { AYUDA_DE_HOY } from "./de-quien-sql";

/* Lo que espera respuesta y ya no es de quien tiene el negocio lo atiende el equipo desde ese momento, para que nadie se quede esperando. Al cambiar el dueño (negocio-cambios › ponerDueno) y al pedir la
   ayuda (op). «No me atendieron» sin empezar no pasa: al vencer se cancela y se devuelve, como en escalarVencidas. «Sí fui» sí: nadie más puede decir qué pasó, y se trata de lo que cobró otra persona. Una que alguien tiene tomada en ese instante se salta: la está cerrando o, si
   no, pasa con su plazo. */
export async function pasarLoDeAntes(c: PoolClient, negocio: string, op: string | null = null): Promise<number> {
  const L = (await c.query<{ id: string }>(
    `update help_requests set status = 'escalated', escalated_at = now(), escalated_by = 'system', updated_at = now()
      where id in (select h.id from help_requests h where h.business_id = $1 and h.status = 'open' and ($2::bigint is null or h.operation_id = $2::bigint)
                     and not (h.reason = 'noatendio' and exists (select 1 from operations o where o.id = h.operation_id and ${NADIE_ATENDIO})) and not ${AYUDA_DE_HOY()} for update of h skip locked)
      returning id::text`, [negocio, op])).rows;
  for (const h of L) await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) select ${COLA_AYUDA_SQL}, 'help_request', x.id::text, x.business_id, x.city_id, 'normal' from help_requests x where x.id = $1::text::bigint on conflict do nothing`, [h.id]);
  return L.length;
}
