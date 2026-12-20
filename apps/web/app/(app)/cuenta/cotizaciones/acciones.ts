"use server";
import { mismoOrigen, yo } from "@/lib/cuenta";
import { misSolicitudes, type MiSolicitud } from "@/lib/mis-solicitudes";

/* Mi cuenta › Mis cotizaciones: la página siguiente por cursor (created_at|id). Solo las solicitudes de quien tiene la sesión: el cursor
   solo marca dónde seguir, nunca de quién es la lista. */
export async function misSolicitudesMas(cursor: string): Promise<{ ok: boolean; filas: MiSolicitud[]; sigue: string | null }> {
  if (!(await mismoOrigen())) return { ok: false, filas: [], sigue: null };
  const u = await yo();
  if (!u) return { ok: false, filas: [], sigue: null };
  const r = await misSolicitudes(u.id, typeof cursor === "string" ? cursor : null);
  return { ok: true, ...r };
}
