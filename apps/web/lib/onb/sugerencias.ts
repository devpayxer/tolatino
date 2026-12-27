import "server-only";
import { db } from "@/lib/db";
import DATOS from "./sugerencias-control.json";
import { arma, type ControlAlta, type DatosControl } from "./sugerencias-comun";

/* Alta · El control de lo que el alta sugiere, por categoría. La liga entre cada sugerencia y los artículos de su lista aprobada está en sugerencias-control.json (la escribe
   scripts/catalogo/sugerencias-alta.mjs). Artículo por artículo, el control se lee EN VIVO de la base aunque la categoría tenga su catálogo apagado: un cambio del equipo vale en
   el siguiente alta; el que todavía no está cargado usa el de su archivo aprobado. Las subcategorías enteras salen de subcategorias_controladas, como en el panel, que solo cuenta
   las de un catálogo encendido: mientras esté apagado manda su archivo. */
const D = DATOS as unknown as DatosControl;

export async function controlAlta(cats: readonly string[] = Object.keys(D.sug)): Promise<Record<string, ControlAlta>> {
  const claves = cats.flatMap((k) => Object.values(D.sug[k] ?? {}).flat());
  const [S, E, T, C] = await Promise.all([
    db().query<{ id: string; cat: string; es: string }>(`select v.id, v.category_id as cat, v.name->>'es' as es from subcategorias_vivas v where v.category_id = any($1::text[])`, [cats]),
    db().query<{ id: string }>(`select k.subcategory_id as id from subcategorias_controladas k join subcategorias_vivas v on v.id = k.subcategory_id where v.category_id = any($1::text[]) and k.control in ('abogado', 'permiso')`, [cats]),
    db().query<{ sub: string; key: string; ret: boolean }>(
      `select t.subcategory_id as sub, t.key, (t.control <> 'normal' or t.hold_reason is not null or t.status <> 'on' or 'licencia' = any(t.marks)) as ret
         from service_templates t join unnest($1::text[], $2::text[]) k(sub, key) on k.sub = t.subcategory_id and k.key = t.key`, [claves.map((x) => x[0]), claves.map((x) => x[1])]),
    db().query<{ id: string }>(`select v.id from subcategorias_vivas v join categories c on c.id = v.category_id where c.catalog_on and v.category_id = any($1::text[])`, [cats]),
  ]);
  return arma(cats, D, { subs: S.rows, controles: E.rows, articulos: T.rows, encendidas: C.rows });
}
