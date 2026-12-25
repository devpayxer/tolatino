import "server-only";
import { Fallos, porTandas } from "./barrido-uno";
import { cfgSql } from "./config";
import { db, tx } from "./db";
import type { PoolClient } from "pg";

/* Seguridad · S-38 · Los datos personales de un viaje, una caja o una mudanza (direcciones, provincia, notas y fotos) salen a los sp_notas_purga_dias (Configuración) de que termina. El que
   nunca se cerró cuenta desde la fecha del viaje; la caja que sigue en camino, con el tope de lo vivo (vivo_tope_dias). Con una ayuda sin resolver o una disputa abierta en el banco, espera
   a que se cierre. El destinatario cifrado sale a la vez, con la misma regla (VIAJE_CUMPLIO; borrarNotas, lib/citas-flujo.ts). Todo pasa con la fila tomada: las fotos salen del almacén y
   después de su fila; si una falla, el viaje entero se intenta otra vez en la vuelta siguiente. Todo viaje nace con details.pickup (aunque sea nulo): quitarlo es la marca de que ya se
   limpió (índice operations_viaje_privado_idx, 0871). El precio cerrado y su aceptación (written_totals) se quedan: son la prueba de lo acordado y la base no los deja cambiar. Lo corre el barrido. Guardián datosDelViaje. */
const TANDA = 50;
const PLAZO = `now() - make_interval(days => ${cfgSql("sp_notas_purga_dias")})`;
const TOPE_CAJA = `now() - make_interval(days => ${cfgSql("vivo_tope_dias")})`;
const CERRADO = "('done', 'cancelled', 'expired', 'declined')";
export const VIAJE_CUMPLIO = `o.scheduled_at < ${PLAZO}
        and (case when o.status in ${CERRADO} then coalesce(o.done_at, o.cancelled_at, o.updated_at) < ${PLAZO} else o.details->>'k' is distinct from 'caja' or o.scheduled_at < ${TOPE_CAJA} end)
        and not exists (select 1 from help_requests h where h.operation_id = o.id and h.status <> 'resolved')
        and not exists (select 1 from disputes d where d.operation_id = o.id and d.status in ('needs_response', 'under_review'))`;
const TOCA = `o.details ? 'pickup' and ${VIAJE_CUMPLIO}`;

export async function purgarViajes(): Promise<number> {
  const B = new Fallos("viajesPurga");
  let n = 0;
  await porTandas(B, TANDA, async (vistos) => (await db().query<{ id: string }>(
    // nosemgrep: tolatino-sql-con-texto-interpolado — TOCA es texto fijo de este archivo
    `select o.id::text from operations o where o.kind = 'trip' and ${TOCA} and not exists (select 1 from media mr where mr.owner_kind = 'trip' and mr.owner_id = o.id::text and mr.purged_at is null and foto_se_queda(mr.id)) and not (o.id = any ($1::bigint[])) order by o.scheduled_at, o.id limit ${TANDA}`, [vistos])).rows, (x) => x.id, async (x) => {
    if (await limpiarViaje(x.id)) n++;
  });
  B.fin();
  return n;
}
type Foto = { id: string; url: string; w: number | null; var_widths: number[] | null };
// Otra fila viva con el mismo archivo: la que le da nombre, o una copia (media_url_ajena_idx, con su mismo predicado; como archivoEnUso, lib/datos/purgar.ts, sin contarse a sí misma).
async function enOtraFila(f: Foto): Promise<boolean> {
  const suya = /([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/.exec(f.url)?.[1] ?? null;
  return (await db().query<{ x: boolean }>(
    `select exists (select 1 from media where id = $3::uuid and id <> $2::uuid and url = $1 and purged_at is null)
         or exists (select 1 from media where url = $1 and url like '/medios/%' and strpos(url, id::text) = 0 and id <> $2::uuid and purged_at is null) as x`, [f.url, f.id, suya])).rows[0]?.x !== false;
}
async function sacarFotos(fotos: Foto[]): Promise<boolean> {
  if (!fotos.length) return true;
  const [{ mediosListos }, F, V] = await Promise.all([import("./medios"), import("./fotos-privadas"), import("./fotos-variantes")]);
  if (!mediosListos()) return false;
  for (const f of fotos) {
    const llave = F.llaveDeUrl(f.url);
    if (!llave || (await enOtraFila(f))) continue; // la usa otra fila: el archivo se queda y esta fila se vacía igual
    await F.borrarConVariantes(llave, f.w ?? (await V.anchoDeMaestra(llave)), f.var_widths);
  }
  return true;
}

async function limpiarViaje(id: string): Promise<boolean> {
  return tx(async (c: PoolClient) => {
    // nosemgrep: tolatino-sql-con-texto-interpolado — TOCA es texto fijo de este archivo
    const o = (await c.query<{ num: string; city: string }>(`select o.number as num, o.city_id as city from operations o where o.id = $1::bigint and o.kind = 'trip' and ${TOCA} for update of o skip locked`, [id])).rows[0];
    if (!o) return false;
    const fotos = (await c.query<Foto>(`select id::text, url, w, var_widths from media where owner_kind = 'trip' and owner_id = $1 and purged_at is null order by media.id`, [id])).rows;
    // S-120 · Una foto que retiene un caso abierto deja el viaje entero para cuando se cierre.
    const { fotoSeQueda } = await import("./foto-libre");
    for (const f of fotos) if (await fotoSeQueda(c, f.id)) return false;
    if (!(await sacarFotos(fotos))) return false;
    const m = await c.query(`update media set status = 'removed', removed_reason = 'Datos del viaje: pasó su plazo', url = case when private then 'privado/borrada' else 'borrada' end, rev_llave = null, purged_at = now()
                              where id = any ($1::uuid[]) and purged_at is null`, [fotos.map((f) => f.id)]);
    await c.query(`update operations set details = details - 'pickup' - 'drop' - 'prov', customer_note = null where id = $1::bigint`, [id]);
    await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('system', null, 'viaje.datos.purga', 'operation', $1, $2, $3::jsonb, null, $4)`,
      [id, o.city, JSON.stringify({ viaje: o.num, fotos: m.rowCount }), "Datos personales de un viaje terminado: pasó el plazo de Configuración (sp_notas_purga_dias)"]);
    return true;
  });
}
