import "server-only";
import { db } from "@/lib/db";
import DATOS from "./sugerencias-control.json";
import { arma, type ControlAlta, type DatosControl } from "./sugerencias-comun";

/* Alta · El control de lo que el alta sugiere, por categoría. La liga entre cada sugerencia y los artículos de su lista aprobada está en sugerencias-control.json (la escribe
   scripts/catalogo/sugerencias-alta.mjs). El control se lee EN VIVO de la base, como el panel, aunque la categoría tenga su catálogo apagado: un cambio del equipo vale en
   el siguiente alta. Solo un artículo que todavía no está cargado en la base usa el de su archivo aprobado. */
const D = DATOS as unknown as DatosControl;

export async function controlAlta(cats: readonly string[] = Object.keys(D.sug)): Promise<Record<string, ControlAlta>> {
  const c = db(), claves = cats.flatMap((k) => Object.values(D.sug[k] ?? {}).flat());
  const [S, E, T, C] = await Promise.all([
    c.query<{ id: string; cat: string; es: string }>(`select id, category_id as cat, name->>'es' as es from subcategorias_vivas where category_id = any($1::text[])`, [cats]),
    c.query<{ id: string }>(`select k.subcategory_id as id from subcategory_controls k join subcategories s on s.id = k.subcategory_id where s.category_id = any($1::text[]) and k.control in ('abogado', 'permiso')`, [cats]),
    c.query<{ sub: string; key: string; ret: boolean }>(
      `select t.subcategory_id as sub, t.key, (t.control <> 'normal' or t.hold_reason is not null or t.status <> 'on' or 'licencia' = any(t.marks)) as ret
         from service_templates t join unnest($1::text[], $2::text[]) k(sub, key) on k.sub = t.subcategory_id and k.key = t.key`, [claves.map((x) => x[0]), claves.map((x) => x[1])]),
    c.query<{ id: string }>(`select distinct t.subcategory_id as id from service_templates t join subcategories s on s.id = t.subcategory_id where s.category_id = any($1::text[])`, [cats]),
  ]);
  return arma(cats, D, { subs: S.rows, controles: E.rows, articulos: T.rows, cargadas: C.rows });
}
