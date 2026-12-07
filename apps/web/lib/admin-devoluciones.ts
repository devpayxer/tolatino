import "server-only";
import type { Staff } from "./admin";
import { db } from "./db";

/* 9w-12r1 (LAUNCH «Devolución de tramo grande sin tope con segunda firma (9w-12p2)») · Super Admin › Transacciones › Devoluciones por aprobar: las
   devoluciones al cliente de un envío que pasan lo que el equipo devuelve sin segunda firma (Configuración › Repartidor › reparto_devolucion_firma_cents; la
   base las deja «por aprobar», 0310) en UNA cola de las ciudades del rol, con su cursor (id) y sus cifras, como Ajustes por aprobar (admin-ajustes.ts). Solo
   lectura aquí, con «Transacciones › ver»; aprobar o rechazar lo hace decidirDevolucionFirma (lib/repartidor-dinero.ts). «puede» lo dice la base
   (devolucion_firma_puede: del equipo activo, ni quien la pidió ni nadie del envío o su negocio); la pantalla no ofrece decidir si es false. Las por aprobar
   no vencen (decisión 9w-12r1: una devolución al cliente no se pierde sola); la cifra «más de 24 h» las señala. Guardián devolucionGrandeSegundaFirma. */
export type FiltroDevFirma = "pendientes" | "aprobadas" | "rechazadas";
export const FILTROS_DEV_FIRMA: FiltroDevFirma[] = ["pendientes", "aprobadas", "rechazadas"];
export type FilaDevFirma = {
  id: string; envio: string | null; tramo: string | null; ciudad: string; monto: number; nota: string; quien: string | null; at: string;
  estado: "awaiting" | "approved" | "rejected"; salida: "pending" | "done" | "failed" | null; decidio: string | null; decidido: string | null; notaDecision: string | null; mio: boolean; puede: boolean;
};
export type DatosDevFirma = { kpi: { pendientes: number; viejas: number; aprobadas: number; rechazadas: number }; filas: FilaDevFirma[]; sigue: string | null; puedeDecidir: boolean; umbral: number };

const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const CIUD = "(cardinality($1::text[]) = 0 or r.city_id = any($1::text[]))";
const NOMBRE = (u: string) => `nullif(btrim(coalesce(${u}.first_name, '') || ' ' || coalesce(left(${u}.last_name, 1) || '.', '')), '')`;
const W: Record<FiltroDevFirma, string> = {
  pendientes: "r.status = 'awaiting'",
  aprobadas: "r.second_by is not null and r.status in ('pending', 'done', 'failed')",
  rechazadas: "r.status = 'rejected'",
};

export async function colaDevolucionesFirma(s: Staff, f: FiltroDevFirma, antes: string | null): Promise<DatosDevFirma | null> {
  if (!s.puede("tx", "ver")) return null;
  const filtro = FILTROS_DEV_FIRMA.includes(f) ? f : "pendientes", cur = antes && /^[0-9]{1,18}$/.test(antes) ? antes : null;
  // Las por aprobar, de la más vieja a la más nueva; lo decidido, lo más nuevo primero. El cursor es el id en los dos sentidos.
  const viejoPrimero = filtro === "pendientes";
  const [K, L] = await Promise.all([
    db().query<DatosDevFirma["kpi"] & { umbral: number }>(
      `select (select count(*) from leg_charge_refunds r where ${CIUD} and r.status = 'awaiting')::int as pendientes,
              (select count(*) from leg_charge_refunds r where ${CIUD} and r.status = 'awaiting' and r.created_at < now() - interval '24 hours')::int as viejas,
              (select count(*) from leg_charge_refunds r where ${CIUD} and r.second_by is not null and r.status in ('pending', 'done', 'failed') and r.second_at > now() - interval '30 days')::int as aprobadas,
              (select count(*) from leg_charge_refunds r where ${CIUD} and r.status = 'rejected' and r.second_at > now() - interval '30 days')::int as rechazadas,
              cfg_int('reparto_devolucion_firma_cents') as umbral`, [s.cities]),
    db().query<FilaDevFirma>(
      `select r.id::text, o.number as envio, c.leg_id::text as tramo, r.city_id as ciudad, r.amount_cents as monto, r.reason as nota, ${NOMBRE("qu")} as quien, ${ISO("r.created_at")} as at,
              case when r.status = 'awaiting' then 'awaiting' when r.status = 'rejected' then 'rejected' else 'approved' end as estado,
              case when r.status in ('pending', 'done', 'failed') then r.status end as salida,
              ${NOMBRE("de")} as decidio, case when r.second_at is null then null else ${ISO("r.second_at")} end as decidido, r.second_note as "notaDecision",
              r.created_by = $2::uuid as mio, devolucion_firma_puede(r.id, $2::uuid) as puede
         from leg_charge_refunds r join leg_charges c on c.id = r.charge_id left join delivery_legs l on l.id = c.leg_id left join operations o on o.id = l.operation_id
         left join users qu on qu.id = r.created_by left join users de on de.id = r.second_by
        where ${CIUD} and ${W[filtro]} and ($3::bigint is null or ${viejoPrimero ? "r.id > $3::bigint" : "r.id < $3::bigint"})
        order by r.id ${viejoPrimero ? "asc" : "desc"} limit 31`, [s.cities, s.id, cur]),
  ]);
  const { umbral, ...kpi } = K.rows[0]!;
  const filas = L.rows.slice(0, 30);
  return { kpi, filas, sigue: L.rows.length > 30 ? filas[filas.length - 1]!.id : null, puedeDecidir: s.puede("tx", "aprobar"), umbral: Number(umbral) };
}
