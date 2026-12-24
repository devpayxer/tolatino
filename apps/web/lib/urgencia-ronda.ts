import type { PoolClient } from "pg";
import { cfgSql } from "./config";

/* 24 dic · Urgencias (Hogar y Auto) · Lo común de una «ronda» (cada vez que una E-… sale a buscar quién vaya), para lib/solicitudes.ts y lib/urgencia-otra.ts. Sin importar a ninguno.
   Orden único de candados, para que nadie se trabe: «cita:»+negocio → la fila de la cita → «em:»+persona → la fila de la solicitud → sus destinos. */
type Q = Pick<PoolClient, "query">;

export const candadoEm = (c: Q, userId: string) => c.query(`select pg_advisory_xact_lock(hashtext('em:' || $1::text))`, [userId]);

/* La hora a la que dijo que llega (0738). Una que tomó la app anterior no la guardó: se suma a la hora en que la aceptó. Con «o» = operations. */
export const PROMETIDA_SQL = `coalesce(o.promised_at, o.scheduled_at + make_interval(mins => case when o.details#>>'{emer,eta}' ~ '^[0-9]{1,4}$' then (o.details#>>'{emer,eta}')::int else 60 end))`;

/* La urgencia de ese rubro que ya tiene quien vaya: la cita no ha empezado, va en camino o dijo que llegó. Pasadas em_sola_h desde la hora prometida deja de contar (una que nadie marcó no
   puede dejar a la persona sin pedir ayuda). Con el candado «em:» tomado, al pedir, al mandar otra vez y al volver a salir. */
export async function urgenciaConCita(c: Q, userId: string, rubro: string): Promise<string | null> {
  return (await c.query<{ number: string }>(
    `select r.number from service_requests r join operations o on o.id = r.operation_id
      where r.user_id = $1 and r.mode = 'em' and r.rubro = $2 and r.status = 'taken' and o.status = 'confirmed' and coalesce(o.status_detail, '') in ('', 'road', 'in')
        and ${PROMETIDA_SQL} > now() - make_interval(hours => ${cfgSql("em_sola_h")}) order by r.id desc limit 1`, [userId, rubro])).rows[0]?.number ?? null;
}

/* Un negocio que tomó y dejó em_suelta_n urgencias en 24 horas no recibe ni toma otras hasta que la más vieja cumpla ese día (0 = sin límite). «No ha llegado nadie» no cuenta: lo dice uno
   solo. `b`: la expresión del id del negocio (texto SQL fijo). */
export const SIN_SOLTAR_DE_MAS = (b: string) => `(${cfgSql("em_suelta_n")} = 0 or (select count(*) from request_targets fx where fx.business_id = ${b} and fx.fell_at > now() - interval '24 hours' and fx.fell_why in ('cancelled', 'late') and fx.fell_forgiven_at is null) < ${cfgSql("em_suelta_n")})`;

/* Pone a cada candidato en «enviada». Quien ya la dejó (fell_at) no la recibe nunca más, aunque venga en la lista; quien contestó «no» tampoco. Devuelve a quiénes salió. */
export async function ponerRonda(c: Q, reqId: string, L: { id: string; item: string }[]): Promise<string[]> {
  let k = (await c.query<{ n: number }>(`select count(*)::int as n from request_targets where request_id = $1::bigint`, [reqId])).rows[0]!.n;
  const B: string[] = [];
  for (const x of L) {
    const u = await c.query(`update request_targets set status = 'sent', notified_at = now(), item_id = $3::bigint where request_id = $1::bigint and business_id = $2 and status in ('expired', 'lost') and fell_at is null`, [reqId, x.id, x.item]);
    if (!u.rowCount) {
      const n = await c.query(`insert into request_targets (request_id, business_id, item_id, sort) select $1::bigint, $2, $3::bigint, $4 where not exists (select 1 from request_targets where request_id = $1::bigint and business_id = $2)`, [reqId, x.id, x.item, k++]);
      if (!n.rowCount) continue;
    }
    B.push(x.id);
  }
  return B;
}
