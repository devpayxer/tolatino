import "server-only";
import type { PoolClient } from "pg";
import { ponerAcceso } from "./acceso-db";
import { avisarPersonaEquipo } from "./equipo-invitacion";
import { db, tx } from "./db";
import { recalcularFiltrosNinos } from "./ninos";
import { recalcularFiltrosSP } from "./salud-pro";

/* 24 dic (Belleza, pieza A) · Quitar a alguien del equipo en dos tiempos. Al tocar «Quitar» deja de recibir citas y pierde su acceso al panel (empezarSalida, dentro de la puerta guardarMirando).
   La baja completa (terminarSalidas) llega cuando no le queda ninguna cita viva por delante: en el momento, si no tenía; si no, al decidir la última, y el barrido la revisa. */
export async function empezarSalida(c: PoolClient, miembro: string, yo: string): Promise<void> {
  await c.query(`update business_members set takes_bookings = false, panel_access = '{}', leaving = jsonb_build_object('at', now(), 'by', $2::text), updated_at = now() where id = $1::uuid and status = 'active'`, [miembro, yo]);
}
/* Le queda una cita viva por delante. La que espera respuesta a otra hora también: al aceptarla se vuelve a mirar a la persona. */
const LE_QUEDA = `exists (select 1 from operations o where o.member_id = m.id and o.kind = 'appointment' and o.status in ('pending', 'change_proposed', 'confirmed') and coalesce(o.status_detail, '') in ('', 'seg') and o.scheduled_at > now())`;
export async function terminarSalidas(negocio: string): Promise<number> {
  const L = (await db().query<{ id: string }>(`select m.id::text from business_members m where m.business_id = $1 and m.leaving is not null and m.status = 'active' and not ${LE_QUEDA}`, [negocio])).rows;
  let n = 0;
  for (const m of L) {
    const ok = await tx(async (c) => {
      await c.query(`select pg_advisory_xact_lock(hashtext('cita:' || $1))`, [negocio]);
      await ponerAcceso(c, { negocio });
      await c.query(`select 1 from businesses where id = $1 for no key update`, [negocio]);
      const r = await c.query(`update business_members m set status = 'removed', removed_reason = 'owner', removed_at = now(), show_on_page = false, leaving = null, updated_at = now() where m.id = $1::uuid and m.leaving is not null and m.status = 'active' and not ${LE_QUEDA}`, [m.id]);
      if (!r.rowCount) return false;
      // Su licencia se va con la persona (nada se borra: queda retirada) y los filtros dejan de contarla.
      await c.query(`update licenses set status = 'withdrawn', updated_at = now() where member_id = $1 and status <> 'withdrawn'`, [m.id]);
      await c.query(`update queue_items set status = 'decided', decision = 'withdrawn', reason = 'La persona salió del equipo', decided_at = now() where queue = 'lic' and status = 'open' and subject_id in (select id::text from licenses where member_id = $1)`, [m.id]);
      await c.query(`select licencias_refrescar($1)`, [negocio]);
      await recalcularFiltrosNinos(c, negocio); // Niños: la tarjeta sigue a la licencia del DHS (4eb)
      await recalcularFiltrosSP(c, negocio);
      return true;
    });
    if (ok) { n++; await avisarPersonaEquipo(m.id, "equipo_quitado"); } // 9n-2 · La persona quitada se entera (si ya tiene cuenta): L1741
  }
  return n;
}
