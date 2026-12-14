import "server-only";
import { misRamp, RECHAZOS_RAMP, type Ramp } from "./alcohol-entrega";
import { db } from "./db";

/* 9al-13 · El ESTADO de la constancia RAMP que ven el panel (por repartidor) y la app del repartidor (por negocio): nunca el archivo ni su llave. La base
   decide qué vale (repartidor_puede_alcohol: aprobada y vigente en la fecha de su ciudad); aquí solo se elige qué fila mostrar. */
type Bi = { es: string; en: string };
export type EstadoRamp = "aprobada" | "vencida" | "revision" | "rechazada" | "sin";
export type RampRepartidor = { driver: string; nombre: string; estado: EstadoRamp; vence: string | null; rechazo: Bi | null; renovacion: boolean; certId: string | null; revisionId: string | null };

/* De las constancias de un repartidor en un negocio (más nuevas primero), la que manda: la aprobada (vigente o ya vencida por fecha), si no la que está en
   revisión, si no la última rechazada. Una en revisión al lado de una aprobada es su renovación. Pura (la mide pruebas/e2e/alc9al13.cjs). */
export function estadoDeRamp(L: Pick<Ramp, "id" | "estado" | "vigente" | "vence" | "rechazo">[]): Omit<RampRepartidor, "driver" | "nombre"> {
  // Seguridad · S-08 · La aprobada que el barrido ya pasó a «expired» (0451) se sigue diciendo «vencida», como la aprobada fuera de fecha; ya no se retira.
  const ap = L.find((x) => x.estado === "approved") ?? L.find((x) => x.estado === "expired"), rev = L.find((x) => x.estado === "review"), rech = L.find((x) => x.estado === "rejected");
  if (ap) return { estado: ap.vigente ? "aprobada" : "vencida", vence: ap.vence, rechazo: null, renovacion: !!rev, certId: ap.estado === "approved" ? ap.id : null, revisionId: rev?.id ?? null };
  if (rev) return { estado: "revision", vence: rev.vence, rechazo: null, renovacion: false, certId: rev.id, revisionId: rev.id };
  if (rech) return { estado: "rechazada", vence: rech.vence, rechazo: RECHAZOS_RAMP[rech.rechazo ?? ""] ?? null, renovacion: false, certId: null, revisionId: null };
  return { estado: "sin", vence: null, rechazo: null, renovacion: false, certId: null, revisionId: null };
}

/* La app del repartidor › Cuenta: por cada negocio donde reparte (activo, fijo), su constancia. Sale un negocio si ya tiene alguna constancia ahí o si la
   entrega de alcohol está encendida en la ciudad del negocio (apagada de fábrica: en producción no sale nada antes de la fase 9). */
export type MiRampVista = { negocio: string; nombre: string; estado: EstadoRamp; vence: string | null; rechazo: Bi | null; renovacion: boolean };
export async function miRampVista(userId: string, equipos: { negocio: { id: string; nombre: string } }[]): Promise<MiRampVista[]> {
  if (!equipos.length) return [];
  const [mias, on] = await Promise.all([
    misRamp(userId),
    db().query<{ id: string }>(`select b.id from businesses b where b.id = any($1::text[]) and flag_en_ciudad('alcohol.entrega', b.city_id)`, [equipos.map((e) => e.negocio.id)]).then((r) => new Set(r.rows.map((x) => x.id))),
  ]);
  const out: MiRampVista[] = [];
  for (const e of equipos) {
    const L = mias.filter((x) => x.negocio === e.negocio.id);
    if (!L.length && !on.has(e.negocio.id)) continue;
    const { estado, vence, rechazo, renovacion } = estadoDeRamp(L);
    out.push({ negocio: e.negocio.id, nombre: e.negocio.nombre, estado, vence, rechazo, renovacion });
  }
  return out;
}
