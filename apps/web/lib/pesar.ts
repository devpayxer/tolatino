import "server-only";
import type { PoolClient } from "pg";
import { tomarFotoNueva } from "./foto-nueva";

/* MER-0a · Pesar UNA línea que se vende por peso, con la foto de su balanza. Sin nada de Mercados: quien llama abre la transacción, bloquea su pedido y decide si
   todavía se puede pesar y qué pasa después (corregir, avisar, cobrar). Lo que se cobra lo calcula la base (operation_lines.final_cents).
   · `tope`: cuántas veces lo pedido puede pesar (3 si no se dice). `cambio`: el peso es otro que el que tenía (cambiar solo la foto no lo es).
   · S-29 · Cada peso va con su foto: una nueva de quien pesa o, al corregir el número, la que ya tiene esta misma línea. */
type Bi = { es: string; en: string };
const no = (es: string, en: string) => ({ ok: false as const, msg: { es, en } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, ID = /^\d{1,18}$/;
export type Pesada = { ok: true; cambio: boolean; lb: number; est: number; nombre: string } | { ok: false; msg: Bi };
export async function pesarUna(c: PoolClient, x: { op: string; linea: string; lb: number; foto: string; actor: string; tope?: number }): Promise<Pesada> {
  if (!ID.test(String(x.linea))) return no("Esa línea no existe.", "That line does not exist.");
  if (!UUID.test(String(x.foto))) return no("Toma la foto de la balanza.", "Take the photo of the scale.");
  const w = Math.round(Number(x.lb) * 100) / 100;
  if (!(w > 0 && w <= 300)) return no("Escribe el peso en libras.", "Write the weight in pounds.");
  const l = (await c.query<{ est: number; name: string; antes: number | null }>(`select weight_est::float as est, name->>'es' as name, weight_final::float as antes from operation_lines where id = $1::bigint and operation_id = $2::bigint and status = 'ok' and weight_est is not null for update`, [x.linea, x.op])).rows[0];
  if (!l) return no("Esa línea no se pesa.", "That line is not weighed.");
  const max = Math.round(l.est * (x.tope ?? 3) * 100) / 100;
  if (w > max) return no(`Pidieron ${l.est} lb: el peso no puede pasar de ${max} lb.`, `They asked for ${l.est} lb: the weight cannot exceed ${max} lb.`);
  const suya = (await c.query(`select 1 from operation_lines l join media m on m.id = l.weigh_photo_id where l.id = $1::bigint and l.weigh_photo_id = $2::uuid and m.owner_kind = 'line' and m.owner_id = l.id::text and m.uploaded_by = $3::uuid and m.status = 'visible' and m.purged_at is null`, [x.linea, x.foto, x.actor])).rowCount;
  if (!suya) {
    if (!(await tomarFotoNueva(c, x.foto, x.actor))) return no("Vuelve a tomar la foto de la balanza.", "Take the scale photo again.");
    await c.query(`update media set owner_kind = 'line', owner_id = $1 where id = $2::uuid and owner_kind = 'user'`, [x.linea, x.foto]);
  }
  await c.query(`update operation_lines set weight_final = $2, weigh_photo_id = $3::uuid where id = $1::bigint`, [x.linea, w, x.foto]);
  return { ok: true, cambio: l.antes !== w, lb: w, est: l.est, nombre: l.name };
}
