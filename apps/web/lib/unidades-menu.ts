import "server-only";
import { db } from "./db";
import { dosIdiomas } from "@/lib/dos-idiomas";
import type { MenuPublico, pedidoDe } from "./pedir";
import { nombreUnidad } from "./unidad-venta";
import { CONTROL_OK } from "./visible-publico";

/* CA-7a, porción C (C-a; ca7a-c.md, reglas 6 y 7) · Lo que la ficha, el carrito y el recibo dicen de más de un plato: por qué se cobra (persona, libra…) y si sus alérgenos
   salen como «Puede contener» (donde el catálogo está encendido o el plato salió de un sugerido; en lo demás la ficha sigue igual). Aparte de lib/pedir.ts: no decide
   ni cobra nada. Solo trae los platos que dicen algo. */
export type DeMas = { u: string; sug: boolean };
export type MenuFicha = MenuPublico & { mas?: Record<string, DeMas> };
export async function conUnidades(m: MenuPublico | null): Promise<MenuFicha | null> {
  if (!m) return null;
  const R = (await db().query<{ id: string; u: string; sug: boolean }>(
    `select i.id::text, i.unit as u, i.template_id is not null or k.catalog_on as sug from items i join businesses b on b.id = i.business_id join categories k on k.id = b.category_id
      where i.business_id = $1 and i.module = 'menu' and i.removed_at is null and ${CONTROL_OK("i")} and (i.unit <> 'u' or i.template_id is not null or k.catalog_on)`, [m.negocio.id])).rows;
  return R.length ? { ...m, mas: Object.fromEntries(R.map((x) => [x.id, { u: x.u, sug: x.sug }])) } : m;
}
/* Un pedido con la unidad de cada línea delante de sus opciones («por persona · Con arroz»): la pantalla del pedido y su recibo. operation_lines.unit queda congelada al
   pedir (0574); las líneas salen en el mismo orden que en pedidoDe. */
type PedidoLeido = NonNullable<Awaited<ReturnType<typeof pedidoDe>>>;
export async function pedidoConUnidades<T extends PedidoLeido>(p: T, usuario: string, es: boolean): Promise<T> {
  const U = (await db().query<{ unit: string | null }>(`select l.unit from operation_lines l join operations o on o.id = l.operation_id where o.number = $1 and o.user_id = $2::uuid and o.kind = 'order' order by l.id`, [p.numero, usuario])).rows;
  if (!U.some((x) => x.unit)) return p;
  return { ...p, lineas: p.lineas.map((l, i) => ({ ...l, sum: [nombreUnidad((a, b) => dosIdiomas(es, a, b), U[i]?.unit), l.sum].filter(Boolean).join(" · ") })) };
}
