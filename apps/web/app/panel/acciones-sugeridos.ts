"use server";
/* CA-5 · «Sugeridos para tu negocio» en Servicios, Menú y Productos de una categoría con el catálogo encendido que no usa oficios (Auto y Hogar
   tienen el suyo en Oficios.tsx). Agregar un sugerido crea la fila real (subcategory_id y template_id) por el validador del motor de su categoría,
   SIN precio y sin vender: no sale en la página hasta que el dueño pone su precio (CON_PRECIO_CATALOGO, PLATO_VIVO, PRODUCTO_MERCADO_VIVO y el
   disparador de la 0519). Mismo sitio, miembro activo con acceso a «Lo que vendes» (parte cat), la plantilla la resuelve el servidor y queda en la
   auditoría. Comparado (regla 4): Fresha y Square (la lista sugerida por tipo de negocio, se agrega con un toque y el precio lo pone el negocio). */
import { mismoOrigen } from "@/lib/cuenta";
import { tx } from "@/lib/db";
import { accesoPanel } from "@/lib/panel";
import { agregarSugerido } from "@/lib/onb/alta-catalogo";
import type { Res } from "./acciones";

const SIN_ACCESO: Res = { ok: false, mensaje: { es: "No tienes acceso a esta parte del panel.", en: "You don’t have access to this part of the dashboard." } };

export async function sugeridoAgregar(negocio: string, mod: string, tpl: string): Promise<Res> {
  if (!(await mismoOrigen())) return SIN_ACCESO;
  if (mod !== "svc" && mod !== "menu" && mod !== "shop") return SIN_ACCESO;
  const a = typeof negocio === "string" ? await accesoPanel(negocio, "cat") : null;
  if (!a) return SIN_ACCESO;
  return tx(async (c) => {
    const r = await agregarSugerido(c, a.negocio.id, mod, String(tpl ?? ""));
    if (!r.ok) return { ok: false, mensaje: { es: r.es, en: r.en } } as Res;
    if (r.nuevo) await c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, after) values ('user', $1, 'sugerido.agregar', 'business', $2, $3, $4::jsonb)`,
      [a.yo.id, a.negocio.id, a.negocio.city_id, JSON.stringify({ plantilla: String(tpl), modulo: mod, sin_precio: true })]);
    return { ok: true } as Res;
  });
}
