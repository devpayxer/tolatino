import "server-only";
import type { Pool, PoolClient } from "pg";
import { db } from "./db";
/* 21 dic (catálogo abierto, CA-3) · El tipo de negocio de las 9 categorías que lo tienen (Profesionales, Noche, Bienes Raíces, Iglesias,
   Educación, Transporte, Venta de Autos, Deporte y Niños) sale de la base: tipo_negocio(cat, subs) de la 0520 (solo subcategorías vivas de su
   categoría, desempate por business_type_rank y por el orden del negocio) con el tipo forzado del negocio delante. Renombrar una subcategoría
   no cambia nada. Lo puro (qué tipo vale) está en tipo-negocio-comun.ts. */
type Q = Pool | PoolClient;
export type Bi = { es: string; en: string };

/* El tipo de las subcategorías de un negocio, en SQL, para ponerlo en la misma consulta que ya lee el negocio (sin N+1). */
export const TIPO_SQL = (b = "b") => `tipo_negocio(${b}.category_id, ${b}.subcategory_ids)`;

/* Dónde guarda cada categoría su tipo forzado (kind_override). Profesionales no tiene columna todavía: su tipo no se fuerza. */
export const FORZADO: Record<string, { tabla: string } | null> = {
  "NEG-PRO": null,
  "NEG-NOCHE": { tabla: "noche_settings" },
  "NEG-INMUEBLE": { tabla: "inm_settings" },
  "NEG-FE": { tabla: "fe_settings" },
  "NEG-EDU": { tabla: "insc_settings" },
  "NEG-TRANS": { tabla: "trans_settings" },
  "NEG-DEALER": { tabla: "dealer_settings" },
  "NEG-DEPORTE": { tabla: "insc_settings" },
  "NEG-NINOS": { tabla: "insc_settings" },
};
export const CATS_CON_TIPO = Object.keys(FORZADO);

/* El forzado de un negocio, en SQL fijo (b = el negocio): la tabla de su categoría. */
export const FORZADO_OV_SQL = `case b.category_id
    when 'NEG-NOCHE' then (select x.kind_override from noche_settings x where x.business_id = b.id)
    when 'NEG-INMUEBLE' then (select x.kind_override from inm_settings x where x.business_id = b.id)
    when 'NEG-FE' then (select x.kind_override from fe_settings x where x.business_id = b.id)
    when 'NEG-TRANS' then (select x.kind_override from trans_settings x where x.business_id = b.id)
    when 'NEG-DEALER' then (select x.kind_override from dealer_settings x where x.business_id = b.id)
    when 'NEG-EDU' then (select x.kind_override from insc_settings x where x.business_id = b.id)
    when 'NEG-DEPORTE' then (select x.kind_override from insc_settings x where x.business_id = b.id)
    when 'NEG-NINOS' then (select x.kind_override from insc_settings x where x.business_id = b.id) end`;

export type TipoNegocio = { cat: string; tipo: string; deSubs: string; forzado: string | null; puedeForzar: boolean; opciones: { key: string; name: Bi }[] };

/* El tipo de un negocio para el Super Admin (ficha 360): el que vale, el de sus subcategorías, el forzado y los tipos encendidos de su categoría. */
export async function tipoDelNegocio(negocio: string, c: Q = db()): Promise<TipoNegocio | null> {
  const b = (await c.query<{ cat: string; subs: string; ov: string | null }>(`select b.category_id as cat, ${TIPO_SQL()} as subs, ${FORZADO_OV_SQL} as ov from businesses b where b.id = $1`, [negocio])).rows[0];
  if (!b || !Object.hasOwn(FORZADO, b.cat) || !b.subs) return null;
  const ov = b.ov;
  const opciones = (await c.query<{ key: string; name: Bi }>(`select key, name from catalog_business_types where category_id = $1 and status = 'on' order by sort, key`, [b.cat])).rows;
  const forzado = ov && opciones.some((o) => o.key === ov) ? ov : null;
  return { cat: b.cat, tipo: forzado ?? b.subs, deSubs: b.subs, forzado, puedeForzar: !!FORZADO[b.cat], opciones };
}
