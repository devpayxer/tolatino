import "server-only";
import { db } from "./db";

/* E-3 (LAUNCH «Auto · mandato C-1 (3)») · Super Admin › Negocio 360° › Ficha: lo que le faltaba a un negocio de Auto, «24 horas» (emergencias de su herramienta)
   y la zona que cubre (millas). Solo estos dos datos del negocio, nunca de una persona. Lo llama la página del 360 (app/admin/negocios/[id]/page.tsx).
   Para que admin-negocios.ts lo incluya en su propio objeto, UNA línea: `auto: await (await import("./admin-negocio-auto")).autoFicha360(id),` en negocio360. */
export type AutoFicha360 = { h24: boolean; zona: number | null; despacho: boolean };
export async function autoFicha360(negocio: string): Promise<AutoFicha360 | null> {
  if (typeof negocio !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(negocio) || negocio.length > 80) return null;
  const r = (await db().query<{ h24: boolean | null; zona: number | null; cat: string }>(
    `select t.h24, b.service_radius_mi as zona, b.category_id as cat from businesses b left join trade_settings t on t.business_id = b.id where b.id = $1`, [negocio])).rows[0];
  if (!r || r.cat !== "NEG-AUTO") return null;
  return { h24: r.h24 === true, zona: r.zona, despacho: r.h24 === true };
}
