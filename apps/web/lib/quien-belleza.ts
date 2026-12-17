/* C-019 · «Para quién atiendes» (Belleza, NEG-BELL): a quién atiende el negocio. Lo marca el dueño en su panel (Quiénes somos) y se guarda en
   businesses.category_attrs.who como un arreglo de claves; alimenta el filtro «Para quién» de /c/belleza (lib/categoria-vista.ts). Lista cerrada:
   cualquier otra clave se rechaza en el servidor. Vacío = «sin indicar»: el negocio no sale al filtrar por quién. Comparado con Fresha y Booksy,
   donde el negocio marca a quién atiende (hombres, mujeres, niños) y eso alimenta los filtros. */
export const QUIEN_BELLEZA: readonly [string, string, string][] = [["h", "Hombres", "Men"], ["m", "Mujeres", "Women"], ["n", "Niños", "Kids"], ["q", "Novias y quince", "Brides and quinceañeras"]];
const CLAVES = new Set(QUIEN_BELLEZA.map((x) => x[0]));
/* Devuelve las claves sin repetir y en el orden de la lista, o undefined si algo no es un arreglo de claves de la lista cerrada. */
export function quienValido(x: unknown): string[] | undefined {
  if (!Array.isArray(x) || x.length > QUIEN_BELLEZA.length * 4) return undefined;
  if (!x.every((k) => typeof k === "string" && CLAVES.has(k))) return undefined;
  return QUIEN_BELLEZA.map((q) => q[0]).filter((k) => x.includes(k));
}
