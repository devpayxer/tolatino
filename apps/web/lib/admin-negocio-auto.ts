import "server-only";
import { db } from "./db";
import { MARCAS_TALLER, TIPOS_VEH } from "./catalogo-auto-comun";
import { ETIQUETAS_EDITABLES, FILTRO_ETIQUETA, rotulosEsp, type EtiquetaClave } from "./esp-etiquetas";

/* E-3 (LAUNCH «Auto · mandato C-1 (3)») · Super Admin › Negocio 360° › Ficha: lo que le faltaba a un negocio de Auto, «24 horas» (emergencias de su herramienta)
   y la zona que cubre (millas). Solo datos del negocio, nunca de una persona. AUT-32 · También los tipos de vehículo, las marcas y si vende o instala piezas: deciden quién recibe flotas, traslados, urgencias y piezas. Lo llama la página del 360 (app/admin/negocios/[id]/page.tsx).
   Para que admin-negocios.ts lo incluya en su propio objeto, UNA línea: `auto: await (await import("./admin-negocio-auto")).autoFicha360(id),` en negocio360. */
export type AutoFicha360 = { h24: boolean; zona: number | null; despacho: boolean;
  /* Vacío = atiende todos / todas (la misma regla que la ficha y el Booking). null = no lo ha dicho. */
  tipos: { es: string; en: string }[]; marcas: string[]; vendePiezas: boolean | null; instala: boolean | null;
  /* ASE, inspector y seguros que el negocio DECLARÓ en su panel o que ya están verificados (filter_values), con su rótulo vigente. `vigente` = hoy lo declara.
     Verificar o quitar la verificación: especialidadVerificar (acciones-negocios.ts). */
  declarado: { clave: EtiquetaClave; es: string; en: string; verificada: boolean; vigente: boolean }[] };
export async function autoFicha360(negocio: string): Promise<AutoFicha360 | null> {
  if (typeof negocio !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(negocio) || negocio.length > 80) return null;
  const r = (await db().query<{ h24: boolean | null; zona: number | null; cat: string; declarado: Record<string, unknown> | null; fv: string[] | null; esp: Record<string, unknown> | null }>(
    `select t.h24, b.service_radius_mi as zona, b.category_id as cat, b.category_attrs->'declarado' as declarado, b.category_attrs->'esp' as esp, b.filter_values as fv from businesses b left join trade_settings t on t.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  if (!r || r.cat !== "NEG-AUTO") return null;
  const R = await rotulosEsp(), declarado = ETIQUETAS_EDITABLES.map((k) => ({ clave: k, ...R[k], verificada: (r.fv ?? []).includes(FILTRO_ETIQUETA[k]), vigente: r.declarado?.[k] === true })).filter((x) => x.vigente || x.verificada);
  const L = (x: unknown) => (Array.isArray(x) ? x.map(String) : []), siNo = (x: unknown) => (typeof x === "boolean" ? x : null);
  const tipos = L(r.esp?.tipos_veh).flatMap((k) => (Object.hasOwn(TIPOS_VEH, k) ? [TIPOS_VEH[k]!] : [])), marcas = L(r.esp?.marcas).flatMap((k) => { const m = MARCAS_TALLER.find((x) => x[0] === k); return m ? [m[1]] : []; });
  return { h24: r.h24 === true, zona: r.zona, despacho: r.h24 === true, tipos, marcas, vendePiezas: siNo(r.esp?.vende_piezas), instala: siNo(r.esp?.instala), declarado };
}
