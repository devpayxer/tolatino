import "server-only";
import type { Q } from "./citas";

/* 23 dic (Hogar H-1b, regla 13 de docs/diseno/plan/plazo-del-negocio.md) · Cuántas solicitudes de cita sin contestar puede tener una persona a la vez: 2 en el mismo negocio y 3 en total. Una
   solicitud guarda la hora hasta que el negocio contesta, y ahora eso puede ser hasta que abra. Una sola cuenta para todas las categorías. Va dentro de la transacción que guarda la cita y
   con un candado por persona, que se suelta al terminar: dos envíos a la vez se cuentan uno detrás del otro. Se toma siempre después del candado del negocio (nunca al revés: no se traban).
   Lo que ya venció y el barrido no ha cerrado no cuenta. */
const POR_NEGOCIO = 2, EN_TOTAL = 3;
export async function topeSolicitudes(c: Q, userId: string, negocio: { id: string; name: string }): Promise<{ es: string; en: string } | null> {
  await c.query(`select pg_advisory_xact_lock(hashtext('citas-de:' || $1))`, [userId]);
  const n = (await c.query<{ aqui: number; todas: number }>(
    `select count(*) filter (where business_id = $2)::int as aqui, count(*)::int as todas from operations
      where user_id = $1 and kind = 'appointment' and status = 'pending' and (respond_by is null or respond_by > now())`, [userId, negocio.id])).rows[0]!;
  if (n.todas >= EN_TOTAL) return { es: `Tienes ${EN_TOTAL} solicitudes de cita esperando respuesta. Espera a que te contesten o cancela una.`, en: `You have ${EN_TOTAL} booking requests waiting for a reply. Wait for an answer or cancel one.` };
  if (n.aqui >= POR_NEGOCIO) return { es: `Ya tienes ${POR_NEGOCIO} solicitudes esperando respuesta de ${negocio.name}. Espera a que te contesten o cancela una.`, en: `You already have ${POR_NEGOCIO} requests waiting for a reply from ${negocio.name}. Wait for an answer or cancel one.` };
  return null;
}
