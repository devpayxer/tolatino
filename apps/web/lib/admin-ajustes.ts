import "server-only";
import type { Staff } from "./admin";
import { db } from "./db";

/* 9w-12j3 (LAUNCH «No hay una cola global "Ajustes por aprobar"») · Super Admin › Transacciones › Ajustes por aprobar: los ajustes al saldo de repartidores
   que pasaron el tope del día de quien los pidió (driver_adjust_requests, 0292) en UNA cola, de todas las ciudades del rol, con su cursor (id) y sus
   cifras, como la cola de Disputas. Solo lectura aquí, con «Transacciones › ver»; aprobar o rechazar lo hace decidirAjuste (lib/repartidor-dinero.ts:
   «Transacciones › aprobar», nunca quien lo pidió ni sobre su propia persona, con nota y auditoría). «mio» = lo pidió quien mira (la pantalla no le ofrece
   decidirlo); «suyo» = el repartidor es quien mira. Un pendiente que pasó su plazo (reparto_ajuste_vence_dias) sale como vencido aunque el barrido
   todavía no lo haya marcado. Guardián colaAjustesGlobal. */
export type FiltroAjustes = "pendientes" | "aprobados" | "rechazados" | "vencidos";
export const FILTROS_AJUSTES: FiltroAjustes[] = ["pendientes", "aprobados", "rechazados", "vencidos"];
export type FilaAjuste = {
  id: string; repartidor: string; nombre: string | null; ciudad: string; monto: number; nota: string; quien: string | null; at: string; vence: string;
  estado: "pending" | "approved" | "rejected" | "expired"; decidio: string | null; decidido: string | null; notaDecision: string | null; mio: boolean; suyo: boolean;
};
export type DatosAjustes = { kpi: { pendientes: number; vencenHoy: number; aprobados: number; cerrados: number }; filas: FilaAjuste[]; sigue: string | null; puedeDecidir: boolean; repartidor: string | null };

const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const CIUD = "(cardinality($1::text[]) = 0 or r.city_id = any($1::text[]))";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOMBRE = (u: string) => `nullif(btrim(coalesce(${u}.first_name, '') || ' ' || coalesce(left(${u}.last_name, 1) || '.', '')), '')`;
// Lo que se ve como estado: un pendiente que ya pasó su plazo es vencido (la regla vive en la base: ajuste_vencido, 0295).
const ESTADO = "case when r.status = 'pending' and ajuste_vencido(r.created_at) then 'expired' else r.status end";
const W: Record<FiltroAjustes, string> = {
  pendientes: "r.status = 'pending' and not ajuste_vencido(r.created_at)",
  aprobados: "r.status = 'approved'",
  rechazados: "r.status = 'rejected'",
  vencidos: "(r.status = 'expired' or (r.status = 'pending' and ajuste_vencido(r.created_at)))",
};

export async function colaAjustes(s: Staff, f: FiltroAjustes, antes: string | null, repartidor: string | null = null): Promise<DatosAjustes | null> {
  if (!s.puede("tx", "ver")) return null;
  const filtro = FILTROS_AJUSTES.includes(f) ? f : "pendientes", cur = antes && /^[0-9]{1,18}$/.test(antes) ? antes : null, rep = repartidor && UUID.test(repartidor) ? repartidor : null;
  // Los pendientes, del más viejo al más nuevo (el que vence primero arriba); lo cerrado, lo más nuevo primero. El cursor es el id en los dos sentidos.
  const viejoPrimero = filtro === "pendientes";
  const [K, L] = await Promise.all([
    db().query<DatosAjustes["kpi"]>(
      `select count(*) filter (where r.status = 'pending' and not ajuste_vencido(r.created_at))::int as pendientes,
              count(*) filter (where r.status = 'pending' and not ajuste_vencido(r.created_at)
                                 and r.created_at + make_interval(days => cfg_int('reparto_ajuste_vence_dias')) < now() + interval '24 hours')::int as "vencenHoy",
              count(*) filter (where r.status = 'approved' and r.decided_at > now() - interval '30 days')::int as aprobados,
              count(*) filter (where r.status in ('rejected', 'expired') and r.decided_at > now() - interval '30 days')::int as cerrados
         from driver_adjust_requests r where ${CIUD} and ($2::uuid is null or r.user_id = $2::uuid)`, [s.cities, rep]),
    db().query<FilaAjuste>(
      `select r.id::text, r.user_id::text as repartidor, ${NOMBRE("du")} as nombre, r.city_id as ciudad, r.amount_cents as monto, r.note as nota,
              ${NOMBRE("qu")} as quien, ${ISO("r.created_at")} as at, ${ISO("r.created_at + make_interval(days => cfg_int('reparto_ajuste_vence_dias'))")} as vence,
              ${ESTADO} as estado, ${NOMBRE("de")} as decidio, case when r.decided_at is null then null else ${ISO("r.decided_at")} end as decidido,
              r.decision_note as "notaDecision", r.requested_by = $3::uuid as mio, r.user_id = $3::uuid as suyo
         from driver_adjust_requests r join users du on du.id = r.user_id join users qu on qu.id = r.requested_by left join users de on de.id = r.decided_by
        where ${CIUD} and ${W[filtro]} and ($2::uuid is null or r.user_id = $2::uuid) and ($4::bigint is null or ${viejoPrimero ? "r.id > $4::bigint" : "r.id < $4::bigint"})
        order by r.id ${viejoPrimero ? "asc" : "desc"} limit 31`, [s.cities, rep, s.id, cur]),
  ]);
  const filas = L.rows.slice(0, 30);
  return { kpi: K.rows[0]!, filas, sigue: L.rows.length > 30 ? filas[filas.length - 1]!.id : null, puedeDecidir: s.puede("tx", "aprobar"), repartidor: rep };
}
