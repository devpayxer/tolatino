import "server-only";
import { db } from "./db";
import { QUEDA_PRECIO } from "./fotos-privadas";
import { vencerEmergencias, vencerSolicitudes } from "./solicitudes";

/* Mi cuenta › Mis cotizaciones: las solicitudes de la persona (pre-estimados P-, cotizaciones Q-, piezas Z- y urgencias E-, de Auto y de Hogar), lo más
   nuevo primero y por cursor (created_at, id). Sale SOLO de las filas de service_requests de ESA persona (r.user_id = $1); de los negocios solo se cuenta
   a cuántos fue y cuántos respondieron, y, si fue a uno solo, su nombre público. Una sola consulta (los conteos van en un lateral), sin N+1.
   El estado lo calcula el servidor: esperando, con respuestas (también si todos dijeron que no: contestaron, no venció), elegida, vencida, cancelada o cerrada por el equipo. */
export type EstadoSolicitud = "esperando" | "respuestas" | "elegida" | "vencida" | "cancelada" | "equipo";
export type MiSolicitud = { numero: string; mode: "pre" | "pq" | "pz" | "em" | "tr"; rubro: "auto" | "hogar"; que: { es: string; en: string }; estado: EstadoSolicitud; enviados: number; respondieron: number; negocio: string | null; at: string; tz: string };
export const MIS_SOLICITUDES_POR_PAGINA = 10;
const CURSOR = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)\|(\d{1,18})$/;
export async function misSolicitudes(userId: string, cursor: string | null = null): Promise<{ filas: MiSolicitud[]; sigue: string | null }> {
  const m = CURSOR.exec(String(cursor ?? ""));
  await Promise.all([vencerSolicitudes({ userId }), vencerEmergencias({ userId })]);
  const L = (await db().query<MiSolicitud & { k: string; iso: string }>(
    `select r.id::text as k, r.number as numero, r.mode, r.rubro,
            case when r.mode = 'pz' and nullif(r.form->>'pieza', '') is not null then jsonb_build_object('es', r.form->>'pieza', 'en', r.form->>'pieza')
                 else coalesce(r.form->'svc', jsonb_build_object('es', '', 'en', '')) end as que,
            case when r.status = 'cancelled' then (case when r.form->'cierre'->>'por' = 'equipo' then 'equipo' else 'cancelada' end)
                 when r.status in ('used', 'taken') then 'elegida'
                 when r.status in ('expired', 'nobody') or (r.status = 'sent' and r.respond_by <= now()) or (r.status = 'answered' and a.quedan and not (${QUEDA_PRECIO} or (r.respond_by > now() and exists (select 1 from request_targets x where x.request_id = r.id and x.status = 'sent')))) then 'vencida'
                 when r.status = 'answered' or a.resp > 0 then 'respuestas'
                 else 'esperando' end as estado,
            coalesce(a.n, 0) as enviados, coalesce(a.resp, 0) as respondieron, a.unico as negocio,
            to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at, ci.timezone as tz,
            to_char(r.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as iso
       from service_requests r join cities ci on ci.id = r.city_id
       left join lateral (select count(*)::int as n, (count(*) filter (where t.answered_at is not null or t.status = 'used'))::int as resp, bool_or(t.status <> 'no') as quedan, case when count(*) = 1 then min(b.name) end as unico
                            from request_targets t join businesses b on b.id = t.business_id where t.request_id = r.id) a on true
      where r.user_id = $1 and r.mode in ('pre', 'em', 'pq', 'pz', 'tr') and ($2::timestamptz is null or (r.created_at, r.id) < ($2::timestamptz, $3::bigint))
      order by r.created_at desc, r.id desc limit ${MIS_SOLICITUDES_POR_PAGINA + 1}`, [userId, m ? m[1] : null, m ? m[2] : null])).rows;
  const filas = L.slice(0, MIS_SOLICITUDES_POR_PAGINA), u = filas[filas.length - 1];
  return { filas: filas.map(({ k: _k, iso: _i, ...x }) => x), sigue: L.length > MIS_SOLICITUDES_POR_PAGINA && u ? `${u.iso}|${u.k}` : null };
}
