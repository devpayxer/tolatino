import "server-only";
import type { Pool, PoolClient } from "pg";
import { db } from "./db";
import { KINDS_PRO } from "./salud-pro-comun";
import { KINDS_LOCAL } from "./noche-comun";
import { KINDS_INM } from "./inmuebles-comun";
import { KINDS_FE } from "./fe-comun";
import { KINDS_EDU } from "./inscripciones-comun";
import { KINDS_TRANS } from "./transporte-comun";
import { KINDS_AUTOS } from "./autos-comun";
import { KINDS_DEP } from "./deporte-comun";
import { KINDS_NINOS } from "./ninos-comun";
/* 21 dic (catálogo abierto, CA-3) · El tipo de negocio de las 9 categorías que lo tienen (Profesionales, Noche, Bienes Raíces, Iglesias,
   Educación, Transporte, Venta de Autos, Deporte y Niños) sale de la base: tipo_negocio(cat, subs) de la 0520 (solo subcategorías vivas de su
   categoría, desempate por business_type_rank y por el orden del negocio) con el tipo forzado del negocio delante. Renombrar una subcategoría
   no cambia nada. Lo puro (qué tipo vale) está en tipo-negocio-comun.ts. */
type Q = Pool | PoolClient;
export type Bi = { es: string; en: string };

/* El tipo de las subcategorías de un negocio, en SQL, para ponerlo en la misma consulta que ya lee el negocio (sin N+1). S-106 · Sale de todas las elegidas, también en lo público: decide
   qué se reserva y con qué reglas (licencia del viaje, grupos, puerta, mesa), y la página, la reserva, lo ya reservado y el panel tienen que decir el mismo. No enseña la especialidad. */
export const TIPO_SQL = (b = "b") => `tipo_negocio(${b}.category_id, ${b}.subcategory_ids)`;
/* Revisión de CA-3 (22 dic) · Las 9 categorías cuentan solo sus subcategorías VIVAS (tipo_negocio), Profesionales incluida. Antes de CA-3 su
   proKind leía los ids de businesses.subcategory_ids tal cual, sin mirar el estado: un Profesional cuya subcategoría se apaga o se fusiona
   pasa ahora al tipo de la siguiente viva (o al de fábrica, «law»), como ya pasaba en los otros 8. Es a propósito: lo que ve el público sale solo
   de subcategorías vivas (guardián subcategoriasVivas) y una apagada no decide su ficha. Prueba: cat-tipos-lectores, parte 5. */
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

/* Los tipos que acepta el lector de cada categoría (el mismo «validos» de su tipoDe): un forzado vale si su lector lo aplica, esté o no
   encendido en catalog_business_types (apagar un tipo no quita el forzado de los negocios que ya lo tienen; el Super Admin lo ve y lo quita). */
export const VALIDOS: Record<string, readonly string[]> = {
  "NEG-PRO": KINDS_PRO, "NEG-NOCHE": KINDS_LOCAL.map((k) => k[0]), "NEG-INMUEBLE": KINDS_INM, "NEG-FE": KINDS_FE, "NEG-EDU": KINDS_EDU,
  "NEG-TRANS": KINDS_TRANS, "NEG-DEALER": KINDS_AUTOS, "NEG-DEPORTE": KINDS_DEP, "NEG-NINOS": KINDS_NINOS.map((k) => k[0]),
};

export type TipoNegocio = { cat: string; tipo: string; deSubs: string; deSubsNombre: Bi; forzado: string | null; puedeForzar: boolean; opciones: { key: string; name: Bi; apagado?: boolean }[] };

/* El tipo de un negocio para el Super Admin (ficha 360): el que vale, el de sus subcategorías, el forzado y los tipos encendidos de su categoría.
   El forzado es el que aplican los lectores (VALIDOS, como tipoDe): si su tipo se apagó después, sigue forzado, sale en la lista marcado
   «apagado» y «Por subcategoría» lo quita (revisión de CA-3, 22 dic). */
export async function tipoDelNegocio(negocio: string, c: Q = db()): Promise<TipoNegocio | null> {
  const b = (await c.query<{ cat: string; subs: string; ov: string | null }>(`select b.category_id as cat, ${TIPO_SQL()} as subs, ${FORZADO_OV_SQL} as ov from businesses b where b.id = $1`, [negocio])).rows[0];
  if (!b || !Object.hasOwn(FORZADO, b.cat) || !b.subs) return null;
  const todos = (await c.query<{ key: string; name: Bi; on: boolean }>(`select key, name, status = 'on' as on from catalog_business_types where category_id = $1 order by sort, key`, [b.cat])).rows;
  const forzado = FORZADO[b.cat] && b.ov && VALIDOS[b.cat]?.includes(b.ov) ? b.ov : null;
  const opciones = todos.filter((t) => t.on || t.key === forzado).map((t) => (t.on ? { key: t.key, name: t.name } : { key: t.key, name: t.name, apagado: true }));
  if (forzado && !opciones.some((o) => o.key === forzado)) opciones.push({ key: forzado, name: { es: forzado, en: forzado }, apagado: true });
  const deSubsNombre = todos.find((t) => t.key === b.subs)?.name ?? { es: b.subs, en: b.subs };
  return { cat: b.cat, tipo: forzado ?? b.subs, deSubs: b.subs, deSubsNombre, forzado, puedeForzar: !!FORZADO[b.cat], opciones };
}
