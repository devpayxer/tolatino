import "server-only";
import type { PoolClient } from "pg";
import { cfgSql } from "./config";

/* FI-1a, P3 · Los proveedores que cancelan. Cuenta la fiesta ya confirmada que el negocio canceló o a la que no llegó; la que canceló el equipo sin culpa del negocio, no. Con las que diga
   Configuración en su período, el negocio baja en la lista de Fiestas (baja_hasta) y se abre un caso; una sola, si fue muy cerca de la fecha, también lo abre, con prioridad: esa familia
   necesita a otro. No pausa nada solo: decide una persona. Va en la misma transacción que la cancelación. */
export const FALLO_FIESTA = `(o.kind = 'party' and o.status = 'cancelled' and o.confirmed_at is not null and o.cancel_reason in ('negocio', 'no_llego') and not coalesce((o.details->>'visit')::boolean, false))`;
export async function vigilarCancelan(c: PoolClient, negocio: string, opId: string): Promise<void> {
  // Una que no cuenta (una visita, una sin confirmar) no reabre nada; y dos a la vez del mismo negocio, en días distintos, se cuentan en fila.
  if (!(await c.query(`select 1 from operations o where o.id = $2::bigint and o.business_id = $1 and ${FALLO_FIESTA}`, [negocio, opId])).rowCount) return;
  await c.query(`select pg_advisory_xact_lock(hashtext('fiesta-cancelan:' || $1))`, [negocio]);
  const r = (await c.query<{ hasta: string | null; cerca: boolean; city: string }>(
    `select (select o.cancelled_at + make_interval(days => ${cfgSql("fiesta_cancelan_dias")}) from operations o where o.business_id = $1 and ${FALLO_FIESTA} and o.cancelled_at > now() - make_interval(days => ${cfgSql("fiesta_cancelan_dias")})
               order by o.cancelled_at desc, o.id desc offset ${cfgSql("fiesta_cancelan_n")}::int - 1 limit 1)::text as hasta,
            exists (select 1 from operations o where o.id = $2::bigint and ${FALLO_FIESTA} and o.scheduled_at < now() + make_interval(days => ${cfgSql("fiesta_cancela_cerca_dias")})) as cerca,
            (select city_id from operations where id = $2::bigint) as city`, [negocio, opId])).rows[0]!;
  if (r.hasta) await c.query(`insert into fiesta_settings (business_id, baja_hasta) values ($1, $2::timestamptz) on conflict (business_id) do update set baja_hasta = excluded.baja_hasta`, [negocio, r.hasta]);
  if (r.hasta || r.cerca) await c.query(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('fcancela', 'business', $1, $1, $2, $3)
     on conflict (queue, subject_kind, subject_id) where status = 'open' do update set priority = case when excluded.priority = 'alta' then 'alta' else queue_items.priority end`, [negocio, r.city, r.cerca ? "alta" : "normal"]);
}
