import "server-only";
import type { Staff } from "./admin";
import { qAcceso } from "./acceso-db";
import { db } from "./db";

/* E-2 (mandato E de Auto; plan auto-e.md, cambios 6 y 14) · Super Admin › Colas › Urgencias de Auto: las urgencias en carretera de los últimos 7 días de las
   ciudades del rol, las más nuevas primero, por cursor (created_at, id) sobre service_requests (no es una cola de queue_items). Comparado con Openbay (toda
   solicitud tiene respuesta: el operador ve lo que nadie respondió y lo escala) y Thumbtack Pro (tiempo de respuesta a la vista).
   Lo que sale, cerrado: número, tipo de auxilio, subcategoría, ciudad, minutos esperando (desde created_at, o desde que volvió a salir si quien la tomó no fue, hasta que alguien aceptó, venció o ahora), el
   estado (vencida = respond_by ya pasó sin que nadie aceptara, calculado aquí y no leído de status, que vence de forma perezosa), cuántos negocios la
   recibieron y sus nombres, y quién la tomó. NUNCA la persona (ni nombre ni teléfono), el vehículo, la nota, el lugar, la zona, el destino del remolque,
   la placa ni el VIN: el equipo ve solo la ciudad. Solo Auto (una urgencia de Hogar lleva la casa de la persona). Acceso: Colas › ver y las ciudades
   del rol (vacío = todas), por qAcceso({ equipo }); «suyo» marca la que pidió su persona o va a un negocio suyo (guardián lugarDelCarro). */
type Bi = { es: string; en: string };
export type UrgAdminFila = {
  id: string; numero: string; tipo: Bi; sub: string | null; ciudad: string; tz: string; st: "busca" | "tomada" | "nadie" | "cerrada"; at: string; min: number;
  negocios: string[]; tomo: string | null; suyo: boolean; salidas: number; fallaron: { nombre: string; porque: "cancelled" | "late" | "not_there" | "address" }[];
};
export const URG_ADMIN_POR_PAGINA = 30;
export const URG_SUBS = ["NEG-AUTO-33", "NEG-AUTO-34", "NEG-AUTO-35"] as const;
export async function urgenciasAdmin(s: Staff, f: { ciudad?: string | null; cursor?: string | null; sub?: string | null; nadie?: boolean }): Promise<{ filas: UrgAdminFila[]; sigue: string | null } | null> {
  if (!s.puede("colas", "ver")) return null;
  const ciudad = typeof f.ciudad === "string" && /^[a-z0-9-]{2,20}$/.test(f.ciudad) ? f.ciudad : null;
  if (ciudad && s.cities.length && !s.cities.includes(ciudad)) return { filas: [], sigue: null };
  const sub = (URG_SUBS as readonly string[]).includes(String(f.sub ?? "")) ? String(f.sub) : null;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)\|(\d{1,18})$/.exec(String(f.cursor ?? ""));
  // Revisión E (regla 12) · La sostiene el índice parcial service_requests_cola_em_idx (0517): mismo filtro (mode 'em', rubro 'auto') y mismo orden del cursor.
  const L = (await qAcceso<UrgAdminFila & { iso: string }>({ equipo: s.id },
    `select r.id::text, r.number as numero, r.form->'svc' as tipo, r.subcategory_id as sub, r.city_id as ciudad, zona_ciudad(r.city_id) as tz,
            case when r.status = 'cancelled' then 'cerrada' when r.accepted_business_id is not null then 'tomada' when r.respond_by < now() then 'nadie' else 'busca' end as st,
            to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as iso, to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at,
            greatest(0, floor(extract(epoch from coalesce(r.accepted_at, least(now(), r.respond_by)) - coalesce(r.reopened_at, r.created_at)) / 60))::int as min,
            coalesce((select array_agg(b.name order by t.sort, t.id) from request_targets t join businesses b on b.id = t.business_id where t.request_id = r.id), '{}') as negocios,
            (select b.name from businesses b where b.id = r.accepted_business_id) as tomo, r.em_round::int as salidas,
            coalesce((select jsonb_agg(jsonb_build_object('nombre', b.name, 'porque', t.fell_why) order by t.fell_at) from request_targets t join businesses b on b.id = t.business_id where t.request_id = r.id and t.fell_at is not null), '[]'::jsonb) as fallaron,
            (cuenta_que_queda(r.user_id) = yo.cuenta or exists (select 1 from request_targets t where t.request_id = r.id and t.business_id = any(yo.negocios))) as suyo
       from service_requests r cross join (select cuenta_que_queda($5::uuid) as cuenta, sus_negocios($5::uuid) as negocios) yo
      where r.mode = 'em' and r.rubro = 'auto' and r.created_at > now() - interval '7 days'
        and ($1::text is null or r.city_id = $1) and (cardinality($2::text[]) = 0 or r.city_id = any($2::text[]))
        and ($6::text is null or r.subcategory_id = $6)
        and (not $7::boolean or (r.accepted_business_id is null and r.status <> 'cancelled' and r.respond_by < now()))
        and ($3::timestamptz is null or (r.created_at, r.id) < ($3::timestamptz, $4::bigint))
      order by r.created_at desc, r.id desc limit ${URG_ADMIN_POR_PAGINA + 1}`, [ciudad, s.cities, m ? m[1] : null, m ? m[2] : null, s.id, sub, f.nadie === true])).rows;
  const filas = L.slice(0, URG_ADMIN_POR_PAGINA), u = filas[filas.length - 1];
  return { filas: filas.map(({ iso: _i, ...x }) => x), sigue: L.length > URG_ADMIN_POR_PAGINA && u ? `${u.iso}|${u.id}` : null };
}

/* E-2 · Las subcategorías de Auto con su familia (para los filtros de Colas, Transacciones y Analítica): una consulta, sin cifras. */
export type SubAuto = { id: string; es: string; en: string; familia: string | null };
export async function subcategoriasAuto(): Promise<SubAuto[]> {
  return (await db().query<SubAuto>(
    `select x.id, x.name->>'es' as es, x.name->>'en' as en, p.family as familia from subcategories x left join subcategory_profiles p on p.subcategory_id = x.id
      where x.category_id = 'NEG-AUTO' and x.status = 'on' order by x.sort, x.id`)).rows;
}
