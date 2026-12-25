import "server-only";
import type { Staff } from "./admin";
import { db } from "./db";
import { qAcceso } from "./acceso-db";
import { motivoIndep, type MotivoIndep } from "./repartidor-admin";
import type { TipoDoc } from "./repartidor-papeles";

/* 9w-12q2 · Lo que lee el Super Admin de los papeles del independiente, además de la cola de revisión (documentosPorRevisar, repartidor-papeles.ts): los de una
   persona en su 360°, «Por vencer» y «Pausados por papeles». TODO es lectura: aprobar, rechazar y abrir el archivo siguen siendo papelRevisar / papelEnlace
   (Repartidores › aprobar). Mismo permiso que la cola (Repartidores › ver) y solo las ciudades del rol. Lista blanca: nunca la llave del archivo, quién revisó
   ni dato alguno del documento; de los antecedentes, solo el estado (To'Latino no guarda nada sensible). Por cursor y con índice (0309). */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = (c: string) => `to_char((${c}) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const ciudades = (s: Staff) => (s.cities.length ? s.cities : null);

/* Los de una persona: lo vigente de cada tipo con su estado, vencimiento y motivo de rechazo; `hayArchivo` dice si hay algo que abrir (se abre solo con «aprobar»). */
export type PapelDe = { id: string; tipo: TipoDoc; estado: string; vence: string; dias: number; rechazo: string | null; subido: string; revisado: string | null; hayArchivo: boolean; tz: string };
export async function papelesDe(s: Staff, userId: string): Promise<PapelDe[]> {
  if (!s.puede("dlv", "ver") || !UUID.test(String(userId))) return [];
  return (await qAcceso<PapelDe>({ equipo: s.id },
    `select distinct on (d.kind) d.id::text, d.kind as tipo, d.status as estado, d.expires_on::text as vence, (d.expires_on - hoy_en_ciudad(d.city_id))::int as dias, d.reject_code as rechazo,
            ${ISO("d.created_at")} as subido, ${ISO("d.reviewed_at")} as revisado, (d.purged_at is null) as "hayArchivo", zona_ciudad(d.city_id) as tz
       from driver_documents d where d.user_id = $1::uuid and d.status not in ('replaced', 'purged') and not papel_apartado('documento', d.id) and ($2::text[] is null or d.city_id = any($2::text[]))
      order by d.kind, d.id desc`, [userId, ciudades(s)])).rows;
}

/* «Por vencer»: aprobados que vencen en 30 días o menos (o que ya pasaron y el barrido aún no vence), de quien sigue en el alta o activo. */
export type PapelPorVencer = { id: string; persona: string; nombre: string; tipo: TipoDoc; vence: string; dias: number; ciudad: string; cursor: string };
export const SQL_POR_VENCER = `select d.id::text, d.user_id::text as persona, p.display_name as nombre, d.kind as tipo, d.expires_on::text as vence, (d.expires_on - hoy_en_ciudad(d.city_id))::int as dias, d.city_id as ciudad,
            d.expires_on::text || '|' || d.id as cursor
       from driver_documents d join driver_profiles p on p.user_id = d.user_id
      where d.status = 'approved' and d.expires_on <= (now() at time zone 'America/New_York')::date + 31 and d.expires_on <= hoy_en_ciudad(d.city_id) + 30 and p.indep_status in ('applying', 'review', 'active', 'paused')
        and ($1::text[] is null or d.city_id = any($1::text[])) and ($2::date is null or (d.expires_on, d.id) > ($2::date, $3::bigint))
      order by d.expires_on, d.id limit $4`;
export async function papelesPorVencer(s: Staff, despues: string | null = null, n = 30): Promise<{ filas: PapelPorVencer[]; mas: string | null }> {
  if (!s.puede("dlv", "ver")) return { filas: [], mas: null };
  const [fe, ci] = despues && /^\d{4}-\d\d-\d\d\|\d{1,18}$/.test(despues) ? despues.split("|") : [null, null];
  const L = Math.max(1, Math.min(100, n));
  const r = await qAcceso<PapelPorVencer>({ equipo: s.id }, SQL_POR_VENCER, [ciudades(s), fe, ci, L + 1]);
  const filas = r.rows.slice(0, L);
  return { filas, mas: r.rows.length > L ? filas[filas.length - 1]!.cursor : null };
}

/* «Pausados por papeles»: quien quedó en pausa por un papel o por sus antecedentes. La función de la base (pausados_por_papeles, 0309) NO devuelve el motivo: solo la clase y el papel; aquí se arma por motivoIndep(s, …) (guardián motivoAntecedentesSoloConfianza): sin Confianza › ver,
   «antecedentes» y «papeles:…» salen iguales. */
export type PausadoPorPapeles = { persona: string; nombre: string; motivo: MotivoIndep | null; ciudad: string; actualizado: string; cursor: string };
export const SQL_PAUSADOS = `select persona::text, nombre, ciudad, ${ISO("actualizado")} as actualizado, clase, papel from pausados_por_papeles($1::text[], $2::uuid, $3::int)`;
export async function papelesPausados(s: Staff, despues: string | null = null, n = 30): Promise<{ filas: PausadoPorPapeles[]; mas: string | null }> {
  if (!s.puede("dlv", "ver")) return { filas: [], mas: null };
  const L = Math.max(1, Math.min(100, n));
  const r = await db().query<{ persona: string; nombre: string; ciudad: string; actualizado: string; clase: string; papel: string | null }>(SQL_PAUSADOS, [ciudades(s), despues && UUID.test(despues) ? despues : null, L + 1]);
  const filas = r.rows.slice(0, L).map(({ clase, papel, ...x }) => ({ ...x, motivo: motivoIndep(s, clase === "antecedentes" ? "antecedentes" : `papeles:${papel ?? ""}`), cursor: x.persona }));
  return { filas, mas: r.rows.length > L ? filas[filas.length - 1]!.cursor : null };
}
