import "server-only";
import type { PoolClient } from "pg";

/* Seguridad · S-29 · LA regla de una foto que sostiene un cobro (el peso de la balanza, el daño de una renta, «Ya la devolví»): la subió quien la manda, en las últimas 24 horas, y no está puesta en
   nada. Se llama dentro de la transacción que la pone, antes de escribir: primero toma la fila de la foto y después, en otra consulta, la lee; así dos
   envíos a la vez no ponen la misma. Quien la llama la pone (media.owner_kind y owner_id, o rentals.damage_photo; la de «No pude entrar», en details.ausencia de su cita; la de un puesto o su producto, en su fila: foto_de_un_puesto, 0692, que las mira todas). Lo ya puesto no cambia de dueño:
   lo cuida la base (media_foto_puesta, 0692 y 0767). Guardián fotoPuestaUnaVez. */
export async function tomarFotoNueva(c: Pick<PoolClient, "query">, foto: string, quien: string): Promise<boolean> {
  await c.query(`select 1 from media where id = $1::uuid for update`, [foto]);
  return !!(await c.query(
    `select 1 from media m where m.id = $1::uuid and m.uploaded_by = $2::uuid and m.owner_kind = 'user' and m.status = 'visible' and m.purged_at is null and m.created_at > now() - interval '24 hours'
        and not exists (select 1 from rentals r where r.damage_photo = m.id or r.said_photo = m.id) and not foto_de_un_puesto(m.id)
        and not exists (select 1 from operations a where a.kind = 'appointment' and a.details ? 'ausencia' and a.details #>> '{ausencia,foto}' = m.id::text)`, [foto, quien])).rowCount;
}
