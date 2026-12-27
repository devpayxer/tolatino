import type { PoolClient } from "pg";
import { cfgSql } from "./config";

/* 24 dic · Urgencias (Hogar y Auto) · Lo común de una «ronda» (cada vez que una E-… sale a buscar quién vaya), para lib/solicitudes.ts y lib/urgencia-otra.ts. Sin importar a ninguno.
   Orden único de candados, para que nadie se trabe: «cita:»+negocio → la fila de la cita → «em:»+persona → la fila de la solicitud → sus destinos. */
type Q = Pick<PoolClient, "query">;

export const candadoEm = (c: Q, userId: string) => c.query(`select pg_advisory_xact_lock(hashtext('em:' || $1::text))`, [userId]);

/* La hora a la que dijo que llega (0738). Una que tomó la app anterior no la guardó: se suma a la hora en que la aceptó. Con «o» = operations. */
export const PROMETIDA_SQL = `coalesce(o.arrive_by, o.scheduled_at + make_interval(mins => case when o.details#>>'{emer,eta}' ~ '^[0-9]{1,4}$' then (o.details#>>'{emer,eta}')::int else 60 end))`;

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

/* ── El precio de salida que la persona vio es lo más que puede pagar sin decir que sí otra vez (0770) ── Como Uber (enseña el precio y, si cambió, pide confirmar) y como HONK y Urgent.ly
   (cierran el precio antes de mandar la grúa). Cada destino guarda el precio del servidor al salir (precio_visto_cents); la visita nace con el menor entre ese y el de hoy. Lo que manda la
   pantalla (`visto`) solo sirve para parar y preguntar: nunca es el precio de nada. Una pantalla vieja no lo manda: se guarda el precio del momento. Guardián salidaQueVio. */
export type VistoEm = { lo: number; hi: number };
/* Lo que se enseña al parar: cuántos pueden ir, entre qué precios y lo más que había visto. Nunca nombres ni ids. */
export type PrecioCambio = { n: number; lo: number; hi: number; antes: number | null };
const CENTAVOS = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= 2_000_000_000;
export const vistoEm = (x: unknown): VistoEm | null => {
  const v = x && typeof x === "object" ? (x as Partial<VistoEm>) : null;
  return v && CENTAVOS(v.lo) && CENTAVOS(v.hi) && v.lo <= v.hi ? { lo: v.lo, hi: v.hi } : null;
};
/* null: nadie pide más de lo que ya vio. Si no, el rango de ahora, para enseñarlo y preguntar. */
export function subioEm(L: { salida: number }[], techo: number | null): PrecioCambio | null {
  const P = L.map((x) => x.salida), hi = Math.max(...P);
  return techo != null && hi <= techo ? null : { n: P.length, lo: Math.min(...P), hi, antes: techo };
}
/* Lo más que la persona ha visto en esa solicitud; null en una pedida antes de guardarlo. */
export const techoEm = async (c: Q, reqId: string) => (await c.query<{ m: number | null }>(`select max(precio_visto_cents) as m from request_targets where request_id = $1::bigint`, [reqId])).rows[0]!.m;
/* El precio con el que nace la visita: el que vio o, si el negocio lo bajó, el de hoy. Con «t» = request_targets, «i» = items. */
export const SALIDA_EM = `coalesce(least(t.precio_visto_cents, nullif(i.price_cents, 0)), 0)`;

/* Pone a cada candidato en «enviada», con el precio del servidor en este momento. Quien ya la dejó (fell_at) no la recibe nunca más, aunque venga en la lista; quien contestó «no» tampoco. Devuelve a quiénes salió. */
export async function ponerRonda(c: Q, reqId: string, L: { id: string; item: string; salida: number }[]): Promise<string[]> {
  let k = (await c.query<{ n: number }>(`select count(*)::int as n from request_targets where request_id = $1::bigint`, [reqId])).rows[0]!.n;
  const B: string[] = [];
  for (const x of L) {
    const u = await c.query(`update request_targets set status = 'sent', notified_at = now(), item_id = $3::bigint, precio_visto_cents = $4::int where request_id = $1::bigint and business_id = $2 and status in ('expired', 'lost') and fell_at is null`, [reqId, x.id, x.item, x.salida]);
    if (!u.rowCount) {
      const n = await c.query(`insert into request_targets (request_id, business_id, item_id, sort, precio_visto_cents) select $1::bigint, $2, $3::bigint, $4, $5::int where not exists (select 1 from request_targets where request_id = $1::bigint and business_id = $2)`, [reqId, x.id, x.item, k++, x.salida]);
      if (!n.rowCount) continue;
    }
    B.push(x.id);
  }
  return B;
}
