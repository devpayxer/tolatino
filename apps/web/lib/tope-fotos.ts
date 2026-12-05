import "server-only";
import type { PoolClient } from "pg";
import { db, tx } from "./db";

/* 9w-12c · El tope de fotos por hora de las rutas privadas que lo tienen (la foto de lo que mandas en un Mandao, /api/mandao/foto; la de una ayuda de
   Salud o Pro, /api/ayuda/foto), contado EN LA BASE con candado: antes cada ruta contaba y después anotaba, así que dos subidas a la vez veían 19 y
   pasaban las dos (21). Ahora la fila de media se anota dentro de conTopeDeFotos: candado por persona y clase (pg_advisory_xact_lock), contar y anotar
   en la MISMA transacción; la que llega segunda espera al candado y ya cuenta la primera. Guardián topeFotosAtomico (al revés: alreves9w12c).
   - fotosEnLaHora: la cuenta sin candado, para rechazar ANTES de abrir la foto (barato); la que decide es la de conTopeDeFotos.
   - La foto de lo que mandas cuenta mientras espera su Mandao (owner_id 'mandao') y también ya atada a él (lib/mandao-cliente.ts la ata a su operación:
     sigue siendo una subida de esa hora). */
export const TOPE_FOTOS_HORA = 20;
/* 9w-12k3 (C-11) · «entrega»: la foto del viaje o de la entrega del repartidor (/api/repartidor/foto), 30 por hora (ya era su tope, ahora atómico). */
export type ClaseFoto = "mandao" | "ayuda" | "entrega";
export const TOPE_FOTOS: Record<ClaseFoto, number> = { mandao: TOPE_FOTOS_HORA, ayuda: TOPE_FOTOS_HORA, entrega: 30 };
const CUENTA: Record<ClaseFoto, string> = {
  mandao: `select count(*)::int as n from media m where m.uploaded_by = $1 and m.owner_kind = 'delivery' and m.created_at > now() - interval '1 hour'
             and (m.owner_id = 'mandao' or exists (select 1 from shipments s where s.photo_media_id = m.id))`,
  entrega: `select count(*)::int as n from media where uploaded_by = $1 and owner_kind = 'delivery' and created_at > now() - interval '1 hour'`,
  ayuda: `select count(*)::int as n from media m where m.uploaded_by = $1 and m.private and m.url like 'privado/a/%' and m.created_at > now() - interval '1 hour'`,
};

export async function fotosEnLaHora(userId: string, clase: ClaseFoto): Promise<number> {
  return (await db().query<{ n: number }>(CUENTA[clase], [userId])).rows[0]?.n ?? 0;
}

/* Anotar la foto (lo que hace `anotar` con la conexión de la transacción) SOLO si la persona no llegó al tope de la hora. false = llegó (no se anotó). */
export async function conTopeDeFotos(userId: string, clase: ClaseFoto, anotar: (c: PoolClient) => Promise<unknown>): Promise<boolean> {
  return tx(async (c) => {
    await c.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`fotos:${clase}:${userId}`]);
    const n = (await c.query<{ n: number }>(CUENTA[clase], [userId])).rows[0]?.n ?? 0;
    if (n >= TOPE_FOTOS[clase]) return false;
    await anotar(c);
    return true;
  });
}
